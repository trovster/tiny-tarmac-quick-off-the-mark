// Regenerates the artwork from src/ui/logo.ts and the running game: node scripts/artwork.mjs (npm run artwork).
// Needs Chrome or Playwright's headless Chromium. It starts its own dev server. See docs/artwork.md.
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createServer } from 'vite'
import { ICON, LOGO } from '../src/ui/logo.ts'

const ROOT = resolve(import.meta.dirname, '..')
const OUT = join(ROOT, 'public/assets')
const BG = '#12382c'
const cache = join(homedir(), 'Library/Caches/ms-playwright')
const BIN = [process.env.CHROME_BIN, ...(existsSync(cache) ? readdirSync(cache).filter(d => d.startsWith('chromium_headless_shell-')).map(d => join(cache, d, 'chrome-headless-shell-mac-arm64/chrome-headless-shell')) : []), '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => p && existsSync(p))
if (!BIN) throw new Error('No Chrome found: set CHROME_BIN')
for (const d of [join(OUT, 'ui'), join(OUT, 'img'), join(ROOT, 'brand')]) mkdirSync(d, { recursive: true })
const profile = mkdtempSync(join(tmpdir(), 'artwork-'))
const chrome = spawn(BIN, ['--headless', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--hide-scrollbars', '--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', 'about:blank'], { stdio: 'ignore' })
const done = (code = 0) => { chrome.kill('SIGKILL'); rmSync(profile, { recursive: true, force: true, maxRetries: 4 }); process.exit(code) }
for (let t = 0; !existsSync(join(profile, 'DevToolsActivePort')) || !readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').includes('\n'); t++) {
  if (t > 100) throw new Error('Chrome did not start')
  await new Promise(r => setTimeout(r, 100))
}
const port = readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0]
const target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(t => t.type === 'page')
const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej })
let id = 0
const pending = new Map()
ws.onmessage = ({ data }) => {
  const msg = JSON.parse(data)
  if (msg.id && pending.has(msg.id)) { const { res, rej } = pending.get(msg.id); pending.delete(msg.id); msg.error ? rej(new Error(msg.error.message)) : res(msg.result) }
}
const send = (method, params = {}) => new Promise((res, rej) => { const n = ++id; pending.set(n, { res, rej }); ws.send(JSON.stringify({ id: n, method, params })) })
const sleep = ms => new Promise(r => setTimeout(r, ms))
const run = async (expression) => {
  const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
  if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text)
  return result.value
}
const shot = async (file, format = 'png', quality) => writeFileSync(resolve(OUT, file), Buffer.from((await send('Page.captureScreenshot', { format, quality, fromSurface: true })).data, 'base64'))
const page = async (html, width, height, transparent = false) => {
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
  await send('Emulation.setDefaultBackgroundColorOverride', transparent ? { color: { r: 0, g: 0, b: 0, a: 0 } } : {})
  const file = join(profile, 'page.html') // a scene is too big for a data: address
  writeFileSync(file, '<!doctype html><meta charset="utf-8">' + html)
  await send('Page.navigate', { url: 'file://' + file })
  await sleep(500)
  await run('document.fonts.ready.then(() => 1)'); await sleep(200)
}
await send('Runtime.enable'); await send('Page.enable')
const face = `@font-face{font-family:Barlow;font-weight:900;font-style:italic;src:url(data:font/woff2;base64,${readFileSync(join(ROOT, 'node_modules/@fontsource/barlow/files/barlow-latin-900-italic.woff2')).toString('base64')})}`

// 1. Icons: a car with two wheels on the kerb, and the flag, on the brand background, square and full-bleed (iOS and Android apply their own corner masks).
for (const [file, size, fill] of [['favicon-32', 32, 1], ['apple-touch-icon', 180, 0.86], ['icon-192', 192, 0.86], ['icon-512', 512, 0.86]]) {
  await page(`<body style="margin:0;background:${BG};display:grid;place-items:center;height:100vh"><svg style="width:${fill * 100}%" viewBox="-22 6 304 228">${ICON}</svg>`, size, size)
  await shot(`ui/${file}.png`)
}
// 2. Logo: the title lockup, on its own and transparent.
await page(`<style>${face}body{margin:0}svg{display:block;width:100vw}</style>${LOGO}`, 1500, 906, true)
await shot('ui/logo.webp', 'webp', 90)
// 3. The game itself, posed: six cars through the last corner of Market Day, with the front one on the kerb. On its own, then as the social card with the logo over it.
const server = await createServer({ root: ROOT, logLevel: 'warn', server: { port: 0, hmr: false } })
await server.listen()
const TRACK = 1, BEND = 0
const CARS = [[0, 0, 0, 0.22], [1, 7, 4.6, 0.1], [2, -7.5, 2.6, 0.2], [3, -2, 5.2, 0.12], [4, -9, 6.6, 0.06], [5, -15, 3.4, 0.02]]
const capture = async (file, format, width, height, logo, view) => {
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
  await send('Page.navigate', { url: `http://localhost:${server.httpServer.address().port}/` })
  for (let t = 0; !(await run('!!window.game && !document.getElementById("splash")')); t++) { if (t > 80) throw new Error('The game did not load'); await sleep(250) }
  await run(`(async () => {
    game.hold(); game.ui.choice.track = ${TRACK}; game.ui.choice.car = 3; game.start(); game.hold(); game.ui.root.style.display = 'none'
    const { race, view } = game, { track } = race, bend = track.bends[${BEND}], mid = (bend.from + bend.to) / 2
    // Each car: metres past the middle of the corner, metres in from the inside edge, and how far its tail is out.
    for (const [i, along, inwards, tail] of ${JSON.stringify(CARS)}) {
      const { car } = race.racers[i]
      car.reset(mid + along, bend.side * (track.half - inwards)); car.yaw -= bend.side * tail; car.v = 28; car.steer = bend.side * 0.6; car.throttle = 1; car.settle()
      if (!i) { car.kerb = bend.side; car.slide = 0.5; car.charge = 1 }
      for (let k = 0; k < 40; k++) game.smoke(car, 1 / 60)
    }
    for (let k = 0; k < 8; k++) game.puffs.update(1 / 60)
    race.racers.forEach((r, i) => game.cars[i].update(r.car, 1 / 60, 1))
    game.city.update(1.3); game.ratio = 2
    const { aside, lower, yaw, away } = ${JSON.stringify(view)}, { car } = race.player
    view.update = function () {
      const back = Math.sin(0.72) * away, wide = away * 0.728 * this.camera.aspect * aside
      this.focus.set(car.x + Math.cos(yaw) * wide + Math.sin(yaw) * lower, 0, car.z - Math.sin(yaw) * wide + Math.cos(yaw) * lower)
      this.reach = away * 1.1
      this.camera.position.set(this.focus.x - Math.sin(yaw) * back, Math.cos(0.72) * away, this.focus.z - Math.cos(yaw) * back); this.camera.lookAt(this.focus)
    }
    game.resize()
    ${logo ? `const el = document.createElement('div'); el.innerHTML = ${JSON.stringify(LOGO)}; el.style.cssText = 'position:absolute;left:3.5%;top:50%;translate:0 -50%;width:50%;filter:drop-shadow(0 8px 0 #0004)'; document.getElementById('app').append(el)` : ''}
  })()`)
  await sleep(300); await shot(file, format, 88)
}
await capture(join(ROOT, 'brand/artwork.webp'), 'webp', 2400, 1200, false, { aside: 0.25, lower: 1.5, yaw: 2.75, away: 33 })
await capture('img/og-image.jpg', 'jpeg', 1200, 630, true, { aside: 0.23, lower: 1, yaw: 2.75, away: 29 })
await server.close(); ws.close()
done()
