// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { layerKey } from './tower.js'
import Towers from './Towers.js'
import './styles.css'
import type { RecoveryStory, StoryStep, Tower, TowersResponse, VerticalBlock } from './types.js'

afterEach(cleanup)

const block = (over: Partial<VerticalBlock>): VerticalBlock => ({
  vBlockNo: 0, sharedRiskCount: 1, color: '#ccc', layerRef: null, layerName: 'L', layerType: 'XOL', contractRef: null, lowerLimit: 0,
  upperLimit: 100, layerAmount: 100, share: 100, normalizedShare: 100, participationShare: null,
  retainedShare: null, order: 100, cededShare: 100, currency: 'USD', accumulateBasis: 'CLM',
  protection: 'ALL', aad: null, reinsurer: null, lineStatus: null, isRetention: false,
  colorKey: 'L', colorOverride: null, label: 'L', xSpan: [0, 1], ySpan: [0, 1], isPrimary: true,
  overlapId: null, ...over,
})

const risk = (riskId: string, insuredName: string) => ({
  riskId,
  insuredName,
  towers: [
    {
      towerNo: 1,
      towerName: 'Per claim',
      unlimitedBands: [],
      bands: [
        { bandRange: '', hBandNo: 1, hyFrom: 0, hyTo: 250, isUnlimited: false, verticalBlocks: [block({ layerName: 'Retention', isRetention: true, colorKey: 'retention' })] },
        { bandRange: '', hBandNo: 2, hyFrom: 250, hyTo: 400, isUnlimited: false, verticalBlocks: [block({ layerName: 'Xol-Ly1', layerRef: 'L1', lowerLimit: 250, upperLimit: 400, colorKey: 'L1' })] },
      ],
    },
  ],
})

const data: TowersResponse = { warnings: [], limitations: [], unlimitedDisplayHeight: 1_000_000, risks: [risk('r1', 'Acme'), risk('r2', 'Globex')] }

describe('Towers', () => {
  it('draws every risk in the response, titled by insured', () => {
    render(<Towers data={data} />)
    expect(screen.getByText('Acme')).toBeTruthy()
    expect(screen.getByText('Globex')).toBeTruthy()
    expect(screen.getAllByRole('button', { name: /Xol-Ly1/ })).toHaveLength(2)
  })

  it('draws one risk, without a title, when riskId is given', () => {
    render(<Towers data={data} riskId="r2" />)
    expect(screen.queryByText('Globex')).toBeNull()
    expect(screen.getAllByRole('button', { name: /Xol-Ly1/ })).toHaveLength(1)
  })

  it('keeps its own selection, scoped to the risk that was clicked', () => {
    const onSelect = vi.fn()
    render(<Towers data={data} onSelect={onSelect} />)
    const [first, second] = screen.getAllByRole('button', { name: /Xol-Ly1/ })

    fireEvent.click(first)
    expect(onSelect).toHaveBeenCalledWith(layerKey({ contractRef: null, layerRef: 'L1' }), data.risks[0])
    expect(first.getAttribute('aria-pressed')).toBe('true')
    expect(second.getAttribute('aria-pressed')).toBe('false')

    fireEvent.click(first)
    expect(onSelect).toHaveBeenLastCalledWith(null, data.risks[0])
    expect(first.getAttribute('aria-pressed')).toBe('false')
  })

  it('follows selectedKey when the host controls it', () => {
    render(<Towers data={data} riskId="r1" selectedKey={layerKey({ contractRef: null, layerRef: 'L1' })} />)
    const layer = screen.getByRole('button', { name: /Xol-Ly1/ })
    fireEvent.click(layer)
    expect(layer.getAttribute('aria-pressed')).toBe('true')
  })

  it('draws only the first Event amounts at its last Step', () => {
    const position = { limitLeft: null, aadLeft: 0, reinstatementsUsed: 0 }
    const first: StoryStep = {
      step: 1, lossId: 'one', eventId: 'River', claimId: null, riskId: 'r1', date: '2026-01-01',
      inuringStage: 1, contractRef: 'C1', layerRef: 'L1', basis: 'EVT', occurrenceKey: 'EVT:River',
      input: { before: 0, after: 50 }, belowAttachment: 0, absorbedByAad: 0, paid: 50,
      blockedByLimit: 0, aboveLimit: 0, notCovered: 0, outsideCession: 0, blockedBy: null,
      ceded: 50, retained: 0, reinstatementPremium: 0, before: position, after: position,
    }
    const second: StoryStep = {
      ...first, step: 2, lossId: 'two', eventId: 'Wind', date: '2026-02-01',
      occurrenceKey: 'EVT:Wind', input: { before: 0, after: 80 }, paid: 80, ceded: 80,
    }
    const story: RecoveryStory = {
      stages: [],
      steps: [first, second],
      events: [
        { key: 'River', gross: 50, netRetained: 0, stages: [] },
        { key: 'Wind', gross: 80, netRetained: 0, stages: [] },
      ],
    }
    const testRisk = risk('r1', 'Acme')
    testRisk.towers[0].bands[1].verticalBlocks[0].contractRef = 'C1'
    const response = { ...data, risks: [testRisk] }
    const { rerender } = render(<Towers data={response} story={story} untilStep={1} />)

    expect(screen.getByRole('button', { name: /50 paid of 50 seen/ })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /80 paid/ })).toBeNull()
    rerender(<Towers data={response} story={story} />)
    expect(screen.getByRole('button', { name: /80 paid of 80 seen/ })).toBeTruthy()
  })

  it('flags a loss on the tower', () => {
    const { container } = render(<Towers data={data} riskId="r1" loss={300} />)
    expect(screen.getByText('Loss 300')).toBeTruthy()
    expect(container.querySelector('.rt-loss')).toBeTruthy()
  })

  it('reports how far a loss extends above the tower', () => {
    render(<Towers data={data} riskId="r1" loss={550} />)
    expect(screen.getByText('Loss 550, 150 above the tower')).toBeTruthy()
  })
})

describe('Reinsurer viewpoint', () => {
  it.each(['quoted', 'indication'])('labels other reinsurers and styles a %s Line', (lineStatus) => {
    const reinsurerRisk = risk('reinsurer', 'Acme')
    reinsurerRisk.towers[0].bands[1].verticalBlocks = [
      block({ blockKind: 'line', layerRef: 'L1', reinsurer: 'R', lineStatus, share: 16, xSpan: [0, 0.16] }),
      block({ blockKind: 'otherReinsurers', layerRef: 'L1', share: 64, xSpan: [0.16, 0.8] }),
      block({ blockKind: 'cedant', contractRef: 'C1', layerRef: 'L1', isRetention: true, share: 20, xSpan: [0.8, 1] }),
    ]

    const { container } = render(<Towers data={{ ...data, risks: [reinsurerRisk] }} />)
    const quote = screen.getByRole('button', { name: /R\s*16%/ })
    expect(quote.classList.contains('rt-quote')).toBe(true)
    expect(quote.classList.contains(`rt-status-${lineStatus}`)).toBe(true)
    expect(quote.getAttribute('title')).toContain(lineStatus)
    expect(screen.getByRole('button', { name: /Other reinsurers\s*64%/ })).toBeTruthy()
    expect(screen.getByText('Retention 20%')).toBeTruthy()
    expect(container.querySelector('.rt-legend')?.textContent).toContain('Other reinsurers')
    expect(container.querySelector(`.rt-legend .rt-status-${lineStatus}.rt-quote`)).toBeTruthy()

    fireEvent.click(quote)
    expect(quote.classList.contains('rt-quote')).toBe(true)
    expect(quote.classList.contains('is-selected')).toBe(true)
  })

  it('selects a Layer drawn entirely as cedant', () => {
    const reinsurerRisk = risk('reinsurer', 'Acme')
    reinsurerRisk.towers[0].bands[0].verticalBlocks[0].blockKind = 'cedant'
    reinsurerRisk.towers[0].bands[1].verticalBlocks = [
      block({ blockKind: 'cedant', contractRef: 'C1', layerRef: 'L1', layerName: 'Upper XL', order: null, isRetention: true }),
    ]
    const response = { ...data, risks: [reinsurerRisk] }
    const onSelect = vi.fn()
    const { rerender } = render(<Towers data={response} selectedKey={null} onSelect={onSelect} />)
    const cedant = screen.getByRole('button', { name: 'Upper XL, Retention' })
    expect(cedant.classList.contains('is-retention')).toBe(true)
    expect(cedant.getAttribute('title')).toContain('Upper XL')

    fireEvent.click(cedant)
    expect(onSelect).toHaveBeenCalledWith(layerKey({ contractRef: 'C1', layerRef: 'L1' }), reinsurerRisk)

    rerender(<Towers data={response} selectedKey={layerKey({ contractRef: 'C1', layerRef: 'L1' })} onSelect={onSelect} />)
    expect(cedant.classList.contains('is-selected')).toBe(true)
    expect(cedant.getAttribute('aria-pressed')).toBe('true')
  })

  it('selects the same key from the cedant share and the Line', () => {
    const reinsurerRisk = risk('reinsurer', 'Acme')
    const bands = reinsurerRisk.towers[0].bands
    bands[0].verticalBlocks = [block({ layerRef: 'L0', layerName: 'Lower XL' })]
    bands[1].verticalBlocks = [
      block({ blockKind: 'line', contractRef: 'C1', layerRef: 'L1', reinsurer: 'R', share: 80, xSpan: [0, 0.8] }),
      block({ blockKind: 'cedant', contractRef: 'C1', layerRef: 'L1', isRetention: true, share: 20, xSpan: [0.8, 1] }),
    ]
    const onSelect = vi.fn()
    render(<Towers data={{ ...data, risks: [reinsurerRisk] }} onSelect={onSelect} />)
    const line = screen.getByRole('button', { name: /R\s*80%/ })
    const cedant = screen.getByRole('button', { name: 'L, Retention 20%' })

    fireEvent.click(cedant)
    expect(onSelect).toHaveBeenLastCalledWith(layerKey({ contractRef: 'C1', layerRef: 'L1' }), reinsurerRisk)
    expect(line.getAttribute('aria-pressed')).toBe('true')

    fireEvent.click(screen.getByRole('button', { name: /Lower XL/ }))
    expect(cedant.classList.contains('is-dimmed')).toBe(true)

    fireEvent.click(line)
    expect(onSelect).toHaveBeenLastCalledWith(layerKey({ contractRef: 'C1', layerRef: 'L1' }), reinsurerRisk)
    expect(cedant.getAttribute('aria-pressed')).toBe('true')
  })

  it.each(['cedant', undefined] as const)('renders a retention filler with blockKind %s as a div', (blockKind) => {
    const retainedRisk = risk('retained', 'Acme')
    retainedRisk.towers[0].bands[0].verticalBlocks[0].blockKind = blockKind
    render(<Towers data={{ ...data, risks: [retainedRisk] }} selectedKey={layerKey({ contractRef: null, layerRef: 'L1' })} />)

    const filler = screen.getByTitle('Retention')
    expect(filler.tagName).toBe('DIV')
    expect(filler.className).toBe('rt-shape is-retention')
    expect(screen.getAllByRole('button')).toHaveLength(1)
  })
})

describe('layers shared by contracts', () => {
  function placement(second: Partial<VerticalBlock> = {}) {
    const group = risk('r1', 'Maple')
    const terms = { layerRef: 'CAT-1', lowerLimit: 250, upperLimit: 400, layerAmount: 150, share: 50 }
    group.towers[0].bands[1].verticalBlocks = [
      block({ ...terms, contractRef: 'Oak', reinsurer: 'Oak Re', xSpan: [0, 0.5] }),
      block({ ...terms, contractRef: 'Elm', reinsurer: 'Elm Re', xSpan: [0.5, 1], ...second }),
    ]
    return group
  }

  it.each([['Oak', 'Elm'], ['Elm', 'Oak']])('moves selection from %s to %s before clearing', (contractRef, otherRef) => {
    const group = placement()
    const onSelect = vi.fn()
    const { container } = render(<Towers data={{ ...data, risks: [group] }} onSelect={onSelect} />)
    const clicked = screen.getByRole('button', { name: new RegExp(contractRef) })
    const other = screen.getByRole('button', { name: new RegExp(otherRef) })
    const pressed = () => [clicked, other].map(part => part.getAttribute('aria-pressed'))
    expect(pressed()).toEqual(['false', 'false'])
    fireEvent.click(clicked)
    expect(onSelect).toHaveBeenLastCalledWith(layerKey({ contractRef, layerRef: 'CAT-1' }), group)
    expect(container.querySelectorAll('.rt-caption')).toHaveLength(2)
    expect(container.querySelectorAll('.is-selected')).toHaveLength(2)
    expect(pressed()).toEqual(['true', 'false'])

    fireEvent.click(other)
    expect(onSelect).toHaveBeenLastCalledWith(layerKey({ contractRef: otherRef, layerRef: 'CAT-1' }), group)
    expect(container.querySelectorAll('.is-selected')).toHaveLength(2)
    expect(pressed()).toEqual(['false', 'true'])

    fireEvent.click(other)
    expect(onSelect).toHaveBeenLastCalledWith(null, group)
    expect(pressed()).toEqual(['false', 'false'])
    expect(container.querySelector('.is-selected')).toBeNull()
  })

  it.each([
    { lowerLimit: 200 }, { upperLimit: 450 }, { accumulateBasis: 'EVT' },
    { layerType: 'FAC' }, { layerRef: 'CAT-2' },
  ])('keeps the second contract separate when it differs by %o', difference => {
    render(<Towers data={{ ...data, risks: [placement(difference)] }} />)
    const [first, second] = screen.getAllByRole('button')
    fireEvent.click(first)
    expect(first.classList.contains('is-selected')).toBe(true)
    expect(second.classList.contains('is-dimmed')).toBe(true)
  })

  it('does not extend a highlight into another tower of the same risk', () => {
    const group = placement()
    const other = placement().towers[0]
    group.towers[0].bands[1].verticalBlocks.pop()
    other.bands[1].verticalBlocks.shift()
    group.towers.push({ ...other, towerNo: 2 })
    render(<Towers data={{ ...data, risks: [group] }} />)
    const [first, second] = screen.getAllByRole('button')
    fireEvent.click(first)
    expect(first.classList.contains('is-selected')).toBe(true)
    expect(second.classList.contains('is-dimmed')).toBe(true)
  })

  it('highlights both parts in another column containing the clicked contract', () => {
    const first = placement()
    first.towers[0].bands[1].verticalBlocks.pop()
    const second = { ...placement(), riskId: 'r2', insuredName: 'Birch' }
    const onSelect = vi.fn()
    render(<Towers layout="side-by-side" data={{ ...data, risks: [first, second] }} onSelect={onSelect} />)
    const [clicked, oak, elm] = screen.getAllByRole('button')
    fireEvent.click(clicked)
    expect(oak.classList.contains('is-selected')).toBe(true)
    expect(elm.classList.contains('is-selected')).toBe(true)

    fireEvent.click(elm)
    expect(onSelect).toHaveBeenLastCalledWith(layerKey({ contractRef: 'Elm', layerRef: 'CAT-1' }), second)

    // The first column now matches Elm by reference alone.
    expect(clicked.getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(clicked)
    expect(onSelect).toHaveBeenLastCalledWith(null, first)
  })
})

describe('risk comparison', () => {
  const M = 1_000_000
  function tower(top: number, open = false, currency = 'USD'): Tower {
    function band(hBandNo: number, from: number, to: number | null, name: string) {
      const layer = block({
        layerName: name, layerRef: name, colorKey: name, contractRef: name,
        isRetention: from === 0 && to !== null, currency: from === 0 ? 'USD' : currency,
        lowerLimit: from * M, upperLimit: to === null ? null : to * M,
        layerAmount: to === null ? 0 : (to - from) * M,
      })
      return { hBandNo, bandRange: '', hyFrom: layer.lowerLimit, hyTo: layer.upperLimit, isUnlimited: to === null, verticalBlocks: [layer] }
    }
    return {
      towerName: 'Per claim', towerNo: 1,
      bands: top ? [band(1, 0, 10, 'Retention'), band(2, 10, 30, 'Birch'), band(3, 30, top, 'Maple')] : [],
      unlimitedBands: open ? [band(4, top, null, 'Pine')] : [],
    }
  }
  function response(...columns: Tower[][]): TowersResponse {
    return { ...data, risks: columns.map((towers, i) => ({
      riskId: String(i), insuredName: `Event ${i + 1}`,
      towers: towers.map((t, j) => ({ ...t, towerNo: j + 1 })),
    })) }
  }
  const heights = () => screen.getAllByRole('figure').map(f =>
    parseFloat(f.querySelector<HTMLElement>('.rt-plot')!.style.height))

  it('selects only the clicked contract in a stacked risk', () => {
    const group = tower(60)
    group.bands[2].verticalBlocks[0].layerRef = 'Birch'
    const pair = response([group])
    const onSelect = vi.fn()
    render(<Towers data={pair} onSelect={onSelect} />)
    const [first, second] = screen.getAllByRole('button')
    fireEvent.click(first)
    expect(first.classList.contains('is-selected')).toBe(true)
    expect(second.classList.contains('is-dimmed')).toBe(true)
    expect(onSelect).toHaveBeenLastCalledWith(layerKey({ contractRef: 'Birch', layerRef: 'Birch' }), pair.risks[0])
    fireEvent.click(second)
    expect(onSelect).toHaveBeenLastCalledWith(layerKey({ contractRef: 'Maple', layerRef: 'Birch' }), pair.risks[0])
  })

  it('prefers the exact contract independently in each column and clears from a fallback', () => {
    const exact = tower(60)
    exact.bands[2].verticalBlocks[0].layerRef = 'Birch'
    const single = tower(60)
    single.bands[1].verticalBlocks[0].contractRef = 'Elm'
    const both = tower(60)
    both.bands[1].verticalBlocks[0].contractRef = 'Oak'
    both.bands[2].verticalBlocks[0].layerRef = 'Birch'
    const group = response([exact], [single], [exact], [both])
    const onSelect = vi.fn()
    const { rerender } = render(<Towers data={group} layout="side-by-side" onSelect={onSelect} />)
    const layers = screen.getAllByRole('button')
    const pressed = () => layers.filter(layer => layer.getAttribute('aria-pressed') === 'true')
    const matches = [layers[0], layers[2], layers[4], layers[6], layers[7]]
    fireEvent.click(layers[0])
    expect(pressed()).toEqual(matches)
    fireEvent.click(layers[7])
    expect(pressed()).toEqual([])
    expect(onSelect).toHaveBeenLastCalledWith(null, group.risks[3])

    const key = layerKey({ contractRef: 'Birch', layerRef: 'Birch' })
    rerender(<Towers data={group} layout="side-by-side" selectedKey={key} />)
    expect(pressed()).toEqual(matches)
    rerender(<Towers data={group} layout="side-by-side" selectedKey="Birch" />)
    expect(layers.every(layer => layer.classList.contains('is-dimmed'))).toBe(true)
  })

  it.each([false, true])('shares the amount scale with open top %s', open => {
    const pair = response([tower(100, open)], [tower(60)])
    render(<Towers data={pair} layout="side-by-side" height={420} />)
    const plots = heights()
    expect(plots[0]).toBe(420)
    expect(plots[1]).toBeCloseTo(open ? 226.8 : 252)
    const ten = open ? 37.8 : 42
    screen.getAllByRole('button', { name: /Birch/ }).forEach((layer, i) => {
      expect(parseFloat(layer.style.bottom) * plots[i] / 100).toBeCloseTo(ten)
      expect(parseFloat(layer.style.height) * plots[i] / 100).toBeCloseTo(2 * ten)
    })
  })

  it('compares only like currencies and leaves unlimited-only towers full height', () => {
    const group = response([tower(100)], [tower(60, false, 'CAD')], [tower(0, true)], [tower(60)])
    const { rerender } = render(<Towers layout="side-by-side" data={group} height={300} />)
    expect(heights()).toEqual([300, 300, 300, 180])
    rerender(<Towers layout="side-by-side" data={group} height={300} scale="even" />)
    expect(heights()).toEqual([300, 300, 300, 300])
  })

  function retention(top: number) {
    const retained = tower(top)
    for (const band of retained.bands) {
      band.verticalBlocks = [block({ isRetention: true, currency: null, layerName: 'Retention' })]
    }
    return retained
  }

  it('shares the only scale in a row with retention, including the tallest tower', () => {
    const { rerender } = render(<Towers layout="side-by-side" data={response([retention(60)], [tower(100)])} />)
    expect(heights()).toEqual([252, 420])
    rerender(<Towers layout="side-by-side" data={response([retention(100)], [tower(60)])} />)
    expect(heights()).toEqual([420, 252])
    rerender(<Towers layout="side-by-side" data={response([retention(100)], [retention(60)])} />)
    expect(heights()).toEqual([420, 252])
  })

  it('leaves each retention tower full height when the row mixes currencies', () => {
    const group = response([retention(100)], [tower(80)], [retention(60)], [tower(50, false, 'CAD')])
    render(<Towers layout="side-by-side" data={group} />)
    expect(heights()).toEqual([420, 420, 420, 420])
  })

  it('allows the comparison to shrink and uses just the flex gap above its legend', () => {
    const { container, rerender } = render(<Towers layout="side-by-side" data={data} className="host" />)
    const root = container.querySelector('.host')!
    expect(getComputedStyle(root).minWidth).toBe('0px')
    expect(getComputedStyle(root.querySelector('.rt-legend')!).marginTop).toBe('0px')
    rerender(<Towers data={data} className="host" />)
    expect(root.className).toBe('rt-towers host')
    expect(getComputedStyle(root.querySelector('.rt-legend')!).marginTop).toBe('16px')
  })

  it('starts an untitled column on the first row, even when empty', () => {
    const { rerender } = render(<Towers layout="side-by-side" data={data} riskId="r1" />)
    expect(screen.getByRole('figure').style.gridRow).toBe('1')
    rerender(<Towers layout="side-by-side" data={response([])} />)
    expect(screen.getByText('No layers to draw.').style.gridRow).toBe('1')
  })

  it('ignores an absent internal selection after filtering or replacing risks', () => {
    const pair = response([tower(100, true)], [tower(60)])
    const { container, rerender } = render(<Towers layout="side-by-side" data={pair} />)
    fireEvent.click(screen.getByRole('button', { name: /Pine/ }))
    expect(container.querySelectorAll('.is-selected')).toHaveLength(1)
    rerender(<Towers layout="side-by-side" data={pair} riskId="1" />)
    expect(container.querySelector('.is-dimmed')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Birch/ }))
    rerender(<Towers layout="side-by-side" data={data} />)
    expect(container.querySelector('.is-dimmed')).toBeNull()
    rerender(<Towers layout="side-by-side" data={data} selectedKey={layerKey({ contractRef: 'Birch', layerRef: 'Birch' })} />)
    expect(container.querySelectorAll('.is-dimmed')).toHaveLength(2)
  })

  it('keeps risk order, leaves gaps and pairs repeated names by occurrence', () => {
    const event = { ...tower(60), towerName: 'Per event' }
    const group = response([event, tower(100), tower(60)], [], [tower(60), tower(100)])
    const { container } = render(<Towers layout="side-by-side" data={group} />)
    expect(screen.getAllByRole('heading').map(h => h.textContent)).toEqual(['Event 1', 'Event 2', 'Event 3'])
    expect(container.querySelectorAll('section.rt-risk')[1].textContent).toBe('Event 2No layers to draw.')
    expect(screen.getAllByRole('figure').map(f => [f.style.gridColumn, f.style.gridRow])).toEqual([
      ['1', '2'], ['1', '3'], ['1', '4'], ['3', '3'], ['3', '4'],
    ])
    expect(heights()).toEqual([420, 420, 252, 252, 420])
    expect(screen.getByRole('region').tabIndex).toBe(0)
  })

  it('shares selection and reports the clicked risk, including when clearing', () => {
    const onSelect = vi.fn()
    const { rerender } = render(<Towers layout="side-by-side" data={data} onSelect={onSelect} />)
    const layers = screen.getAllByRole('button')
    const pressed = () => layers.map(l => l.getAttribute('aria-pressed'))
    fireEvent.click(layers[1])
    expect(pressed()).toEqual(['true', 'true'])
    expect(onSelect).toHaveBeenLastCalledWith(layerKey({ contractRef: null, layerRef: 'L1' }), data.risks[1])
    fireEvent.click(layers[0])
    expect(pressed()).toEqual(['false', 'false'])
    expect(onSelect).toHaveBeenLastCalledWith(null, data.risks[0])
    rerender(<Towers layout="side-by-side" data={data} selectedKey={layerKey({ contractRef: null, layerRef: 'L1' })} />)
    fireEvent.click(layers[1])
    expect(pressed()).toEqual(['true', 'true'])
  })

  it('shares contract fills in risk order and combines statuses in one legend', () => {
    const a = tower(100)
    const b = tower(60)
    const first = a.bands[1].verticalBlocks[0]
    const second = b.bands[2].verticalBlocks[0]
    first.lineStatus = 'signed'
    second.lineStatus = 'quoted'
    b.bands[1].verticalBlocks[0].colorKey = b.bands[1].verticalBlocks[0].contractRef = 'Maple'
    second.colorKey = second.contractRef = 'Birch'
    const { container, rerender } = render(<Towers layout="side-by-side" data={response([a], [b])} />)
    const fills = () => screen.getAllByRole('figure').map((f, i) =>
      f.querySelectorAll('button')[i].style.getPropertyValue('--_rt-fill'))
    expect(fills()).toEqual(['var(--_rt-fill-1)', 'var(--_rt-fill-1)'])
    expect(container.querySelectorAll('.rt-legend')).toHaveLength(1)
    expect(container.querySelector('.rt-legend')?.textContent).toMatch(/signed.*quoted/)
    first.colorOverride = second.colorOverride = '#abcdef'
    rerender(<Towers layout="side-by-side" data={response([a], [b])} legend={false} />)
    expect(fills()).toEqual(['#abcdef', '#abcdef'])
    expect(container.querySelector('.rt-legend')).toBeNull()
  })

  it('draws gross loss across columns and keeps story amounts with their risk', () => {
    const pair = response([tower(100)], [tower(60)])
    const position = { limitLeft: null, aadLeft: 0, reinstatementsUsed: 0 }
    const story: RecoveryStory = {
      stages: [], events: [],
      steps: [{
        step: 1, lossId: 'one', eventId: 'Wind', claimId: null, riskId: '1', date: '2026-01-01',
        inuringStage: 1, contractRef: 'Birch', layerRef: 'Birch', basis: 'EVT', occurrenceKey: 'EVT:Wind',
        input: { before: 0, after: 15 * M }, belowAttachment: 10 * M, absorbedByAad: 0, paid: 5 * M,
        blockedByLimit: 0, aboveLimit: 0, notCovered: 0, outsideCession: 0, blockedBy: null,
        ceded: 5 * M, retained: 0, reinstatementPremium: 0, before: position, after: position,
      }],
    }
    render(<Towers layout="side-by-side" data={pair} loss={15 * M} story={story} />)
    expect(screen.getAllByText('Gross loss 15M')).toHaveLength(2)
    expect(screen.getByRole('button', { name: /5M paid/ }).closest('figure')).toBe(screen.getAllByRole('figure')[1])
    expect(heights()).toEqual([420, 252])
  })

  it('omits the title for a single or filtered risk', () => {
    const { rerender } = render(<Towers layout="side-by-side" data={response([tower(60)])} />)
    expect(screen.queryByRole('heading')).toBeNull()
    expect(heights()).toEqual([420])
    rerender(<Towers layout="side-by-side" data={response([tower(100)], [tower(60)])} riskId="1" />)
    expect(screen.queryByRole('heading')).toBeNull()
    expect(heights()).toEqual([420])
  })

  it('falls back to stacked markup and local selection', () => {
    const pair = response([tower(100)], [tower(60)])
    const { container, rerender } = render(<Towers data={pair} />)
    const markup = container.innerHTML
    for (const layout of ['stacked', 'unknown'] as const) {
      rerender(<Towers data={pair} layout={layout as 'stacked'} />)
      expect(container.innerHTML).toBe(markup)
    }
    fireEvent.click(screen.getAllByRole('button')[0])
    expect(container.querySelectorAll('.is-selected')).toHaveLength(1)
  })
})
