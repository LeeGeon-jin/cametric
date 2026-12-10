#!/usr/bin/env node
/**
 * Static / Vanilla PWA build — no bundler.
 * Hosts that invoke `npm run build` must not fall back to `vite build`.
 */
import { access, constants } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const required = [
  'index.html',
  'manifest.json',
  'sw.js',
  'js/app.js',
  'js/engine.js',
  'css/styles.css',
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

console.log('static-build: OK (Vanilla PWA, no compile step)')
