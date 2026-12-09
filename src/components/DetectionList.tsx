import { CATEGORY_LABELS_ZH, UNIT_LABELS_ZH } from '../units/convert'
import type { Detection } from '../units/types'

interface Props {
  detections: Detection[]
  emptyHint?: string
}

export function DetectionList({ detections, emptyHint }: Props) {
  if (detections.length === 0) {
    return <p className="empty-hint">{emptyHint ?? '尚未识别到英制单位'}</p>
  }

  return (
    <ul className="detection-list" aria-live="polite">
      {detections.map((d) => (
        <li key={d.id} className="detection-row">
          <div className="detection-imperial">
            <span className="detection-raw">{d.raw}</span>
            <span className="detection-meta">
              {CATEGORY_LABELS_ZH[d.category]} · {UNIT_LABELS_ZH[d.imperialUnit]}
            </span>
          </div>
          <div className="detection-metric" aria-label={`约等于 ${d.metricLabel}`}>
            {d.metricLabel}
          </div>
        </li>
      ))}
    </ul>
  )
}
