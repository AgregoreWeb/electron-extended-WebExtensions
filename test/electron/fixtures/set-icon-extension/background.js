/*
  Mimics how uBlock Origin sets its toolbar icon: rasterise a small image on
  a canvas, then call setIcon with size -> ImageData. The preload should
  convert the pixel data to PNG data URLs before it crosses IPC to main.
*/
async function run () {
  try {
    const canvas = document.createElement('canvas')
    canvas.width = 32
    canvas.height = 32
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = 'red'
    ctx.fillRect(0, 0, 32, 32)
    const imageData = ctx.getImageData(0, 0, 32, 32)

    // Same object passed twice: exercises the conversion cache path.
    await chrome.browserAction.setIcon({ imageData: { '16': imageData, '32': imageData } })
    await chrome.browserAction.setIcon({ imageData: { '16': imageData, '32': imageData } })

    window.__setIconDone = true
  } catch (e) {
    window.__setIconError = String(e && e.stack || e)
    console.error('setIcon failed', e)
  }
}

run()