import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { resolve, extname, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

// Test-only static server: verify the production artifact under a non-root path.
const root = fileURLToPath(new URL('../dist/', import.meta.url))
const mime: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' }
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url!, 'http://localhost')
    if (!url.pathname.startsWith('/evopaint/')) { res.writeHead(404).end(); return }
    const name = decodeURIComponent(url.pathname.slice('/evopaint/'.length)) || 'index.html'
    const path = resolve(root, name)
    if (!path.startsWith(resolve(root) + sep)) { res.writeHead(403).end(); return }
    const contents = await readFile(path)
    res.writeHead(200, { 'Content-Type': mime[extname(path)] ?? 'application/octet-stream' }); res.end(contents)
  } catch { res.writeHead(404).end() }
})
await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
const port = (server.address() as { port: number }).port
const executablePath = process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)
const browser = await chromium.launch({ executablePath, args: ['--no-sandbox'] })
try {
  const page = await browser.newPage({ reducedMotion: 'reduce', viewport: { width: 390, height: 844 } })
  const errors: string[] = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('requestfailed', r => errors.push(r.url() + ': ' + r.failure()?.errorText))
  await page.goto(`http://127.0.0.1:${port}/evopaint/`)
  await page.getByText('THE PAINTING IS READY').waitFor()
  await page.getByRole('button', { name: 'Soft Bloom' }).click()
  await page.getByText('THE PAINTING IS READY').waitFor()
  await page.getByRole('button', { name: 'Race 2020' }).click()
  await page.getByText(/Guided finished with/).waitFor({ timeout: 30000 })
  if (errors.length) throw new Error(errors.join('\n'))
  console.log('Production /evopaint/ route passed: relative assets, studio worker, Soft Bloom, and race worker. No browser errors.')
} finally {
  await browser.close()
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()))
}
