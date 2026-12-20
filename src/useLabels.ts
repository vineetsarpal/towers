import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Measure } from './labels.js'
import { captionHeight, fitBlock, fitCaption } from './labels.js'
import { blockLines, layerKey } from './tower.js'
import type { Caption, Shape } from './tower.js'
import { recoveryLayerKey } from './recovery.js'

const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect

function groupCaptions(shapes: Shape[], captions: Caption[]) {
  const members = new Map<Caption, Shape[]>()
  const under = new Map<Shape, Caption>()
  for (const c of captions) {
    const group = shapes.filter(s => {
      const key = c.recovery ? recoveryLayerKey(s.block) : layerKey(s.block)
      return key === c.key && c.x0 < s.x1 && c.x1 > s.x0
    })
    members.set(c, group)
    for (const shape of group) under.set(shape, c)
  }
  return { members, under }
}

/** Room for the badge, gauge, dots and bucket beside a caption in a recovery view. */
const STATUS_WIDTH = 150

type Scale = (amount: number | null) => number

function layout(shapes: Shape[], groups: ReturnType<typeof groupCaptions>, y: Scale, height: number,
  width: number, plotHeight: number, measure: Measure) {
  const blockHeight = (shape: Shape) => (y(shape.to) - y(shape.from)) * height
  const blocks = new Map<Shape, ReturnType<typeof fitBlock>>()
  const headings = new Map<Caption, string>()
  const reach = new Map<Caption, number>()
  for (const [c, members] of groups.members) {
    const name = members[0]?.block.layerName ?? c.key
    const heading = c.recovery ? c.text : fitCaption(c.text, name, (c.x1 - c.x0) * width,
      Math.min(...members.map(blockHeight)), measure)
    headings.set(c, heading)
    const drawn = Math.max(...heading.split('\n').map(line => measure(line, 'caption'))) + 10
    reach.set(c, c.x0 * width + drawn + (c.recovery ? STATUS_WIDTH : 0))
  }
  for (const s of shapes) {
    const c = groups.under.get(s)
    const reserved = c && reach.get(c)! > s.x0 * width ? captionHeight(headings.get(c)!) : 0
    const border = s.to === null ? 1 : 0
    blocks.set(s, fitBlock(blockLines(s.block), {
      width: (s.x1 - s.x0) * width,
      height: (y(s.to) - y(s.from)) * plotHeight - border,
      captioned: Boolean(c),
      captionHeight: reserved,
      retention: s.block.isRetention,
    }, measure, blockHeight(s)))
  }
  return { blocks, headings }
}

export function useLabels(shapes: Shape[], captions: Caption[], y: Scale, height: number) {
  const groups = useMemo(() => groupCaptions(shapes, captions), [shapes, captions])
  const plot = useRef<HTMLDivElement>(null)
  const [labels, setLabels] = useState<ReturnType<typeof layout>>()

  useBeforePaint(() => {
    const node = plot.current
    if (!node || typeof ResizeObserver === 'undefined') return
    // One isolated ruler inherits the chart's font features, including tabular digits.
    const ruler = document.createElement('span')
    ruler.className = 'rt-ruler'
    ruler.setAttribute('aria-hidden', 'true')
    const sample = ruler.appendChild(document.createElement('span'))
    node.appendChild(ruler)
    const cache = new Map<string, number>()
    const measure: Measure = (text, face) => {
      const key = face + text
      const cached = cache.get(key)
      if (cached !== undefined) return cached
      sample.className = 'rt-sample-' + face
      sample.textContent = text
      const width = sample.getBoundingClientRect().width
      cache.set(key, width)
      return width
    }
    let lastWidth = 0
    function resize() {
      const rect = ruler.getBoundingClientRect()
      const width = rect.width
      if (width <= 0 || width === lastWidth) return
      lastWidth = width
      setLabels(layout(shapes, groups, y, height, width, rect.height || height, measure))
      sample.textContent = ''
    }
    function fontsLoaded() {
      cache.clear()
      lastWidth = 0
      resize()
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(node)
    document.fonts?.addEventListener('loadingdone', fontsLoaded)
    return () => {
      observer.disconnect()
      document.fonts?.removeEventListener('loadingdone', fontsLoaded)
      ruler.remove()
    }
  }, [shapes, groups, y, height])

  return { plot, labels, under: groups.under }
}
