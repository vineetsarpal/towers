/** The computed towers response: what the backend's tower engine returns. */

export type VerticalBlock = {
  vBlockNo: number
  layerRef: string | null
  layerName: string | null
  layerType: string | null
  /** The Layer's Contract. Null on retention fillers, which belong to no Layer. */
  contractRef: string | null
  sharedRiskCount: number
  lowerLimit: number
  upperLimit: number | null
  layerAmount: number
  share: number
  normalizedShare: number
  participationShare: number | null
  retainedShare: number | null
  order: number | null
  cededShare: number
  currency: string | null
  accumulateBasis: string | null
  protection: string | null
  aad: number | null
  blockKind?: 'line' | 'otherReinsurers' | 'cedant'
  reinsurer: string | null
  lineStatus: string | null
  isRetention: boolean
  color: string
  colorKey: string
  colorOverride: string | null
  label: string
  /** [left, right] as fractions of the tower's width. */
  xSpan: [number, number]
  ySpan: [number, number]
  isPrimary: boolean
  overlapId: string | null
}

export type HorizontalBand = {
  bandRange: string
  hBandNo: number
  hyFrom: number
  hyTo: number | null
  isUnlimited: boolean
  verticalBlocks: VerticalBlock[]
}

export type Tower = {
  towerNo: number
  towerName: string
  bands: HorizontalBand[]
  unlimitedBands: HorizontalBand[]
}

export type RiskTowers = {
  riskId: string
  policyRef?: string | null
  insuredName?: string | null
  towers: Tower[]
}

export type Issue = { code: string; message: string; path?: string }

export type TowersResponse = {
  risks: RiskTowers[]
  unlimitedDisplayHeight: number
  warnings: Issue[]
  limitations: Issue[]
}

/** The fields of a layer or block that its terms line is written from. */
export type LayerTerms = {
  layerType: string | null
  lowerLimit: number
  upperLimit?: number | null
  aad?: number | null
  accumulateBasis?: string | null
}

export interface StoryPosition {
  /** Null when the Layer has no aggregate limit. */
  limitLeft: number | null
  aadLeft: number
  reinstatementsUsed: number
}

export interface StoryStage {
  /** 1-based position in the inuring order. */
  inuringStage: number
  rank: number
  /**
   * Lists the groups present in the stage in this order: 'Proportional',
   * 'Per-risk and per-claim XL' (CLM/RSK), 'Per-event XL', 'Aggregate XL'.
   * In mixed stages, lowercase the first letter of each label after the first,
   * separate labels with commas and join the final pair with ' and '.
   */
  label: string
}

export interface LineRecovery {
  reinsurer: string
  amount: number
}

export interface StoryStep {
  /** 1-based, in story order. */
  step: number
  lossId: string
  claimId: string | null
  eventId: string | null
  riskId: string
  date: string
  inuringStage: number
  contractRef: string
  layerRef: string
  basis: 'proportional' | 'CLM' | 'RSK' | 'EVT' | 'AGR'
  occurrenceKey: string
  /** The reducing Loss ID, present only on re-offer Steps. */
  reofferedBy?: string
  /** The occurrence's running input for this Layer. */
  input: { before: number; after: number }
  belowAttachment: number
  absorbedByAad: number
  paid: number
  blockedByLimit: number
  aboveLimit: number
  notCovered: number
  outsideCession: number
  blockedBy: 'annual' | 'event' | null
  ceded: number | null
  retained: number | null
  /** Our share of paid in the reinsurer Viewpoint. */
  ourShare?: number
  /** Ceded or Our share amounts by drawn Line, when requested. */
  byLine?: LineRecovery[]
  reinstatementPremium: number
  /** Our share of this Step's reinstatement premium. Present only in the reinsurer Viewpoint. */
  reinstatementPremiumOurShare?: number
  before: StoryPosition
  after: StoryPosition
}

export interface StoryEvent {
  /** The Event ID, or the Loss ID for a Loss without an Event. */
  key: string
  gross: number
  stages: { inuringStage: number; ceded: number | null; ourShare?: number }[]
  /** Null in the reinsurer Viewpoint. */
  netRetained: number | null
}

export interface StorySnapshotLayer {
  contractRef: string
  layerRef: string
  /** Paid across all Risks through the snapshot's last Step. */
  paid: number
  /** Our share of cumulative paid. Present only in the reinsurer Viewpoint. */
  ourShare?: number
  /** Reinstatement premium across all Risks through the snapshot's last Step, including refunds. */
  reinstatementPremium: number
  /** Our share of cumulative reinstatement premium. Present only in the reinsurer Viewpoint. */
  reinstatementPremiumOurShare?: number
  /** The Layer's latest included position or its opening position. */
  position: StoryPosition
}

export interface StorySnapshot {
  eventKey: string
  /** Last Step included. Zero means the Program is at its opening position. */
  untilStep: number
  layers: StorySnapshotLayer[]
}

export interface StoryLayer {
  contractRef: string
  /** Supplied or assigned Layer reference. */
  layerRef: string
  /** The annual aggregate limit, or null for a Layer without one. */
  aggregateLimit: number | null
  /** The annual aggregate deductible, or 0 for a Layer without one. */
  aad?: number
  /** The number of reinstatements in the Layer's terms. */
  reinstatements?: number
}

export interface RecoveryStory {
  stages: StoryStage[]
  steps: StoryStep[]
  events: StoryEvent[]
  /** When present, one snapshot per Event in the same order as events. */
  snapshots?: StorySnapshot[]
  /** Story Layers in response order. In the reinsurer Viewpoint, only Layers with Our share. */
  layers?: StoryLayer[]
}

export interface LayerView {
  contractRef: string
  layerRef: string
  inuringStage: number
  aggregateLimit?: number | null
  aad?: number
  reinstatements?: number
  /** The latest running input for this Risk's latest occurrence on the Layer. */
  input: number
  absorbedByAad: number
  paid: number
  /** Our share across the same Steps as paid, when supplied. */
  ourShare?: number
  /** Amounts by reinsurer across the same Steps as paid, when supplied. */
  byLine?: LineRecovery[]
  blockedByLimit: number
  aboveLimit: number
  paidForRisk: number
  /** The latest position on the Layer across all Risks. */
  after: StoryPosition
}
