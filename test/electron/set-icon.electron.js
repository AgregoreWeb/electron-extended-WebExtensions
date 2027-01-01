/*
  End-to-end test for browserAction.setIcon({ imageData }).

  Run with: npm run test:electron
  (node:test's API is used directly by Electron's main process)
*/
import { describe, test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { app, session as Session, BrowserWindow } from 'electron'

import { ExtendedExtensions } from '../../index.js'

const __dirname = fileURLToPath(new URL('.', import.meta.url))
const FIXTURE = join(__dirname, 'fixtures', 'set-icon-extension')

describe('browserAction.setIcon (electron)', () => {
  /** @type {import('electron').Session} */
  let session
  /** @type {ExtendedExtensions} */
  let extensions
  /** @type {{ id: string }} */
  let extension

  before(async () => {
    await app.whenReady()
    session = Session.fromPartition('persist:set-icon-test')
    extensions = new ExtendedExtensions(session, {
      onCreateTab: ({ url }) => {
        const win = new BrowserWindow({ show: false })
        win.loadURL(/** @type {string} */ (url))
        return win.webContents
      }
    })
    extension = await extensions.loadExtension(FIXTURE)
  })

  after(async () => {
    for (const win of BrowserWindow.getAllWindows()) win.close()
    await extensions?.destroy?.()
    app.exit(0)
  })

  test('converts ImageData icons to data URLs instead of crashing', async () => {
    const icon = await new Promise((resolve, reject) => {
      const timeout = setTimeout(async () => {
        // Surface errors from the extension's background page, if any
        let detail = ''
        try {
          const bg = await extensions.getBackgroundPage(extension.id)
          detail = bg ? await bg.executeJavaScript('window.__setIconError || ""') : ''
        } catch {}
        reject(new Error(`timed out waiting for setIcon change; background error: ${detail}`))
      }, 15000)

      const onChange = (actions) => {
        const action = actions.find((a) => a.extensionId === extension.id)
        if (action && String(action.icon).startsWith('data:image/png')) {
          clearTimeout(timeout)
          extensions.browserActions.off('change', onChange)
          resolve(/** @type {string} */ (action.icon))
        }
      }
      extensions.browserActions.on('change', onChange)
    })

    assert.ok(icon.startsWith('data:image/png;base64,'))

    // And the resolved icon must also survive actionIcon()'s data: passthrough
    const state = extensions.browserActions.get(extension.id)
    assert.equal(state.icon, icon)
  })
})