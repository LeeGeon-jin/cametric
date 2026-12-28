#!/usr/bin/env node
/**
 * Generate the Android launcher + splash icons from assets/icons/icon-512x512.png.
 * Rerun with `npm run android:icons` after the source icon changes; the PNGs are committed.
 *
 * The source is white glyphs on a blue gradient with (almost) no red, so its red channel is the
 * glyph mask. Splitting it into layers lets Android crop the background to any launcher shape
 * without cutting into the glyphs.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const res = path.join(root, 'android/app/src/main/res')
const source = await readFile(path.join(root, 'assets/icons/icon-512x512.png'))
const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 }

const browser = await chromium.launch({ args: ['--no-sandbox'] })
const page = await browser.newPage()
await page.evaluate(async (src) => {
  const img = new Image()
  img.src = src
  await img.decode()
  const S = img.width
  const layer = (w, h = w) => {
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    const ctx = c.getContext('2d')
    ctx.imageSmoothingQuality = 'high'
    return [c, ctx]
  }

  const [glyphs, gctx] = layer(S)
  gctx.drawImage(img, 0, 0)
  const px = gctx.getImageData(0, 0, S, S)
  const corner = (x, y) => [...px.data.slice((y * S + x) * 4, (y * S + x) * 4 + 3)]
  const corners = [corner(2, 2), corner(S - 3, 2), corner(2, S - 3), corner(S - 3, S - 3)]
  for (let i = 0; i < px.data.length; i += 4) {
    const alpha = Math.max(0, Math.min(1, (px.data[i] - 24) / (240 - 24)))
    px.data.set([255, 255, 255, Math.round(alpha * 255)], i)
  }
  gctx.putImageData(px, 0, 0)

  // Glyph-free gradient: bilinear blend of the four source corners.
  const [gradient, bctx] = layer(S)
  const bg = bctx.createImageData(S, S)
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = x / (S - 1)
      const v = y / (S - 1)
      const w = [(1 - u) * (1 - v), u * (1 - v), (1 - u) * v, u * v]
      const rgb = [0, 1, 2].map((c) => corners.reduce((sum, k, i) => sum + k[c] * w[i], 0))
      bg.data.set([...rgb.map(Math.round), 255], (y * S + x) * 4)
    }
  }
  bctx.putImageData(bg, 0, 0)

  window.render = (kind, size) => {
    const [c, ctx] = layer(size)
    if (kind === 'background') {
      ctx.drawImage(gradient, 0, 0, size, size)
    } else if (kind === 'foreground') {
      // Launchers show the middle 72 of 108 units (splash: 192 of 288): the art fills exactly that.
      const art = (size * 2) / 3
      ctx.drawImage(glyphs, (size - art) / 2, (size - art) / 2, art, art)
    } else {
      ctx.beginPath()
      if (kind === 'round') ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2)
      else ctx.roundRect(0, 0, size, size, size * 0.18)
      ctx.clip()
      ctx.drawImage(img, 0, 0, size, size)
    }
    return c.toDataURL('image/png').split(',')[1]
  }
}, `data:image/png;base64,${source.toString('base64')}`)

const emit = async (rel, kind, size) => {
  const file = path.join(res, rel)
  await mkdir(path.dirname(file), { recursive: true })
  const png = await page.evaluate(([k, s]) => window.render(k, s), [kind, size])
  await writeFile(file, Buffer.from(png, 'base64'))
}
for (const [density, scale] of Object.entries(DENSITIES)) {
  await emit(`mipmap-${density}/ic_launcher.png`, 'square', 48 * scale)
  await emit(`mipmap-${density}/ic_launcher_round.png`, 'round', 48 * scale)
  await emit(`mipmap-${density}/ic_launcher_foreground.png`, 'foreground', 108 * scale)
  await emit(`mipmap-${density}/ic_launcher_background.png`, 'background', 108 * scale)
}
await emit('drawable-xxhdpi/splash_icon.png', 'foreground', 288 * DENSITIES.xxhdpi)
await browser.close()
console.log('android-icons: OK')
