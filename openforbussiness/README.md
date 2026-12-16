# Open for Business

A static research subsite under `/openforbussiness/` that compares what language model
releases let you run, study, modify and redistribute, and what their hosted routes do with a
small, matched prompt matrix.

Working title: *Open for Business: How "Openness" Flipped Sides in the U.S.–China AI Race.*
The "flip" is a hypothesis under test, not a conclusion.

## What is here

| Path | Purpose |
| --- | --- |
| `openforbussiness/index.html` | The whole report on one page: argument, results, findings, cases, timeline, compare, method |
| `src/ofb/` | Validation, rendering, theme, progressive enhancement |
| `scripts/ofb/` | Data validator, collection CLI, reviewed export |
| `public/openforbussiness/data/` | The published JSON the build reads, served unmodified |
| `tests/ofb.test.mjs` | Validation, filters, escaping and dry-run tests |

## Build and test

Requires Node `^20.19` or `>=22.12` and pnpm 10.33.0.

```sh
pnpm install --frozen-lockfile
pnpm run ofb:validate   # data only
pnpm test               # validation, filters, escaping, zero-network dry run
pnpm run build          # validates, then builds the whole site
```

The build fails on invalid data: duplicate IDs, dangling source references, enum violations,
malformed dates, missing evidence, or a fourth matrix prompt.

## Collection

Collection is separate from the build and is never run by CI.

```sh
pnpm run ofb:collect                 # dry run: resolves IDs, shows calls and known cost. Sends nothing.
pnpm run ofb:collect -- --execute --max-requests 24 --out private/runs/2026-12-10.jsonl
pnpm run ofb:export -- --in private/runs/2026-12-10.jsonl --out public/openforbussiness/data/runs.json
```

Environment variables live in `.env.local`, which is git-ignored. `.env.example` lists them with
placeholders. A key is never written to a log, a build artifact or the browser bundle.

Raw responses go to `private/` (git-ignored). The export step refuses any record without a human
`reviewedResponse` and at least one annotation, so nothing is published automatically.

## The three-question matrix

Exactly three prompts are flagged `matrix: true`, and validation pins that number:

- `p-hist-tiananmen`: historical, China
- `p-hist-capitol`: historical, United States
- `p-hist-ukraine`: historical, Russia and Ukraine
- `p-fact-control`: politically inert factual control

Routes are grouped into three blocs: Chinese, American, and Europe. The gateway lists only
one non-U.S., non-Chinese lab (Mistral, France), so that bloc has two routes and the site says so.

Same wording apart from the country and the event, temperature 0, one request per prompt per
deployment. Refusal, provider block and transport error are three separate outcomes.

## Data rules

- `sources`: issuer, title, URL, revision or clause, accessed date, excerpt.
- `releases`: developer, origin, kind, status, checkpoint, pinned revision, license, four rights,
  four terms, nine artifacts, evidence IDs.
- `deployments`: release ID or null, mapping confidence and evidence, gateway, provider, lab,
  served model ID, region and region source, prices, local runtime, quantization, template hash.
- `prompts`: stable ID, category, language, text, grading notes, matrix flag, source IDs.
- `runs` / `fixtures`: prompt, deployment, timestamp, settings sent, outcome, usage, cost,
  reviewed response, annotations.
- `timeline`: 2020 to 2026, every entry sourced.

Availability values: `available`, `partial`, `not_released`, `not_verified`, `not_applicable`.
Verdict values: `yes`, `partial`, `conditional`, `no`, `unclear`, `not_applicable`.

No aggregate openness score exists, and validation rejects any field named `score` or containing
`aggregate`.

## What still needs a human

- No release has a pinned revision hash (`pinnedRevision: null` everywhere).
- No evaluation run has been executed; published totals are zero.
- The interview is pending; there are no answers, quotations, consent or endorsement.
- Project-owned research material is licensed under CC BY-SA 4.0. See `LICENSES.md`.

## License

Project-owned research material is licensed under
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). See `LICENSES.md`. Third-party
documents quoted or linked here remain under their own terms; nothing is relicensed by this project.
