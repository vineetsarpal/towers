# @vinsa/towers

React components that draw reinsurance program towers from a computed towers response.

The package only draws. It expects the response the tower engine returns (risks, each with towers made of bands and blocks); it does not work out the layering from raw contract data.

## Install

```sh
npm install @vinsa/towers
```

React 18 or later is a peer dependency. There are no other runtime dependencies.

## Use

```tsx
import { Towers } from '@vinsa/towers'
import '@vinsa/towers/styles.css'

export function ProgramTowers({ response }) {
  return <Towers data={response} />
}
```

`response` is the body of the towers endpoint, passed through unchanged.

### `<Towers />`

Draws every tower in a response, one section per risk, with a key underneath.

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `data` | `TowersResponse` | required | The towers response. |
| `riskId` | `string` | all risks | Draw only this risk. |
| `selectedKey` | `string \| null` | own state | The highlighted layer. Pass it to control selection yourself. |
| `onSelect` | `(key, risk) => void` | | Called when a layer is clicked; `key` is `null` when the selection is cleared. |
| `loss` | `number \| null` | `null` | Draws a loss of this amount up every tower. |
| `story` | `RecoveryStory` | | Draws each Risk's view of the Claim story. |
| `untilStep` | `number` | all Steps | Draws the story through this Step, inclusive. |
| `scale` | `'amount' \| 'even'` | `'amount'` | Heights to scale, or every band the same height. |
| `height` | `number` | `420` | Plot height of each tower, in pixels. |
| `legend` | `boolean` | `true` | Show the key. |
| `className` | `string` | | Added to the outer element. |

### `<TowerChart />`

One tower, with no surrounding layout, for when you build the page yourself.

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `tower` | `Tower` | required | The tower to draw. |
| `fills` | `Map<string, string>` | colours for this tower | Share a map from `assignFills(towers)` to keep colours consistent across charts. |
| `selectedKey` | `string \| null` | `null` | The highlighted layer. |
| `onSelect` | `(key) => void` | | Makes layers clickable. Called with `null` when the selection is cleared. |
| `loss` | `number \| null` | `null` | Draws a loss of this amount. With `recovery`, the flag reads “Gross loss”. |
| `recovery` | `LayerView[]` | | Draws recovery fills, input lines and inuring stage badges on matching Layers. XOL Layers with a positive annual limit get a gauge and show **Exhausted** when the limit is used up. XOL Layers show one dot per reinstatement and, with an AAD, a bucket of the AAD absorbed. |
| `scale` | `'amount' \| 'even'` | `'amount'` | Heights to scale, or every band the same height. |
| `height` | `number` | `420` | Plot height in pixels. |

To show a recovery overlay, the tower block and the Claim story must both carry the same Contract and Layer references.

Matched XOL Layers with a positive `aggregateLimit` show the remaining annual limit next to the inuring stage badge. When the limit is exhausted, the caption says **Exhausted**, the fill is muted, and the tooltip and gauge's accessible label report the exhausted state.

Matched XOL Layers with a positive `reinstatements` count show filled dots for reinstatements in use and hollow dots for unused ones. The dots follow the gauge, or the badge when there is no gauge. The tooltip and the dots' accessible label report how many reinstatements are used out of the total.

Matched XOL Layers with a positive `aad` show a small bucket after the dots, gauge or badge. It fills from the bottom with the AAD absorbed so far and reads **AAD used up** when none is left. The tooltip and the bucket's accessible label report the amount absorbed out of the AAD.

### `<RecoveryWaterfall />`

Shows an Event's gross loss, the amount ceded at each inuring stage and the net amount retained. Use the same stylesheet as the towers.

In the reinsurer Viewpoint, the waterfall shows Our share at each inuring stage. Tower tooltips include Our share when the recovery view supplies it.

Layer tooltips list amounts by reinsurer when the recovery view includes a Line split.

**Breaking type change in 0.4.2.** `StoryEvent.netRetained`, `StoryEvent.stages[].ceded`, and `StoryStep.ceded` and `retained` are now typed as `number | null`. They are null in the reinsurer Viewpoint. Check for null before using them in arithmetic. The reinsurer Viewpoint supplies `ourShare` on stages and Steps.

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `event` | `StoryEvent` | required | The Event to draw, from `story.events`. |
| `stages` | `StoryStage[]` | required | The stage labels, from `story.stages`. |
| `currency` | `string` | | Appends the currency to each amount. |
| `height` | `number` | fits the bars | Plot height in pixels. |

### `<ClaimStory />`

Steps through a year of Events from a `POST /recoveries` response with `trace: true`. Choose an Event directly, use Previous and Next, or play through the year. The towers show the year through the selected Event's last Step, and the waterfall shows the selected Event. Play stops at the last Event. Press Play there to restart at the first Event.

Use Previous step and Next step to inspect Steps within the selected Event. The Step counter and caption follow the selection, and the towers update through that Step. The waterfall continues to show the Event's recovery. Moving between Steps pauses Play. Each Event opens at its last Step, including when you change the controlled `eventIndex`. Events without Steps omit the Step controls and caption. A re-offer Step appears under the Event whose reduction freed limit, and its caption identifies the reducing Loss with `reofferedBy`.

Import `stepCaption(step, story)` to display the same plain-language Estimate elsewhere. The caption starts with the Step's Layer kind from `step.basis` and its Layer reference. The helper uses the Step and the story's optional `layers` and formats amounts without currency.

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `data` | `TowersResponse` | required | The towers response. |
| `story` | `RecoveryStory` | required | The Claim story with the Events to display. |
| `riskId` | `string` | all risks | Draw only this risk in the towers. |
| `currency` | `string` | | Appends the currency to the waterfall amounts. |
| `scale` | `'amount' \| 'even'` | `'amount'` | Heights to scale, or every band the same height. |
| `height` | `number` | `420` | Plot height of each tower, in pixels. |
| `eventIndex` | `number` | own state, starting at `0` | Controls the zero-based index into `story.events`. |
| `onEventChange` | `(index: number) => void` | | Called when navigation or playback requests a different Event. |
| `playInterval` | `number` | `1500` | Milliseconds between Events while playing. |
| `className` | `string` | | Added to the outer element. |

### Helpers

Use the Engine’s `POST /recoveries` for Recovery Estimates for illustration and what-if analysis, never for booking.

`RecoveryStory.snapshots`, when present, lists one `StorySnapshot` per Event in `story.events` order. Each snapshot contains a `StorySnapshotLayer` for every Layer in the Claim story.

`RecoveryStory.layers`, when present, lists each Layer's annual aggregate limit and reinstatement count when supplied. `layerViews` copies both fields to the matching `LayerView` and uses `untilStep` to select the position shown by the gauge and dots.

`formatAmount`, `formatPercent`, `layerTerms`, `layerKey` and `assignFills` are exported for building schedules and side panels that match the chart.

`isLayerCedant(block)` (0.3.1 and later) identifies a Layer's cedant block in the reinsurer viewpoint. It returns `false` for retention fillers.

#### `layerViews(story, options)`

Returns a `LayerView[]` for use as `TowerChart.recovery`. Each Layer shows the latest Occurrence for the selected Risk. The amounts cover the whole Occurrence, and `paidForRisk` shows the selected Risk's part. `after` gives the latest Layer position across all Risks.

When Steps supply `byLine`, `layerViews` sums their amounts by reinsurer over the same Steps as `paid`, through `untilStep`.

| Argument | Type | Default | |
| --- | --- | --- | --- |
| `story` | `RecoveryStory` | required | The Claim story. |
| `options.riskId` | `string` | required | The Risk whose Layers to show. |
| `options.untilStep` | `number` | all steps | The last step to include, using the story's 1-based step number. |

## Labels

In narrow blocks, names can wrap or read from bottom to top. If space runs out, the chart shortens the name or leaves the block blank. Shares and other figures appear in full or are left out. A Layer caption drops its terms before wrapping or shortening the name. Hover over a block for the full text.

## Theme

Set any of these on `:root` or on an element around the chart:

```css
:root {
  --rt-font: inherit;
  --rt-ink: #162033;
  --rt-ink-soft: #56627a;
  --rt-surface: #ffffff;
  --rt-rule: #e8ebf0;
  --rt-retention: #d5d9df;
  --rt-loss: #b3261e;
  --rt-paid: rgba(22, 32, 51, 0.24);
  --rt-unpaid-hatch: rgba(22, 32, 51, 0.32);
  --rt-input-line: var(--rt-ink);
  --rt-gauge-track: #d5d9df;
  --rt-gauge-fill: var(--rt-ink);
  --rt-dot-fill: var(--rt-ink);
  --rt-dot-ring: var(--rt-ink-soft);
  --rt-aad-fill: var(--rt-ink);
  --rt-aad-ring: var(--rt-ink-soft);
}
```

Layer colours come from the response: a block's `colorOverride` wins, otherwise each `colorKey` gets a fill from a built-in set.

`--rt-paid` shades the paid fill and the waterfall's stage bars. `--rt-unpaid-hatch` colours the hatching for amounts absorbed by the annual aggregate deductible or blocked by a limit. `--rt-input-line` colours the line for the amount the Layer saw.

`--rt-gauge-track` and `--rt-gauge-fill` colour the annual limit gauge. Exhausted Layers use `--rt-surface` to soften the Layer fill.

`--rt-dot-fill` colours filled reinstatement dots. `--rt-dot-ring` colours the outline of hollow dots.

`--rt-aad-fill` and `--rt-aad-ring` colour the fill and outline of the annual aggregate deductible bucket.

## Documentation

Guides, the API reference and live examples: [towers.vinsa.dev/docs](https://towers.vinsa.dev/docs/).

## Issues

Report chart bugs and ideas in [issues](https://github.com/vineetsarpal/towers/issues). Issues are public: use made-up names and amounts, never real program data. For the API, API keys, or anything that needs real data, write to towers@vinsa.dev.

## Develop

Use Node.js 24.

```sh
npm ci
npm run typecheck
npm test
npm run build
```

## License

[MIT](LICENSE)
