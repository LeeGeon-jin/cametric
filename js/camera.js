/**
 * Camera stream, freeze frame, focal-box crop, overlay bboxes (PROMPT_SPEC §3.3–3.4).
 */

import { objectContainRect } from './engine.js'

export class CameraController {
  constructor({ video, overlay, frozenImg, focalBox, onError }) {
    this.video = video
    this.overlay = overlay
    this.frozenImg = frozenImg
    this.focalBox = focalBox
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
      } catch {
        this.stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: 'environment' } },
        })
      }
      this.video.srcObject = this.stream
      await this.video.play()
      this._resizeOverlay()
      window.addEventListener('resize', this._onResize)
      return true
    } catch (err) {
      this.onError(err)
      return false
    }
  }

  _onResize = () => this._resizeOverlay()

  _resizeOverlay() {
    if (!this.overlay) return
    const target = this.frozen && this.frozenImg && !this.frozenImg.classList.contains('hidden')
      ? this.frozenImg
      : this.video
    if (!target) return
    const rect = target.getBoundingClientRect()
    this.overlay.width = Math.max(1, Math.floor(rect.width * devicePixelRatio))
    this.overlay.height = Math.max(1, Math.floor(rect.height * devicePixelRatio))
    this.overlay.style.width = `${rect.width}px`
    this.overlay.style.height = `${rect.height}px`
  }

  stop() {
    window.removeEventListener('resize', this._onResize)
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop())
      this.stream = null
    }
    if (this.video) this.video.srcObject = null
    this.clearOverlay()
  }

  clearOverlay() {
    if (!this.overlay) return
    const ctx = this.overlay.getContext('2d')
    ctx.clearRect(0, 0, this.overlay.width, this.overlay.height)
  }

  /**
   * Draw boxes in content-normalized 0–1 coords (letterbox-aware).
   * @param {object[]} boxes
   * @param {{ drawLabels?: boolean }} [opts] — labels default off (DOM chips are the single label set)
   */
  drawBBoxes(boxes = [], opts = {}) {
    if (!this.overlay) return
    this._resizeOverlay()
    const ctx = this.overlay.getContext('2d')
    const w = this.overlay.width
    const h = this.overlay.height
    ctx.clearRect(0, 0, w, h)
    ctx.lineWidth = Math.max(2, 2 * devicePixelRatio)
    ctx.font = `600 ${Math.round(13 * devicePixelRatio)}px ui-sans-serif, system-ui, sans-serif`
    const drawLabels = opts.drawLabels === true

    const content = this.getContentSize()
    const lb =
      content && content.width > 0 && content.height > 0
        ? objectContainRect(w, h, content.width, content.height)
        : { offsetX: 0, offsetY: 0, scale: 1, dispW: w, dispH: h }

    for (const box of boxes) {
      const x = lb.offsetX + (box.x0 ?? 0) * lb.dispW
      const y = lb.offsetY + (box.y0 ?? 0) * lb.dispH
      const bw = Math.max(2, ((box.x1 ?? 0) - (box.x0 ?? 0)) * lb.dispW)
      const bh = Math.max(2, ((box.y1 ?? 0) - (box.y0 ?? 0)) * lb.dispH)
      ctx.strokeStyle = 'rgba(96, 165, 250, 0.95)'
      ctx.fillStyle = 'rgba(59, 130, 246, 0.18)'
      ctx.fillRect(x, y, bw, bh)
      ctx.strokeRect(x, y, bw, bh)
      if (drawLabels && box.label) {
        const pad = 4 * devicePixelRatio
        const tw = ctx.measureText(box.label).width
        const th = 16 * devicePixelRatio
        const lx = x + bw + 4 * devicePixelRatio
        const ly = y + th
        ctx.fillStyle = 'rgba(15, 23, 42, 0.92)'
        ctx.fillRect(lx, ly - th, tw + pad * 2, th + pad)
        ctx.fillStyle = '#86efac'
        ctx.fillText(box.label, lx + pad, ly - 4)
      }
    }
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

  /**
   * Crop the #focalBox region from the live video into a canvas for OCR (Step 4).
   */
  snapFocalRegion() {
    const full = this.snapFull()
    if (!this.focalBox || !this.video) return { canvas: full, offset: { x0: 0, y0: 0, scaleX: 1, scaleY: 1 } }

    const videoRect = this.video.getBoundingClientRect()
    const boxRect = this.focalBox.getBoundingClientRect()
    if (videoRect.width < 1 || videoRect.height < 1) {
      return { canvas: full, offset: { x0: 0, y0: 0, scaleX: 1, scaleY: 1 } }
    }

    // Map CSS box into video intrinsic pixels (object-cover approximation: contain-like default)
    const scale = Math.min(
      videoRect.width / full.width,
      videoRect.height / full.height,
    )
    const dispW = full.width * scale
    const dispH = full.height * scale
    const offsetX = videoRect.left + (videoRect.width - dispW) / 2
    const offsetY = videoRect.top + (videoRect.height - dispH) / 2

    const x0css = Math.max(0, boxRect.left - offsetX)
    const y0css = Math.max(0, boxRect.top - offsetY)
    const x1css = Math.min(dispW, boxRect.right - offsetX)
    const y1css = Math.min(dispH, boxRect.bottom - offsetY)

    const sx = Math.floor(x0css / scale)
    const sy = Math.floor(y0css / scale)
    const sw = Math.max(1, Math.floor((x1css - x0css) / scale))
    const sh = Math.max(1, Math.floor((y1css - y0css) / scale))

    const crop = document.createElement('canvas')
    crop.width = sw
    crop.height = sh
    crop.getContext('2d').drawImage(full, sx, sy, sw, sh, 0, 0, sw, sh)

    return {
      canvas: crop,
      full,
      offset: {
        x0: sx / full.width,
        y0: sy / full.height,
        scaleX: sw / full.width,
        scaleY: sh / full.height,
        fullW: full.width,
        fullH: full.height,
      },
    }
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
    this._resizeOverlay()
    return url
  }

  resumeLive() {
    this.frozen = false
    this.clearOverlay()
    if (this.frozenImg) {
      this.frozenImg.classList.add('hidden')
      this.frozenImg.removeAttribute('src')
    }
    if (this.video) this.video.classList.remove('hidden')
    this._resizeOverlay()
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
