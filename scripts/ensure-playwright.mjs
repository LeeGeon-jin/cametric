#!/usr/bin/env node
/**
 * Ensure the `playwright` package + Chromium are available for OCR harness tests.
 * Invoked from `npm test` only (no package.json postinstall — publish hosts that
 * run a full `npm install` must not download Chromium and hit the 10-minute cap).
 *
 * Skips entirely when:
 * - PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 (publish / production installs)
 * - playwright is not installed (production deps omit devDependencies)
 *
 * Does not call `npm install` (avoids lifecycle recursion).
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
  if (process.env.PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD === '1') {
    log('PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 — skipping browser install')
    return
  }

  const cli = resolvePlaywrightCli()
  if (!cli) {
    // Production / publish installs omit playwright (devDependency).
    log('playwright not installed — skipping (devDependency; run npm test after full install)')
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
