// Run after npm run build with Playwright on Node's module path. Serve only
// the static output on loopback so this check never submits the contact form.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const http = require('node:http')
const path = require('node:path')
const { gzipSync } = require('node:zlib')
const { chromium } = require('playwright')

function serve(root, engineChunks) {
  const types = {
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.css': 'text/css',
    '.webp': 'image/webp',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.woff2': 'font/woff2',
  }
  return http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1/')
    const file = path.join(
      root,
      url.pathname === '/' ? 'index.html' : url.pathname,
    )
    if (
      !file.startsWith(root + path.sep) ||
      !fs.statSync(file, { throwIfNoEntry: false })?.isFile()
    ) {
      res.writeHead(404).end()
      return
    }
    const type = types[path.extname(file)] || 'application/octet-stream'
    const data = fs.readFileSync(file)
    // Vite can name a shared chunk after any module it contains.
    if (type === 'text/javascript' && data.includes('__THREE__')) {
      engineChunks.add(url.pathname)
    }
    const gzip = type.startsWith('text/') || type === 'image/svg+xml'
    const body = gzip ? gzipSync(data) : data
    res.setHeader('Content-Type', type)
    res.setHeader('Content-Length', body.length)
    res.setHeader('Cache-Control', 'public,max-age=600')
    if (gzip) res.setHeader('Content-Encoding', 'gzip')
    res.end(body)
  })
}

function record() {
  const stats = {
    frames: {},
    tasks: [],
    shifts: [],
    stage: 'opening',
  }
  let previous
  function frame(now) {
    if (previous) (stats.frames[stats.stage] ??= []).push(now - previous)
    previous = now
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
  for (const type of ['longtask', 'layout-shift']) {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        if (type === 'longtask')
          stats.tasks.push([
            stats.stage,
            Math.round(entry.startTime),
            entry.duration,
          ])
        else if (!entry.hadRecentInput) stats.shifts.push(entry.value)
      }
    }).observe({ type, buffered: true })
  }
  const scrollOver = (to, ms) =>
    new Promise((resolve) => {
      const from = scrollY
      const start = performance.now()
      function step(now) {
        const t = Math.max(0, Math.min(1, (now - start) / ms))
        scrollTo({ top: from + (to - from) * t, behavior: 'instant' })
        if (t === 1) resolve()
        else requestAnimationFrame(step)
      }
      requestAnimationFrame(step)
    })
  Object.assign(window, { stats, scrollOver })
}

// Install draw counters only after timing. A jump straight from the sky
// to the footer skips the newspaper's IntersectionObserver in both directions.
async function idleScenes() {
  let calls = {}
  const gl = WebGL2RenderingContext.prototype
  for (const method of [
    'drawElements',
    'drawArrays',
    'drawElementsInstanced',
    'drawArraysInstanced',
  ]) {
    const draw = gl[method]
    gl[method] = function (...args) {
      const scene = this.canvas.parentElement?.localName
      calls[scene] = (calls[scene] || 0) + 1
      return draw.apply(this, args)
    }
  }
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
  const sample = async (top) => {
    scrollTo({ top, behavior: 'instant' })
    await wait(1050)
    calls = {}
    await wait(350)
    return Object.keys(calls)
  }
  return {
    footer: await sample(document.body.scrollHeight),
    sky: await sample(0),
    reading: await sample(
      document.getElementById('main').getBoundingClientRect().top + scrollY,
    ),
  }
}

// Replay with real input, then interrupt it through the system preference.
// Do this after collecting cadence so the test itself cannot skew the result.
async function checkMotion(page, mobile) {
  await page.evaluate(() => {
    document.getElementById('hero').scrollIntoView({ behavior: 'instant' })
  })
  assert.ok((await page.evaluate(() => scrollY)) <= 1, 'hero anchor')
  const gateway = page.locator('.skyway-gateway')
  // Scroll timelines update visibility at paint. Before that point Enter
  // still goes to the document body because the button cannot take focus.
  await gateway.waitFor({ state: 'visible', timeout: 2000 })
  if (mobile) await gateway.tap()
  else await gateway.press('Enter')
  await page.waitForFunction(
    () =>
      document.querySelector('.skyway-headlights').getAnimations()[0]
        ?.playState === 'running',
    null,
    { timeout: 2000 },
  )
  // The paper should already be entering while the flight is still active.
  await page.evaluate(() => scrollOver(innerHeight * 0.2, 240))
  const overlap = await page.evaluate(() => {
    const sheet = document.querySelector('.news-sheet')
    const family = getComputedStyle(sheet.querySelector('h2')).fontFamily
    return {
      paperVisible: sheet.getBoundingClientRect().top < innerHeight,
      flight: document.querySelector('.skyway-headlights').getAnimations()[0]
        ?.playState,
      matchingHeadings: [...sheet.querySelectorAll('h3')].every(
        (heading) => getComputedStyle(heading).fontFamily === family,
      ),
    }
  })
  assert.deepEqual(overlap, {
    paperVisible: true,
    flight: 'running',
    matchingHeadings: true,
  })
  // Keep the original sky and beacon lane visible at the old crossfade
  // and after the pan settles, including when scrolling back up.
  for (const progress of [0.37, 0.6, 0.37]) {
    await page.evaluate((t) => scrollOver(innerHeight * t, 180), progress)
    const sky = await page.locator('.skyway-frame').evaluate((el) => {
      const style = getComputedStyle(el)
      return [style.visibility, style.opacity]
    })
    assert.deepEqual(sky, ['visible', '1'], 'continuous sky at ' + progress)
    if (progress === 0.6) {
      const top = await page
        .locator('.news-sheet')
        .evaluate((el) => el.getBoundingClientRect().top / innerHeight)
      assert.ok(top > 0.25 && top < 1 / 3, 'paper reaches the upper third')
    }
  }
  const main = page.locator('#main')
  await main.evaluate((el) => el.scrollIntoView({ behavior: 'instant' }))
  await page.waitForFunction(
    () => {
      const top = document.getElementById('main').getBoundingClientRect().top
      return top >= 0 && top < 40
    },
    null,
    { timeout: 2000 },
  )
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.waitForFunction(
    () =>
      !document.querySelector('[data-gateway-ready]') &&
      !document.getAnimations().some((a) => a instanceof CSSAnimation),
    null,
    { timeout: 2000 },
  )
}

async function measure(browser, url, viewport, engineChunks) {
  const mobile = viewport.width < 600
  const page = await browser.newPage({
    viewport,
    isMobile: mobile,
    hasTouch: mobile,
    deviceScaleFactor: mobile ? 2 : 1,
  })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const session = await page.context().newCDPSession(page)
  await session.send('Network.enable')
  await session.send('Network.setBlockedURLs', { urls: ['https://*'] })
  await page.addInitScript(record)
  await page.goto(url)
  await page.waitForSelector('skyway-beacon canvas[data-gateway-ready]', {
    timeout: 6000,
  })
  await page.waitForFunction(
    () => {
      const [clock] = document
        .querySelector('.skyway-headlights')
        .getAnimations()
      return (
        clock?.playState === 'running' &&
        clock.currentTime > clock.effect.getTiming().delay + 1650
      )
    },
    null,
    { timeout: 9000 },
  )
  await page.evaluate(async () => {
    stats.stage = 'descent'
    await scrollOver(innerHeight * 0.98, 1700)
  })
  await page.waitForSelector('three-d-paper[data-rendered]')
  await page.waitForTimeout(1100)
  await page.evaluate(async () => {
    const footer = document.querySelector('footer')
    await scrollOver(footer.offsetTop - innerHeight - 540, 900)
    stats.stage = 'footer'
    await scrollOver(document.body.scrollHeight - innerHeight, 1900)
  })
  await page.waitForSelector('lyon-estates-scene canvas', { timeout: 5000 })
  await page.waitForTimeout(1000)
  if (!mobile) await page.mouse.move(75, 75, { steps: 35 })
  await page.evaluate(async () => {
    stats.stage = 'return'
    // A single 1.25s sweep has fewer than 100 samples at 60 Hz. Measure
    // consecutive reversals at the same speed, including the very first
    // frame after the pointer moves, with no rest between legs.
    await scrollOver(0, 1250)
    await scrollOver(document.body.scrollHeight - innerHeight, 1250)
    await scrollOver(0, 1250)
  })
  await page.waitForTimeout(370)
  const result = await page.evaluate(
    (engineFiles) => {
      const sizes = { opening: 0, descent: 0, footer: 0 }
      let engines = 0
      for (const item of performance.getEntriesByType('resource')) {
        const file = new URL(item.name).pathname
        const hasEngine = engineFiles.includes(file)
        if (
          !hasEngine &&
          !/skyway|street|scene[.-]|paper|newsprint|lyon-estates/.test(file)
        )
          continue
        if (hasEngine) engines++
        const group = /lyon-estates|\/scene\./.test(file)
          ? 'footer'
          : /street|paper|newsprint/.test(file)
            ? 'descent'
            : 'opening'
        if (item.transferSize > 0) sizes[group] += item.encodedBodySize
      }
      return { ...stats, sizes, engines }
    },
    [...engineChunks],
  )
  const view = await page.evaluate(() => ({
    width: document.documentElement.scrollWidth,
    returned: document.querySelector('.skyway-headlights').getAnimations()[0]
      ?.playState,
  }))
  const drawing = await page.evaluate(idleScenes)
  await checkMotion(page, mobile)
  await page.close()
  const cadence = {}
  for (const [name, frames] of Object.entries(result.frames)) {
    frames.sort((a, b) => a - b)
    const p95 = frames[Math.ceil(frames.length * 0.95) - 1]
    const gaps = frames.filter((t) => t > 25).length
    cadence[name] = { count: frames.length, p95: Number(p95.toFixed(2)), gaps }
  }
  return {
    viewport,
    view,
    errors,
    cadence,
    bytes: result.sizes,
    engines: result.engines,
    tasks: result.tasks,
    shifts: result.shifts,
    drawing,
  }
}

// Reproduce a cold GPU stall without blocking the browser or skewing cadence.
async function checkFirstFlight(browser, url) {
  const page = await browser.newPage()
  await page.route('https://**/*', (route) => route.abort())
  await page.goto(url, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('skyway-beacon canvas[data-gateway-ready]')
  await page.waitForFunction(() => {
    const [clock] = document.querySelector('.skyway-headlights').getAnimations()
    return (
      clock.playState === 'running' &&
      clock.currentTime > clock.effect.getTiming().delay
    )
  })
  const passes = await page.evaluate(async () => {
    const [clock] = document.querySelector('.skyway-headlights').getAnimations()
    const delay = clock.effect.getTiming().delay
    const gl = document
      .querySelector('skyway-beacon canvas')
      .getContext('webgl2')
    const clear = gl.clear.bind(gl)
    let carFrames = 0
    gl.clear = (mask) => {
      // Only the car gets a separate depth pass over the sky.
      const ms = clock.currentTime - delay
      if (mask === gl.DEPTH_BUFFER_BIT && ms > 700 && ms < 1200) carFrames++
      clear(mask)
    }
    clock.currentTime += 1550
    const flash = document.querySelector('.skyway-flash')
    for (let i = 0; i < 180; i++) {
      await new Promise(requestAnimationFrame)
      if (Number(flash.style.opacity) > 0) return { carFrames, flashed: true }
      if (clock.currentTime - delay > 1800) break
    }
    return { carFrames, flashed: false }
  })
  await page.close()
  assert.ok(passes.carFrames >= 3, 'first flight draws the car before the fire')
  assert.ok(passes.flashed, 'first flight still reaches the flash')
}

async function main() {
  const engineChunks = new Set()
  const server = serve(path.resolve(process.argv[2] || 'dist'), engineChunks)
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const origin = 'http://127.0.0.1:' + server.address().port
  let browser
  try {
    browser = await chromium.launch({
      channel: 'chrome',
      args: ['--enable-gpu'],
    })
    const results = []
    for (const viewport of [
      { width: 1440, height: 900 },
      { width: 390, height: 844 },
    ]) {
      const result = await measure(browser, origin, viewport, engineChunks)
      results.push(result)
      console.log(JSON.stringify(result))
    }
    await checkFirstFlight(browser, origin)
    for (const r of results) {
      assert.equal(r.view.width, r.viewport.width)
      assert.equal(r.view.returned, 'finished')
      assert.deepEqual(r.errors, [])
      assert.equal(r.engines, 1)
      assert.ok(r.bytes.opening > 0 && r.bytes.opening <= 1280 * 1024)
      assert.ok(r.bytes.descent > 0 && r.bytes.descent <= 350 * 1024)
      assert.ok(r.bytes.footer > 0 && r.bytes.footer <= 130 * 1024)
      assert.deepEqual(r.tasks, [])
      assert.deepEqual(r.shifts, [])
      assert.deepEqual(r.drawing, {
        footer: ['lyon-estates-scene'],
        sky: ['skyway-beacon'],
        reading: [],
      })
      assert.deepEqual(Object.keys(r.cadence), [
        'opening',
        'descent',
        'footer',
        'return',
      ])
      for (const [name, { count, p95, gaps }] of Object.entries(r.cadence)) {
        assert.ok(p95 <= 18 && gaps / count < 0.01, name + ' cadence')
      }
    }
  } finally {
    await browser?.close()
    server.close()
  }
}
main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
