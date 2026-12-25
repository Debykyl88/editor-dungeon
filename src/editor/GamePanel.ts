import * as vscode from 'vscode'

export type PanelChange =
  | { type: 'chars'; text: string }
  | { type: 'submit' }
  | { type: 'backspace' }

interface TextBlock {
  offset: number
  text: string
}

/**
 * The document is the canvas.
 *
 * Same trick as qwerty-learner-vscode:
 * 1. never intercept keystrokes — the character the player types lands in the document first;
 * 2. listen to onDidChangeTextDocument, read that inserted/deleted character and treat it as input;
 * 3. use editor.edit() to replace the whole panel block with the next frame and drop the typed character;
 * 4. our own edits run under an internalEdit flag so they never feed back into step 2;
 * 5. remove the block before saving and put it back afterwards, so the game never leaks into the file.
 */
export class GamePanel {
  private editor: vscode.TextEditor | null = null
  private block: TextBlock | null = null
  /** Characters that already landed in the document after the block and are not deleted yet */
  private pendingStart: number | null = null
  private pendingTyped = ''
  /** Characters that landed inside the input line, making the block longer in the document */
  private pendingInside = 0
  private anchorOffset: number | null = null
  private trailingBreak = false
  private internal = false
  private queue: Promise<void> = Promise.resolve()
  private savePendingUri: string | null = null
  private lastBody: string | null = null

  get isInternalEdit() {
    return this.internal
  }

  ownsDocument(document: vscode.TextDocument) {
    return this.editor !== null && this.editor.document === document
  }

  /** Insert the panel at the caret of the given editor */
  async open(editor: vscode.TextEditor, body: string) {
    if (this.editor && this.editor.document !== editor.document) {
      await this.removeBlock()
    }
    const position = editor.selection.active
    const restOfLine = editor.document.lineAt(position.line).text.slice(position.character)
    // When the caret splits a line, keep a trailing newline so the code stays out of the input line
    this.trailingBreak = restOfLine.trim().length > 0
    this.editor = editor
    this.block = null
    this.anchorOffset = editor.document.offsetAt(position)
    await this.enqueue(() => this.apply(body))
  }

  /** Replace the existing panel with a new frame; move it here if the active editor changed */
  async renderPanel(body: string): Promise<void> {
    const active = vscode.window.activeTextEditor
    if (!active) {
      return
    }
    if (!this.editor || this.editor.document !== active.document) {
      await this.open(active, body)
      return
    }
    await this.enqueue(() => this.apply(body))
  }

  /** Remove the panel but keep the editor reference so the next render can reinsert it in place */
  async close() {
    await this.enqueue(async () => {
      await this.removeBlock()
    })
    this.block = null
  }

  /** The document was closed or the extension is shutting down */
  async forget() {
    await this.removeBlock()
    this.editor = null
    this.block = null
    this.anchorOffset = null
    this.savePendingUri = null
    this.pendingStart = null
    this.pendingTyped = ''
  }

  /**
   * Decide whether this document change is player input.
   * Only a character, Enter or Backspace inside the panel area counts; anything else is the user
   * writing code and must be left completely alone.
   */
  classifyChange(event: vscode.TextDocumentChangeEvent): PanelChange | null {
    const editor = this.editor
    const block = this.block
    if (!editor || !block || editor.document !== event.document) {
      return null
    }
    const changes = event.contentChanges
    if (changes.length === 0) {
      return null
    }

    const document = event.document
    const change = changes[0]
    const from = document.offsetAt(change.range.start)
    const to = document.offsetAt(change.range.end)
    const blockStart = block.offset
    const blockEnd = block.offset + block.text.length + this.pendingInside
    const eolLength = document.eol === vscode.EndOfLine.CRLF ? 2 : 1
    const inputLineEnd = blockEnd - (this.trailingBreak ? eolLength : 0)
    // While a render is still in flight the caret sits at the end of the characters typed so far
    const pendingEnd = this.pendingStart === null ? null : this.pendingStart + this.pendingTyped.length
    const acceptUntil = pendingEnd === null ? inputLineEnd : Math.max(pendingEnd, inputLineEnd)

    // Above the panel: the user is editing code, keep the block offsets in sync and stay out of the way
    if (to <= blockStart) {
      const delta = change.text.length - change.rangeLength
      this.block = { offset: blockStart + delta, text: block.text }
      if (this.pendingStart !== null) {
        this.pendingStart += delta
      }
      return null
    }

    // Below or after the panel: the user's own code, never take it over
    if (from > acceptUntil || from < blockStart) {
      return null
    }

    if (change.text.length > 0) {
      if (change.text.includes('\n')) {
        // Enter (possibly together with auto-indent) submits the command; the newline must go away too
        if (from >= blockEnd) {
          this.pendingStart = from
          this.pendingTyped = change.text
        } else {
          // Inserted inside the block, so the whole-block replacement swallows it
          this.pendingStart = null
          this.pendingTyped = ''
          this.pendingInside += change.text.length
        }
        return { type: 'submit' }
      }
      if (from >= blockEnd) {
        // After the block end: remember it so the next render deletes it
        const continues = this.pendingStart !== null && from === pendingEnd
        if (!continues) {
          this.pendingStart = from
          this.pendingTyped = ''
        }
        this.pendingTyped += change.text
      } else {
        // Inside the input line: the block grew in the document, so include it in the replacement
        this.pendingInside += change.text.length
      }
      return { type: 'chars', text: change.text }
    }

    // Backspace: only when nothing is waiting to be cleaned up, otherwise the offsets get out of sync
    if (
      change.rangeLength === 1 &&
      this.pendingTyped === '' &&
      this.pendingInside === 0 &&
      from >= blockStart &&
      to <= inputLineEnd
    ) {
      return { type: 'backspace' }
    }
    return null
  }

  /** Detach the panel for onWillSaveTextDocument and hand back the deletion */
  beforeSave(document: vscode.TextDocument): Promise<readonly vscode.TextEdit[]> {
    if (!this.block || !this.ownsDocument(document)) {
      return Promise.resolve([])
    }
    const uri = document.uri.toString()
    this.savePendingUri = uri
    return this.queue.then(() => {
      const block = this.readBlock()
      if (!block) {
        return []
      }
      const end = block.offset + block.text.length
      this.block = null
      this.anchorOffset = block.offset
      this.pendingStart = null
      this.pendingTyped = ''
      this.pendingInside = 0
      return [vscode.TextEdit.delete(this.toRange(document, block.offset, end))]
    })
  }

  /** Put the panel back in place once the save finished */
  afterSave(document: vscode.TextDocument): Promise<void> {
    if (this.savePendingUri !== document.uri.toString()) {
      return Promise.resolve()
    }
    this.savePendingUri = null
    if (!this.editor || this.editor.document !== document) {
      return Promise.resolve()
    }
    return this.enqueue(() => this.apply(this.lastBody))
  }

  private enqueue(operation: () => Promise<void>): Promise<void> {
    this.queue = this.queue
      .then(async () => {
        this.internal = true
        try {
          await operation()
        } finally {
          this.internal = false
        }
      })
      .catch((error: unknown) => {
        console.error('[editor-dungeon] failed to update the document panel', error)
      })
    return this.queue
  }

  private async apply(body: string | null): Promise<void> {
    if (body !== null) {
      this.lastBody = body
    }
    const editor = this.editor
    if (!editor) {
      this.block = null
      return
    }
    const document = editor.document
    const current = this.readBlock()
    const eol = document.eol === vscode.EndOfLine.CRLF ? '\r\n' : '\n'
    const text = body === null ? '' : body.replace(/\r?\n/g, eol) + (this.trailingBreak ? eol : '')

    // If the block is gone (undone, document replaced) fall back to the anchor, clamped to the document
    const anchor = current ? current.offset : this.anchorOffset ?? document.offsetAt(this.insertPosition(document))
    const start = document.offsetAt(this.toRange(document, anchor, anchor).start)
    const oldLength = current ? current.text.length : 0
    const oldEnd = start + oldLength

    let pending: { start: number; end: number } | null = null
    if (this.pendingStart !== null && this.pendingTyped.length > 0) {
      pending = { start: this.pendingStart, end: this.pendingStart + this.pendingTyped.length }
    } else {
      this.pendingStart = null
      this.pendingTyped = ''
    }
    if (pending && pending.start < oldEnd) {
      // Whatever overlaps the block replacement is already covered, no separate delete needed
      pending = pending.end <= oldEnd ? null : { start: oldEnd, end: pending.end }
    }
    const pendingRange = pending && pending.end > pending.start ? this.toRange(document, pending.start, pending.end) : null

    const applied = await this.editWithRetry(editor, (builder) => {
      if (pendingRange) {
        builder.delete(pendingRange)
      }
      if (oldLength > 0) {
        const range = this.toRange(document, start, oldEnd)
        if (text) {
          builder.replace(range, text)
        } else {
          builder.delete(range)
        }
      } else if (text) {
        builder.insert(document.positionAt(start), text)
      }
    })
    if (!applied) {
      return
    }

    // The stray characters left in the document went away with this edit
    this.pendingStart = null
    this.pendingTyped = ''
    this.pendingInside = 0

    if (body === null) {
      this.block = null
      return
    }

    this.block = { offset: start, text }
    this.anchorOffset = start
    this.moveCaret(editor, start + text.length - (this.trailingBreak ? eol.length : 0))
  }

  /** The block was deleted or the document replaced, so the next render starts again from the caret */
  private insertPosition(document: vscode.TextDocument) {
    const editor = this.editor
    if (editor && editor.document === document && vscode.window.activeTextEditor === editor) {
      return editor.selection.active
    }
    return new vscode.Position(0, 0)
  }

  private readBlock(): TextBlock | null {
    const editor = this.editor
    if (!editor || !this.block) {
      return null
    }
    const document = editor.document
    try {
      const offset = this.block.offset
      const documentEnd = document.offsetAt(document.lineAt(document.lineCount - 1).range.end)
      if (offset >= documentEnd) {
        return null
      }
      const end = Math.min(offset + this.block.text.length + this.pendingInside + this.pendingTyped.length, documentEnd)
      const text = document.getText(new vscode.Range(document.positionAt(offset), document.positionAt(end)))
      return text.length > 0 ? { offset, text } : null
    } catch {
      return null
    }
  }

  private toRange(document: vscode.TextDocument, start: number, end: number) {
    const documentEnd = document.offsetAt(document.lineAt(document.lineCount - 1).range.end)
    const safeStart = Math.max(0, Math.min(start, documentEnd))
    const safeEnd = Math.max(safeStart, Math.min(end, documentEnd))
    return new vscode.Range(document.positionAt(safeStart), document.positionAt(safeEnd))
  }

  private moveCaret(editor: vscode.TextEditor, offset: number) {
    if (vscode.window.activeTextEditor !== editor) {
      return
    }
    const document = editor.document
    const position = this.toRange(document, offset, offset).start
    editor.selection = new vscode.Selection(position, position)
  }

  private async editWithRetry(editor: vscode.TextEditor, plan: (builder: vscode.TextEditorEdit) => void) {
    const run = () =>
      Promise.resolve(editor.edit(plan, { undoStopBefore: false, undoStopAfter: false })).then(
        (result) => result,
        () => false,
      )
    if (await run()) {
      return true
    }
    // Retry once for the occasional rejected edit, otherwise wait for the next keystroke
    return run()
  }

  private async removeBlock() {
    const editor = this.editor
    const block = this.readBlock()
    this.block = null
    this.pendingStart = null
    this.pendingTyped = ''
    this.pendingInside = 0
    if (!editor || !block) {
      return
    }
    const document = editor.document
    const range = this.toRange(document, block.offset, block.offset + block.text.length)
    this.anchorOffset = block.offset
    if (range.isEmpty) {
      return
    }
    const applied = await this.editWithRetry(editor, (builder) => builder.delete(range))
    if (applied) {
      return
    }
    // editor.edit() fails on hidden editors, fall back to a WorkspaceEdit
    const workspaceEdit = new vscode.WorkspaceEdit()
    workspaceEdit.delete(document.uri, range)
    await vscode.workspace.applyEdit(workspaceEdit)
  }
}
