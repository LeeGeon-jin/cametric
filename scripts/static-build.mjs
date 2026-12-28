#!/usr/bin/env node
/**
 * Static / Vanilla PWA build — rebuild Tailwind + bump SW cache revision.
 */
import { access, constants, readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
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
let twCliOk = false
try {
  await access(twCli, constants.R_OK)
  twCliOk = true
} catch {
  /* omit=dev / no tailwindcss installed */
}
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
  console.log('static-build: rebuilt css/tailwind.css')
} else {
  try {
    await access(twOut, constants.R_OK)
  } catch {
    console.error(
      'static-build: tailwindcss CLI missing and css/tailwind.css not present — run full `npm install` then rebuild',
    )
    process.exit(1)
  }
  console.log(
    'static-build: tailwindcss CLI absent (omit=dev) — using committed css/tailwind.css',
  )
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
  'js/native-platform.js',
  'js/recognize-client.js',
  'js/recognize-items.js',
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
console.log('static-build: OK (Vanilla PWA)')
