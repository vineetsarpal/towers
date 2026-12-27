import type { Shape } from './tower.js'

export type Measure = (text: string, face: 'name' | 'figure' | 'caption') => number

// These sizes mirror the line heights and padding in styles.css.
export const LINE = 15
export const GAP = 2
export const CAPTION = 2 + 14
export const CAPTION_INSET = 3
export const CAPTION_PADDING = 2 * 2
export const SIDEWAYS_WIDTH = 14 + 1 // line height and left inset
export const BADGE_SIZE = 14
export const BADGE_PADDING = 2 * 2
export const BADGE_GAP = 4
const DOUBLE_CAPTION = CAPTION + 14
/** Blank space above the letters of a line, which a caption may cover. */
const LEADING = 3
/** The fewest letters worth drawing before an ellipsis. */
const MIN_LETTERS = 3

type Layout = {
  lines: string[]
  nameLines: number
  sideways: boolean
  paddingTop: number
}

function wrap(name: string, fits: (line: string) => boolean, limit: number) {
  const lines: string[] = []
  for (const word of name.trim().split(/\s+/)) {
    const last = lines.length - 1
    if (last >= 0 && fits(lines[last] + ' ' + word)) lines[last] += ' ' + word
    else if (lines.length < limit && fits(word)) lines.push(word)
    else return null
  }
  return lines
}

/** The first letters of a name, without part of a word that holds a digit: 10M must not become 1…. */
function start(name: string, length: number) {
  const prefix = Array.from(name).slice(0, length).join('')
  const wordStart = prefix.lastIndexOf(' ') + 1
  const word = name.slice(wordStart).split(' ')[0]
  const whole = prefix.length >= wordStart + word.length
  return (whole || !/\d/.test(word) ? prefix : prefix.slice(0, wordStart)).trimEnd()
}

function shorten(name: string, fits: (line: string) => boolean) {
  if (fits(name)) return name
  const letters = Array.from(name)
  let lo = MIN_LETTERS
  let hi = letters.length - 1
  let best = ''
  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2)
    const prefix = start(name, mid)
    if (fits(prefix + '…')) {
      if (Array.from(prefix).length >= MIN_LETTERS) best = prefix + '…'
      lo = mid + 1
    } else hi = mid - 1
  }
  return best
}

export function fitCaption(text: string, name: string, width: number, height: number, measure: Measure, risk?: Shape['riskShare']) {
  const fits = (line: string) => measure(line, 'caption') <= width - 2 * CAPTION_INSET - CAPTION_PADDING
  if (fits(text)) return text
  if (risk) return [risk.short, risk.percent].find(fits) ?? ''
  if (fits(name)) return name
  // Keep two centred lines clear of the 30px double caption.
  if (height >= 2 * DOUBLE_CAPTION + 2 * LINE + 4) {
    const lines = wrap(name, fits, 2)
    if (lines) return lines.join('\n')
  }
  return shorten(name, fits)
}

export function originalLines(labels: string[], height: number, captioned: boolean) {
  const room = height - 4 - (captioned ? 2 * LINE : 0)
  return height < 13 ? [] : labels.slice(0, Math.max(1, Math.floor(room / LINE)))
}

type Box = {
  width: number
  height: number
  /** The block's Layer has a caption. */
  captioned: boolean
  /** Height of the caption over this block, or 0 if it stops short of the block. */
  captionHeight: number
  retention: boolean
  risk?: Shape['riskShare']
}

const empty: Layout = { lines: [], nameLines: 0, sideways: false, paddingTop: 0 }

export function fitBlock(labels: string[], box: Box, measure: Measure, nominalHeight = box.height): Layout {
  const { width, height, captioned, captionHeight, retention } = box
  const covered = captionHeight && captionHeight - LEADING
  const available = height - covered
  // Keep the existing row cutoffs, calculated before subtracting the transparent border.
  const original = originalLines(labels, nominalHeight, captioned)
  if (!original.length || available < (captionHeight ? LINE : 12)) return empty
  const horizontal = width - GAP - 6
  const sideways = nominalHeight - captionHeight - 4
  // The blank space beside a sideways line's letters may reach 1px into the gap.
  const columns = Math.floor((width - 1) / LINE)
  const rows = Math.floor(available / LINE)

  function draw(lines: string[], nameLines = 1, turned = false): Layout {
    const widest = () => Math.max(...lines.map((line, i) => measure(line, i < nameLines ? 'name' : 'figure')))
    const extent = turned ? widest() : lines.length * LINE
    // Preserve the original centre unless it would put text under the caption.
    const clear = turned ? captionHeight : covered
    const paddingTop = extent + 2 * clear > height ? clear : 0
    return { lines, nameLines, sideways: turned, paddingTop }
  }

  if (box.risk) {
    if (rows >= 2 && measure(labels[0], 'name') <= horizontal && measure(box.risk.full, 'figure') <= horizontal) {
      return draw(labels)
    }
    for (const line of [box.risk.short, box.risk.percent]) {
      const length = measure(line, 'name')
      if (length <= horizontal) return draw([line])
      if (columns >= 1 && length <= sideways) return draw([line], 1, true)
    }
    return empty
  }

  if (original.every((line, i) => measure(line, i ? 'figure' : 'name') <= horizontal)) return draw(original)

  const [name, ...figures] = retention ? labels[0].split(' ') : original
  const wrapped = wrap(name, line => measure(line, 'name') <= horizontal, 3)

  // Try every complete layout before dropping the last figure.
  for (let count = figures.length; count >= 0; count--) {
    const rest = figures.slice(0, count)
    if (wrapped && wrapped.length + count <= rows &&
        rest.every(line => measure(line, 'figure') <= horizontal)) {
      return draw([...wrapped, ...rest], wrapped.length)
    }
    const together = [name, ...rest].join(' ')
    if (columns >= 1 && measure(together, 'name') <= sideways) return draw([together], 1, true)
    const second = rest.join(' ')
    if (columns >= 2 && count && measure(name, 'name') <= sideways &&
        measure(second, 'figure') <= sideways) return draw([name, second], 1, true)
  }

  function abbreviated(turned: boolean) {
    const space = turned ? sideways : horizontal
    const capacity = turned ? columns : rows
    if (capacity < 1) return empty
    if (turned && capacity === 1 && figures[0]) {
      const withShare = shorten(name, line => measure(line + ' ' + figures[0], 'name') <= space)
      if (withShare) return draw([withShare + ' ' + figures[0]], 1, true)
    }
    const short = shorten(name, line => measure(line, 'name') <= space)
    if (!short) return empty
    const lines = [short]
    for (const figure of figures) {
      if (lines.length >= capacity || measure(figure, 'figure') > space) break
      lines.push(figure)
    }
    return draw(lines, 1, turned)
  }

  const across = abbreviated(false)
  const up = abbreviated(true)
  const shown = (layout: Layout) => layout.lines[0]?.split('…')[0].length ?? 0
  return shown(up) > shown(across) ||
    (shown(up) === shown(across) && up.lines.length > across.lines.length) ? up : across
}

export const captionHeight = (text: string) => text.includes('\n') ? DOUBLE_CAPTION : text ? CAPTION : 0
