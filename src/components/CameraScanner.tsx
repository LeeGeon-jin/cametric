import { useCallback, useEffect, useRef, useState } from 'react'
import { useOcr } from '../hooks/useOcr'
import { DetectionList } from './DetectionList'

interface Props {
  active: boolean
  onClose: () => void
}

export function CameraScanner({ active, onClose }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const [cameraError, setCameraError] = useState<string | null>(null)
  const [hasStream, setHasStream] = useState(false)
  const { status, error, detections, rawText, recognize, clear } = useOcr()

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    setHasStream(false)
    if (videoRef.current) videoRef.current.srcObject = null
  }, [])

  useEffect(() => {
    if (!active) {
      stopCamera()
      return
    }

    let cancelled = false

    async function start() {
      setCameraError(null)
      clear()
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
        })
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop())
          return
        }
        streamRef.current = stream
        const video = videoRef.current
        if (video) {
          video.srcObject = stream
          await video.play()
        }
        setHasStream(true)
      } catch {
        setCameraError('无法打开摄像头。请允许权限，或改用下方手动换算。')
        setHasStream(false)
      }
    }

    void start()

    return () => {
      cancelled = true
      stopCamera()
    }
  }, [active, clear, stopCamera])

  const captureAndScan = useCallback(async () => {
    const video = videoRef.current
    const canvas = canvasRef.current
    if (!video || !canvas || !hasStream) return
    const w = video.videoWidth
    const h = video.videoHeight
    if (!w || !h) return
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.drawImage(video, 0, 0, w, h)
    await recognize(canvas)
  }, [hasStream, recognize])

  if (!active) return null

  const statusLabel =
    status === 'loading'
      ? '正在加载 OCR 引擎…'
      : status === 'scanning'
        ? '正在识别…'
        : status === 'error'
          ? '识别出错'
          : hasStream
            ? '对准标签后点击识别'
            : '等待摄像头…'

  return (
    <section className="scanner" id="scanner" aria-labelledby="scanner-title">
      <div className="scanner-toolbar">
        <h2 id="scanner-title">摄像头扫描</h2>
        <button type="button" className="ghost-btn" onClick={onClose}>
          关闭
        </button>
      </div>

      <div className="viewfinder">
        <video ref={videoRef} className="camera-feed" playsInline muted autoPlay />
        <div className="viewfinder-frame" aria-hidden="true" />
        {!hasStream && !cameraError && <div className="viewfinder-overlay">正在请求摄像头…</div>}
        {cameraError && <div className="viewfinder-overlay error">{cameraError}</div>}
      </div>

      <canvas ref={canvasRef} className="sr-only" aria-hidden="true" />

      <p className="scanner-status" role="status">
        {cameraError ? cameraError : statusLabel}
        {error ? ` · ${error}` : ''}
      </p>

      <div className="scanner-actions">
        <button
          type="button"
          className="primary-btn"
          onClick={() => void captureAndScan()}
          disabled={!hasStream || status === 'loading' || status === 'scanning'}
        >
          {status === 'scanning' ? '识别中…' : '识别这一帧'}
        </button>
        <button type="button" className="ghost-btn" onClick={clear} disabled={detections.length === 0}>
          清空结果
        </button>
      </div>

      <div className="scanner-results">
        <h3>识别结果</h3>
        <DetectionList
          detections={detections}
          emptyHint="对准包装上的 oz / lb / in / °F 等文字后点击识别"
        />
        {rawText.trim() && (
          <details className="raw-ocr">
            <summary>查看 OCR 原文</summary>
            <pre>{rawText}</pre>
          </details>
        )}
      </div>
    </section>
  )
}
