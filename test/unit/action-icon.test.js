import { describe, test } from 'node:test'
import assert from 'node:assert/strict'

import { actionIcon } from '../../action-icon.js'

describe('actionIcon', () => {
  test('joins a plain path onto the extension path', () => {
    assert.equal(actionIcon('/ext', 'icon.png'), '/ext/icon.png')
  })

  test('picks the largest size from a path map', () => {
    assert.equal(
      actionIcon('/ext', { '16': 'icon16.png', '32': 'icon32.png', '4': 'icon4.png' }),
      '/ext/icon32.png'
    )
  })

  test('passes data: URLs through untouched', () => {
    const dataUrl = 'data:image/png;base64,iVBORw0KGgo='
    assert.equal(actionIcon('/ext', { '16': dataUrl, '32': dataUrl }), dataUrl)
  })

  test('returns empty string for unconverted pixel data instead of throwing', () => {
    // This is the uBlock Origin crash: a size -> ImageData-like object map
    // reaching the main process unconverted.
    const fakeImageData = { width: 16, height: 16, data: new Uint8ClampedArray(16 * 16 * 4) }
    assert.equal(actionIcon('/ext', { '16': fakeImageData }), '')
  })

  test('returns empty string for empty or null-ish input', () => {
    assert.equal(actionIcon('/ext', {}), '')
    assert.equal(actionIcon('/ext', null), '')
    assert.equal(actionIcon('/ext', undefined), '')
    assert.equal(actionIcon('/ext', 42), '')
  })
})