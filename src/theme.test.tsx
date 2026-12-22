/// <reference types="vite/client" />
import { afterEach, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { assignFills, ClaimStory, RecoveryWaterfall, TowerChart, Towers, TOWER_THEMES } from './index.js'
import type { Tower, TowersResponse, VerticalBlock } from './index.js'
import { overrideLabel, palettes } from './theme.js'
import type { ThemeProps } from './theme.js'
import css from './styles.css?raw'

afterEach(cleanup)

function tower(keys: string[], towerNo = 1, override?: string): Tower {
  return {
    towerNo, towerName: 'Bay', unlimitedBands: [],
    bands: keys.map((key, i) => ({
      hBandNo: i, bandRange: '', hyFrom: i, hyTo: i + 1, isUnlimited: false,
      verticalBlocks: [{
        layerName: key, layerRef: key, colorKey: key, colorOverride: i ? null : override,
        isPrimary: true, xSpan: [0, 1], lowerLimit: i, upperLimit: i + 1,
      } as VerticalBlock],
    })),
  }
}

const first = tower(['A', 'B'], 1, '#112233')
const second = tower(['B', 'C'], 2)
const data: TowersResponse = {
  risks: [{ riskId: 'Bay', towers: [first, second] }], warnings: [], limitations: [], unlimitedDisplayHeight: 1,
}
const event = { key: 'Rain', gross: 3, stages: [], netRetained: 3 }
const story = { events: [event], stages: [], steps: [] }

function checkRoots(props: ThemeProps, theme: string, mode: string) {
  const { container } = render(<>
    <ClaimStory data={data} story={story} {...props} />
    <Towers data={data} {...props} />
    <TowerChart tower={first} {...props} />
    <RecoveryWaterfall event={event} stages={[]} {...props} />
  </>)
  const roots = container.querySelectorAll('.rt-claim-story, .rt-towers, .rt-chart, .rt-waterfall')
  expect(roots).toHaveLength(10)
  for (const root of roots) {
    expect(root.getAttribute('data-rt-theme')).toBe(theme)
    expect(root.getAttribute('data-rt-mode')).toBe(mode)
  }
}

it('defaults to Harbour light and lists themes in picker order', () => {
  expect(TOWER_THEMES).toEqual(['harbour', 'orchard', 'dusk', 'bold', 'classic'])
  checkRoots({}, 'harbour', 'light')
  expect(assignFills([second]).get('B')).toBe('#8fb8de')
})

it.each([null, 'constructor', '__proto__', 'unknown'])('uses safe defaults for %s', value => {
  const props = { theme: value, mode: value } as ThemeProps
  checkRoots(props, 'harbour', 'light')
  expect(assignFills([second], props)).toEqual(assignFills([second]))
})

for (const theme of TOWER_THEMES) {
  it.each(['light', 'dark', 'auto'] as const)(`applies ${theme} %s alone and inside a story`, mode => {
    checkRoots({ theme, mode }, theme, mode)
  })
}

const fill = (el: HTMLElement) => el.style.getPropertyValue('--_rt-fill')

it('shares slots across a Risk, including the slot occupied by an override', () => {
  const { container } = render(<ClaimStory data={data} story={story} mode="auto" />)
  const blocks = [...container.querySelectorAll<HTMLElement>('.rt-shape')]
  expect(blocks.map(fill)).toEqual(['#112233', 'var(--_rt-fill-2)', 'var(--_rt-fill-2)', 'var(--_rt-fill-3)'])
  expect(blocks.map(b => b.dataset.rtLabel)).toEqual(['light', undefined, undefined, undefined])
  expect([...assignFills([first, second]).values()]).toEqual(['#112233', '#f0d9a6', '#86c5bf'])
})

it('uses live colours alone and treats even a generated map as fixed overrides', () => {
  const { container, rerender } = render(<TowerChart tower={first} mode="auto" />)
  const blocks = [...container.querySelectorAll<HTMLElement>('.rt-shape')]
  expect(blocks.map(fill)).toEqual(['#112233', 'var(--_rt-fill-2)'])
  rerender(<TowerChart tower={first} theme="bold" fills={new Map([['A', '#fff']])} />)
  expect(blocks.map(fill)).toEqual(['#fff', ''])
  expect(blocks[0].dataset.rtLabel).toBe('dark')
  rerender(<TowerChart tower={first} mode="auto" fills={assignFills([first], { mode: 'dark' })} />)
  expect(fill(blocks[1])).toBe('#856528')
  expect(blocks[1].dataset.rtLabel).toBe('light')
})

it.each(['#123', '#123f', '#123456', '#123456FF', 'rgb(0, 1, 2)', 'RGBA(0 1 2 / 100%)'])(
  'chooses light text on %s', colour => expect(overrideLabel(colour, 'classic')).toBe('light'),
)
it.each(['#fff', '#ffff', '#ffeedd', '#ffeeddff', 'rgba(255, 240, 220, 1)', 'rgb(100% 95% 90%)'])(
  'chooses dark text on %s', colour => expect(overrideLabel(colour, 'bold')).toBe('dark'),
)
it.each(['#123e', '#123456fe', '#12345', 'rgb(0 0 0 / .9)', 'rgba(0, 0, 0, 50%)', 'navy', 'var(--brand)', 'rgb(1,2 3)'])(
  'keeps the theme label on %s', colour => expect(overrideLabel(colour, 'harbour')).toBeUndefined(),
)

it('leaves public variables and the page scheme to the caller', () => {
  expect(css).not.toMatch(/--rt-[\w-]+\s*:|color-scheme/)
  expect(css).toContain('var(--rt-ink, var(--_rt-ink))')
  expect(css).toContain('var(--rt-retention, var(--_rt-retention))')
  expect(css).toContain('var(--rt-font, inherit)')
  expect(css).toContain('var(--rt-paid, var(--_rt-accent))')
  expect(css).toContain('var(--rt-quote-outline, var(--rt-ink, var(--_rt-ink)))')
  expect(css).toMatch(/@supports \(color: light-dark\(#000, #fff\)\)\s*\{\s*\[data-rt-mode="auto"\]/)
  for (const key of ['ink', 'retention', ...Array.from({ length: 10 }, (_, i) => 'fill-' + (i + 1))]) {
    const light = `var(--_rt-light-${key})`
    const dark = `var(--_rt-dark-${key})`
    expect(css).toContain(`--_rt-${key}: ${light};`)
    expect(css).toContain(`--_rt-${key}: ${dark};`)
    expect(css).toContain(`--_rt-${key}: light-dark(${light}, ${dark});`)
  }
})

const rgb = (hex: string) => hex.match(/[\da-f]{2}/gi)!.map(pair => parseInt(pair, 16))

function contrast(a: number[], b: number[]) {
  function luminance(channels: number[]) {
    const [r, g, b] = channels.map(n => n / 255).map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const values = [luminance(a), luminance(b)]
  return (Math.max(...values) + 0.05) / (Math.min(...values) + 0.05)
}

function mix(base: number[], shade: number[], strength: number) {
  return base.map((v, i) => v + (shade[i] - v) * strength)
}

function strength(property: string, selector: string) {
  const rule = css.split(selector + ' {')[1].split('}')[0]
  const line = rule.split(property + ':')[1].split(';')[0]
  return Number(line.match(/(\d+)%/)![1]) / 100
}

for (const theme of TOWER_THEMES) {
  it.each(['light', 'dark'] as const)(`keeps ${theme} %s fills in sync and labels readable`, mode => {
    const rule = css.split(`[data-rt-theme="${theme}"] {`)[1].split('}')[0]
    const colour = (key: string) => rule.split(`--_rt-${mode}-${key}: `)[1].split(';')[0]
    const fills = Array.from({ length: 10 }, (_, i) => colour('fill-' + (i + 1)))
    const sample = tower(Array.from({ length: 11 }, (_, i) => String(i)))
    expect([...assignFills([sample], { theme, mode }).values()]).toEqual([...fills, fills[0]])
    if (mode === 'light') expect(assignFills([sample], { theme, mode: 'auto' })).toEqual(assignFills([sample], { theme }))
    const ink = rgb(colour('ink'))
    const label = theme === 'bold' ? rgb(colour('label')) : ink
    expect(mode === 'light' ? ink : label).toEqual(rgb(mode === 'light' ? palettes[theme].ink : palettes[theme].label))
    const soft = rgb(colour('ink-soft'))
    const surface = rgb(colour('surface'))
    const retentionText = theme === 'classic' && mode === 'light'
      ? rgb(css.match(/--_rt-light-retention-text: (#[\da-f]+);/)![1]) : soft
    expect(contrast(soft, surface)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(retentionText, rgb(colour('retention')))).toBeGreaterThanOrEqual(4.5)
    expect(contrast(surface, rgb(colour('loss')))).toBeGreaterThanOrEqual(4.5)
    const prefix = theme === 'bold' && mode === 'light' ? '--_rt-faint-' : '--_rt-normal-'
    const shade = mode === 'light' ? ink : surface
    const paidStrength = strength('background-color', '.rt-recovery-paid')
    const markStrength = strength(prefix + 'mark', '.rt-shape, .rt-swatch')
    const washStrength = strength(prefix + 'wash', '.rt-shape, .rt-swatch')
    for (const fill of fills.map(rgb)) {
      expect(contrast(label, fill)).toBeGreaterThanOrEqual(4.5)
      const paid = mix(fill, shade, paidStrength)
      expect(contrast(label, paid)).toBeGreaterThanOrEqual(3.5)
      const mark = mix(fill, surface, markStrength)
      for (const base of [fill, mark]) {
        expect(contrast(label, base)).toBeGreaterThanOrEqual(3)
        expect(contrast(label, mix(base, surface, washStrength))).toBeGreaterThanOrEqual(3)
      }
    }

    // Check both sides of the text switch, where overrides have the least contrast.
    const selector = '.rt-shape[data-rt-label]'
    const mark = strength('--_rt-faint-mark', selector)
    const exhaustedMark = strength('--_rt-faint-mark', selector + '.rt-exhausted')
    const wash = strength('--_rt-faint-wash', selector)
    for (let n = 0; n < 256; n++) {
      const colour = '#' + n.toString(16).padStart(2, '0').repeat(3)
      const side = overrideLabel(colour, theme)
      if (side !== mode) continue
      const text = rgb(side === 'light' ? palettes[theme].label : palettes[theme].ink)
      const fill = rgb(colour)
      expect(contrast(text, mix(fill, surface, mark))).toBeGreaterThanOrEqual(3)
      expect(contrast(text, mix(mix(fill, surface, exhaustedMark), surface, wash))).toBeGreaterThanOrEqual(3)
    }
  })
}
