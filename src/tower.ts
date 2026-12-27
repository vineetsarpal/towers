import { contractFills, palettes, validTheme } from './theme.js'
import type { ThemeProps } from './theme.js'
import { layerKey, layerReference } from './layer.js'
import type { LayerTerms, LayerView, Tower, VerticalBlock } from './types.js'

// ─── Formatting ───────────────────────────────────────────────────────────────

const trim = (n: number, digits: number) => String(Number(n.toFixed(digits)))

/** 2500000 → "2.5M". Amounts under a thousand stay exact. */
export function formatAmount(n: number): string {
  const abs = Math.abs(n)
  if (abs >= 1e9) return `${trim(n / 1e9, 2)}B`
  if (abs >= 1e6) return `${trim(n / 1e6, 2)}M`
  if (abs >= 1e3) return `${trim(n / 1e3, 1)}K`
  return trim(n, 2)
}

export const formatPercent = (n: number) => `${trim(n, 2)}%`

export const LAYER_TYPE_NAMES: Record<string, string> = {
  QSR: 'Quota share',
  SPL: 'Surplus',
  FAC: 'Facultative',
  XOL: 'Excess of loss',
}

export const BASIS_NAMES: Record<string, string> = {
  EVT: 'per event',
  CLM: 'per claim',
  RSK: 'per risk',
  AGR: 'aggregate',
}

export const PROTECTION_NAMES: Record<string, string> = {
  ALL: 'Whole risk',
  FGR: 'From gross',
  RET: 'Retention only',
}

/** "150 xs 250 xs 80 per event": limit, attachment, annual aggregate deductible, basis. */
export function layerTerms(l: LayerTerms): string | null {
  if (l.layerType === 'SPL' && l.upperLimit != null) {
    return `limits ${formatAmount(l.lowerLimit)} to ${formatAmount(l.upperLimit)}`
  }
  if (l.layerType !== 'XOL') return null
  const limit = l.upperLimit == null ? 'Unlimited' : formatAmount(l.upperLimit - l.lowerLimit)
  const aad = l.aad ? ` xs ${formatAmount(l.aad)}` : ''
  const basis = l.accumulateBasis ? ` ${BASIS_NAMES[l.accumulateBasis] ?? l.accumulateBasis}` : ''
  return `${limit} xs ${formatAmount(l.lowerLimit)}${aad}${basis}`
}

export const OTHER_REINSURERS = 'Other reinsurers'

export function reinsurerLabel(block: VerticalBlock): string | null {
  return block.blockKind === 'otherReinsurers' ? OTHER_REINSURERS : block.reinsurer
}

export function isQuoteBlock(block: VerticalBlock): boolean {
  return block.blockKind === 'line' &&
    (block.lineStatus === 'indication' || block.lineStatus === 'quoted')
}

/** Identifies a reinsurer-viewpoint cedant block that belongs to a Layer, excluding retention fillers. */
export function isLayerCedant(block: VerticalBlock): boolean {
  return block.blockKind === 'cedant' && block.contractRef != null
}

type RiskShare = { caption: string; full: string; short: string; percent: string }

function riskShare(b: VerticalBlock) {
  if (b.isRetention || b.blockKind === 'cedant' || !(b.cededShare > 0) ||
      (b.layerType !== 'QSR' && b.layerType !== 'FAC')) return

  const percent = formatPercent(b.cededShare)
  const type = b.layerType === 'QSR' ? 'QS' : 'FAC'
  const full = `${percent} of the risk`
  const caption = `${b.layerName ?? layerReference(b)}, ${full}`
  return { caption, full, short: `${type} ${percent}`, percent }
}

/** The lines written inside a block, most important first. */
export function blockLines(source: VerticalBlock | Shape): string[] {
  const { block: b, riskShare } = 'block' in source ? source : { block: source, riskShare: undefined }
  if (b.isRetention) return [b.share < 99.995 ? `Retention ${formatPercent(b.share)}` : 'Retention']
  const reinsurer = reinsurerLabel(b)
  if (reinsurer) {
    const lines = [reinsurer, formatPercent(b.share)]
    if (isQuoteBlock(b) && b.lineStatus) lines.push(b.lineStatus)
    return lines
  }

  const lines = [b.layerRef ? `${b.layerName} (${b.layerRef})` : (b.layerName ?? 'Layer')]
  if (riskShare) return [b.layerName ? lines[0] : layerReference(b), riskShare.full]
  const terms = layerTerms(b)
  if (terms) lines.push(terms)

  const share = b.participationShare
  if (b.layerType === 'XOL') {
    if (b.cededShare < 100) lines.push(`Placed at ${formatPercent(b.cededShare)}`)
  } else {
    if (share != null && share !== 100) lines.push(formatPercent(share))
    if (b.layerType === 'QSR' || (b.order != null && b.order < 100)) {
      lines.push(`Placed at ${formatPercent(b.cededShare)}`)
    }
  }
  return lines
}

// ─── Geometry ─────────────────────────────────────────────────────────────────

export { layerKey }

export type Shape = {
  id: string
  block: VerticalBlock
  riskShare?: RiskShare
  from: number
  /** null: no upper limit, drawn to the top of the tower. */
  to: number | null
  x0: number
  x1: number
}

const same = (a: number, b: number) => Math.abs(a - b) < 1e-9

/**
 * The rectangles to draw. The engine cuts every layer at each band boundary;
 * this joins the pieces of one layer back together.
 */
export function towerShapes(tower: Tower): Shape[] {
  const shapes: Shape[] = []
  const idOf = (b: VerticalBlock) => {
    if (isLayerCedant(b)) return `cedant|${layerKey(b)}`
    if (b.isRetention) return JSON.stringify(['retention', b.contractRef])
    return JSON.stringify([layerKey(b), b.reinsurer, b.blockKind, b.lineStatus])
  }

  const bands = [...tower.unlimitedBands, ...tower.bands]
  const hasSurplus = bands.some(band => band.verticalBlocks.some(b => b.layerType === 'SPL'))
  for (const band of bands) {
    for (const block of band.verticalBlocks) {
      if (!block.isPrimary) continue
      const [x0, x1] = block.xSpan
      const kind = idOf(block)
      const below = band.isUnlimited
        ? undefined
        : shapes.find(
            (s) => s.to === band.hyFrom &&
              idOf(s.block) === kind && same(s.x0, x0) && same(s.x1, x1),
          )
      if (below) below.to = band.hyTo
      else {
        const risk = hasSurplus ? undefined : riskShare(block)
        shapes.push({
          id: `${kind}|${band.isUnlimited ? 'u' : band.hyFrom}|${x0}`,
          block,
          ...(risk && { riskShare: risk }),
          from: band.hyFrom,
          to: band.isUnlimited ? null : band.hyTo,
          x0,
          x1,
        })
      }
    }
  }
  return shapes
}

export type Caption = {
  key: string
  text: string
  x0: number
  x1: number
  to: number | null
  recovery?: LayerView
  isXol?: boolean
  riskShare?: RiskShare
}

/**
 * Captions sit above reinsurer blocks, or cedant blocks if there are no reinsurer blocks.
 */
export function layerCaptions(shapes: Shape[], recoveryFor?: (block: VerticalBlock) => LayerView | undefined): Caption[] {
  const captions = new Map<string, Caption>()
  const cedantCaptions = new Map<string, Caption>()
  for (const { block, x0, x1, to, riskShare } of shapes) {
    const recovery = recoveryFor?.(block)
    const target = isLayerCedant(block) ? cedantCaptions : recovery || reinsurerLabel(block) ? captions : null
    if (!target) continue
    const key = layerKey(block)
    const caption = target.get(key)
    if (caption) {
      // A shared key can group different Layers. Keep only a label they agree on.
      if (caption.riskShare?.caption !== riskShare?.caption || caption.riskShare?.short !== riskShare?.short) {
        delete caption.riskShare
      }
      caption.x0 = Math.min(caption.x0, x0)
      caption.x1 = Math.max(caption.x1, x1)
      if (recovery) caption.to = to === null || caption.to === null ? null : Math.max(caption.to, to)
    } else {
      const terms = layerTerms(block)
      const name = terms ? `${block.layerName}, ${terms}` : (block.layerName ?? layerReference(block))
      target.set(key, {
        ...(riskShare && { riskShare }),
        key, text: name, x0, x1, to,
        ...(recovery && { recovery, isXol: block.layerType === 'XOL' }),
      })
    }
  }
  for (const [key, caption] of cedantCaptions) {
    if (!captions.has(key)) captions.set(key, caption)
  }
  for (const caption of captions.values()) {
    if (caption.riskShare) caption.text = caption.riskShare.caption
  }
  return [...captions.values()]
}

/** The highest finite amount drawn, or 0 when the tower has only unlimited layers. */
export const towerTop = (tower: Tower) => Math.max(0, ...tower.bands.map((b) => b.hyTo ?? 0))

// ─── Colour ───────────────────────────────────────────────────────────────────

/** Returns fixed hex fills unless a Contract supplies its own colour. Auto uses light. */
export function assignFills(towers: Tower[], options: ThemeProps = {}): Map<string, string> {
  const palette = palettes[validTheme(options.theme)][options.mode === 'dark' ? 'dark' : 'light']
  return new Map(Array.from(contractFills(towers), ([key, fill]) =>
    [key, typeof fill === 'number' ? palette[fill] : fill]))
}
