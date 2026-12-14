import { test, expect } from '@playwright/test'
import { PNG } from 'pngjs'
import { readFileSync } from 'node:fs'

function uploadFixture() {
  const png = new PNG({ width: 320, height: 140 })
  for (let y = 0; y < 140; y++) for (let x = 0; x < 320; x++) {
    const i = (y * 320 + x) * 4
    png.data.set([Math.round(x / 319 * 255), Math.round(y / 139 * 255), 120, x < 40 ? 0 : 255], i)
  }
  return PNG.sync.write(png)
}

test('first run, pause, replay scrub, comparison divider and exact selected PNG', async ({ page }, testInfo) => {
  const errors: string[] = [], external: string[] = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('request', r => { if (!r.url().startsWith('http://127.0.0.1:3000') && !/^(data:|blob:)/.test(r.url())) external.push(r.url()) })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Let it grow.' })).toBeVisible()
  await expect(page.getByText('THE PAINTING IS READY')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Pause playback', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Pause playback', exact: true }).click()
  const slider = page.getByRole('slider', { name: 'Evolution timeline' })
  await slider.focus(); await slider.press('Home')
  const blank = await page.locator('.result-canvas').evaluate((c: HTMLCanvasElement) => c.toDataURL())
  await slider.press('End')
  const final = await page.locator('.result-canvas').evaluate((c: HTMLCanvasElement) => c.toDataURL())
  expect(final).not.toBe(blank)
  const selected = await slider.inputValue()
  await page.waitForTimeout(300)
  expect(await slider.inputValue()).toBe(selected)
  await slider.press('Home'); await slider.press('ArrowRight')
  expect(Number(await slider.inputValue())).toBe(1)
  await slider.press('End')
  await page.getByRole('button', { name: 'Compare with original' }).click()
  const divider = page.getByRole('slider', { name: 'Original and result divider' })
  await expect(divider).toHaveAttribute('aria-valuenow', '50')
  await divider.focus(); await divider.press('ArrowLeft')
  await expect(divider).toHaveAttribute('aria-valuenow', '48')
  const box = await page.getByTestId('painting').boundingBox()
  expect(box).toBeTruthy()
  await page.mouse.move(box!.x + box!.width * .48, box!.y + box!.height / 2)
  await page.mouse.down(); await page.mouse.move(box!.x + box!.width * .3, box!.y + box!.height / 2); await page.mouse.up()
  expect(Number(await divider.getAttribute('aria-valuenow'))).toBeGreaterThanOrEqual(28)
  expect(Number(await divider.getAttribute('aria-valuenow'))).toBeLessThanOrEqual(32)
  const downloadEvent = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Save this moment' }).click()
  const download = await downloadEvent
  expect(download.suggestedFilename()).toContain('frame-6000.png')
  const saved = PNG.sync.read(readFileSync((await download.path())!))
  const expected = PNG.sync.read(Buffer.from(final.split(',')[1], 'base64'))
  expect(saved.width).toBe(512); expect(saved.height).toBe(448)
  expect(saved.data.equals(expected.data)).toBe(true)
  // Capture an unobscured finished artwork; the divider was tested separately.
  await page.getByRole('button', { name: 'Compare with original' }).click()
  await page.waitForFunction(() => !document.querySelector('.toast'))
  await page.screenshot({ path: `screenshots/${testInfo.project.name}.png`, fullPage: true, scale: 'css' })
  if (testInfo.project.name === 'mobile') {
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.screenshot({ path: 'screenshots/mobile-studio.png', scale: 'css' })
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  if (testInfo.project.name === 'mobile') {
    const canvas = await page.getByTestId('painting').boundingBox(), controls = await page.getByRole('complementary').boundingBox()
    expect(canvas!.y + canvas!.height).toBeLessThan(controls!.y)
  }
  expect(errors).toEqual([]); expect(external).toEqual([])
})

test('upload validates files, preserves aspect and transparency, and accepts JPEG/WebP/drop', async ({ page }) => {
  await page.goto('/')
  const picker = page.getByLabel('Upload a photo')
  await picker.setInputFiles({ name: 'landscape.png', mimeType: 'image/png', buffer: uploadFixture() })
  await expect(page.locator('.source-card strong')).toHaveText('landscape')
  await expect(page.getByText('THE PAINTING IS READY')).toBeVisible()
  await expect(page.locator('.original-canvas')).toHaveAttribute('width', '320')
  await expect(page.locator('.original-canvas')).toHaveAttribute('height', '140')
  const alphaPixel = await page.locator('.original-canvas').evaluate((c: HTMLCanvasElement) => [...c.getContext('2d')!.getImageData(0, 0, 1, 1).data])
  expect(alphaPixel).toEqual([243, 239, 232, 255])
  const size = await page.getByTestId('painting').boundingBox()
  expect(size!.width / size!.height).toBeCloseTo(320 / 140, 1)
  await picker.setInputFiles({ name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('not an image') })
  await expect(page.getByRole('alert')).toContainText('valid JPEG')
  await expect(page.locator('.source-card strong')).toHaveText('landscape')
  const oversized = uploadFixture(); oversized.writeUInt32BE(20000, 16)
  await picker.setInputFiles({ name: 'huge.png', mimeType: 'image/png', buffer: oversized })
  await expect(page.getByRole('alert')).toContainText('16 megapixels')
  for (const [mime, ext] of [['image/jpeg', 'jpg'], ['image/webp', 'webp']]) {
    const encoded = await page.locator('.original-canvas').evaluate((c: HTMLCanvasElement, type) => c.toDataURL(type).split(',')[1], mime)
    await picker.setInputFiles({ name: `another.${ext}`, mimeType: mime, buffer: Buffer.from(encoded, 'base64') })
    await expect(page.locator('.source-card strong')).toHaveText('another')
  }
  await page.getByRole('button', { name: 'Race 2020' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.evaluate((base64) => {
    const binary = atob(base64), data = Uint8Array.from(binary, c => c.charCodeAt(0))
    const transfer = new DataTransfer(); transfer.items.add(new File([data], 'dropped.png', { type: 'image/png' }))
    document.querySelector('.app-shell')!.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: transfer }))
  }, uploadFixture().toString('base64'))
  await expect(page.locator('.source-card strong')).toHaveText('dropped')
  await expect(page.getByRole('dialog')).not.toBeVisible()
})

test('reset ignores stale work, modes finish, reduced motion stays still, and race stops fairly', async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await expect(page.getByText('THE PAINTING IS READY')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Replay evolution', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Soft Bloom' }).click()
  await page.getByRole('button', { name: 'Classic 2020', exact: false }).click()
  await page.getByRole('button', { name: 'Restart evolution' }).click()
  await expect(page.getByText('THE PAINTING IS READY')).toBeVisible()
  await expect(page.locator('.workspace-top')).toContainText('Classic 2020')
  await expect(page.locator('.original-canvas')).toHaveAttribute('width', '160')
  await page.getByRole('button', { name: 'Guided Mosaic', exact: false }).click()
  await expect(page.getByText('THE PAINTING IS READY')).toBeVisible()
  await expect(page.locator('.original-canvas')).toHaveAttribute('width', '512')
  await page.getByRole('button', { name: 'Race 2020', exact: false }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(page.getByText(/Guided finished with/)).toBeVisible({ timeout: 45000 })
  const times = await page.locator('.racer > small').allTextContents()
  for (const text of times) {
    const time = Number(text.match(/· ([\d.]+) s compute/)?.[1])
    expect(time).toBeGreaterThanOrEqual(2); expect(time).toBeLessThan(2.2)
  }
  await page.screenshot({ path: `screenshots/race-${testInfo.project.name}.png`, scale: 'css' })
  await page.getByRole('button', { name: 'Race again', exact: true }).click()
  await page.getByRole('button', { name: 'Stop race', exact: true }).click()
  await expect(page.getByText(/Stopped early/)).toBeVisible()
  const stopped = await page.locator('.racer > small').allTextContents()
  await page.waitForTimeout(300)
  expect(await page.locator('.racer > small').allTextContents()).toEqual(stopped)
  await page.getByRole('button', { name: 'Back to my studio' }).click()
  await expect(page.getByRole('dialog')).not.toBeVisible()
})

test('a worker cancels and then resets without leaking old updates', async ({ page }) => {
  await page.goto('/')
  const outcome = await page.evaluate(async () => {
    const { default: WorkerConstructor } = await import('/src/engine/worker.ts?worker')
    const worker = new WorkerConstructor()
    const messages: { id: number; step: number; done: boolean }[] = []
    const data = new Uint8ClampedArray(128 * 81 * 4).fill(100)
    for (let i = 3; i < data.length; i += 4) data[i] = 255
    const options = { seed: 2020, budget: 100000000, brush: 1, softness: 0.7, studio: true }
    return await new Promise<{ cancelled: boolean; reset: boolean }>((resolve, reject) => {
      const timeout = setTimeout(() => { worker.terminate(); reject(new Error('Worker test timed out')) }, 10000)
      let cancelled = false
      worker.onmessage = ({ data: message }) => {
        if (message.type !== 'update') return
        messages.push(message)
        if (message.id === 91 && message.step > 0 && !cancelled) {
          cancelled = true; worker.postMessage({ type: 'cancel', id: 91 })
          setTimeout(() => {
            const count = messages.length
            setTimeout(() => {
              const stopped = messages.length === count
              worker.postMessage({ type: 'start', id: 92, mode: 'guided', target: { width: 128, height: 81, data }, options: { ...options, budget: 10 } })
              worker.onmessage = ({ data: next }) => {
                if (next.type === 'update' && next.id === 92 && next.done) {
                  clearTimeout(timeout); worker.terminate(); resolve({ cancelled: stopped, reset: next.step === 10 })
                }
              }
            }, 100)
          }, 50)
        }
      }
      worker.postMessage({ type: 'start', id: 91, mode: 'guided', target: { width: 128, height: 81, data }, options })
    })
  })
  expect(outcome).toEqual({ cancelled: true, reset: true })
})

test('Soft Bloom, detail, brush, softness and seed control the saved replay recipe', async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await page.getByRole('button', { name: 'Soft Bloom' }).click()
  await expect(page.getByText('THE PAINTING IS READY')).toBeVisible()
  await page.getByLabel('Detail budget').selectOption('2000')
  await page.getByText('Fine-tune the experiment').click()
  await page.getByLabel('Random seed', { exact: true }).fill('31415')
  await page.getByLabel('Random seed', { exact: true }).press('Tab')
  const brush = page.getByLabel('Brush size'), softness = page.getByLabel('Softness')
  await brush.focus(); await brush.press('End')
  await softness.focus(); await softness.press('Home')
  await expect(page.getByText('THE PAINTING IS READY')).toBeVisible()
  await expect(page.getByRole('slider', { name: 'Evolution timeline' })).toHaveValue('2000')
  const downloadEvent = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download selected stroke recipe' }).click()
  const recipe = JSON.parse(readFileSync((await (await downloadEvent).path())!, 'utf8'))
  expect(recipe.mode).toBe('bloom'); expect(recipe.seed).toBe(31415); expect(recipe.selectedStep).toBe(2000)
  expect(recipe.strokes.length).toBeGreaterThan(0)
  expect(recipe.strokes.every((s: { shape: string; softness: number }) => s.shape === 'circle' && s.softness === 0.1)).toBe(true)
  const before = await page.locator('.result-canvas').evaluate((c: HTMLCanvasElement) => c.toDataURL())
  await page.getByRole('button', { name: 'Restart evolution' }).click()
  await expect(page.getByText('THE PAINTING IS READY')).toBeVisible()
  const after = await page.locator('.result-canvas').evaluate((c: HTMLCanvasElement) => c.toDataURL())
  expect(after).toBe(before)
  if (testInfo.project.name === 'desktop') await page.screenshot({ path: 'screenshots/soft-bloom.png', fullPage: true, scale: 'css' })
})
