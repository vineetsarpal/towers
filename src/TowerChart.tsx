import { Fragment, useCallback, useMemo } from 'react'
import { themeAttributes, contractFills, overrideLabel } from './theme.js'
import type { ThemeProps } from './theme.js'
import { layerReference, sharesLayer } from './layer.js'
import { recoveryLayerKey } from './recovery.js'
import type { LayerView, Tower, VerticalBlock } from './types.js'
import { formatAmount, isLayerCedant, isQuoteBlock, layerCaptions, layerKey, layerTerms, towerShapes, towerTop } from './tower.js'
import type { Shape } from './tower.js'
import { GAP, LINE, originalLines } from './labels.js'
import { useLabels } from './useLabels.js'

/** Where the highest finite limit sits when unlimited layers need room to run past it. */
export const OPEN_TOP_AT = 0.9
export const DEFAULT_PLOT_HEIGHT = 420
/** Display threshold for an exhausted annual limit. */
const EXHAUSTED_EPSILON = 1e-9

export type ScaleMode = 'amount' | 'even'

export type TowerChartProps = ThemeProps & {
  tower: Tower
  /** Fill per colour key. Pass one map to several charts so they share colours. */
  fills?: Map<string, string>
  /** The highlighted layer, as given to onSelect. */
  selectedKey?: string | null
  /** Makes layers clickable. Called with null when the selection is cleared. */
  onSelect?: (key: string | null) => void
  /** Draws a loss of this amount up the tower. */
  loss?: number | null
  /** Adds the amounts and inuring stage from a Claim story to each matching Layer. */
  recovery?: LayerView[]
  /** 'amount' draws heights to scale; 'even' gives every band the same height. */
  scale?: ScaleMode
  /** Plot height in pixels. */
  height?: number
}

export const statusClass = (status: string | null | undefined) =>
  status ? `rt-status-${status.replace(/\s+/g, '-')}` : ''

type LimitState = {
  limitLeft: number
  aggregateLimit: number
  exhausted: boolean
  prefix: string
  label: string
}

type ReinstatementState = {
  count: number
  used: number
  label: string
}

type AadState = {
  aad: number
  used: number
  left: number
  full: boolean
  label: string
}

type CoverState = {
  aad: AadState | null
  limit: LimitState | null
  dots: ReinstatementState | null
}

function coverState(view: LayerView | undefined, isXol: boolean): CoverState | null {
  if (!view || !isXol) return null

  const { limitLeft, reinstatementsUsed: used } = view.after
  const { aggregateLimit, reinstatements: count = 0 } = view
  let limit: LimitState | null = null
  if (limitLeft != null && aggregateLimit != null && aggregateLimit > 0) {
    const exhausted = limitLeft <= EXHAUSTED_EPSILON
    limit = {
      limitLeft,
      aggregateLimit,
      exhausted,
      prefix: exhausted ? 'Exhausted. ' : '',
      label: `${formatAmount(limitLeft)} of ${formatAmount(aggregateLimit)} annual limit left`,
    }
  }
  const dots = count > 0 ? { count, used, label: `${used} of ${count} reinstatements used` } : null
  let bucket: AadState | null = null
  const { aad } = view
  if (aad !== undefined && aad > 0) {
    const left = Math.max(0, Math.min(aad, view.after.aadLeft))
    const absorbed = aad - left
    const full = left <= EXHAUSTED_EPSILON
    const label = full ? 'AAD used up' : `${formatAmount(absorbed)} of ${formatAmount(aad)} AAD absorbed`
    bucket = { aad, used: absorbed, left, full, label }
  }
  return limit || dots || bucket ? { limit, dots, aad: bucket } : null
}

function recoveryLabel(view: LayerView, cover: CoverState | null) {
  const { limitLeft, reinstatementsUsed } = view.after
  const limit = cover?.limit
  const annualLimit = limit?.label ?? (limitLeft === null ? 'No aggregate limit' : `${formatAmount(limitLeft)} limit left`)
  const reinstatements = cover?.dots?.label ?? `${reinstatementsUsed} reinstatements used`
  const riskPayment = view.paidForRisk === view.paid ? '' : ` ${formatAmount(view.paidForRisk)} paid for this risk.`
  const ourShare = view.ourShare === undefined ? '' : ` ${formatAmount(view.ourShare)} Our share.`
  const aad = cover?.aad ? ` ${cover.aad.label}.` : ''
  const summary = `${limit?.prefix ?? ''}${formatAmount(view.paid)} paid of ${formatAmount(view.input)} seen. ${annualLimit}, ${reinstatements}.${riskPayment}${ourShare}${aad}`
  const lineSummary = view.byLine?.length
    ? `Lines: ${view.byLine.map(({ reinsurer, amount }) => `${reinsurer} ${formatAmount(amount)}`).join(', ')}.`
    : undefined
  return { summary, lineSummary }
}

function LimitGauge({ limit }: { limit: LimitState }) {
  const { limitLeft, aggregateLimit, prefix, label } = limit
  const value = Math.max(0, Math.min(aggregateLimit, limitLeft))
  return (
    <span
      className="rt-limit-gauge"
      role="meter"
      aria-label={`${prefix}${label}`}
      aria-valuemin={0}
      aria-valuemax={aggregateLimit}
      aria-valuenow={value}
    >
      <span className="rt-gauge-fill" style={{ width: `${value / aggregateLimit * 100}%` }} />
    </span>
  )
}

function ReinstatementDots({ count, used, label }: ReinstatementState) {
  return (
    <span className="rt-reinstatement-dots" role="img" aria-label={label}>
      {Array.from({ length: count }, (_, i) => (
        <span key={i} className={i < used ? 'rt-dot rt-dot-filled' : 'rt-dot'} />
      ))}
    </span>
  )
}

function AadBucket({ aad, used, label }: AadState) {
  return (
    <span
      className="rt-aad-bucket"
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={aad}
      aria-valuenow={used}
    >
      <span className="rt-aad-fill" style={{ height: `${used / aad * 100}%` }} />
    </span>
  )
}

function RecoveryOverlay({ shape, view, y, label, fit, pixels }: {
  fit: { textTop: number; textBottom: number; noteFits: boolean } | undefined
  pixels: number
  shape: Shape
  view: LayerView
  y: (amount: number | null) => number
  label: string
}) {
  const bottom = y(shape.from)
  const height = y(shape.to) - bottom
  if (height <= 0) return null

  const percent = (amount: number) => Math.max(0, Math.min(100, (y(amount) - bottom) / height * 100))
  const xol = shape.block.layerType === 'XOL'
  const attachment = shape.block.lowerLimit
  const aadTop = attachment + Math.max(0, view.absorbedByAad)
  const paidTop = aadTop + Math.max(0, view.paid)
  const parts = xol ? [
    { name: 'aad', from: attachment, to: aadTop },
    { name: 'paid', from: aadTop, to: paidTop },
    { name: 'blocked', from: paidTop, to: paidTop + Math.max(0, view.blockedByLimit), text: 'limit used up' },
  ] : [{ name: 'paid', from: 0, to: view.input }]
  const input = percent(view.input)

  return (
    <span className={xol ? 'rt-recovery-overlay' : 'rt-recovery-overlay rt-recovery-proportional'}>
      {parts.map(({ name, from, to, text }) => {
        const start = percent(from)
        const size = percent(to) - start
        // The note sits at the bottom of the blocked area. Its accessible summary stays.
        const edge = (1 - start / 100) * pixels
        const room = !fit || (fit.noteFits && size * pixels / 100 >= 14 &&
          (edge <= fit.textTop || edge - 14 >= fit.textBottom))
        return size > 0 && (
          <span
            key={name}
            className={`rt-recovery-part rt-recovery-${name}`}
            style={{ bottom: `${start}%`, height: `${size}%` }}
            role="img"
            aria-label={label}
          >
            {room && text}
          </span>
        )
      })}
      {xol && <span className="rt-recovery-input" style={{ bottom: `${input}%`, marginBottom: input === 100 ? -1 : undefined }} />}
    </span>
  )
}

export default function TowerChart({ selectedKey = null, ...props }: TowerChartProps) {
  return <Chart {...props} highlightedKeys={selectedKey === null ? null : new Set([selectedKey])} />
}

export function Chart({
  theme,
  mode,
  sharedFills,
  tower,
  fills,
  highlightedKeys,
  onSelect,
  loss = null,
  recovery,
  scale = 'amount',
  height: HEIGHT = DEFAULT_PLOT_HEIGHT,
}: Omit<TowerChartProps, 'selectedKey'> & {
  sharedFills?: ReturnType<typeof contractFills>
  highlightedKeys: Set<string> | null
}) {
  const attrs = themeAttributes({ theme, mode })
  const shapes = useMemo(() => towerShapes(tower), [tower])
  const directMatches = highlightedKeys === null ? [] : shapes.filter(({ block }) =>
    (!block.isRetention || isLayerCedant(block)) && highlightedKeys.has(layerKey(block)))
  const recoveryFor = useMemo(() => {
    const byLayer = new Map(recovery?.map((view) => [recoveryLayerKey(view), view]))
    return (block: VerticalBlock) =>
      block.isRetention && !isLayerCedant(block) ? undefined : byLayer.get(recoveryLayerKey(block))
  }, [recovery])
  const captions = useMemo(() => layerCaptions(shapes, recoveryFor), [shapes, recoveryFor])
  const ownFills = useMemo(() => fills ?? sharedFills ?? contractFills([tower]), [fills, sharedFills, tower])
  const top = towerTop(tower)
  const hasOpenTop = tower.unlimitedBands.length > 0
  const finiteTop = top === 0 ? 0 : hasOpenTop ? OPEN_TOP_AT : 1
  // Give finite recovery amounts on open-ended Layers room beyond the last finite tick.
  const openRecoveries = captions.filter((c) => c.to === null && c.recovery)
  const openRecoveryTop = Math.max(
    top,
    top === 0 && openRecoveries.length > 0 ? loss ?? 0 : 0,
    ...openRecoveries.map((c) => c.recovery?.input ?? 0),
  )

  const limits = useMemo(
    () => [...new Set([0, ...tower.bands.flatMap((b) => [b.hyFrom, b.hyTo ?? 0])])].sort((a, b) => a - b),
    [tower],
  )

  /** Amount → height up the plot, 0 to 1. */
  const y = useCallback((amount: number | null): number => {
    if (amount === null) return 1
    if (amount > top && openRecoveryTop > top) {
      return finiteTop + (1 - finiteTop) * (Math.min(amount, openRecoveryTop) - top) / (openRecoveryTop - top)
    }
    if (top === 0) return 0
    if (scale === 'amount') return (Math.min(amount, top) / top) * finiteTop
    // Even bands: every band gets the same height, whatever its size.
    const i = limits.findIndex((l) => l >= amount)
    if (i <= 0) return i === 0 ? 0 : finiteTop
    const lower = limits[i - 1]
    const within = (amount - lower) / (limits[i] - lower)
    return ((i - 1 + within) / (limits.length - 1)) * finiteTop
  }, [finiteTop, limits, openRecoveryTop, scale, top])

  // Axis labels at the attachment points, skipping any that would collide.
  const ticks: { amount: number; at: number }[] = []
  for (const amount of limits) {
    const at = y(amount)
    const last = ticks[ticks.length - 1]
    if (!last || (at - last.at) * HEIGHT >= 16) ticks.push({ amount, at })
  }

  const lossTop = top || openRecoveryTop
  const lossAt = loss !== null && lossTop > 0 ? y(Math.min(loss, lossTop)) : null
  const { plot, labels: fitted, under, blockText } = useLabels(shapes, captions, y, HEIGHT)

  return (
    <div className="rt-chart" {...attrs}>
      <div className="rt-axis" style={{ height: HEIGHT }} aria-hidden>
        {ticks.map((t) => (
          <span key={t.amount} className="rt-tick" style={{ bottom: `${t.at * 100}%` }}>
            {formatAmount(t.amount)}
          </span>
        ))}
        {hasOpenTop && <span className="rt-tick rt-tick-open">no limit</span>}
      </div>

      <div ref={plot} className="rt-plot" style={{ height: HEIGHT }} onClick={onSelect && (() => onSelect(null))}>
        {ticks.map(t => (
          <span key={t.amount} aria-hidden className="rt-gridline" style={{ bottom: `${t.at * 100}%` }} />
        ))}
        {shapes.map((shape) => {
          const { block } = shape
          const bottom = y(shape.from)
          const height = y(shape.to) - bottom
          const key = layerKey(block)
          const view = recoveryFor(block)
          const caption = under.get(shape)
          const { full: labels, forHeading } = blockText.get(shape)!
          const fit = fitted?.blocks.get(shape)
          const lines = fit?.lines ?? originalLines(forHeading().visible, height * HEIGHT, Boolean(caption))
          const heading = caption && fitted?.headings.get(caption)
          const missingTerms = heading !== undefined && heading !== caption?.text ? layerTerms(block) : null
          const pixels = height * HEIGHT - GAP
          const fade = fit?.textTop ?? (pixels - lines.length * LINE) / 2
          const style = {
            '--_rt-fade': shape.to === null ? `${Math.max(0, fade)}px` : undefined,
            paddingTop: fit?.paddingTop || undefined,
            left: `${shape.x0 * 100}%`,
            width: `${(shape.x1 - shape.x0) * 100}%`,
            bottom: `${bottom * 100}%`,
            height: `${height * 100}%`,
          }
          const missing = lines.join(' ') !== labels.join(' ')
          const layerCedant = isLayerCedant(block)
          const filler = block.isRetention && !layerCedant
          const hideDrawn = missing && (filler || !onSelect)
          const drawn = lines.map((line, i) => (
            <span key={i} aria-hidden={hideDrawn || undefined} className={fit && i < fit.nameLines ? 'rt-name' : undefined}>
              {line}
            </span>
          ))
          const text = (
            <>
              {fit?.sideways ? <span className="rt-sideways">{drawn}</span> : drawn}
              {hideDrawn && <span className="rt-sr-only">{labels.join(' ')}</span>}
            </>
          )
          const openTop = shape.to === null ? ' is-open-top' : ''
          if (filler) {
            return (
              <div key={shape.id} className={`rt-shape is-retention${openTop}`} style={style} title={labels[0]}>
                {text}
              </div>
            )
          }
          const pressed = highlightedKeys?.has(key) ?? false
          const highlighted = pressed || directMatches.some(match => sharesLayer(block, match.block))
          const state = highlightedKeys === null ? '' : highlighted ? ' is-selected' : ' is-dimmed'
          const appearance = layerCedant ? 'is-retention' : statusClass(block.lineStatus)
          const cover = coverState(view, block.layerType === 'XOL')
          const { summary, lineSummary } = view ? recoveryLabel(view, cover) : {}
          const fill = layerCedant ? undefined : ownFills.get(block.colorKey)
          const titleLines = shape.riskShare ? labels : [block.layerName, ...labels]
          const layer = {
            'data-rt-label': typeof fill === 'string' ? overrideLabel(fill, attrs['data-rt-theme']) : undefined,
            className: `rt-shape ${appearance}${isQuoteBlock(block) ? ' rt-quote' : ''}${state}${openTop}${view ? ' rt-shape-recovery' : ''}${cover?.limit?.exhausted ? ' rt-exhausted' : ''}`,
            style: { ...style, '--_rt-fill': typeof fill === 'number' ? `var(--_rt-fill-${fill + 1})` : fill },
            title: [...titleLines, missingTerms ?? undefined, summary, lineSummary].filter((v, i, all) => v !== undefined && all.indexOf(v) === i).join('\n'),
          }
          const overlay = view && summary && <RecoveryOverlay shape={shape} view={view} y={y} label={summary} pixels={pixels} fit={fit} />
          if (!onSelect) {
            return (
              <div key={shape.id} {...layer}>
                {text}
                {overlay}
              </div>
            )
          }
          const accessibleName = layerCedant ? `${block.layerName ?? layerReference(block)}, ${labels[0]}` : missing ? labels.join(' ') : undefined
          return (
            <button
              key={shape.id}
              type="button"
              {...layer}
              aria-label={shape.riskShare ? layer.title.replaceAll('\n', ' ') : view ? layer.title : accessibleName}
              aria-pressed={pressed}
              onClick={(e) => {
                e.stopPropagation()
                onSelect(pressed ? null : key)
              }}
            >
              {text}
              {overlay}
            </button>
          )
        })}

        {captions.map((c) => {
          const heading = fitted?.headings.get(c) ?? c.text
          const at = y(c.to)
          const markInside = lossAt !== null && lossAt >= at && (lossAt - at) * HEIGHT < 18
          const width = `${(c.x1 - c.x0) * 100}%`
          const turned = fitted?.sideways.has(c)
          const tight = fitted?.tight.has(c) ? ' rt-caption-tight' : ''
          const captionClass = turned ? ' rt-caption-sideways' : tight
          const captionWidth = `calc(${width} - 6px)`
          const bottom = `${at * 100}%`
          const left = `${c.x0 * 100}%`
          const right = `${(1 - c.x1) * 100}%`
          const cover = coverState(c.recovery, c.isXol === true)
          const aboveLimit = c.recovery?.aboveLimit ?? 0
          // A marker moved inside to clear the gross loss flag shares the caption's row.
          const shareRow = cover !== null && markInside && aboveLimit > 0
          const badge = c.recovery && (
            <span className="rt-recovery-stage" role="img" aria-label={`Inuring stage ${c.recovery.inuringStage}`}>
              {c.recovery.inuringStage}
            </span>
          )
          // Risk captions are already included in each block’s accessible text.
          const caption = !heading && !badge ? (c.riskShare ? null : <span className="rt-sr-only">{c.text}</span>) : (
            <span className={'rt-caption' + (cover ? ' rt-caption-status-row' : '') + captionClass} style={shareRow ? undefined : { maxWidth: turned ? undefined : captionWidth, bottom, left }}>
              {cover ? (
                <>
                  <span className="rt-caption-status">
                    {badge}
                    {cover.limit && <LimitGauge limit={cover.limit} />}
                    {cover.dots && <ReinstatementDots {...cover.dots} />}
                    {cover.aad && <AadBucket {...cover.aad} />}
                    {cover.limit?.exhausted && <span className="rt-recovery-exhausted">Exhausted</span>}
                  </span>
                  <span className="rt-caption-label">{c.text}</span>
                </>
              ) : <>
                {badge}
                {!c.riskShare && heading === c.text ? c.text : (
                  <>
                    <span aria-hidden className="rt-heading">{heading}</span>
                    {!c.riskShare && <span className="rt-sr-only">{c.text}</span>}
                  </>
                )}
              </>}
            </span>
          )
          const marker = aboveLimit > 0 && (
            <span
              className={`rt-recovery-above${markInside ? ' rt-recovery-above-inside' : ''}`}
              style={shareRow ? undefined : { maxWidth: width, bottom, right }}
            >
              ↑ {formatAmount(aboveLimit)} above
            </span>
          )
          if (shareRow) return (
            <span key={c.key} className={'rt-caption-row' + tight} style={{ width: captionWidth, bottom, left }}>
              {caption}
              {marker}
            </span>
          )
          return (
            <Fragment key={c.key}>
              {caption}
              {marker}
            </Fragment>
          )
        })}

        {lossAt !== null && loss !== null && (
          <div className={recovery ? 'rt-loss rt-loss-gross' : 'rt-loss'} style={{ height: `${lossAt * 100}%` }}>
            <span className="rt-loss-flag">
              {recovery ? 'Gross loss' : 'Loss'} {formatAmount(loss)}
              {loss > lossTop ? `, ${formatAmount(loss - lossTop)} above the tower` : ''}
            </span>
          </div>
        )}
      </div>
    </div>
  )
}
