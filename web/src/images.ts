import type { Target } from './engine/types'

export const MAX_FILE_BYTES = 20 * 1024 * 1024
export const MAX_DECODED_PIXELS = 16_000_000

export function dimensions(bytes: Uint8Array): { width: number; height: number } {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const tag = (i: number, n: number) => String.fromCharCode(...bytes.slice(i, i + n))
  if (bytes.length >= 24 && tag(1, 3) === 'PNG' && bytes[0] === 137 && tag(12, 4) === 'IHDR') {
    return { width: v.getUint32(16), height: v.getUint32(20) }
  }
  if (bytes.length >= 30 && tag(0, 4) === 'RIFF' && tag(8, 4) === 'WEBP') {
    const type = tag(12, 4)
    if (type === 'VP8X') return { width: 1 + bytes[24] + (bytes[25] << 8) + (bytes[26] << 16), height: 1 + bytes[27] + (bytes[28] << 8) + (bytes[29] << 16) }
    if (type === 'VP8 ') return { width: v.getUint16(26, true) & 0x3fff, height: v.getUint16(28, true) & 0x3fff }
    if (type === 'VP8L' && bytes[20] === 0x2f) {
      const bits = v.getUint32(21, true)
      return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 }
    }
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2
    while (offset + 8 < bytes.length) {
      if (bytes[offset] !== 0xff) break
      while (bytes[offset] === 0xff) offset++
      const marker = bytes[offset++]
      if (marker === 0xd9 || marker === 0xda) break
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue
      const length = v.getUint16(offset)
      if (length < 2 || offset + length > bytes.length) break
      if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)) {
        return { width: v.getUint16(offset + 5), height: v.getUint16(offset + 3) }
      }
      offset += length
    }
  }
  throw new Error('Choose a valid JPEG, PNG or WebP image.')
}

export function resizeTarget(target: Target, maxSide: number): Target {
  const source = document.createElement('canvas')
  source.width = target.width; source.height = target.height
  source.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(target.data), target.width, target.height), 0, 0)
  const ratio = Math.min(1, maxSide / Math.max(target.width, target.height))
  const width = Math.max(1, Math.round(target.width * ratio)), height = Math.max(1, Math.round(target.height * ratio))
  const output = document.createElement('canvas'); output.width = width; output.height = height
  output.getContext('2d')!.drawImage(source, 0, 0, width, height)
  return { width, height, data: output.getContext('2d')!.getImageData(0, 0, width, height).data }
}

export async function readImage(file: File): Promise<Target> {
  if (file.size > MAX_FILE_BYTES) throw new Error('That file is too large. Choose an image under 20 MB.')
  const size = dimensions(new Uint8Array(await file.arrayBuffer()))
  if (size.width < 1 || size.height < 1 || size.width > 8192 || size.height > 8192 || size.width * size.height > MAX_DECODED_PIXELS) {
    throw new Error('Choose an image up to 16 megapixels and 8,192 pixels per side.')
  }
  let bitmap: ImageBitmap
  try { bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }) }
  catch { throw new Error('This image could not be decoded. Try a different JPEG, PNG or WebP.') }
  try {
    if (bitmap.width * bitmap.height > MAX_DECODED_PIXELS) throw new Error('The decoded image is too large.')
    const ratio = Math.min(1, 512 / Math.max(bitmap.width, bitmap.height))
    const width = Math.max(1, Math.round(bitmap.width * ratio)), height = Math.max(1, Math.round(bitmap.height * ratio))
    const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#f3efe8'; ctx.fillRect(0, 0, width, height)
    ctx.drawImage(bitmap, 0, 0, width, height)
    return { width, height, data: ctx.getImageData(0, 0, width, height).data }
  } finally { bitmap.close() }
}

export function canvasFrom(target: Target) {
  const canvas = document.createElement('canvas'); canvas.width = target.width; canvas.height = target.height
  canvas.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(target.data), target.width, target.height), 0, 0)
  return canvas
}

export async function exportPng(target: Target, filename: string) {
  const blob = await new Promise<Blob | null>(resolve => canvasFrom(target).toBlob(resolve, 'image/png'))
  if (!blob) throw new Error('The image could not be saved. Please try again.')
  const url = URL.createObjectURL(blob), anchor = document.createElement('a')
  anchor.href = url; anchor.download = filename; anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}
