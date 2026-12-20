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

type Scale = (amount: number | null) => number

function layout(shapes: Shape[], groups: ReturnType<typeof groupCaptions>, y: Scale, height: number,
  width: number, plotHeight: number, measure: Measure, flag?: { left: number; top: number; bottom: number }) {
  const blockHeight = (shape: Shape) => (y(shape.to) - y(shape.from)) * height
  const blocks = new Map<Shape, ReturnType<typeof fitBlock>>()
  const headings = new Map<Caption, string>()
  for (const [c, members] of groups.members) {
    const name = members[0]?.block.layerName ?? c.key
    headings.set(c, c.recovery ? c.text : fitCaption(c.text, name, (c.x1 - c.x0) * width,
      Math.min(...members.map(blockHeight)), measure))
  }
  for (const s of shapes) {
    const c = groups.under.get(s)
    const reserved = c ? captionHeight(headings.get(c)!) : 0
    const border = s.to === null ? 1 : 0
    const top = plotHeight * (1 - y(s.to)) + border
    blocks.set(s, fitBlock(blockLines(s.block), {
      width: (s.x1 - s.x0) * width,
      height: (y(s.to) - y(s.from)) * plotHeight - border,
      captionHeight: reserved,
      retention: s.block.isRetention,
      flag: flag && { left: flag.left - s.x0 * width, top: flag.top - top, bottom: flag.bottom - top },
    }, measure, blockHeight(s)))
  }
  return { blocks, headings }
}

export function useLabels(shapes: Shape[], captions: Caption[], y: Scale, height: number, loss: number | null) {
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
      const flag = node?.querySelector('.rt-loss-flag')?.getBoundingClientRect()
      setLabels(layout(shapes, groups, y, height, width, rect.height || height, measure, flag && {
        left: flag.left - rect.left, top: flag.top - rect.top, bottom: flag.bottom - rect.top,
      }))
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
  }, [shapes, groups, y, height, loss])

  return { plot, labels, under: groups.under }
}
