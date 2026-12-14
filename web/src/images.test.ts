import { describe, expect, it } from 'vitest'
import { PNG } from 'pngjs'
import { dimensions, MAX_DECODED_PIXELS } from './images'

describe('image admission before browser decoding', () => {
  it('reads PNG dimensions without decoding pixels', () => {
    const png = new PNG({ width: 320, height: 123 })
    expect(dimensions(PNG.sync.write(png))).toEqual({ width: 320, height: 123 })
  })
  it('recognizes oversized PNG dimensions before allocating an image', () => {
    const header = new Uint8Array(24); header.set([137, 80, 78, 71], 0); header.set([73, 72, 68, 82], 12)
    const view = new DataView(header.buffer); view.setUint32(16, 20000); view.setUint32(20, 10000)
    const { width, height } = dimensions(header)
    expect(width * height).toBeGreaterThan(MAX_DECODED_PIXELS)
  })
  it('rejects empty or unsupported data', () => {
    expect(() => dimensions(new Uint8Array())).toThrow('valid JPEG')
    expect(() => dimensions(new TextEncoder().encode('<svg>untrusted</svg>'))).toThrow('valid JPEG')
  })
})
