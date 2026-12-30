/*
  Compile-time surface checks: each implementation class must be
  assignable to its chrome-facing surface type (defined in webext.d.ts,
  built from @types/firefox-webext-browser).

  This lives in a .ts file on purpose: @tsconfig/node20 sets
  skipLibCheck, so checks inside .d.ts files are never reported.

  Run via `npm run lint` (tsc --noEmit).
*/

type ExtendedExtensionsInstance = InstanceType<typeof import('./index.js').ExtendedExtensions>

type ExpectTrue<T extends true> = T

type _TabsCheck = ExpectTrue<ExtendedExtensionsInstance['tabs'] extends TabsSurface ? true : false>
type _WindowsCheck = ExpectTrue<ExtendedExtensionsInstance['tabs'] extends WindowsSurface ? true : false>
type _BrowserActionsCheck = ExpectTrue<ExtendedExtensionsInstance['browserActions'] extends BrowserActionsSurface ? true : false>
type _ContextMenusCheck = ExpectTrue<ExtendedExtensionsInstance['contextMenus'] extends ContextMenusSurface ? true : false>
type _WebNavigationCheck = ExpectTrue<ExtendedExtensionsInstance['webNavigation'] extends WebNavigationSurface ? true : false>
type _DebuggerCheck = ExpectTrue<ExtendedExtensionsInstance['debugger'] extends DebuggerSurface ? true : false>

export {}