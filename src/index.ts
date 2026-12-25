import * as vscode from 'vscode'
import { Dungeon } from './game/Dungeon'
import { renderPanel } from './game/render'
import { GamePanel } from './editor/GamePanel'

const RUNNING_CONTEXT = 'editorDungeonRunning'
const MAX_INPUT = 40
const CONFIG_SECTION = 'editor-dungeon'

let panel: GamePanel | undefined
let dungeon = new Dungeon()
let input = ''
let running = false
let hidden = false

export function deactivate(): Promise<void> {
  return panel ? panel.forget() : Promise.resolve()
}

export function activate(context: vscode.ExtensionContext) {
  const gamePanel = new GamePanel()
  panel = gamePanel
  void vscode.commands.executeCommand('setContext', RUNNING_CONTEXT, false)

  const render = () => {
    if (!running || hidden) {
      return
    }
    void gamePanel.renderPanel(renderPanel(dungeon.state, input, showHints()))
  }

  const start = () => {
    void (async () => {
      if (running) {
        running = false
        hidden = false
        await gamePanel.close()
        await vscode.commands.executeCommand('setContext', RUNNING_CONTEXT, false)
        return
      }
      if (!vscode.window.activeTextEditor) {
        vscode.window.showWarningMessage('请先打开一个文本文件，再开始游戏。')
        return
      }
      running = true
      hidden = false
      await vscode.commands.executeCommand('setContext', RUNNING_CONTEXT, true)
      render()
    })()
  }

  context.subscriptions.push(
    vscode.commands.registerCommand('editor-dungeon.start', start),
    vscode.commands.registerCommand('editor-dungeon.restart', () => {
      dungeon.restart()
      input = ''
      if (!running) {
        start()
        return
      }
      hidden = false
      render()
    }),
    vscode.commands.registerCommand('editor-dungeon.togglePanel', () => {
      if (!running) {
        return
      }
      hidden = !hidden
      if (hidden) {
        void gamePanel.close()
      } else {
        render()
      }
    }),

    // 核心：玩家敲进文档的字符在这里被读出来当游戏输入
    vscode.workspace.onDidChangeTextDocument((event) => {
      if (!running || hidden || gamePanel.isInternalEdit) {
        return
      }
      const change = gamePanel.classifyChange(event)
      if (!change) {
        return
      }
      switch (change.type) {
        case 'chars': {
          const typed = sanitize(change.text)
          if (typed) {
            input = (input + typed).slice(0, MAX_INPUT)
          }
          break
        }
        case 'backspace':
          input = input.slice(0, -1)
          break
        case 'submit':
          dungeon.execute(input)
          input = ''
          break
      }
      render()
    }),

    // 保存时摘掉面板，保存完再插回，避免把画面写进源码
    vscode.workspace.onWillSaveTextDocument((event) => {
      if (!running || hidden || !removeOnSave() || !gamePanel.ownsDocument(event.document)) {
        return
      }
      event.waitUntil(gamePanel.beforeSave(event.document))
    }),
    vscode.workspace.onDidSaveTextDocument((document) => {
      if (!running || hidden || !removeOnSave()) {
        return
      }
      void gamePanel.afterSave(document)
    }),

    vscode.window.onDidChangeActiveTextEditor((editor) => {
      if (!running || hidden || !editor) {
        return
      }
      render()
    }),
    vscode.workspace.onDidCloseTextDocument((document) => {
      if (gamePanel.ownsDocument(document)) {
        void gamePanel.forget()
      }
    }),
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration(`${CONFIG_SECTION}.showHints`)) {
        render()
      }
    }),
  )
}

function sanitize(text: string) {
  return Array.from(text)
    .filter((char) => !/[\u0000-\u001f\u007f]/.test(char))
    .join('')
}

function showHints() {
  return vscode.workspace.getConfiguration(CONFIG_SECTION).get<boolean>('showHints', true)
}

function removeOnSave() {
  return vscode.workspace.getConfiguration(CONFIG_SECTION).get<boolean>('removeOnSave', true)
}
