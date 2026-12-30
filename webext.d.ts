/// <reference types="firefox-webext-browser" />

/*
  Type definitions for checking our chrome API implementations against
  the official firefox-webext-browser definitions (MV2 surface: tabs,
  windows, browserAction, contextMenus, webNavigation — all valid in
  Manifest V2, which is all Electron supports).

  Electron itself isn't fully spec-compliant, and this library returns
  partial objects in places, so return types here describe what we
  actually resolve with rather than the fully spec'd types.
*/

/**
 * The first argument every chrome API implementation receives over IPC.
 * Provided by attachFunctionAPI/attachListenerAPI in index.js.
 */
type ExtensionInvoker = {
  extensionId?: string | undefined
  sender?: import('electron').WebContents
}

/**
 * Tab-shaped object this library returns: a subset of the official
 * browser.tabs.Tab.
 */
type ExtendedTab = Pick<browser.tabs.Tab, 'active' | 'id' | 'title' | 'url'> & {
  status: 'complete' | 'loading'
}

/*
  browser.debugger is missing from @types/firefox-webext-browser.
  Minimal definitions modeled on the Chrome MV2 debugger API.
*/
declare namespace browser.debugger {
  interface DebuggerTarget {
    /** Chrome allows addressing targets by tabId; our implementation requires it. */
    tabId?: number | undefined
    type?: string | undefined
    id?: number | undefined
    title?: string | undefined
    url?: string | undefined
    attached?: boolean | undefined
  }

  function attach (target: DebuggerTarget, requiredVersion?: string): Promise<void>
  function detach (target: DebuggerTarget): Promise<void>
  function getTargets (): Promise<DebuggerTarget[]>
  function sendCommand (target: DebuggerTarget, method: string, ...params: any[]): Promise<any>

  const onDetach: WebExtEvent<(target: DebuggerTarget, reason: string) => void>
  const onEvent: WebExtEvent<(target: DebuggerTarget, method: string, ...params: any[]) => void>
}

/*
  Chrome-facing surface of each implementation class.

  Parameters use the official firefox-webext-browser option types with
  the ExtensionInvoker prepended (the extension id and sender are passed
  over IPC). Return types describe what this library actually resolves
  with, which is a partial subset of the spec'd types in some places.
*/

type TabsSurface = {
  create: (invoker: ExtensionInvoker, createProperties: browser.tabs._CreateCreateProperties) => Promise<ExtendedTab>
  get: (invoker: ExtensionInvoker, tabId: number) => Promise<ExtendedTab>
  getCurrent: (invoker: ExtensionInvoker) => Promise<ExtendedTab | undefined>
  query: (invoker: ExtensionInvoker, queryInfo: browser.tabs._QueryQueryInfo) => Promise<ExtendedTab[]>
  remove: (invoker: ExtensionInvoker, tabIds: number | number[]) => Promise<void>
  reload: (invoker: ExtensionInvoker, tabId: number) => Promise<void>
  executeScript: (invoker: ExtensionInvoker, tabId: number, details: browser.extensionTypes.InjectDetails) => Promise<any>
}

type WindowsSurface = {
  // Divergence: official create takes window-oriented _CreateCreateData
  // (left/top/width/height/type/state); we delegate to tabs.create and
  // only handle tab-create properties.
  // TODO: map window-oriented properties in onCreateTab
  create: (invoker: ExtensionInvoker, createProperties?: browser.tabs._CreateCreateProperties) => Promise<ExtendedTab>
  get: (invoker: ExtensionInvoker, windowId: number) => Promise<ExtendedTab>
  remove: (invoker: ExtensionInvoker, windowId: number) => Promise<void>
  getCurrent: (invoker: ExtensionInvoker) => Promise<ExtendedTab | undefined>
  // TODO: windows.update is in apiSpecs but not implemented on Tabs
}

type BrowserActionsSurface = {
  getTitle: (invoker: ExtensionInvoker, details: browser.browserAction.Details) => Promise<string>
  setTitle: (invoker: ExtensionInvoker, details: browser.browserAction._SetTitleDetails) => Promise<void>
  setIcon: (invoker: ExtensionInvoker, details: browser.browserAction._SetIconDetails) => Promise<void>
  getPopup: (invoker: ExtensionInvoker, details: browser.browserAction.Details) => Promise<string>
  setPopup: (invoker: ExtensionInvoker, details: browser.browserAction._SetPopupDetails) => Promise<void>
  // Divergence: official openPopup resolves to a boolean, ours resolves void
  openPopup: (invoker: ExtensionInvoker, options?: browser.browserAction._OpenPopupOptions & { tabId?: number | undefined }) => Promise<void>
  setBadgeText: (invoker: ExtensionInvoker, details: browser.browserAction._SetBadgeTextDetails) => Promise<void>
  getBadgeText: (invoker: ExtensionInvoker, details: browser.browserAction.Details) => Promise<string>
  setBadgeBackgroundColor: (invoker: ExtensionInvoker, details: browser.browserAction._SetBadgeBackgroundColorDetails) => Promise<void>
  getBadgeBackgroundColor: (invoker: ExtensionInvoker, details: browser.browserAction.Details) => Promise<browser.action.ColorArray>
  setBadgeTextColor: (invoker: ExtensionInvoker, details: browser.browserAction._SetBadgeTextColorDetails) => Promise<any>
  getBadgeTextColor: (invoker: ExtensionInvoker, details: browser.browserAction.Details) => Promise<any>
  // Divergence: official enable/disable take a positional tabId?: number
  enable: (invoker: ExtensionInvoker, details: browser.browserAction.Details) => Promise<void>
  disable: (invoker: ExtensionInvoker, details: browser.browserAction.Details) => Promise<void>
  isEnabled: (invoker: ExtensionInvoker, details: browser.browserAction.Details) => Promise<any>
}

type ContextMenusSurface = {
  create: (invoker: ExtensionInvoker, createProperties: browser.contextMenus._CreateCreateProperties) => Promise<number | string>
  update: (invoker: ExtensionInvoker, id: number | string, updateProperties: browser.contextMenus._UpdateUpdateProperties) => Promise<void>
  remove: (invoker: ExtensionInvoker, menuItemId: number | string) => Promise<void>
  removeAll: (invoker: ExtensionInvoker) => Promise<void>
}

/**
 * Frame data this library returns: the official shape minus `tabId`,
 * which we don't include.
 * TODO: include tabId in frame data for spec conformance.
 */
type ExtendedFrame = Omit<browser.webNavigation._GetFrameReturnDetails, 'tabId'>
type ExtendedFrameListEntry = Omit<browser.webNavigation._GetAllFramesReturnDetails, 'tabId'>

/** Frame request details: official shape, frameId optional (main frame default). */
type FrameRequest = Partial<Omit<browser.webNavigation._GetFrameDetails, 'frameId'> & { frameId?: number | undefined }>

type WebNavigationSurface = {
  // Divergence: official frameId is required; ours is optional (main frame default)
  getFrame: (invoker: ExtensionInvoker, details: Omit<browser.webNavigation._GetFrameDetails, 'frameId'> & { frameId?: number | undefined }) => Promise<ExtendedFrame>
  getAllFrames: (invoker: ExtensionInvoker, details: browser.webNavigation._GetAllFramesDetails) => Promise<ExtendedFrameListEntry[]>
}

type DebuggerSurface = {
  attach: (invoker: ExtensionInvoker, target: browser.debugger.DebuggerTarget, requiredVersion?: string) => Promise<void>
  detach: (invoker: ExtensionInvoker, target: browser.debugger.DebuggerTarget) => Promise<void>
  getTargets: (invoker: ExtensionInvoker) => Promise<browser.debugger.DebuggerTarget[]>
  sendCommand: (invoker: ExtensionInvoker, target: browser.debugger.DebuggerTarget, method: string, ...params: any[]) => Promise<any>
}

/*
  Surface checks live in webext-check.ts: @tsconfig/node20 sets
  skipLibCheck, so type errors inside .d.ts files are never reported.
*/
