export type Measure = (text: string, face: 'name' | 'figure' | 'caption') => number

const LINE = 15
const DOUBLE_CAPTION = 30

type Layout = {
  lines: string[]
  nameLines: number
  sideways: boolean
  paddingTop: number
  paddingBottom?: number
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

function shorten(name: string, fits: (line: string) => boolean, minimum: number) {
  if (fits(name)) return name
  const letters = Array.from(name)
  let lo = minimum
  let hi = letters.length - 1
  let best = ''
  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2)
    const prefix = letters.slice(0, mid).join('').trimEnd()
    if (fits(prefix + '…')) {
      if (Array.from(prefix).length >= minimum) best = prefix + '…'
      lo = mid + 1
    } else hi = mid - 1
  }
  return best
}

export function fitCaption(text: string, name: string, width: number, height: number, measure: Measure) {
  const fits = (line: string) => measure(line, 'caption') <= width - 10
  if (fits(text)) return text
  if (fits(name)) return name
  // Keep two centred lines clear of the 30px double caption.
  if (height >= 2 * DOUBLE_CAPTION + 2 * LINE + 4) {
    const lines = wrap(name, fits, 2)
    if (lines) return lines.join('\n')
  }
  return shorten(name, fits, 1)
}

export function originalLines(labels: string[], height: number, captioned: boolean) {
  const room = height - 4 - (captioned ? 2 * LINE : 0)
  return height < 13 ? [] : labels.slice(0, Math.max(1, Math.floor(room / LINE)))
}

type Box = {
  width: number
  height: number
  captionHeight: number
  retention: boolean
  // Loss flag coordinates relative to the top left of this block.
  flag?: { left: number; top: number; bottom: number }
}

const empty: Layout = { lines: [], nameLines: 0, sideways: false, paddingTop: 0 }

export function fitBlock(labels: string[], box: Box, measure: Measure, nominalHeight = box.height): Layout {
  const { width, height, captionHeight, retention, flag } = box
  const available = height - captionHeight
  // Keep the existing row cutoffs, calculated before subtracting plot borders.
  const original = originalLines(labels, nominalHeight, captionHeight > 0)
  if (!original.length || available < (captionHeight ? LINE : 12)) return empty
  const horizontal = width - 8
  const sideways = available - 4
  const columns = Math.floor((width - 1) / LINE)
  const rows = Math.floor(available / LINE)

  function draw(lines: string[], nameLines = 1, turned = false): Layout {
    const widest = () => Math.max(...lines.map((line, i) => measure(line, i < nameLines ? 'name' : 'figure')))
    const extent = turned ? widest() : lines.length * LINE
    // Preserve the original centre unless it would put text under the caption.
    const paddingTop = captionHeight && extent + 2 * captionHeight > height ? captionHeight : 0
    const result = { lines, nameLines, sideways: turned, paddingTop }
    if (!flag) return result

    // Only move text the loss flag would actually cover.
    const top = (height + paddingTop - extent) / 2
    if (flag.bottom <= top || flag.top >= top + extent) return result
    const span = turned ? lines.length * LINE : widest()
    if (flag.left >= (width + span) / 2) return result
    const above = flag.top - captionHeight
    const below = height - flag.bottom
    if (Math.max(above, below) < LINE) return empty
    if (above > below) {
      const fit = fitBlock(labels, { width, height: flag.top, captionHeight, retention }, measure)
      return { ...fit, paddingBottom: height - flag.top }
    }
    const fit = fitBlock(labels, { width, height: below, captionHeight: 0, retention }, measure)
    return { ...fit, paddingTop: flag.bottom }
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
      const withShare = shorten(name, line => measure(line + ' ' + figures[0], 'name') <= space, 3)
      if (withShare) return draw([withShare + ' ' + figures[0]], 1, true)
    }
    const short = shorten(name, line => measure(line, 'name') <= space, 3)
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

export const captionHeight = (text: string) => text.includes('\n') ? DOUBLE_CAPTION : text ? 16 : 0
