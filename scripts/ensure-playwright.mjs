#!/usr/bin/env node
/**
 * Ensure the `playwright` package + Chromium are available for OCR harness tests.
 * Safe to run from `npm test` / `postinstall`. No-op when already ready.
 *
 * Does not call `npm install` (avoids postinstall recursion). The package must
 * be listed in package.json dependencies so `npm install` / `npm ci` place it.
 */
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(path.join(root, 'package.json'))

function log(msg) {
  console.log(`[ensure-playwright] ${msg}`)
}

function run(cmd, args, opts = {}) {
  return spawnSync(cmd, args, {
    cwd: root,
    encoding: 'utf8',
    stdio: opts.stdio || 'pipe',
    env: process.env,
    shell: opts.shell === true,
  })
}

function resolvePlaywrightCli() {
  try {
    const pkgJson = require.resolve('playwright/package.json')
    const cli = path.join(path.dirname(pkgJson), 'cli.js')
    if (fs.existsSync(cli)) return cli
  } catch {
    /* missing */
  }
  return null
}

async function loadPlaywright() {
  // Prefer package name import so Node applies CJS named-export interop.
  const mod = await import('playwright')
  return mod.chromium ? mod : mod.default
}

async function tryLaunchChromium() {
  const pw = await loadPlaywright()
  if (!pw?.chromium?.launch) {
    throw new Error('playwright module loaded but chromium.launch is unavailable')
  }
  const browser = await pw.chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  })
  await browser.close()
  return true
}

async function main() {
  const cli = resolvePlaywrightCli()
  if (!cli) {
    console.error(
      '[ensure-playwright] playwright package missing. Run `npm install` / `npm ci` ' +
        '(playwright is a package.json dependency, not only a manual step).',
    )
    process.exit(1)
  }

  if (process.env.PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD === '1') {
    log('PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 — skipping browser install; launch may fail')
    return
  }

  try {
    await tryLaunchChromium()
    log('chromium ready')
    return
  } catch (err) {
    log(`chromium launch failed (${err?.message || err}); installing browser`)
  }

  const installBrowser = run(process.execPath, [cli, 'install', 'chromium'], { stdio: 'inherit' })
  if (installBrowser.status !== 0) {
    const viaNpx = run('npx', ['--no-install', 'playwright', 'install', 'chromium'], {
      stdio: 'inherit',
      shell: true,
    })
    if (viaNpx.status !== 0) {
      console.error('[ensure-playwright] playwright install chromium failed')
      process.exit(installBrowser.status || viaNpx.status || 1)
    }
  }

  try {
    await tryLaunchChromium()
    log('chromium ready after install')
  } catch (err) {
    console.error('[ensure-playwright] chromium still not launchable:', err?.message || err)
    process.exit(1)
  }
}

main().catch((err) => {
  console.error('[ensure-playwright]', err)
  process.exit(1)
})
