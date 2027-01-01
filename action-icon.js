import { join } from 'node:path'

/**
 * Resolve an icon argument (a manifest-style icon map or a path) to a string
 * the UI can use directly as an image src.
 *
 * Accepts:
 * - a relative path string (joined onto the extension's path)
 * - a map of size -> relative path (the manifest `default_icon` shape)
 * - a map of size -> `data:` URL (what the preload produces when converting
 *   `setIcon({ imageData })` pixel data, which the main process cannot
 *   rasterise itself)
 *
 * Anything else (e.g. a raw ImageData object reaching us unconverted) resolves
 * to an empty string instead of throwing.
 *
 * @param {string} extensionPath
 * @param {string | object | null | undefined} iconMapOrPath
 * @returns {string}
 */
export function actionIcon (extensionPath, iconMapOrPath) {
  if (typeof iconMapOrPath === 'string') {
    return join(extensionPath, iconMapOrPath)
  } else if (iconMapOrPath !== null && typeof iconMapOrPath === 'object') {
    const iconMap = /** @type {Record<string, unknown>} */ (iconMapOrPath)
    const keys = Object.keys(iconMap)
    // Sizes are numeric keys; sort numerically so '32' beats '4'
    const imageKey = keys.sort((a, b) => {
      const na = Number(a)
      const nb = Number(b)
      if (!Number.isNaN(na) && !Number.isNaN(nb)) return na - nb
      return a.localeCompare(b)
    }).at(-1)
    if (!imageKey) return ''
    const imagePath = iconMap[imageKey]
    if (typeof imagePath !== 'string') return ''
    if (imagePath.startsWith('data:')) return imagePath
    return join(extensionPath, imagePath)
  }
  return ''
}