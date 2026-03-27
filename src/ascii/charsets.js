export const CHARSETS = {
  classic: ' .:-=+*#%@',
  dots: ' .·•●',
  blocks: ' ░▒▓█',
  geometric: ' .oO0@',
  simple: ' .:+#',
  box: ' ─│┌┐└┘├┤┬┴┼',
  horizontal: ' ▁▂▃▄▅▆▇█',
  vertical: ' ▏▎▍▌▋▊▉█',
  az: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
}

export function sanitizeCharset(raw) {
  const trimmed = (raw ?? '').replace(/\s+/g, '')
  const seen = new Set()
  const out = []
  for (const ch of trimmed) {
    if (seen.has(ch)) continue
    seen.add(ch)
    out.push(ch)
  }
  return out.join('')
}

