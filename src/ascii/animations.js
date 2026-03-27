export const ANIMATION_TYPES = /** @type {const} */ ({
  still: 'still',
  wave: 'wave',
  flicker: 'flicker',
  scroll: 'scroll',
  typewriter: 'typewriter',
})

/**
 * @param {number} v
 * @param {number} lo
 * @param {number} hi
 */
function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v))
}

/**
 * Transform a base luminance grid for time-based animation.
 * @param {Float32Array} baseLuma 0..1 luma values
 * @param {number} cols
 * @param {number} rows
 * @param {number} t seconds
 * @param {{type:string, speed:number, intensity:number}} anim
 */
export function animateLuma(baseLuma, cols, rows, t, anim) {
  const type = anim?.type ?? ANIMATION_TYPES.still
  if (type === ANIMATION_TYPES.still) return baseLuma

  const speed = clamp(Number(anim?.speed ?? 1), 0, 10)
  const intensity = clamp(Number(anim?.intensity ?? 0.35), 0, 1)

  const out = new Float32Array(baseLuma.length)

  if (type === ANIMATION_TYPES.wave) {
    const phase = t * speed * 2.0
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x
        const w = Math.sin(phase + x * 0.25 + y * 0.1) * intensity
        out[i] = clamp(baseLuma[i] + w, 0, 1)
      }
    }
    return out
  }

  if (type === ANIMATION_TYPES.flicker) {
    const phase = t * speed * 60.0
    for (let i = 0; i < baseLuma.length; i++) {
      const n = Math.sin(phase + i * 0.1337) * 0.5 + 0.5
      out[i] = clamp(baseLuma[i] + (n - 0.5) * 2 * intensity, 0, 1)
    }
    return out
  }

  if (type === ANIMATION_TYPES.scroll) {
    const dx = Math.floor((t * speed * 6) % cols)
    const dy = Math.floor((t * speed * 2) % rows)
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const sx = (x + dx) % cols
        const sy = (y + dy) % rows
        out[y * cols + x] = baseLuma[sy * cols + sx]
      }
    }
    return out
  }

  if (type === ANIMATION_TYPES.typewriter) {
    const progress = clamp(t * speed * 0.35, 0, 1)
    const reveal = Math.floor(baseLuma.length * progress)
    for (let i = 0; i < baseLuma.length; i++) {
      out[i] = i <= reveal ? baseLuma[i] : 1
    }
    return out
  }

  return baseLuma
}

