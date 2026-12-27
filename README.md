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

Draws one section per risk. Stacked risks each have a key. Side-by-side risks share one key.

Within a tower, contracts that share a layer highlight together when the reference, type, basis and both limits match. This also applies to `TowerChart`. Clicking another part selects it and sends its key to `onSelect`. The whole layer stays highlighted. Clicking the selected part again clears the selection.

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `theme` | `TowerTheme` | `'harbour'` | Colour palette. See [Theme](#theme). |
| `mode` | `TowerMode` | `'light'` | `'light'`, `'dark'` or `'auto'`. |
| `data` | `TowersResponse` | required | The towers response. |
| `layout` | `'stacked' \| 'side-by-side'` | `'stacked'` | Stack risks or compare them in columns. |
| `riskId` | `string` | all risks | Draw only this risk. |
| `selectedKey` | `string \| null` | own state | Pass a key from `layerKey` or `null` to control selection. |
| `onSelect` | `(key, risk) => void` | | Receives the clicked layer’s key from `layerKey` and its risk. Clearing passes `null` and the risk. |
| `loss` | `number \| null` | `null` | Draws a loss of this amount up every tower. |
| `story` | `RecoveryStory` | | Draws each Risk's view of the Claim story. |
| `untilStep` | `number` | all Steps | Draws the story through this Step, inclusive. |
| `scale` | `'amount' \| 'even'` | `'amount'` | Heights to scale, or every band the same height. |
| `height` | `number` | `420` | Plot height of each tower, in pixels. Side by side, the tallest tower on each scale gets this height. |
| `legend` | `boolean` | `true` | Show the key. |
| `className` | `string` | | Added to the outer element. |

#### Compare risks side by side

Send each version as a risk. Its `insuredName` is the column title. Birch moves between events, so each version includes it once in a separate contract. The same `colorOverride` keeps its colour.

```ts
const birch = { layerRef: 'BIRCH', layerName: 'Birch', layerType: 'XOL', accumulateBasis: 'EVT', isUnlimited: false, order: 100, display: { colorOverride: '#abacea' } }

const program = {
  contracts: [
    { contractRef: 'BIRCH-1', currency: 'USD', layers: [{ ...birch, lowerLimit: 10_000_000, upperLimit: 30_000_000 }] },
    { contractRef: 'BIRCH-2', currency: 'USD', layers: [{ ...birch, lowerLimit: 5_000_000, upperLimit: 25_000_000 }] },
  ],
  risks: [
    { riskId: 'event-1', insuredName: 'First event', contractRefs: ['BIRCH-1'] },
    { riskId: 'event-2', insuredName: 'Second event', contractRefs: ['BIRCH-2'] },
  ],
}
```

Use this request for drawing only because it includes some layers twice. Pass the response to `Towers`.

```tsx
<Towers data={response} layout="side-by-side" />
```

Towers with the same name share a row. Within a row, towers in the same currency share a scale unless you use `scale="even"`.

Each column first looks for the clicked layer in the same contract. If it finds a match, it highlights that layer and any parts shared with other contracts in the same tower. Otherwise it highlights every layer with the same reference, using the layer name when the reference is missing. Clicking an exact match or a reference fallback clears the selection.

### `<TowerChart />`

One tower, with no surrounding layout, for when you build the page yourself.

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `theme` | `TowerTheme` | `'harbour'` | Colour palette. See [Theme](#theme). |
| `mode` | `TowerMode` | `'light'` | `'light'`, `'dark'` or `'auto'`. |
| `tower` | `Tower` | required | The tower to draw. |
| `fills` | `Map<string, string>` | colours for this tower | Share a map from `assignFills(towers)` to keep colours consistent across charts. |
| `selectedKey` | `string \| null` | `null` | A key from `layerKey` or `null` for no selection. |
| `onSelect` | `(key) => void` | | Makes layers clickable. Receives the key from `layerKey` or `null` when cleared. |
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
| `theme` | `TowerTheme` | `'harbour'` | Colour palette. See [Theme](#theme). |
| `mode` | `TowerMode` | `'light'` | `'light'`, `'dark'` or `'auto'`. |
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
| `theme` | `TowerTheme` | `'harbour'` | Colour palette. See [Theme](#theme). |
| `mode` | `TowerMode` | `'light'` | `'light'`, `'dark'` or `'auto'`. |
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

#### `layerKey({ contractRef, layerRef, layerName })`

Two contracts can reuse a layer reference, so `contractRef` is required and may be `null`. The key uses `layerRef`, falling back to `layerName` and then `'unknown'`. Build keys only with `layerKey` and compare them for equality. Don't read their text.

To find the clicked layer in your own request, use the key from `onSelect` with the `program` above.

```ts
import { layerKey } from '@vinsa/towers'

function findLayer(key: string | null) {
  for (const { contractRef, layers } of program.contracts) {
    const match = layers.find(layer => layerKey({ ...layer, contractRef }) === key)
    if (match) return match
  }
}
```

#### `layerViews(story, options)`

Returns a `LayerView[]` for use as `TowerChart.recovery`. Each Layer shows the latest Occurrence for the selected Risk. The amounts cover the whole Occurrence, and `paidForRisk` shows the selected Risk's part. `after` gives the latest Layer position across all Risks.

When Steps supply `byLine`, `layerViews` sums their amounts by reinsurer over the same Steps as `paid`, through `untilStep`.

| Argument | Type | Default | |
| --- | --- | --- | --- |
| `story` | `RecoveryStory` | required | The Claim story. |
| `options.riskId` | `string` | required | The Risk whose Layers to show. |
| `options.untilStep` | `number` | all steps | The last step to include, using the story's 1-based step number. |

## Labels

On a facultative (FAC) or quota share (QS) Layer, **Facultative, 20% of the risk** means the placed share covers 20% of the whole risk. The percentage beside a reinsurer is its share of the Layer. Towers with surplus show no share of the risk.

Narrow strips drop the name and keep the percentage, first **FAC 20%** or **QS 20%**, then **20%**. The label can read from bottom to top. Other captions drop their terms before wrapping or shortening the name. Hover over a block for the full text.

## Theme

All four components use Harbour in light mode by default. A Claim story passes its settings to the towers and waterfall.

```tsx
<Towers data={response} theme="orchard" mode="auto" />
```

Import the types `TowerTheme` and `TowerMode` from `@vinsa/towers`. For a picker, use the readonly `TOWER_THEMES` list. It contains `'harbour'`, `'orchard'`, `'dusk'`, `'bold'` and `'classic'`, in that order. Bold uses white labels on strong colours. Classic light keeps the original ten pastels. Unknown settings fall back to the defaults.

The components paint no background. Use `mode="dark"` on a dark page or card. With `mode="auto"`, CSS `light-dark()` follows the page's `color-scheme`. A page that declares no dark support stays light even on a dark device. Browsers without `light-dark()` also stay light.

### Contract colours

Each new `colorKey` takes the next fill. Towers in a Risk share the same colours. A Contract's `colorOverride` replaces its fill and still takes its place in the order.

For separate charts, pass the same `fills` map to each `TowerChart`. A supplied map takes precedence over the response and theme. A missing key leaves the block unfilled.

```tsx
const fills = assignFills(risk.towers, { theme: 'dusk', mode: 'dark' })
```

`assignFills(towers, options?)` returns a map of hex colours and preserves any overrides. It defaults to Harbour light. A shared map has fixed colours and cannot follow `auto`. The helper returns light colours for `auto`. Omit `fills` to let a chart follow the page.

On an opaque hex or RGB override, the chart chooses the more readable of the theme's light-mode ink and dark-mode label. Other colours keep the usual label. Check contrast when you supply your own colours. Some fills can look alike with red-green colour blindness. Keep names and captions available.

### CSS variables

The theme supplies the defaults. Set any of these variables on `:root`, a parent or the component itself to override them.

| Variables | What they change |
| --- | --- |
| `--rt-font` | Font family. Inherits by default. |
| `--rt-ink` | Main text and selection ring. Block labels follow the ink except in Bold or when the chart picks text for an override. |
| `--rt-ink-soft` | Secondary text and retention labels. |
| `--rt-surface` | Caption background, status marks and exhausted Layer shading. |
| `--rt-rule` | Grid lines and control borders. |
| `--rt-retention`, `--rt-loss` | Retention fill and loss marker. |
| `--rt-paid` | Paid shading and waterfall stage bars. The bars use the theme accent by default. |
| `--rt-unpaid-hatch` | Hatching for amounts absorbed by the annual aggregate deductible or blocked by a limit. |
| `--rt-input-line`, `--rt-quote-outline` | Layer input line and dashed quote edge. Both follow the ink. |
| `--rt-gauge-track`, `--rt-gauge-fill` | Annual limit gauge track and fill. |
| `--rt-dot-fill`, `--rt-dot-ring` | Filled reinstatement dots and hollow dot outlines. |
| `--rt-aad-fill`, `--rt-aad-ring` | Annual aggregate deductible bucket fill and outline. |

The gauge, dots and bucket use the accent for their fills. Both ring variables follow the soft ink.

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
