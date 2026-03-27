import { sanitizeCharset } from './charsets.js'

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} w
 * @param {number} h
 */
function clearCanvas(ctx, w, h) {
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, w, h)
}

/**
 * Render text to an offscreen canvas and return image data.
 * @param {HTMLCanvasElement} canvas
 * @param {{
 *  text: string,
 *  fontFamily: string,
 *  fontSizePx: number,
 *  fontWeight: number|string,
 *  paddingPx: number,
 * }} opts
 */
export function rasterizeText(canvas, opts) {
  const text = String(opts?.text ?? '')
  const fontFamily = String(opts?.fontFamily ?? 'Inter, system-ui, sans-serif')
  const fontSizePx = Math.max(8, Math.min(240, Number(opts?.fontSizePx ?? 96)))
  const fontWeight = opts?.fontWeight ?? 800
  const paddingPx = Math.max(0, Math.min(240, Number(opts?.paddingPx ?? 24)))

  const lines = text.length ? text.split('\n') : ['']

  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('Canvas 2D context not available')

  ctx.font = `${fontWeight} ${fontSizePx}px ${fontFamily}`
  ctx.textBaseline = 'top'

  const metrics = lines.map((l) => ctx.measureText(l))
  const maxW = Math.max(1, ...metrics.map((m) => Math.ceil(m.width)))
  const lineH = Math.ceil(fontSizePx * 1.1)
  const textH = Math.max(1, lines.length * lineH)

  const w = maxW + paddingPx * 2
  const h = textH + paddingPx * 2
  canvas.width = w
  canvas.height = h

  ctx.font = `${fontWeight} ${fontSizePx}px ${fontFamily}`
  ctx.textBaseline = 'top'
  clearCanvas(ctx, w, h)

  ctx.fillStyle = '#000'
  let y = paddingPx
  for (const line of lines) {
    ctx.fillText(line, paddingPx, y)
    y += lineH
  }

  return ctx.getImageData(0, 0, w, h)
}

/**
 * Downsample image data into a luma grid (0..1, where 0 = dark text).
 * @param {ImageData} img
 * @param {{cols:number, rows:number}} grid
 */
export function imageToLumaGrid(img, grid) {
  const cols = Math.max(8, Math.min(240, Math.floor(Number(grid?.cols ?? 120))))
  const rows = Math.max(8, Math.min(240, Math.floor(Number(grid?.rows ?? 60))))

  const { width, height, data } = img
  const cellW = width / cols
  const cellH = height / rows

  const out = new Float32Array(cols * rows)

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const x0 = Math.floor(x * cellW)
      const x1 = Math.min(width, Math.floor((x + 1) * cellW))
      const y0 = Math.floor(y * cellH)
      const y1 = Math.min(height, Math.floor((y + 1) * cellH))

      let sum = 0
      let count = 0
      for (let py = y0; py < y1; py++) {
        for (let px = x0; px < x1; px++) {
          const i = (py * width + px) * 4
          const r = data[i] / 255
          const g = data[i + 1] / 255
          const b = data[i + 2] / 255
          const a = data[i + 3] / 255
          if (a <= 0.001) continue

          const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b
          sum += luma
          count++
        }
      }

      // Background is white; glyph strokes are black.
      // If a cell has no opaque pixels (unlikely), treat as white.
      const avg = count ? sum / count : 1
      // Convert to "ink" darkness (0..1 where 1=dark)
      const darkness = 1 - avg
      // Normalize to luma where 0=darkest, 1=lightest (more convenient for ramps)
      out[y * cols + x] = 1 - darkness
    }
  }

  return { cols, rows, luma: out }
}

/**
 * Map a luma grid to ASCII.
 * @param {Float32Array} luma 0..1 (0 darkest)
 * @param {number} cols
 * @param {number} rows
 * @param {{
 *  charset: string,
 *  invert: boolean,
 * }} opts
 */
export function lumaToAscii(luma, cols, rows, opts) {
  const invert = Boolean(opts?.invert)
  const charsetRaw = String(opts?.charset ?? ' .:-=+*#%@')
  const charset = sanitizeCharset(charsetRaw) || ' .:-=+*#%@'
  const ramp = invert ? [...charset].reverse() : [...charset]
  const maxIdx = ramp.length - 1

  let out = ''
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const v = luma[y * cols + x]
      const idx = Math.max(0, Math.min(maxIdx, Math.round(v * maxIdx)))
      out += ramp[idx]
    }
    if (y !== rows - 1) out += '\n'
  }
  return out
}

