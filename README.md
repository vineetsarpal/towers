<div align="center">

<a href="https://towers.vinsa.dev">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/vineetsarpal/towers/main/.github/assets/logo-dark.svg">
    <img src="https://raw.githubusercontent.com/vineetsarpal/towers/main/.github/assets/logo.svg" alt="Towers logo" width="72">
  </picture>
</a>

<h1>Towers</h1>

<p><strong>Reinsurance visualized.</strong><br>
Every layer, every share, in one clear picture.</p>

<p>
  <a href="https://www.npmjs.com/package/@vinsa/towers"><img src="https://img.shields.io/npm/v/@vinsa/towers?color=1f6fb2&label=npm" alt="npm version"></a>
  <a href="https://github.com/vineetsarpal/towers/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/vineetsarpal/towers/ci.yml?branch=main&label=CI" alt="CI status"></a>
  <img src="https://img.shields.io/badge/React-18%2B-1d8f86" alt="React 18 or later">
  <a href="https://github.com/vineetsarpal/towers/blob/main/LICENSE"><img src="https://img.shields.io/badge/license-MIT-e0982f" alt="MIT license"></a>
</p>

<p>
  <a href="https://towers.vinsa.dev"><b>Website</b></a> ·
  <a href="https://towers.vinsa.dev/docs/start/quickstart/"><b>Quickstart</b></a> ·
  <a href="https://towers.vinsa.dev/docs/"><b>Docs</b></a> ·
  <a href="https://github.com/vineetsarpal/towers/issues"><b>Issues</b></a>
</p>

<a href="https://towers.vinsa.dev">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/vineetsarpal/towers/main/.github/assets/tower-dark.png">
    <img src="https://raw.githubusercontent.com/vineetsarpal/towers/main/.github/assets/tower-light.png" alt="A reinsurance tower: a 50% quota share beside two excess layers on the retention, with an umbrella layer across the top" width="840">
  </picture>
</a>

</div>

<br>

`@vinsa/towers` is a set of React components for drawing reinsurance programs. Send a program to the Towers API, pass the response to `<Towers />`, and you get a chart people can read, click and compare.

## Features

- **True to scale.** Height is the amount, width is the share of the risk, and grey is what the cedant keeps.
- **Real program structures.** Quota share, surplus, facultative and excess of loss, with each reinsurer's share.
- **Interactive.** Click a layer to highlight it, or run a loss up the tower.
- **Side by side.** Compare two events, two years or two quotes on one scale.
- **Five themes.** Each in light and dark, adjustable with CSS variables.
- **Light to add.** TypeScript types included, works with Next.js server components, and has no runtime dependencies.

## Quick start

**1. Install the package**

```sh
npm install @vinsa/towers
```

**2. Build the towers**

[Get an API key](https://towers.vinsa.dev/docs/start/api-key/) and describe your program. Call the API from your server so the key stays private.

```sh
curl https://towers-api.vinsa.dev/api/v1/towers \
  -H "Authorization: Bearer $TOWERS_API_KEY" \
  -H "Content-Type: application/json" \
  -d @program.json
```

The [Quickstart](https://towers.vinsa.dev/docs/start/quickstart/) has a `program.json` you can copy.

**3. Draw them**

```tsx
import { Towers, type TowersResponse } from '@vinsa/towers'
import '@vinsa/towers/styles.css'

export function ProgramTowers({ response }: { response: TowersResponse }) {
  return <Towers data={response} />
}
```

Pass the response through unchanged. The API works out the layering and this package draws it.

> [!TIP]
> Using a coding agent? Run `npx skills add https://towers.vinsa.dev` to install the Towers skill in your project.

## See it in action

<table>
  <tr>
    <th width="50%">Run a loss up the tower</th>
    <th width="50%">Compare events side by side</th>
  </tr>
  <tr>
    <td>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/vineetsarpal/towers/main/.github/assets/loss-dark.png">
    <img src="https://raw.githubusercontent.com/vineetsarpal/towers/main/.github/assets/loss-light.png" alt="A tower with a 6.2M loss line reaching into the second excess layer">
  </picture>
    </td>
    <td>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/vineetsarpal/towers/main/.github/assets/compare-dark.png">
    <img src="https://raw.githubusercontent.com/vineetsarpal/towers/main/.github/assets/compare-light.png" alt="First-event and second-event towers drawn side by side on one scale">
  </picture>
    </td>
  </tr>
  <tr>
    <td><code>&lt;Towers data={response} loss={6_200_000} /&gt;</code></td>
    <td><code>&lt;Towers data={response} layout="side-by-side" /&gt;</code></td>
  </tr>
</table>

### Themes

<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/vineetsarpal/towers/main/.github/assets/themes-dark.png">
    <img src="https://raw.githubusercontent.com/vineetsarpal/towers/main/.github/assets/themes-light.png" alt="The same tower in the Harbour, Orchard, Dusk, Bold and Classic themes">
  </picture>
</div>

<br>

```tsx
<Towers data={response} theme="dusk" mode="auto" />
```

`mode` is `light`, `dark` or `auto`, which follows your page's `color-scheme`. See [Theming](https://towers.vinsa.dev/docs/react/theming/) for fonts, colours and CSS variables.

## Components

| Component | What it draws |
| --- | --- |
| [`<Towers />`](https://towers.vinsa.dev/docs/react/towers/) | A whole response, with headings, a key and selection. Start here. |
| [`<TowerChart />`](https://towers.vinsa.dev/docs/react/tower-chart/) | One tower, for building your own layout. |
| [`<ClaimStory />`](https://towers.vinsa.dev/docs/react/claim-story/) | A year of events, step by step, on the towers. Beta. |
| [`<RecoveryWaterfall />`](https://towers.vinsa.dev/docs/react/claim-story/#recoverywaterfall) | One event from gross loss to net retained. Beta. |

[Helpers](https://towers.vinsa.dev/docs/react/helpers/) such as `layerKey`, `formatAmount` and `assignFills` keep your own tables and panels in step with the chart. Recovery figures are estimates for illustration, never for booking.

<details>
<summary><b>How to read the labels</b></summary>

<br>

- **Facultative, 20% of the risk** means the placed share covers 20% of the whole risk. Quota share reads the same way. Towers with surplus show no share of the risk.
- The percentage beside a reinsurer is its share of that layer.
- Narrow strips drop the name first: **FAC 20%** or **QS 20%**, then **20%**. Hover over a block for the full text.

</details>

## Documentation

| Page | What's in it |
| --- | --- |
| [How Towers works](https://towers.vinsa.dev/docs/start/how-it-works/) | The idea in one page |
| [Next.js guide](https://towers.vinsa.dev/docs/guides/nextjs/) | Fetch on the server, draw on the page |
| [Existing portal guide](https://towers.vinsa.dev/docs/guides/existing-portal/) | Add towers to an app with its own backend |
| [Request reference](https://towers.vinsa.dev/docs/api/request/) | Every field you can send |
| [Response reference](https://towers.vinsa.dev/docs/api/response/) | Every field you get back |

## Contributing

Bug reports and ideas are welcome in [issues](https://github.com/vineetsarpal/towers/issues). They are public, so use made-up names and amounts, never real program data. For the API, API keys or anything that needs real data, write to [towers@vinsa.dev](mailto:towers@vinsa.dev). Report security problems [privately](https://github.com/vineetsarpal/towers/blob/main/SECURITY.md).

To work on the package, use Node.js 24:

```sh
npm ci
npm run typecheck
npm test
npm run build
```

## License

[MIT](https://github.com/vineetsarpal/towers/blob/main/LICENSE)
