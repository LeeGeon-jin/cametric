import { useMemo, useState } from 'react'
import {
  CATEGORY_LABELS_ZH,
  CATEGORY_UNITS,
  UNIT_LABELS_ZH,
  convertImperial,
} from '../units/convert'
import type { ImperialUnit, UnitCategory } from '../units/types'

export function ManualConverter() {
  const [category, setCategory] = useState<UnitCategory>('weight')
  const [unit, setUnit] = useState<ImperialUnit>('oz')
  const [value, setValue] = useState('12')

  const units = CATEGORY_UNITS[category]

  const result = useMemo(() => {
    const n = Number.parseFloat(value)
    if (!Number.isFinite(n)) return null
    return convertImperial(n, unit)
  }, [value, unit])

  function onCategoryChange(next: UnitCategory) {
    setCategory(next)
    const first = CATEGORY_UNITS[next][0]
    setUnit(first)
  }

  return (
    <section className="panel manual" id="manual" aria-labelledby="manual-title">
      <h2 id="manual-title">手动换算</h2>
      <p className="panel-lead">无摄像头时也能用：选类别、输入数值，立刻看公制结果。</p>

      <div className="manual-form">
        <label className="field">
          <span>类别</span>
          <select
            value={category}
            onChange={(e) => onCategoryChange(e.target.value as UnitCategory)}
          >
            {(Object.keys(CATEGORY_LABELS_ZH) as UnitCategory[]).map((key) => (
              <option key={key} value={key}>
                {CATEGORY_LABELS_ZH[key]}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>单位</span>
          <select value={unit} onChange={(e) => setUnit(e.target.value as ImperialUnit)}>
            {units.map((u) => (
              <option key={u} value={u}>
                {UNIT_LABELS_ZH[u]}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>数值</span>
          <input
            type="number"
            inputMode="decimal"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="例如 12"
          />
        </label>
      </div>

      <div className="manual-result" role="status">
        {result ? (
          <>
            <span className="manual-result-label">公制结果</span>
            <span className="manual-result-value">{result.metricLabel}</span>
          </>
        ) : (
          <span className="manual-result-label">请输入有效数字</span>
        )}
      </div>
    </section>
  )
}
