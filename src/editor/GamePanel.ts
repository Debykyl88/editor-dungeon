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
 * 文档即画布。
 *
 * 原理与 qwerty-learner-vscode 的做法一致：
 * 1. 让玩家敲的字符先真实落进文档（不拦截按键，不占用快捷键）；
 * 2. 监听 onDidChangeTextDocument，读出这次插入/删除的字符，当作游戏输入；
 * 3. 用 editor.edit() 把上一次插入的整块面板文本替换成新画面，顺手把刚才敲进去的字符一起删掉；
 * 4. 自身产生的编辑带上 internalEdit 标记，避免递归触发；
 * 5. 保存文件前把面板整块摘掉，保存完再插回去，不污染源码。
 */
export class GamePanel {
  private editor: vscode.TextEditor | null = null
  private block: TextBlock | null = null
  /** 已经落进文档、但还没被下一次渲染删掉的玩家按键（在块尾之后） */
  private pendingStart: number | null = null
  private pendingTyped = ''
  /** 落在块内输入行上的按键数量，会让块在文档里变长 */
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

  /** 在当前编辑器光标处首次插入面板 */
  async open(editor: vscode.TextEditor, body: string) {
    if (this.editor && this.editor.document !== editor.document) {
      await this.removeBlock()
    }
    const position = editor.selection.active
    const restOfLine = editor.document.lineAt(position.line).text.slice(position.character)
    // 光标后面还有内容时，面板末尾要补一个换行，避免把玩家代码挤到输入行上
    this.trailingBreak = restOfLine.trim().length > 0
    this.editor = editor
    this.block = null
    this.anchorOffset = editor.document.offsetAt(position)
    await this.enqueue(() => this.apply(body))
  }

  /** 用新画面替换已有面板；面板不在当前编辑器里就重新插入 */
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

  /** 从文档里移除面板（保留编辑器引用，方便下次原地插回） */
  async close() {
    await this.enqueue(async () => {
      await this.removeBlock()
    })
    this.block = null
  }

  /** 编辑器已关闭 / 插件卸载 */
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
   * 判断这次文档变更是不是玩家敲进来的内容。
   * 只有落在面板范围内（最后一行输入行之后）的单个字符、回车、退格才算游戏输入，
   * 其他地方用户是在正常写代码，一律不碰。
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
    // 上一次渲染还没落地时，光标会停在已敲字符的末尾
    const pendingEnd = this.pendingStart === null ? null : this.pendingStart + this.pendingTyped.length
    const acceptUntil = pendingEnd === null ? inputLineEnd : Math.max(pendingEnd, inputLineEnd)

    // 面板上方改动（用户写代码）：平移锚点，保持面板范围有效
    if (to <= blockStart) {
      const delta = change.text.length - change.rangeLength
      this.block = { offset: blockStart + delta, text: block.text }
      if (this.pendingStart !== null) {
        this.pendingStart += delta
      }
      return null
    }

    // 面板下方/之后：用户自己的代码，不接管
    if (from > acceptUntil || from < blockStart) {
      return null
    }

    if (change.text.length > 0) {
      if (change.text.includes('\n')) {
        // 回车（可能带回自动缩进）提交指令，插入的换行同样要清掉
        if (from >= blockEnd) {
          this.pendingStart = from
          this.pendingTyped = change.text
        } else {
          // 落在块内（面板末尾自带换行的情况），渲染整块替换时顺带清掉
          this.pendingStart = null
          this.pendingTyped = ''
          this.pendingInside += change.text.length
        }
        return { type: 'submit' }
      }
      if (from >= blockEnd) {
        // 落在块尾之后：记下来，等下一次渲染一起删掉
        const continues = this.pendingStart !== null && from === pendingEnd
        if (!continues) {
          this.pendingStart = from
          this.pendingTyped = ''
        }
        this.pendingTyped += change.text
      } else {
        // 落在输入行里：块在文档里变长了，渲染时要把这段一起换掉
        this.pendingInside += change.text.length
      }
      return { type: 'chars', text: change.text }
    }

    // 退格：只有在没有待清理字符时才处理，避免错位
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

  /** 保存前把面板摘掉，返回给 onWillSaveTextDocument 的删除操作 */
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

  /** 保存完成后按原位置插回面板 */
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
        console.error('[editor-dungeon] 更新文档面板失败', error)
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

    // 面板丢了（被撤销、文档被替换）时退回锚点，坐标统一夹在文档范围内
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
      // 与整块替换重叠的部分会被一并覆盖掉，不需要单独删除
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

    // 文档里的待清理按键已经随这次编辑一起删掉了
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

  /** 面板整块被用户删掉或文档被替换时，下一次渲染从光标处重新插入 */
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
    // 偶发的编辑冲突重试一次，仍失败就等下一次按键再渲染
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
    // 编辑器不可见时 editor.edit 会失败，改用 WorkspaceEdit
    const workspaceEdit = new vscode.WorkspaceEdit()
    workspaceEdit.delete(document.uri, range)
    await vscode.workspace.applyEdit(workspaceEdit)
  }
}
