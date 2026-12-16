# Licenses: Open for Business

This file records the licensing position rather than inventing one. It has two parts: what is
owned by this project, and what is quoted from someone else.

## Project-owned material

| Material | Location | Status |
| --- | --- | --- |
| Site code (validation, rendering, theme, client enhancement) | `src/ofb/` | Follows the repository license, GPL-3.0 (`/LICENSE-GPL.md`, `package.json`). |
| Collection and export tooling | `scripts/ofb/` | Follows the repository license, GPL-3.0. |
| Tests | `tests/ofb.test.mjs` | Follows the repository license, GPL-3.0. |
| Research records (sources, releases, deployments, prompts, runs, timeline) | `public/openforbussiness/data/` | **No license chosen yet.** |
| Case-study prose, methodology text, README | `openforbussiness/` | **No license chosen yet.** |

The research records and prose are deliberately left without a chosen license. The owner has not
selected terms for them, and this project will not pick a license on the owner's behalf. Until a
choice is made, default copyright applies: the material may be read and cited, but not
redistributed as a derivative dataset.

When the owner chooses, replace the two rows above with the chosen license and add the
corresponding license file next to this one. Suggested only as options, not as a decision:
CC BY 4.0 for prose, CC0 or CC BY 4.0 for the JSON records.

## Third-party material

No third-party license is relicensed, sublicensed or altered by this project.

- **License texts and clauses.** Quotations from the Llama 3.1 Community License Agreement, the
  Kimi K2 Modified MIT License, the MIT License, Apache-2.0 and the OSI Open Source AI Definition
  1.0 are reproduced in short excerpts for identification and commentary, with issuer, URL, clause
  and access date. Copyright remains with the respective issuers.
- **Model cards and repository metadata.** License identifiers, file listings and dates were read
  from the Hugging Face model API and from each issuer's model card. Those pages remain under
  their own terms.
- **Gateway catalogue metadata.** Provider model IDs, region fields and token prices were read from
  the Requesty model catalogue on the access date recorded in `sources.json`.
- **Papers.** Every arXiv reference is linked, not mirrored.
- **Fonts and window chrome.** `@sakun/system.css` is used under its own license; the Chicago,
  Monaco, Geneva-style faces ship with that package and are not redistributed separately here.

## What this project does not claim

Publishing a permissive weights license does not make a model open source, and this project does
not make that inference. See `methodology/` for the four separate questions: gratis access,
downloadable weights, free-software freedoms, and the OSI Open Source AI Definition 1.0, and why
they are never collapsed into a single score.
