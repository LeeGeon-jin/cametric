/**
 * Territory unit rules + no auto currency (US50+DC / CA / UK mainland only).
 */
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import {
  countryFromLatLng,
  mapCountryToRegion,
  classifyLatLng,
  TERRITORY_GPS_FIXTURES,
  TERRITORY_IP_FIXTURES,
  territoryBlocksCurrencyAuto,
} from '../js/region-locate.js'
import { shouldAutoSourceCurrency, isUscaukContext, analyzeText } from '../js/engine.js'
import { appEngineOptions } from '../js/app-engine-options.js'

describe('territory-rules', () => {
  test('GPS polygons: each territory ≥1 point', () => {
    for (const f of TERRITORY_GPS_FIXTURES) {
      assert.equal(countryFromLatLng(f.lat, f.lng), f.expect, f.id)
      const c = classifyLatLng(f.lat, f.lng)
      assert.equal(c.region, f.expect, `${f.id} classify region`)
      assert.equal(c.country, f.iso, `${f.id} classify iso`)
      assert.equal(c.territory, true, `${f.id} territory flag`)
    }
  })

  test('IP ISO → unit region for each territory', () => {
    for (const f of TERRITORY_IP_FIXTURES) {
      assert.equal(mapCountryToRegion(f.country), f.expect, f.id)
    }
  })

  test('UM / Wake → OTHER (GPS + IP)', () => {
    assert.equal(mapCountryToRegion('UM'), 'OTHER')
    assert.equal(countryFromLatLng(19.2823, 166.647), 'OTHER')
    const wake = classifyLatLng(19.2823, 166.647)
    assert.equal(wake.region, 'OTHER')
    assert.equal(wake.country, 'UM')
  })

  test('R23 uninhabited Swains/Rose/Pagan/Gough → OTHER (GPS); inhabited parents kept', () => {
    const pins = [
      { id: 'swains', lat: -11.055, lng: -171.08, iso: 'XS' },
      { id: 'rose', lat: -14.545, lng: -168.15, iso: 'XR' },
      { id: 'pagan', lat: 18.12, lng: 145.76, iso: 'XP' },
      { id: 'gough', lat: -40.32, lng: -9.94, iso: 'XG' },
    ]
    for (const p of pins) {
      assert.equal(countryFromLatLng(p.lat, p.lng), 'OTHER', p.id)
      const c = classifyLatLng(p.lat, p.lng)
      assert.equal(c.region, 'OTHER', p.id)
      assert.equal(c.country, p.iso, p.id)
      assert.equal(c.territory, true, p.id)
      assert.equal(mapCountryToRegion(p.iso), 'OTHER', p.id)
      assert.equal(territoryBlocksCurrencyAuto(p.iso), true, p.id)
    }
    // Inhabited parents still US/UK
    assert.equal(countryFromLatLng(-14.2756, -170.702), 'US') // Pago Pago AS
    assert.equal(countryFromLatLng(-14.233, -169.514), 'US') // Taʻū AS
    assert.equal(countryFromLatLng(15.1784, 145.748), 'US') // Saipan MP
    assert.equal(countryFromLatLng(-15.9266, -5.7199), 'UK') // Jamestown SH
  })

  test('GU + KY: US/UK unit maps; no auto currency', () => {
    assert.equal(mapCountryToRegion('GU'), 'US')
    assert.equal(mapCountryToRegion('KY'), 'UK')
    assert.equal(territoryBlocksCurrencyAuto('GU'), true)
    assert.equal(territoryBlocksCurrencyAuto('KY'), true)

    const gu = appEngineOptions({
      manualSrc: 'AUTO',
      srcConfig: 'US',
      lang: 'en-US',
      locationRegion: 'US',
      locationCountry: 'GU',
      locationTerritory: true,
      sourceCurrencyConfig: 'OFF',
      currencyConfig: 'USD',
      fxCache: { rates: { USD: 1, EUR: 0.9 }, base: 'USD' },
    })
    assert.equal(isUscaukContext(gu), true, 'GU keeps US unit context')
    assert.equal(gu.autoCurrencyRegion, false, 'GU no auto FX')
    assert.equal(shouldAutoSourceCurrency('US', gu), false)
    const guHits = analyzeText('LIMIT 30', gu)
    assert.ok(guHits.some((h) => h.label === '50 km/h'), 'GU mph table')

    const ky = appEngineOptions({
      manualSrc: 'AUTO',
      srcConfig: 'UK',
      lang: 'en-GB',
      locationRegion: 'UK',
      locationCountry: 'KY',
      locationTerritory: true,
      sourceCurrencyConfig: 'OFF',
      currencyConfig: 'USD',
      fxCache: { rates: { USD: 1, GBP: 0.8 }, base: 'USD' },
    })
    assert.equal(isUscaukContext(ky), true)
    assert.equal(ky.autoCurrencyRegion, false)
    assert.equal(shouldAutoSourceCurrency('UK', ky), false)
    const kyHits = analyzeText('LIMIT 30', ky)
    assert.ok(kyHits.some((h) => h.label === '50 km/h'), 'KY mph table')
  })

  test('all territory ISOs block auto currency; mainland still auto', () => {
    for (const iso of [
      'GU', 'VI', 'MP', 'AS', 'FK', 'SH', 'JE', 'GG', 'IM', 'KY', 'AI', 'MS', 'TC',
      'PR', 'VG', 'IO', 'GI', 'BM', 'PN', 'UM', 'XQ',
    ]) {
      assert.equal(
        shouldAutoSourceCurrency('US', {
          manualSrc: 'AUTO',
          locationRegion: mapCountryToRegion(iso) === 'OTHER' ? 'OTHER' : mapCountryToRegion(iso),
          locationCountry: iso,
        }),
        false,
        iso,
      )
    }
    assert.equal(
      shouldAutoSourceCurrency('US', {
        manualSrc: 'AUTO',
        locationRegion: 'US',
        locationCountry: 'US',
      }),
      true,
      'US50 mainland',
    )
    assert.equal(
      shouldAutoSourceCurrency('UK', {
        manualSrc: 'AUTO',
        locationRegion: 'UK',
        locationCountry: 'GB',
      }),
      true,
      'UK mainland GB',
    )
    assert.equal(
      shouldAutoSourceCurrency('CA', {
        manualSrc: 'AUTO',
        locationRegion: 'CA',
        locationCountry: 'CA',
      }),
      true,
      'CA mainland',
    )
  })

  test('R21 mainland cities still classify', () => {
    assert.equal(countryFromLatLng(42.3601, -71.0589), 'US') // Boston
    assert.equal(countryFromLatLng(42.3149, -83.0364), 'CA') // Windsor
    assert.equal(countryFromLatLng(51.5074, -0.1278), 'UK') // London
    assert.equal(countryFromLatLng(18.4655, -66.1057), 'OTHER') // San Juan PR
  })
})
