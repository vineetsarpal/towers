import type { Tower } from './types.js'

export const TOWER_THEMES = ['harbour', 'orchard', 'dusk', 'bold', 'classic'] as const
export type TowerTheme = typeof TOWER_THEMES[number]
export type TowerMode = 'light' | 'dark' | 'auto'
export type ThemeProps = { theme?: TowerTheme; mode?: TowerMode }

export const validTheme = (theme?: TowerTheme) =>
  theme && TOWER_THEMES.includes(theme) ? theme : 'harbour'

export function themeAttributes({ theme, mode }: ThemeProps) {
  return {
    'data-rt-theme': validTheme(theme),
    'data-rt-mode': mode === 'dark' || mode === 'auto' ? mode : 'light',
  }
}

// Hex colours for assignFills and the two text candidates for opaque overrides.
export const palettes = {
  harbour: {
    ink: '#13233a', label: '#edf2f9',
    light: ['#8fb8de', '#f0d9a6', '#86c5bf', '#f0b49b', '#daceef', '#abacea', '#d7a1a2', '#b5d699', '#d0e4ee', '#bbb08d'],
    dark: ['#2f6ba3', '#856528', '#1f6f6b', '#a2523b', '#7b587c', '#5958ba', '#833d53', '#5d7238', '#386676', '#825b40'],
  },
  orchard: {
    ink: '#1f2a1e', label: '#f0f4ea',
    light: ['#a3c585', '#f2d68c', '#d59bab', '#eeb78e', '#81a88c', '#e1c8cc', '#e9e6a9', '#bd9b77', '#bd9bd5', '#c7de9f'],
    dark: ['#4e7834', '#80611a', '#854559', '#a05a2c', '#2e6a49', '#845658', '#707041', '#714b36', '#574470', '#566f28'],
  },
  dusk: {
    ink: '#2a1c3b', label: '#f5effb',
    light: ['#b3a1e0', '#f6cf8f', '#eda3b5', '#a8c9ea', '#d683b6', '#d7c3e5', '#9095da', '#84c8c5', '#faba8f', '#f0d3f1'],
    dark: ['#6547a8', '#8d601c', '#a03e60', '#346a96', '#83316b', '#815e9a', '#504289', '#296c7b', '#a7480c', '#625268'],
  },
  bold: {
    ink: '#101828', label: '#ffffff',
    light: ['#2456d6', '#0b7f78', '#6a2fb5', '#c2461a', '#8c3086', '#905c00', '#bf3277', '#1b2e4d', '#1e7f32', '#41708d'],
    dark: ['#2f62e0', '#0b7f78', '#7a3fc4', '#c2461a', '#9c3c8f', '#836819', '#b82665', '#3b579a', '#237849', '#1472a2'],
  },
  classic: {
    ink: '#162033', label: '#e9edf3',
    light: ['#cfe0f5', '#f3cfe8', '#c6ecc9', '#fbdcc4', '#fbf3b4', '#cdeaea', '#ddd3f3', '#f6cfd0', '#dfeebc', '#d4dcec'],
    dark: ['#395c8b', '#8a4679', '#3c7345', '#935a2f', '#756a1e', '#2f6f70', '#5f4f93', '#8f474b', '#5e722f', '#4d5a78'],
  },
} as const

/** An override still occupies its slot in the palette. */
export function contractFills(towers: Tower[]) {
  const fills = new Map<string, number | string>()
  for (const tower of towers) {
    for (const band of [...tower.unlimitedBands, ...tower.bands]) {
      for (const block of band.verticalBlocks) {
        if (block.isRetention || fills.has(block.colorKey)) continue
        fills.set(block.colorKey, block.colorOverride ?? fills.size % 10)
      }
    }
  }
  return fills
}

function opaqueRgb(value: string) {
  const colour = value.trim()
  const hex = /^#([a-f\d]{3,4}|[a-f\d]{6}|[a-f\d]{8})$/i.exec(colour)?.[1]
  if (hex) {
    const full = hex.length < 5 ? hex.replace(/./g, '$&$&') : hex
    if (full.length === 8 && full.slice(6).toLowerCase() !== 'ff') return
    return [0, 2, 4].map(i => parseInt(full.slice(i, i + 2), 16))
  }

  const body = /^rgba?\(([^()]*)\)$/i.exec(colour)?.[1].trim()
  if (!body) return
  const legacy = body.includes(',')
  const parts = legacy ? body.split(/\s*,\s*/) : body.split(/\s*\/\s*/)
  const alpha = parts.length === (legacy ? 4 : 2) ? parts.pop() : '1'
  if (!legacy && parts.length !== 1) return
  const channels = legacy ? parts : parts[0].split(/\s+/)
  if (channels.length !== 3 || !alpha) return
  if (legacy && channels.some(c => c.endsWith('%') !== channels[0].endsWith('%'))) return
  if (![...channels, alpha].every(c => /^[+-]?(?:\d*\.)?\d+(?:e[+-]?\d+)?%?$/i.test(c))) return
  if (parseFloat(alpha) < (alpha.endsWith('%') ? 100 : 1)) return
  return channels.map(c => Math.max(0, Math.min(255, parseFloat(c) * (c.endsWith('%') ? 255 / 100 : 1))))
}

function luminance(rgb: number[]) {
  const [r, g, b] = rgb.map(channel => {
    const c = channel / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function overrideLabel(fill: string, theme: TowerTheme) {
  const rgb = opaqueRgb(fill)
  if (!rgb) return
  const { ink, label } = palettes[theme]
  const background = luminance(rgb) + 0.05
  const contrast = (text: string) => {
    const ratio = (luminance(opaqueRgb(text)!) + 0.05) / background
    return Math.max(ratio, 1 / ratio)
  }
  return contrast(ink) > contrast(label) ? 'dark' : 'light'
}
