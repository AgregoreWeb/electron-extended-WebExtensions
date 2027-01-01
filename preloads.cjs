const { webFrame, ipcRenderer, contextBridge } = require('electron')
const API_NAME = '$$chrome'
const FAKE_API_NAME = `___${API_NAME}`

/*
Injected from apiSpecs.js
*/

const FUNCTION = 'function'
const EVENT = 'event'
const SETTING = 'setting'

const spec = {
  tabs: {
    create: FUNCTION,
    get: FUNCTION,
    getCurrent: FUNCTION,
    query: FUNCTION,
    remove: FUNCTION,
    reload: FUNCTION,
    // TODO: Replace this with the built in one eventually
    executeScript: FUNCTION,

    onActivated: EVENT,
    onCreated: EVENT,
    onUpdated: EVENT,
    onRemoved: EVENT
  },
  windows: {
    create: FUNCTION,
    get: FUNCTION,
    update: FUNCTION,
    remove: FUNCTION,

    onFocusChanged: EVENT,
    onCreated: EVENT,
    onUpdated: EVENT,
    onRemoved: EVENT
  },
  debugger: {
    attach: FUNCTION,
    detach: FUNCTION,
    getTargets: FUNCTION,
    sendCommand: FUNCTION,
    onDetach: EVENT,
    onEvent: EVENT
  },
  browserAction: {
    getTitle: FUNCTION,
    setTitle: FUNCTION,

    setIcon: FUNCTION,
    getIcon: FUNCTION,

    getPopup: FUNCTION,
    setPopup: FUNCTION,
    openPopup: FUNCTION,

    setBadgeText: FUNCTION,
    getBadgeText: FUNCTION,

    setBadgeBackgroundColor: FUNCTION,
    getBadgeBackgroundColor: FUNCTION,

    setBadgeTextColor: FUNCTION,
    getBadgeTextColor: FUNCTION,

    enable: FUNCTION,
    disable: FUNCTION,
    isEnabled: FUNCTION,

    onClicked: EVENT
  },
  contextMenus: {
    create: FUNCTION,
    remove: FUNCTION,
    removeAll: FUNCTION,
    update: FUNCTION,

    onClicked: EVENT
  },
  webNavigation: {
    getFrame: FUNCTION,
    getAllFrames: FUNCTION,

    onCreatedNavigationTarget: EVENT,
    onBeforeNavigate: EVENT,
    onCommitted: EVENT,
    onDOMContentLoaded: EVENT,
    onCompleted: EVENT,
    onErrorOccured: EVENT
  },
  privacy: {
    network: {
      networkPredictionEnabled: SETTING,
      webRTCIPHandlingPolicy: SETTING
    },
    websites: {
      hyperlinkAuditingEnabled: SETTING
    }
  }
}

function makeEvent (type, name) {
  return `extended-webextensions-${type}.${name}`
}

{ spec, makeEvent }


/*
-----------------------------
*/

run()

async function run () {
  const isExtensionPage = window.location.href.startsWith('chrome-extension://')
  // Running in background page or popup
  if (!isExtensionPage) return
  const extensionInfo = await getMainWorld()

  const rawAPI = {}

  let isContextIsolated = true
  try {
    // TODO: Account for this being invoked more than once?
    await contextBridge.exposeInMainWorld(FAKE_API_NAME, '')
  } catch {
    isContextIsolated = false
  }

  const toInjectOver = isContextIsolated ? rawAPI : extensionInfo.chrome

  injectAPIObject(toInjectOver, 'tabs', null, extensionInfo)
  injectAPIObject(toInjectOver, 'windows', null, extensionInfo)
  injectAPIObject(toInjectOver, 'debugger', 'debugger', extensionInfo)
  injectAPIObject(toInjectOver, 'browserAction', null, extensionInfo)
  wrapSetIconImageData(toInjectOver.browserAction)
  injectAPIObject(toInjectOver, 'contextMenus', 'contextMenus', extensionInfo)
  injectAPIObject(toInjectOver, 'webNavigation', 'webNavigation', extensionInfo)
  injectAPIObject(toInjectOver, 'privacy', 'privacy', extensionInfo)

  if (isContextIsolated) {
    contextBridge.exposeInMainWorld(API_NAME, rawAPI)
  }

  // Electron 45+ predefines `window.browser` in extension pages with only the
  // native API surface (no webNavigation, etc.). Extensions typically do
  // `if (!window.browser) window.browser = window.chrome` and then use
  // `browser.webNavigation`. Because window.browser is already defined, that
  // fallback never runs and the extension never sees the APIs we inject onto
  // `chrome`. Point window.browser at the extended chrome object so `browser.*`
  // resolves to the same extended APIs — this is exactly what the extension's
  // own fallback did on older Electron, where window.browser was undefined.
  await webFrame.executeJavaScript(`
    if (window.browser && window.browser !== window.chrome) {
      window.browser = window.chrome
    }
  `)
}

function ensureExists (type, chrome) {
  if (!chrome[type]) chrome[type] = {}
}

/*
  Chrome extensions (e.g. uBlock Origin) rasterise their toolbar icons and
  call browserAction.setIcon({ imageData: { 16: ImageData, 32: ImageData } }).
  The main process has no canvas, so convert each ImageData to a PNG data URL
  here in the renderer before the call is forwarded over IPC. Conversions are
  cached per ImageData object: extensions routinely pass the same ImageData
  on every update.
*/
const dataUrlCache = new WeakMap()

function wrapSetIconImageData (browserAction) {
  if (!browserAction || typeof browserAction.setIcon !== 'function') return
  const setIcon = browserAction.setIcon
  browserAction.setIcon = async (details) => {
    if (details && details.imageData && typeof details.imageData === 'object') {
      details = { ...details, imageData: imageDataToDataUrls(details.imageData) }
    }
    return setIcon(details)
  }
}

function imageDataToDataUrls (imageData) {
  const converted = {}
  let convertedAny = false
  for (const [key, value] of Object.entries(imageData)) {
    if (typeof value === 'string') {
      converted[key] = value
      continue
    }
    let dataUrl = dataUrlCache.get(value)
    if (dataUrl === undefined) {
      dataUrl = imageDataToDataUrl(value)
      if (dataUrl !== null) dataUrlCache.set(value, dataUrl)
    }
    converted[key] = dataUrl ?? ''
    convertedAny = true
  }
  return convertedAny ? converted : imageData
}

function imageDataToDataUrl (imageData) {
  if (imageData === null || typeof imageData !== 'object') return null
  const { width, height, data } = imageData
  if (!width || !height || !data) return null
  try {
    const pixels = data instanceof Uint8ClampedArray ? data : new Uint8ClampedArray(data)
    const image = new ImageData(pixels, width, height)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    canvas.getContext('2d').putImageData(image, 0, 0)
    return canvas.toDataURL('image/png')
  } catch (e) {
    console.error('Failed to convert ImageData to a data URL', e)
    return null
  }
}

function hasPermission (permission, manifest) {
  if (permission === null) return true
  if (!Array.isArray(manifest.permissions)) return false
  return manifest.permissions.includes(permission)
}

async function injectAPIObject (rawAPI, type, permission, extensionInfo) {
  for (const [name, apiKind] of Object.entries(spec[type])) {
    if (typeof apiKind === 'object') {
      for (const [subName, subKind] of Object.entries(apiKind)) {
        if (subKind === SETTING) {
          injectProxy([type, name, subName, 'get'])
          injectProxy([type, name, subName, 'set'])
          injectProxy([type, name, subName, 'clear'])
        }
      }
    } else if (apiKind === FUNCTION) {
      injectFunctionAPI(rawAPI, type, name, permission, extensionInfo)
    } else if (apiKind === EVENT) {
      injectListenerAPI(rawAPI, type, name, permission, extensionInfo)
    } else {
      throw new TypeError(`Unknown API Kind: ${apiKind}`)
    }
  }
}

async function injectListenerAPI (rawAPI, type, name, permission, extensionInfo) {
  // Set up listener map for name (rawListener => intermediatelistener
  // Set up object for addListener, removeListener, hasListener

  const event = makeEvent(type, name)
  const listenerMap = new Map()

  const { id: extensionId } = extensionInfo

  injectProxy([type, name, 'addListener'])
  injectProxy([type, name, 'removeListener'])
  injectProxy([type, name, 'hasListener'])

  ensureExists(type, rawAPI)
  if (hasPermission(permission, extensionInfo.manifest)) {
    // Wire up listeners
    let idCounter = 1
    rawAPI[type][name] = {
      addListener (listener) {
        const listenerId = idCounter++
        function handler (e, gotExtensionId, gotListenerId, ...args) {
          if (gotExtensionId !== extensionId || gotListenerId !== listenerId) return
          listener(...args)
        }
        listenerMap.set(listener, { listenerId, handler })
        ipcRenderer.on(event, handler)
        const listenEvent = event + '-add'
        ipcRenderer.send(listenEvent, extensionId, listenerId)
      },
      removeListener (listener) {
        if (!listenerMap.has(listener)) return
        const { handler, listenerId } = listenerMap.get(listener)
        ipcRenderer.removeListener(event, handler)
        listenerMap.delete(listener)
        const removeEvent = event + '-remove'
        ipcRenderer.send(removeEvent, extensionId, listenerId)
      },
      hasListener (listener) {
        return listenerMap.has(listener)
      }
    }
  } else {
    // No-op these listeners
    rawAPI[type][name] = {
      addListener () {
        console.error('Attempted to add listener without permission')
      },
      removeListener () {},
      hasListener () {}
    }
  }
}

async function injectFunctionAPI (rawAPI, type, name, permission, extensionInfo) {
  const event = makeEvent(type, name)
  const { manifest, id } = extensionInfo

  ensureExists(type, rawAPI)

  injectProxy([type, name])

  if (!hasPermission(permission, manifest)) {
    rawAPI[type][name] = async () => {
      throw new Error('Permission denied')
    }
  } else {
    rawAPI[type][name] = async (...args) => {
      const cb = args.at(-1)
      if (typeof cb === 'function') {
        const argsNoCB = args.slice(0, -1)
        return ipcRenderer.invoke(event, id, ...argsNoCB)
          .then(cb, (e) => {
            console.error(`Error invoking chrome.${type}.${name}`, e)
            rawAPI.runtime.lastError = e
          })
      } else {
        return ipcRenderer.invoke(event, id, ...args)
      }
    }
  }
}

async function getMainWorld () {
  const gotChrome = await webFrame.executeJavaScript('window.chrome')
  return await extensionInfoFromChrome(gotChrome)
}

async function injectProxy (segments) {
  let ensureScript = ''
  for (let parentIndex = 0; parentIndex < segments.length - 1; parentIndex++) {
    const parentSegments = segments.slice(0, parentIndex + 1).join('.')
    ensureScript += `if(!window.chrome.${parentSegments}) window.chrome.${parentSegments} = {}\n`
  }
  const path = segments.join('.')
  await webFrame.executeJavaScript(`
${ensureScript}
window.chrome.${path} = (...args) => ${API_NAME}.${path}(...args)
`)
}

async function extensionInfoFromChrome (chrome) {
  const id = chrome.runtime.id
  const manifest = await chrome.runtime.getManifest()
  return { id, manifest, chrome }
}
