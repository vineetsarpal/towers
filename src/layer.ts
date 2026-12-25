import type { VerticalBlock } from './types.js'

export const layerKey = (l: { layerRef?: string | null; layerName?: string | null }) =>
  l.layerRef || l.layerName || 'unknown'

export const drawnLayerKey = (block: VerticalBlock) =>
  JSON.stringify([block.contractRef, layerKey(block)])
