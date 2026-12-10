import { useCallback, useEffect, useRef, useState } from 'react'
import { createWorker, type Worker } from 'tesseract.js'
import { detectImperialUnits } from '../units/detect'
import type { Detection } from '../units/types'

export type OcrStatus = 'idle' | 'loading' | 'ready' | 'scanning' | 'error'

export function useOcr() {
  const workerRef = useRef<Worker | null>(null)
  const [status, setStatus] = useState<OcrStatus>('idle')
  const [error, setError] = useState<string | null>(null)
  const [detections, setDetections] = useState<Detection[]>([])
  const [rawText, setRawText] = useState('')
  const busyRef = useRef(false)

  useEffect(() => {
    let cancelled = false

    async function init() {
      setStatus('loading')
      setError(null)
      try {
        const worker = await createWorker('eng', 1, {
          logger: () => undefined,
        })
        if (cancelled) {
          await worker.terminate()
          return
        }
        workerRef.current = worker
        setStatus('ready')
      } catch (err) {
        if (cancelled) return
        setStatus('error')
        setError(err instanceof Error ? err.message : 'OCR 引擎加载失败')
      }
    }

    void init()

    return () => {
      cancelled = true
      const worker = workerRef.current
      workerRef.current = null
      void worker?.terminate()
    }
  }, [])

  const recognize = useCallback(async (source: HTMLCanvasElement | HTMLImageElement | string) => {
    const worker = workerRef.current
    if (!worker || busyRef.current) return null
    busyRef.current = true
    setStatus('scanning')
    setError(null)
    try {
      const result = await worker.recognize(source)
      const text = result.data.text ?? ''
      const found = detectImperialUnits(text)
      setRawText(text)
      setDetections(found)
      setStatus('ready')
      return found
    } catch (err) {
      setStatus('error')
      setError(err instanceof Error ? err.message : '识别失败，请重试')
      return null
    } finally {
      busyRef.current = false
    }
  }, [])

  const clear = useCallback(() => {
    setDetections([])
    setRawText('')
    setError(null)
    if (workerRef.current) setStatus('ready')
  }, [])

  return { status, error, detections, rawText, recognize, clear }
}
