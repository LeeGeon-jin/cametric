#!/usr/bin/env node
/**
 * Static / Vanilla PWA build — bump SW cache revision and emit clean `dist/`.
 *
 * Uses committed css/tailwind.css by default so publish hosts stay under the
 * 10-minute build limit (local Tailwind rebuild can take minutes). Regenerate
 * CSS with `npm run build:css` or FORCE_TAILWIND_REBUILD=1.
 *
 * `dist/` is the only deploy output (vercel.json outputDirectory). That keeps
 * node_modules / tests / ml out of the published artifact even if a host runs
 * a full npm install before build.
 */
import { access, constants, cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dist = path.join(root, 'dist')
const required = [
  'index.html',
  'manifest.json',
  'sw.js',
  'js/app.js',
  'js/engine.js',
  'css/styles.css',
  'css/tailwind-input.css',
]

for (const rel of required) {
  const full = path.join(root, rel)
  try {
    await access(full, constants.R_OK)
  } catch {
    console.error(`static-build: missing required file: ${rel}`)
    process.exit(1)
  }
}

const twCli = path.join(root, 'node_modules', 'tailwindcss', 'lib', 'cli.js')
const twOut = path.join(root, 'css', 'tailwind.css')
const forceTw = process.env.FORCE_TAILWIND_REBUILD === '1'
let twCliOk = false
try {
  await access(twCli, constants.R_OK)
  twCliOk = true
} catch {
  /* omit=dev / no tailwindcss installed */
}

if (forceTw && twCliOk) {
  const tw = spawnSync(
    process.execPath,
    [twCli, '-i', './css/tailwind-input.css', '-o', './css/tailwind.css', '--minify'],
    { cwd: root, encoding: 'utf8', shell: false },
  )
  if (tw.status !== 0) {
    console.error(tw.stderr || tw.stdout || 'tailwind build failed')
    process.exit(tw.status || 1)
  }
  console.log('static-build: rebuilt css/tailwind.css (FORCE_TAILWIND_REBUILD=1)')
} else {
  try {
    await access(twOut, constants.R_OK)
  } catch {
    if (twCliOk) {
      const tw = spawnSync(
        process.execPath,
        [twCli, '-i', './css/tailwind-input.css', '-o', './css/tailwind.css', '--minify'],
        { cwd: root, encoding: 'utf8', shell: false },
      )
      if (tw.status !== 0) {
        console.error(tw.stderr || tw.stdout || 'tailwind build failed')
        process.exit(tw.status || 1)
      }
      console.log('static-build: generated missing css/tailwind.css')
    } else {
      console.error(
        'static-build: css/tailwind.css missing and tailwindcss CLI absent — run `npm install` then `npm run build:css`',
      )
      process.exit(1)
    }
  }
  if (!forceTw) {
    console.log(
      'static-build: using committed css/tailwind.css (set FORCE_TAILWIND_REBUILD=1 to regenerate)',
    )
  }
}

const pkg = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'))
const hashFiles = [
  'index.html',
  'js/app.js',
  'js/app-engine-options.js',
  'js/fx-status.js',
  'js/engine.js',
  'js/currencies.js',
  'js/currency-guards.js',
  'js/region-unit-matrix.js',
  'js/region-locate.js',
  'js/region-polygons.js',
  'js/region-polygons-data.js',
  'js/region-territories.js',
  'js/sign-layout.js',
  'js/ca-imperial.js',
  'js/ca-imperial-labels.js',
  'js/camera.js',
  'js/storage.js',
  'js/ocr-worker.js',
  'js/ocr-normalize.js',
  'css/styles.css',
  'css/tailwind.css',
  'manifest.json',
]
const h = createHash('sha256')
for (const rel of hashFiles) {
  h.update(await readFile(path.join(root, rel)))
}
const short = h.digest('hex').slice(0, 8)
const rev = `v${pkg.version}-${short}`

let sw = await readFile(path.join(root, 'sw.js'), 'utf8')
if (!/const REV = '[^']+'/.test(sw)) {
  console.error('static-build: could not find REV in sw.js')
  process.exit(1)
}
sw = sw.replace(/const REV = '[^']+'/, `const REV = '${rev}'`)
await writeFile(path.join(root, 'sw.js'), sw)
console.log(`static-build: SW REV → ${rev}`)

/** Runtime-only paths copied into dist/ (never node_modules, tests, ml, docs). */
const distEntries = [
  'index.html',
  'manifest.json',
  'sw.js',
  'css/styles.css',
  'css/tailwind.css',
  'js',
  'i18n',
  'assets/icons',
  'assets/models',
  'assets/ca-imperial',
  'vendor/tesseract',
  'vendor/workbox',
]

await rm(dist, { recursive: true, force: true })
await mkdir(dist, { recursive: true })
for (const rel of distEntries) {
  const from = path.join(root, rel)
  const to = path.join(dist, rel)
  try {
    await access(from, constants.R_OK)
  } catch {
    console.error(`static-build: missing dist entry: ${rel}`)
    process.exit(1)
  }
  await mkdir(path.dirname(to), { recursive: true })
  await cp(from, to, { recursive: true })
}

console.log('static-build: wrote dist/ (clean static output)')
console.log('static-build: OK (Vanilla PWA)')
