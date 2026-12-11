/**
 * Pre-publish seven fixes (post a8a7a54).
 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, test } from 'node:test'
import {
  analyzeText,
  detectUnits,
  enrichHit,
  hitAllowedByIndustry,
  parseNumber,
  pricePerSqM,
  SQFT_PER_M2,
  getCurrencySymbol,
} from '../js/engine.js'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')

describe('prepublish-seven', () => {
  test('1: build scripts use local Tailwind; playwright is not a production dep', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
    assert.equal(pkg.dependencies?.playwright, undefined)
    assert.equal(pkg.devDependencies?.playwright, '1.49.1')
    assert.equal(pkg.devDependencies?.tailwindcss, '3.4.17')
    assert.equal(pkg.dependencies?.tailwindcss, undefined)
    assert.equal(pkg.scripts.postinstall, undefined)
    assert.match(pkg.scripts['build:css'], /node_modules\/tailwindcss/)
    assert.ok(!pkg.scripts['build:css'].includes('npx'))
    const staticBuild = fs.readFileSync(path.join(root, 'scripts/static-build.mjs'), 'utf8')
    assert.ok(staticBuild.includes("path.join(root, 'node_modules', 'tailwindcss'"))
    assert.ok(staticBuild.includes('using committed css/tailwind.css'))
    assert.ok(staticBuild.includes('FORCE_TAILWIND_REBUILD'))
    assert.ok(!/\bnpx\b/.test(staticBuild))
    assert.ok(!/spawnSync\(\s*'npx'/.test(staticBuild))
    assert.ok(fs.existsSync(path.join(root, 'css/tailwind.css')))
    const ensure = fs.readFileSync(path.join(root, 'scripts/ensure-playwright.mjs'), 'utf8')
    assert.ok(ensure.includes('PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD'))
    assert.ok(ensure.includes('playwright not installed'))
    const vercel = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'))
    assert.equal(vercel.framework, null)
    assert.equal(vercel.installCommand, '')
    assert.equal(vercel.buildCommand, 'node scripts/static-build.mjs')
    assert.equal(vercel.outputDirectory, 'dist')
    assert.equal(pkg.scripts['vercel-build'], 'node scripts/static-build.mjs')
    assert.ok(!pkg.scripts.start.includes('npx'))
    assert.ok(fs.existsSync(path.join(root, '.vercelignore')))
    assert.ok(staticBuild.includes("path.join(root, 'dist')") || staticBuild.includes(", 'dist')"))
    assert.ok(staticBuild.includes('wrote dist/'))
  })

  test('2: price per sq ft → per m² (formats + FX OFF/ON)', () => {
    assert.equal(SQFT_PER_M2, 10.7639104)
    const samples = [
      '$3.50/sq ft',
      '$3.50/sqft',
      '$3.50/sq. ft.',
      '$3.50 per sq ft',
      '$3.50/ft2',
      '$3.50/ft²',
      '£3.50/sq ft',
      'CA $3.50/sq ft',
      'CA$3.50/sq ft',
    ]
    for (const raw of samples) {
      const hits = detectUnits(raw)
      const area = hits.find((h) => h.kind === 'price_per_area' && h.unit === 'sq_ft')
      assert.ok(area, `expected price_per_area for ${raw}: ${JSON.stringify(hits)}`)
      assert.equal(area.value, 3.5)
    }
    const expected = pricePerSqM(3.5, 1)
    assert.equal(Number(expected.toFixed(2)), Number((3.5 * 10.7639104).toFixed(2)))
    const off = enrichHit(detectUnits('$3.50/sq ft')[0], {
      targetCurrency: 'OFF',
      sourceCurrency: 'USD',
      srcConfig: 'US',
    })
    assert.equal(off.label, `$${expected.toFixed(2)}/m²`)
    assert.match(off.label, /\/m²$/)
    assert.ok(!/\/sq\s*ft/i.test(off.label))
    const on = enrichHit(detectUnits('$3.50/sq ft')[0], {
      targetCurrency: 'CNY',
      sourceCurrency: 'USD',
      exchangeRate: 7.2,
      srcConfig: 'US',
    })
    const cny = pricePerSqM(3.5, 7.2)
    assert.equal(on.label, `${getCurrencySymbol('CNY')}${cny.toFixed(2)}/m²`)
    assert.match(on.label, /\/m²$/)
  })

  test('3: #industryMode removed; industry filtering disabled', () => {
    const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8')
    assert.ok(!html.includes('id="industryMode"'))
    assert.ok(!html.includes('id="industryControls"'))
    assert.ok(html.includes('id="manualPanel"'))
    assert.equal(hitAllowedByIndustry({ kind: 'unit', unit: 'mph' }, 'apparel'), true)
    const mixed = analyzeText('US 8 and 60 mph and 2 lb', {
      industryMode: 'apparel',
      targetCurrency: 'OFF',
      srcConfig: 'US',
      manualSrc: 'US',
    })
    assert.ok(mixed.some((h) => h.kind === 'apparel' || h.unit === 'us_shoe'))
    assert.ok(mixed.some((h) => h.unit === 'mph' || /km\/h/.test(h.label || '')))
    assert.ok(mixed.some((h) => h.unit === 'lb' || /kg/.test(h.label || '')))
  })

  test('4: all price outputs use 2 decimal places', () => {
    const cur = enrichHit(detectUnits('$9')[0], {
      targetCurrency: 'OFF',
      sourceCurrency: 'USD',
    })
    assert.equal(cur.label, '$9.00')
    const lb = enrichHit(detectUnits('$8.99/lb')[0], {
      targetCurrency: 'OFF',
      sourceCurrency: 'USD',
    })
    assert.match(lb.label, /\.\d{2}\/kg$/)
    const gal = enrichHit(detectUnits('$3.50/gal')[0], {
      targetCurrency: 'OFF',
      sourceCurrency: 'USD',
      srcConfig: 'US',
    })
    assert.match(gal.label, /\.\d{2}\/L$/)
  })

  test('5: Gas 3.49/gal is fuel $/gal→/L, not Gas mark oven', () => {
    const hits = detectUnits('Gas 3.49/gal')
    assert.ok(!hits.some((h) => h.unit === 'gas_mark'), JSON.stringify(hits))
    assert.ok(
      hits.some((h) => h.kind === 'price_per_volume' && h.unit === 'gal' && h.value === 3.49),
      JSON.stringify(hits),
    )
    const out = analyzeText('Gas 3.49/gal', {
      srcConfig: 'US',
      manualSrc: 'US',
      targetCurrency: 'OFF',
      sourceCurrency: 'USD',
    })
    assert.ok(out.some((h) => /\/L/.test(h.label || '')), JSON.stringify(out))
    assert.ok(!out.some((h) => /°C|Gas mark/i.test(h.label || '')), JSON.stringify(out))
    // Oven Gas mark still works
    const mark = detectUnits('Gas mark 6')
    assert.ok(mark.some((h) => h.unit === 'gas_mark' && h.value === 6))
  })

  test('6: space thousands 1 200 sq ft → 1200', () => {
    assert.equal(parseNumber('1 200'), 1200)
    const hits = detectUnits('1 200 sq ft')
    assert.ok(hits.some((h) => h.unit === 'sq_ft' && h.value === 1200), JSON.stringify(hits))
    assert.ok(!hits.some((h) => h.unit === 'sq_ft' && h.value === 200))
  })

  test('7: onnx classifier deleted; no sw.js onnx precache', () => {
    assert.ok(!fs.existsSync(path.join(root, 'assets/ca-imperial/ca_imperial_clf.onnx')))
    const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8')
    assert.ok(!sw.includes('ca_imperial_clf.onnx'))
    assert.ok(!sw.includes(".endsWith('.onnx')"))
    const pack = JSON.parse(
      fs.readFileSync(path.join(root, 'assets/ca-imperial/pack-size.json'), 'utf8'),
    )
    assert.ok(!pack.files.some((f) => String(f.path).includes('ca_imperial_clf.onnx')))
  })
})
