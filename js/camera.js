/**
 * Camera stream, freeze frame, steady-aim detection (v2).
 */

import { objectContainRect } from './engine.js'
import { createStabilityDetector, frameDifference } from './recognize-items.js'

export class CameraController {
  constructor({ video, frozenImg, onError }) {
    this.video = video
    this.frozenImg = frozenImg
    this.onError = onError || (() => {})
    this.stream = null
    this.frozen = false
    this._contentSize = null
  }

  /** Intrinsic media size used for object-contain letterbox mapping. */
  setContentSize(width, height) {
    if (width > 0 && height > 0) this._contentSize = { width, height }
  }

  getContentSize() {
    if (this._contentSize) return this._contentSize
    if (this.video?.videoWidth) {
      return { width: this.video.videoWidth, height: this.video.videoHeight }
    }
    return null
  }

  async start() {
    this.stop()
    this.frozen = false
    if (this.frozenImg) {
      this.frozenImg.classList.add('hidden')
      this.frozenImg.removeAttribute('src')
    }
    if (this.video) this.video.classList.remove('hidden')
    try {
      const constraints = {
        audio: false,
        video: {
          facingMode: 'environment',
          width: { ideal: 1920 },
          height: { ideal: 1080 },
          // focusMode is not universally supported; browsers ignore unknown keys.
          advanced: [{ focusMode: 'continuous' }],
        },
      }
      try {
        this.stream = await navigator.mediaDevices.getUserMedia(constraints)
      } catch (err) {
        // Retrying a refusal re-prompts, and Android blocks the permission for good after two denials.
        if (err?.name === 'NotAllowedError') throw err
        this.stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: 'environment' } },
        })
      }
      this.video.srcObject = this.stream
      await this.video.play()
      return true
    } catch (err) {
      this.onError(err)
      return false
    }
  }

  stop() {
    this.stopMotionWatch()
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop())
      this.stream = null
    }
    if (this.video) this.video.srcObject = null
  }

  /** True when a stream that was running has been cut off (Android does this to backgrounded apps). */
  streamLost() {
    const tracks = this.stream?.getVideoTracks() || []
    return tracks.length > 0 && tracks.every((t) => t.readyState === 'ended')
  }

  /** Element-normalized (0–1) position for DOM bubbles, letterbox-aware. */
  contentNormToElementNorm(nx, ny) {
    const target =
      this.frozen && this.frozenImg && !this.frozenImg.classList.contains('hidden')
        ? this.frozenImg
        : this.video
    if (!target) return { x: nx, y: ny }
    const rect = target.getBoundingClientRect()
    const content = this.getContentSize()
    if (!content || rect.width < 1 || rect.height < 1) return { x: nx, y: ny }
    const lb = objectContainRect(rect.width, rect.height, content.width, content.height)
    return {
      x: (lb.offsetX + nx * lb.dispW) / rect.width,
      y: (lb.offsetY + ny * lb.dispH) / rect.height,
    }
  }

  /**
   * Full-frame snap to canvas.
   */
  snapFull() {
    if (!this.video || this.video.readyState < 2) throw new Error('Camera not ready')
    const canvas = document.createElement('canvas')
    canvas.width = this.video.videoWidth || 1280
    canvas.height = this.video.videoHeight || 720
    canvas.getContext('2d').drawImage(this.video, 0, 0, canvas.width, canvas.height)
    return canvas
  }

  showFrozen(canvasOrDataUrl) {
    this.frozen = true
    const url =
      typeof canvasOrDataUrl === 'string'
        ? canvasOrDataUrl
        : canvasOrDataUrl.toDataURL('image/jpeg', 0.92)
    if (canvasOrDataUrl && typeof canvasOrDataUrl !== 'string') {
      this.setContentSize(canvasOrDataUrl.width, canvasOrDataUrl.height)
    }
    if (this.video) this.video.classList.add('hidden')
    if (this.frozenImg) {
      this.frozenImg.src = url
      this.frozenImg.classList.remove('hidden')
    }
    return url
  }

  resumeLive() {
    this.frozen = false
    if (this.frozenImg) {
      this.frozenImg.classList.add('hidden')
      this.frozenImg.removeAttribute('src')
    }
    if (this.video) this.video.classList.remove('hidden')
  }

  /** Letterboxed content rect inside the visible media element (element px). */
  contentLayout() {
    const target =
      this.frozen && this.frozenImg && !this.frozenImg.classList.contains('hidden')
        ? this.frozenImg
        : this.video
    if (!target) return null
    const rect = target.getBoundingClientRect()
    const content = this.getContentSize()
    if (!content || rect.width < 1 || rect.height < 1) return null
    return { ...objectContainRect(rect.width, rect.height, content.width, content.height), hostW: rect.width, hostH: rect.height }
  }

  /**
   * Sample live frames; call onStable() once after the user moved then held steady.
   * Never fires while frozen.
   */
  startMotionWatch(onStable, { onHold, intervalMs = 200, size = 32, threshold = 3, holdFrames = 6 } = {}) {
    this.stopMotionWatch()
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    const detector = createStabilityDetector({ threshold, holdFrames, requireMotion: true })
    let prev = null
    this._motionTimer = setInterval(() => {
      if (this.frozen || !this.video || this.video.readyState < 2) return
      ctx.drawImage(this.video, 0, 0, size, size)
      const data = ctx.getImageData(0, 0, size, size).data
      const gray = new Uint8Array(size * size)
      for (let i = 0; i < gray.length; i++) {
        gray[i] = (data[i * 4] * 299 + data[i * 4 + 1] * 587 + data[i * 4 + 2] * 114) / 1000
      }
      const diff = prev ? frameDifference(prev, gray) : Infinity
      prev = gray
      if (detector.push(diff)) {
        detector.reset()
        prev = null
        onStable()
      } else if (detector.armed && detector.steadyFrames === 2) {
        onHold?.()
      }
    }, intervalMs)
    this._motionDetector = detector
  }

  stopMotionWatch() {
    if (this._motionTimer) clearInterval(this._motionTimer)
    this._motionTimer = null
    this._motionDetector = null
  }

  /** Re-arm auto-capture: user must move again before the next steady freeze. */
  resetMotionWatch() {
    this._motionDetector?.reset()
  }

  thumbDataUrl(sourceCanvas, maxW = 240) {
    const scale = Math.min(1, maxW / sourceCanvas.width)
    const c = document.createElement('canvas')
    c.width = Math.round(sourceCanvas.width * scale)
    c.height = Math.round(sourceCanvas.height * scale)
    c.getContext('2d').drawImage(sourceCanvas, 0, 0, c.width, c.height)
    return c.toDataURL('image/jpeg', 0.7)
  }
}

if (typeof window !== 'undefined') {
  window.CAMetricCamera = { CameraController }
}
