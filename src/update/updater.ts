import * as fs from 'fs'
import * as http from 'http'
import * as https from 'https'
import * as path from 'path'
import { URL } from 'url'
import * as vscode from 'vscode'

const CONFIG_SECTION = 'editor-dungeon'
const COMMAND_CHECK = 'editor-dungeon.checkUpdates'
const LAST_CHECK_KEY = 'editorDungeon.lastUpdateCheck'
const FALLBACK_REPO = 'uuvccc/editor-dungeon'
const BRANCH = 'main'
// GitHub is not directly reachable on some networks, so every request tries the direct URL first
// and then these proxy prefixes, e.g. https://gh-proxy.com/https://api.github.com/...
const DEFAULT_MIRRORS = ['https://gh-proxy.com/', 'https://ghfast.top/', 'https://ghproxy.net/']
const CHECK_INTERVAL = 24 * 60 * 60 * 1000
const META_TIMEOUT = 10000
const DOWNLOAD_TIMEOUT = 180000
const STARTUP_DELAY = 3000

interface LatestRelease {
  version: string
  vsixUrl: string
}

interface GithubRelease {
  tag_name?: string
  assets?: Array<{ name?: string; browser_download_url?: string }>
}

export function registerUpdater(context: vscode.ExtensionContext) {
  // Installing a VSIX over the Extension Development Host would replace the code being debugged
  if (context.extensionMode !== vscode.ExtensionMode.Production) {
    return
  }
  context.subscriptions.push(
    vscode.commands.registerCommand(COMMAND_CHECK, () => void checkForUpdates(context, true)),
  )
  if (!checkOnStartup()) {
    return
  }
  void (async () => {
    const last = context.globalState.get<number>(LAST_CHECK_KEY, 0)
    if (Date.now() - last < CHECK_INTERVAL) {
      return
    }
    await delay(STARTUP_DELAY)
    await checkForUpdates(context, false)
  })()
}

async function checkForUpdates(context: vscode.ExtensionContext, manual: boolean) {
  const current = readVersion(context.extension.packageJSON)
  let latest: LatestRelease
  try {
    latest = await fetchLatestRelease(context)
  } catch (error) {
    if (manual) {
      void vscode.window.showWarningMessage(
        `Editor Dungeon: update check failed (${(error as Error).message}).`,
      )
    }
    return
  }
  await context.globalState.update(LAST_CHECK_KEY, Date.now())

  if (!isNewer(latest.version, current)) {
    if (manual) {
      void vscode.window.showInformationMessage(`Editor Dungeon is up to date (${current}).`)
    }
    return
  }

  const choice = await vscode.window.showInformationMessage(
    `Editor Dungeon ${latest.version} is available, you have ${current}.`,
    'Update Now',
    'Later',
  )
  if (choice === 'Update Now') {
    await installUpdate(context, latest)
  }
}

async function installUpdate(context: vscode.ExtensionContext, latest: LatestRelease) {
  try {
    await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: 'Editor Dungeon', cancellable: false },
      async (progress) => {
        progress.report({ message: `Downloading ${latest.version}...` })
        const file = await downloadVsix(context, latest)
        progress.report({ message: 'Installing...' })
        await vscode.commands.executeCommand(
          'workbench.extensions.installExtension',
          vscode.Uri.file(file),
        )
        await fs.promises.unlink(file).catch(() => undefined)
      },
    )
  } catch (error) {
    void vscode.window.showErrorMessage(
      `Editor Dungeon: update to ${latest.version} failed (${(error as Error).message}).`,
    )
    return
  }
  const choice = await vscode.window.showInformationMessage(
    `Editor Dungeon was updated to ${latest.version}. Reload the window to apply it.`,
    'Reload Window',
  )
  if (choice === 'Reload Window') {
    void vscode.commands.executeCommand('workbench.action.reloadWindow')
  }
}

async function fetchLatestRelease(context: vscode.ExtensionContext): Promise<LatestRelease> {
  const repo = repoSlug(context)
  try {
    const release = await fetchJson<GithubRelease>(
      `https://api.github.com/repos/${repo}/releases/latest`,
    )
    const version = normalizeVersion(release.tag_name)
    const asset = (release.assets ?? []).find(
      (item) => item.browser_download_url && /\.vsix$/i.test(item.name ?? ''),
    )
    if (version && asset?.browser_download_url) {
      return { version, vsixUrl: asset.browser_download_url }
    }
  } catch {
    // api.github.com is blocked on some networks, the raw manifest below is the fallback
  }
  const manifest = await fetchJson<{ version?: string }>(
    `https://raw.githubusercontent.com/${repo}/${BRANCH}/package.json`,
  )
  const version = normalizeVersion(manifest.version)
  if (!version) {
    throw new Error('could not read the latest version from GitHub')
  }
  return {
    version,
    vsixUrl: `https://github.com/${repo}/releases/download/v${version}/editor-dungeon-${version}.vsix`,
  }
}

async function downloadVsix(context: vscode.ExtensionContext, latest: LatestRelease) {
  const folder = path.join(context.globalStorageUri.fsPath, 'updates')
  await fs.promises.mkdir(folder, { recursive: true })
  const file = path.join(folder, `editor-dungeon-${latest.version}.vsix`)
  let lastError: Error = new Error('download failed')
  for (const candidate of withMirrors(latest.vsixUrl)) {
    try {
      const body = await request(candidate, DOWNLOAD_TIMEOUT)
      if (!isVsix(body)) {
        throw new Error('the mirror returned something that is not a VSIX package')
      }
      await fs.promises.writeFile(file, body)
      return file
    } catch (error) {
      // Mirror down or rate limited: try the next one
      lastError = error as Error
    }
  }
  throw lastError
}

async function fetchJson<T>(url: string): Promise<T> {
  const body = await fetchFirst(url)
  return JSON.parse(body.toString('utf8')) as T
}

async function fetchFirst(url: string) {
  const failures: string[] = []
  for (const candidate of withMirrors(url)) {
    try {
      return await request(candidate, META_TIMEOUT)
    } catch (error) {
      failures.push(`${candidate}: ${(error as Error).message}`)
    }
  }
  throw new Error(failures.join('; '))
}

// Direct connection first, then each configured mirror prefix such as https://gh-proxy.com/
function withMirrors(url: string) {
  const configured = vscode.workspace
    .getConfiguration(CONFIG_SECTION)
    .get<string[]>('update.mirrors')
  const prefixes = (Array.isArray(configured) ? configured : DEFAULT_MIRRORS)
    .map((prefix) => prefix.trim())
    .filter(Boolean)
  return [url, ...prefixes.map((prefix) => `${prefix.replace(/\/?$/, '/')}${url}`)]
}

function request(url: string, timeout: number, redirects = 5): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    let target: URL
    try {
      target = new URL(url)
    } catch {
      reject(new Error(`invalid url ${url}`))
      return
    }
    const transport = target.protocol === 'http:' ? http : https
    const req = transport.get(
      target,
      { headers: { 'user-agent': 'editor-dungeon-updater' } },
      (res) => {
        const status = res.statusCode ?? 0
        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume()
          if (redirects <= 0) {
            reject(new Error(`too many redirects for ${url}`))
            return
          }
          const next = new URL(res.headers.location, url).toString()
          request(next, timeout, redirects - 1).then(resolve, reject)
          return
        }
        if (status !== 200) {
          res.resume()
          reject(new Error(`HTTP ${status} for ${url}`))
          return
        }
        const chunks: Buffer[] = []
        res.on('data', (chunk: Buffer) => chunks.push(chunk))
        res.on('end', () => resolve(Buffer.concat(chunks)))
        res.on('error', reject)
      },
    )
    req.setTimeout(timeout, () => req.destroy(new Error(`timeout after ${timeout}ms for ${url}`)))
    req.on('error', reject)
  })
}

function isVsix(body: Buffer) {
  const zip = body.length > 4 && body[0] === 0x50 && body[1] === 0x4b
  return zip && body.includes(Buffer.from('extension.vsixmanifest'))
}

function repoSlug(context: vscode.ExtensionContext) {
  const repository = (context.extension.packageJSON as { repository?: string | { url?: string } })
    .repository
  const url = typeof repository === 'string' ? repository : repository?.url ?? ''
  const match = /github\.com[/:]([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/i.exec(url)
  return match ? `${match[1]}/${match[2]}` : FALLBACK_REPO
}

function readVersion(pkg: { version?: string }) {
  return normalizeVersion(pkg.version) || '0.0.0'
}

function normalizeVersion(input?: string) {
  const text = (input ?? '').trim().replace(/^v/i, '')
  return /^\d+(\.\d+)*$/.test(text) ? text : ''
}

function isNewer(candidate: string, current: string) {
  const left = candidate.split('.').map((part) => Number.parseInt(part, 10) || 0)
  const right = current.split('.').map((part) => Number.parseInt(part, 10) || 0)
  for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
    const a = left[index] ?? 0
    const b = right[index] ?? 0
    if (a !== b) {
      return a > b
    }
  }
  return false
}

function checkOnStartup() {
  return vscode.workspace
    .getConfiguration(CONFIG_SECTION)
    .get<boolean>('update.checkOnStartup', true)
}

function delay(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms))
}
