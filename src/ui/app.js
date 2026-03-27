import { CHARSETS, sanitizeCharset } from '../ascii/charsets.js'
import { ANIMATION_TYPES, animateLuma } from '../ascii/animations.js'
import { imageToLumaGrid, lumaToAscii, rasterizeText } from '../ascii/engine.js'

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag)
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v
    else if (k === 'dataset') Object.assign(node.dataset, v)
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v)
    else if (v === false || v == null) continue
    else node.setAttribute(k, String(v))
  }
  for (const child of Array.isArray(children) ? children : [children]) {
    if (child == null) continue
    node.append(child instanceof Node ? child : document.createTextNode(String(child)))
  }
  return node
}

function downloadText(filename, text) {
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

async function copyToClipboard(text) {
  await navigator.clipboard.writeText(text)
}

export function mountApp(root) {
  const state = {
    text: 'Text',
    preset: 'classic',
    charset: CHARSETS.classic,
    invert: false,
    cols: 120,
    rows: 60,
    fontFamily: 'Inter, system-ui, sans-serif',
    fontSizePx: 96,
    animationType: ANIMATION_TYPES.still,
    speed: 1.0,
    intensity: 0.35,
  }

  const offscreen = document.createElement('canvas')

  const textarea = el('textarea', {
    class: 'textInput',
    placeholder: 'Type text…',
  })
  textarea.value = state.text

  const generateBtn = el('button', { class: 'btnPrimary', type: 'button' }, 'Generate')

  const pillRow = el('div', { class: 'pillRow' })
  const presetKeys = [
    ['classic', 'Classic'],
    ['dots', 'Dots'],
    ['blocks', 'Blocks'],
    ['geometric', 'Geometric'],
    ['simple', 'Simple'],
    ['box', 'Box'],
    ['horizontal', 'Horizontal'],
    ['vertical', 'Vertical'],
    ['az', 'A-Z'],
  ]

  /** @type {Record<string, HTMLButtonElement>} */
  const presetBtns = {}
  for (const [key, label] of presetKeys) {
    const btn = el('button', { class: 'pill', type: 'button', dataset: { active: key === state.preset } }, label)
    btn.addEventListener('click', () => {
      state.preset = key
      state.charset = CHARSETS[key] ?? state.charset
      charsetInput.value = state.charset
      setActivePreset()
      regenerateBase()
      renderFrame()
    })
    presetBtns[key] = btn
    pillRow.append(btn)
  }

  function setActivePreset() {
    for (const [k, btn] of Object.entries(presetBtns)) btn.dataset.active = String(k === state.preset)
  }

  const toggleGroup = el('div', { class: 'toggleGroup' })
  const bgBtn = el('button', { class: 'toggle', type: 'button', dataset: { active: String(!state.invert) } }, 'Background')
  const fgBtn = el('button', { class: 'toggle', type: 'button', dataset: { active: String(state.invert) } }, 'Foreground')
  toggleGroup.append(bgBtn, fgBtn)

  function syncInvertUI() {
    bgBtn.dataset.active = String(!state.invert)
    fgBtn.dataset.active = String(state.invert)
  }

  bgBtn.addEventListener('click', () => {
    state.invert = false
    syncInvertUI()
    renderFrame()
  })
  fgBtn.addEventListener('click', () => {
    state.invert = true
    syncInvertUI()
    renderFrame()
  })

  const charsetInput = el('input', { class: 'input', value: state.charset })
  charsetInput.addEventListener('input', () => {
    state.charset = sanitizeCharset(charsetInput.value)
    state.preset = 'custom'
    setActivePreset()
    renderFrame()
  })

  const colsRange = el('input', { class: 'range', type: 'range', min: '40', max: '220', step: '1', value: String(state.cols) })
  const rowsRange = el('input', { class: 'range', type: 'range', min: '20', max: '140', step: '1', value: String(state.rows) })

  const colsValue = el('code', {}, String(state.cols))
  const rowsValue = el('code', {}, String(state.rows))

  colsRange.addEventListener('input', () => {
    state.cols = Number(colsRange.value)
    colsValue.textContent = String(state.cols)
    regenerateBase()
    renderFrame()
  })
  rowsRange.addEventListener('input', () => {
    state.rows = Number(rowsRange.value)
    rowsValue.textContent = String(state.rows)
    regenerateBase()
    renderFrame()
  })

  const fontFamilyInput = el('input', { class: 'input', value: state.fontFamily })
  fontFamilyInput.addEventListener('change', () => {
    state.fontFamily = fontFamilyInput.value
    regenerateBase()
    renderFrame()
  })

  const fontSizeRange = el('input', { class: 'range', type: 'range', min: '18', max: '220', step: '1', value: String(state.fontSizePx) })
  const fontSizeValue = el('code', {}, `${state.fontSizePx}px`)
  fontSizeRange.addEventListener('input', () => {
    state.fontSizePx = Number(fontSizeRange.value)
    fontSizeValue.textContent = `${state.fontSizePx}px`
    regenerateBase()
    renderFrame()
  })

  const animationSelect = el(
    'select',
    { class: 'select' },
    Object.values(ANIMATION_TYPES).map((t) => el('option', { value: t }, t))
  )
  animationSelect.value = state.animationType
  animationSelect.addEventListener('change', () => {
    state.animationType = animationSelect.value
    renderFrame()
  })

  const speedRange = el('input', { class: 'range', type: 'range', min: '0', max: '10', step: '0.1', value: String(state.speed) })
  const speedValue = el('code', {}, String(state.speed))
  speedRange.addEventListener('input', () => {
    state.speed = Number(speedRange.value)
    speedValue.textContent = String(state.speed)
  })

  const intensityRange = el('input', { class: 'range', type: 'range', min: '0', max: '1', step: '0.01', value: String(state.intensity) })
  const intensityValue = el('code', {}, String(state.intensity))
  intensityRange.addEventListener('input', () => {
    state.intensity = Number(intensityRange.value)
    intensityValue.textContent = String(state.intensity)
  })

  const asciiPre = el('pre', { class: 'ascii', 'aria-label': 'ASCII preview' })

  const copyBtn = el('button', { class: 'btn', type: 'button' }, 'Copy')
  const downloadBtn = el('button', { class: 'btn', type: 'button' }, 'Download .txt')

  let baseGrid = { cols: state.cols, rows: state.rows, luma: new Float32Array(state.cols * state.rows) }
  let lastAscii = ''
  let startedAt = performance.now()

  function regenerateBase() {
    const img = rasterizeText(offscreen, {
      text: state.text,
      fontFamily: state.fontFamily,
      fontSizePx: state.fontSizePx,
      fontWeight: 800,
      paddingPx: 26,
    })
    baseGrid = imageToLumaGrid(img, { cols: state.cols, rows: state.rows })
  }

  function renderFrame(now = performance.now()) {
    const t = (now - startedAt) / 1000
    const animated = animateLuma(baseGrid.luma, baseGrid.cols, baseGrid.rows, t, {
      type: state.animationType,
      speed: state.speed,
      intensity: state.intensity,
    })
    lastAscii = lumaToAscii(animated, baseGrid.cols, baseGrid.rows, { charset: state.charset, invert: state.invert })
    asciiPre.textContent = lastAscii
  }

  let raf = 0
  function tick(now) {
    if (state.animationType !== ANIMATION_TYPES.still) renderFrame(now)
    raf = requestAnimationFrame(tick)
  }

  function restartAnimationClock() {
    startedAt = performance.now()
  }

  copyBtn.addEventListener('click', async () => {
    await copyToClipboard(lastAscii)
    copyBtn.textContent = 'Copied'
    setTimeout(() => (copyBtn.textContent = 'Copy'), 900)
  })

  downloadBtn.addEventListener('click', () => {
    downloadText('ascii.txt', lastAscii)
  })

  textarea.addEventListener('input', () => {
    state.text = textarea.value
  })

  generateBtn.addEventListener('click', () => {
    state.text = textarea.value
    restartAnimationClock()
    regenerateBase()
    renderFrame()
  })

  const controls = el('div', { class: 'controls' }, [
    el('div', { class: 'fieldset' }, [
      el('div', { class: 'legend' }, 'Charset'),
      el('div', { class: 'label' }, [el('span', {}, 'Custom characters (dark→light)'), el('code', {}, String(state.charset.length))]),
      charsetInput,
    ]),
    el('div', { class: 'fieldset' }, [
      el('div', { class: 'legend' }, 'Resolution'),
      el('div', { class: 'label' }, [el('span', {}, 'Cols'), colsValue]),
      colsRange,
      el('div', { class: 'label', style: 'margin-top:10px' }, [el('span', {}, 'Rows'), rowsValue]),
      rowsRange,
    ]),
    el('div', { class: 'fieldset' }, [
      el('div', { class: 'legend' }, 'Typeface'),
      el('div', { class: 'label' }, [el('span', {}, 'Font family'), el('code', {}, 'canvas')]),
      fontFamilyInput,
      el('div', { class: 'label', style: 'margin-top:10px' }, [el('span', {}, 'Font size'), fontSizeValue]),
      fontSizeRange,
    ]),
    el('div', { class: 'fieldset' }, [
      el('div', { class: 'legend' }, 'Animation'),
      el('div', { class: 'label' }, [el('span', {}, 'Type'), el('code', {}, state.animationType)]),
      animationSelect,
      el('div', { class: 'label', style: 'margin-top:10px' }, [el('span', {}, 'Speed'), speedValue]),
      speedRange,
      el('div', { class: 'label', style: 'margin-top:10px' }, [el('span', {}, 'Intensity'), intensityValue]),
      intensityRange,
    ]),
    el('div', { class: 'actions' }, [copyBtn, downloadBtn]),
  ])

  const app = el('div', { class: 'shell' }, [
    el('div', { class: 'card topbar' }, [
      el('div', { class: 'row' }, [
        el('div', { class: 'grow' }, textarea),
        generateBtn,
      ]),
    ]),
    el('div', { class: 'card toolbar' }, [
      pillRow,
      el('div', { class: 'row', style: 'justify-content:space-between;flex-wrap:wrap' }, [
        toggleGroup,
        el('div', { class: 'hint' }, 'Tip: use “Foreground” to invert the ramp'),
      ]),
    ]),
    el('div', { class: 'grid2' }, [
      el('div', { class: 'card' }, controls),
      el('div', { class: 'card preview' }, [
        asciiPre,
        el('div', { class: 'hint' }, 'Copy exports the current frame (animated or still).'),
      ]),
    ]),
  ])

  root.replaceChildren(app)

  // First render
  regenerateBase()
  renderFrame()
  cancelAnimationFrame(raf)
  raf = requestAnimationFrame(tick)
}

