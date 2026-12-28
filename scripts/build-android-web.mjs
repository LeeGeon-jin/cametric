#!/usr/bin/env node
/**
 * Copy the frontend runtime files into dist/android-web (Capacitor `webDir`).
 *
 * Allow-list only, so api/, tests/, ml/, docs/ and future non-app files can never reach the APK.
 * sw.js, vendor/workbox (no service worker in the app) and the disabled ONNX runtime /
 * CA imperial pack are left out on purpose.
 */
import { cp, mkdir, readdir, readFile, rm, stat } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const ANDROID_WEB_FILES = [
  'index.html',
  'manifest.json',
  'favicon.ico',
  'apple-touch-icon.png',
  'css/styles.css',
  'css/tailwind.css',
  'js',
  'i18n',
  'assets/icons',
]

async function assertReferencesExist(outDir) {
  const missing = []
  const check = async (from, ref) => {
    const target = path.join(outDir, path.dirname(from), ref.split(/[?#]/)[0])
    await stat(target).catch(() => missing.push(`${from} -> ${ref}`))
  }
  const html = await readFile(path.join(outDir, 'index.html'), 'utf8')
  for (const [, ref] of html.matchAll(/(?:src|href)="(\.\/[^"]+)"/g)) await check('index.html', ref)
  for (const name of await readdir(path.join(outDir, 'js'))) {
    const code = await readFile(path.join(outDir, 'js', name), 'utf8')
    for (const [, ref] of code.matchAll(/(?:from\s+|import\s*\(?\s*)['"](\.{1,2}\/[^'"]+)['"]/g)) {
      await check(`js/${name}`, ref)
    }
  }
  if (missing.length) throw new Error(`files referenced but not packaged:\n  ${missing.join('\n  ')}`)
}

export async function buildAndroidWeb(outDir = path.join(root, 'dist', 'android-web')) {
  await rm(outDir, { recursive: true, force: true })
  for (const rel of ANDROID_WEB_FILES) {
    const dest = path.join(outDir, rel)
    await mkdir(path.dirname(dest), { recursive: true })
    await cp(path.join(root, rel), dest, { recursive: true })
  }
  await assertReferencesExist(outDir)
  return outDir
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const outDir = await buildAndroidWeb()
  console.log(`build-android-web: OK → ${path.relative(root, outDir)}`)
}
