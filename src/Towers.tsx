import { useMemo, useState } from 'react'
import { themeAttributes, contractFills } from './theme.js'
import type { ThemeProps } from './theme.js'
import { Chart, DEFAULT_PLOT_HEIGHT, OPEN_TOP_AT, statusClass } from './TowerChart.js'
import type { ScaleMode } from './TowerChart.js'
import { layerReference } from './layer.js'
import { layerViews } from './recovery.js'
import { isLayerCedant, isQuoteBlock, layerKey, OTHER_REINSURERS, towerTop } from './tower.js'
import type { RecoveryStory, RiskTowers, Tower, TowersResponse } from './types.js'

export type TowersLayout = 'stacked' | 'side-by-side'

export type TowersProps = ThemeProps & {
  /** The towers response as the backend returned it. */
  data: TowersResponse
  /** Stack risks by default, or compare matching towers in columns. */
  layout?: TowersLayout
  /** Show only this risk. By default every risk in the response is drawn. */
  riskId?: string
  /** Controls the highlighted layer. Leave out to let the component keep its own selection. */
  selectedKey?: string | null
  /** Called when a layer is clicked, or with null when the selection is cleared. */
  onSelect?: (key: string | null, risk: RiskTowers) => void
  /** Draws a loss of this amount up every tower. */
  loss?: number | null
  /** Adds Claim story amounts and inuring stages to the towers for each Risk. */
  story?: RecoveryStory
  /** Draws the Claim story through this Step, inclusive. */
  untilStep?: number
  scale?: ScaleMode
  /** Plot height of each tower, in pixels. Side by side, the tallest tower on each scale gets this height. */
  height?: number
  /** Set false to hide the legend. */
  legend?: boolean
  className?: string
}

const STATUSES = ['signed', 'firm order', 'quoted', 'indication']

function Legend({ towers }: { towers: Tower[] }) {
  const { statuses, quotes, hasOtherReinsurers } = useMemo(() => {
    const seen = new Set<string>()
    const quotes = new Set<string>()
    let hasOtherReinsurers = false
    for (const tower of towers) {
      for (const band of [...tower.unlimitedBands, ...tower.bands]) {
        for (const block of band.verticalBlocks) {
          if (block.blockKind === 'otherReinsurers') hasOtherReinsurers = true
          if (block.lineStatus) {
            seen.add(block.lineStatus)
            if (isQuoteBlock(block)) quotes.add(block.lineStatus)
          }
        }
      }
    }
    return { statuses: STATUSES.filter((s) => seen.has(s)), quotes, hasOtherReinsurers }
  }, [towers])

  return (
    <div className="rt-legend">
      <span>
        <span className="rt-swatch is-retention" /> kept by the cedant
      </span>
      {hasOtherReinsurers && (
        <span><span className="rt-swatch" /> {OTHER_REINSURERS}</span>
      )}
      {statuses.map((s) => (
        <span key={s}>
          <span className={`rt-swatch ${statusClass(s)}${quotes.has(s) ? ' rt-quote' : ''}`} /> {s}
        </span>
      ))}
      <span className="rt-legend-note">Width is share of the risk, height is amount.</span>
    </div>
  )
}

function compareRisks(risks: RiskTowers[], plotHeight = DEFAULT_PLOT_HEIGHT) {
  const towers = risks.flatMap(risk => risk.towers)
  const references = new Map<string, string>()
  const keysByColumn: Set<string>[] = []
  type Row = { gridRow: number; maxima: Map<string | null, number>; retentionTop: number }
  const rows = new Map<string, Row[]>()
  let nextRow = risks.length > 1 ? 2 : 1

  const columns = risks.map(risk => {
    const keys = new Set<string>()
    keysByColumn.push(keys)
    const counts = new Map<string, number>()
    return risk.towers.map(tower => {
      const name = tower.towerName
      const occurrence = counts.get(name) ?? 0
      counts.set(name, occurrence + 1)
      const matches = rows.get(name) ?? []
      if (!matches[occurrence]) {
        matches.push({ gridRow: nextRow++, maxima: new Map(), retentionTop: 0 })
        rows.set(name, matches)
      }

      const row = matches[occurrence]
      let currency: string | null | undefined
      for (const band of [...tower.bands, ...tower.unlimitedBands]) {
        for (const block of band.verticalBlocks) {
          if (!block.isRetention && currency === undefined) currency = block.currency
          if (block.isPrimary && (!block.isRetention || isLayerCedant(block))) {
            const key = layerKey(block)
            keys.add(key)
            references.set(key, layerReference(block))
          }
        }
      }

      // Include the space Chart reserves above the finite bands.
      const scaleTop = towerTop(tower) / (tower.unlimitedBands.length ? OPEN_TOP_AT : 1)
      if (currency === undefined) row.retentionTop = Math.max(row.retentionTop, scaleTop)
      else if (scaleTop > 0) row.maxima.set(currency, Math.max(scaleTop, row.maxima.get(currency) ?? 0))
      return { row, currency, scaleTop }
    })
  })

  // Retention alone can join a scale only when the row has at most one currency.
  const cells = columns.map(column => column.map(({ row, currency, scaleTop }) => {
    const largest = row.maxima.size <= 1
      ? Math.max(row.retentionTop, ...row.maxima.values())
      : currency === undefined ? undefined : row.maxima.get(currency)
    const height = scaleTop && largest ? plotHeight * scaleTop / largest : plotHeight
    return { gridRow: row.gridRow, height }
  }))
  return { towers, fills: contractFills(towers), references, keysByColumn, cells }
}

function RiskSection({
  comparison,
  column,
  theme,
  mode,
  risk,
  titled,
  highlightedKeys,
  onSelect,
  loss,
  story,
  untilStep,
  scale,
  height,
  legend,
}: {
  comparison?: ReturnType<typeof compareRisks>
  column: number
  risk: RiskTowers
  titled: boolean
  highlightedKeys: Set<string> | null
  onSelect: (key: string | null) => void
} & ThemeProps & Pick<TowersProps, 'loss' | 'story' | 'untilStep' | 'scale' | 'height' | 'legend'>) {
  const fills = useMemo(() => comparison?.fills ?? contractFills(risk.towers), [comparison, risk])
  const recovery = useMemo(() => story && layerViews(story, { riskId: risk.riskId, untilStep }), [story, risk.riskId, untilStep])
  const place = (gridRow: number) => comparison ? { gridColumn: column + 1, gridRow } : undefined
  const figures = risk.towers.map((tower, i) => {
    const cell = comparison?.cells[column][i]
    return (
      <figure key={tower.towerNo} className="rt-tower" style={cell && place(cell.gridRow)}>
        <figcaption>{tower.towerName}</figcaption>
        <Chart
          theme={theme}
          mode={mode}
          tower={tower}
          sharedFills={fills}
          highlightedKeys={highlightedKeys}
          onSelect={onSelect}
          loss={loss}
          recovery={recovery}
          scale={scale}
          height={cell && scale !== 'even' ? cell.height : height}
        />
      </figure>
    )
  })

  return (
    <section className="rt-risk">
      {titled && <h3 className="rt-risk-title" style={place(1)}>{risk.insuredName ?? risk.policyRef ?? risk.riskId}</h3>}
      {figures.length === 0 ? (
        <p className="rt-empty" style={place(titled ? 2 : 1)}>No layers to draw.</p>
      ) : comparison ? figures : <div className="rt-grid">{figures}</div>}
      {legend && !comparison && figures.length > 0 && <Legend towers={risk.towers} />}
    </section>
  )
}

/** Draws every tower in a towers response, one section per risk. */
export default function Towers({ data, riskId, layout, selectedKey, onSelect, legend = true, className, ...chart }: TowersProps) {
  const [own, setOwn] = useState<{ riskId: string; key: string } | null>(null)
  const risks = useMemo(() => riskId === undefined ? data.risks : data.risks.filter(r => r.riskId === riskId), [data.risks, riskId])
  const comparison = useMemo(
    () => layout === 'side-by-side' && risks.length ? compareRisks(risks, chart.height) : undefined,
    [layout, risks, chart.height],
  )
  const rootClass = layout === 'side-by-side' ? 'rt-towers rt-side-by-side' : 'rt-towers'

  function selectionFor(risk: RiskTowers, column: number) {
    const key = selectedKey === undefined ? own?.key : selectedKey
    if (key == null) return null
    if (!comparison) {
      return selectedKey === undefined && own?.riskId !== risk.riskId ? null : new Set([key])
    }

    const reference = comparison.references.get(key)
    if (reference === undefined) return selectedKey === undefined ? null : new Set<string>()
    const keys = comparison.keysByColumn[column]
    if (keys.has(key)) return new Set([key])
    return new Set([...keys].filter(k => comparison.references.get(k) === reference))
  }

  const sections = risks.map((risk, column) => (
    <RiskSection
      key={risk.riskId}
      risk={risk}
      column={column}
      comparison={comparison}
      titled={risks.length > 1}
      highlightedKeys={selectionFor(risk, column)}
      onSelect={(key) => {
        setOwn(key === null ? null : { riskId: risk.riskId, key })
        onSelect?.(key, risk)
      }}
      legend={legend}
      {...chart}
    />
  ))

  return (
    <div {...themeAttributes(chart)} className={className ? `${rootClass} ${className}` : rootClass}>
      {risks.length === 0 && <p className="rt-empty">No towers to draw.</p>}
      {comparison ? (
        <div className="rt-comparison" role="region" aria-label="Risk comparison" tabIndex={0}>
          {sections}
        </div>
      ) : sections}
      {comparison && legend && comparison.towers.length > 0 && <Legend towers={comparison.towers} />}
    </div>
  )
}
