/**
 * Build a short Y4M of a Canada dual $/lb+$/kg tag for Chromium
 * `--use-file-for-fake-video-capture`.
 */
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const FIXTURE = path.join(here, 'fixtures', 'ca-imperial', 'ca-price-lb.png')

export function makeCaPriceLbY4m(
  outPath = path.join(os.tmpdir(), 'cametric-ca-imperial-lb.y4m'),
) {
  if (!fs.existsSync(FIXTURE)) {
    throw new Error(`missing fixture ${FIXTURE}`)
  }
  fs.mkdirSync(path.dirname(outPath), { recursive: true })
  const r = spawnSync(
    'ffmpeg',
    [
      '-y',
      '-loop',
      '1',
      '-i',
      FIXTURE,
      '-t',
      '2',
      '-r',
      '5',
      '-pix_fmt',
      'yuv420p',
      outPath,
    ],
    { encoding: 'utf8' },
  )
  if (r.status !== 0 || !fs.existsSync(outPath)) {
    throw new Error(`ffmpeg y4m failed: ${r.stderr || r.stdout || r.error}`)
  }
  return outPath
}
