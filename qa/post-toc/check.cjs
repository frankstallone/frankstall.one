// Run against the local dev server with Playwright on Node's module path.
const assert = require('node:assert/strict')
const { chromium } = require('playwright')
const sharp = require('sharp')

async function checkRail(browser, scale) {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: scale,
    reducedMotion: 'reduce',
  })
  try {
    const origin = process.env.TOC_PREVIEW_URL || 'http://127.0.0.1:4395'
    await page.goto(new URL('/blog/leverage-is-taste-at-scale/', origin).href)
    const tree = page.locator('.post__toc-tree')
    const link = tree.getByRole('link', { name: 'Sixty percent was enough' })
    await page.evaluate(() => document.fonts.ready)
    await link.click()
    await tree
      .locator('a[aria-current][href="#sixty-percent-was-enough"]')
      .waitFor()
    assert.equal(
      await tree.evaluate((el) => el.getAnimations({ subtree: true }).length),
      0,
    )

    const row = await link.boundingBox()
    const clip = {
      x: Math.floor(row.x) - 3,
      y: Math.floor(row.y) - 3,
      width: 24,
      height: Math.ceil(row.height) + 6,
    }
    const { data, info } = await sharp(await page.screenshot({ clip }))
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true })
    const pixel = (x, y) => {
      const start = (y * info.width + x) * info.channels
      return Array.from(data.subarray(start, start + 3))
    }
    // Blue minus red isolates the indigo ink from the neutral page and rail.
    const ink = ([red, , blue]) => Math.max(0, blue - red)
    const strongest = (samples) =>
      samples.reduce((a, b) => (ink(a) > ink(b) ? a : b))
    const across = Array.from({ length: 7 * scale }, (_, x) =>
      pixel(x, 4 * scale),
    )
    const spine = strongest(across)
    assert.ok(ink(spine) > 30, 'The active spine must be visible')
    const spineX = across.indexOf(spine)
    const column = (offset) =>
      Array.from({ length: info.height }, (_, y) =>
        pixel(spineX + offset * scale, y),
      )
    const arm = column(8)
    const dot = column(12)
    for (const part of [arm, dot]) {
      const color = strongest(part)
      assert.ok(
        color.every((channel, i) => Math.abs(channel - spine[i]) <= 20),
        'Spine, elbow and dot must carry the same ink',
      )
    }
    const coverage = (samples) =>
      samples.reduce((sum, p) => sum + ink(p), 0) / ink(spine) / scale
    assert.ok(
      Math.abs(coverage(arm) - coverage(across)) < 0.25,
      'Straight strokes must have equal weight',
    )
    assert.ok(
      Math.abs(coverage(dot) - 4) < 0.5,
      'The terminal dot must be four CSS pixels across',
    )
    const center = (samples) =>
      samples.reduce((sum, p, y) => sum + ink(p) * y, 0) /
      samples.reduce((sum, p) => sum + ink(p), 0)
    const offset = Math.abs(center(arm) - center(dot)) / scale
    assert.ok(offset < 0.25, 'The dot must be centered on the arm')
    console.log(
      `${scale}× passed; dot/arm center difference ${offset.toFixed(2)} CSS px`,
    )
  } finally {
    await page.close()
  }
}

;(async () => {
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    for (const scale of [1, 2]) await checkRail(browser, scale)
  } finally {
    await browser.close()
  }
})().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
