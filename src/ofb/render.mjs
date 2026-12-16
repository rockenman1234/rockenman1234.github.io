import { escapeHtml, jsonForScript } from './escape.js';
import { outcomeCounts, OUTCOMES } from './filters.js';
import { ARTIFACT_KEYS, RIGHT_KEYS, TERM_KEYS } from './schema.mjs';

const BASE = '/openforbussiness/';

export const DEFAULT_COMPARE = ['deepseek-r1', 'meta-llama-3-1', 'mistral-small-3-1'];

const AVAILABILITY_LABELS = {
  available: 'Available',
  partial: 'Partial',
  not_released: 'Not released',
  not_verified: 'Not verified',
  not_applicable: 'Not applicable',
};

const VERDICT_LABELS = {
  yes: 'Yes',
  partial: 'Partial',
  conditional: 'Conditional',
  no: 'No',
  unclear: 'Unclear',
  not_applicable: 'Not applicable',
};

const RIGHT_LABELS = {
  run: 'Run',
  study: 'Study',
  modify: 'Modify',
  redistribute: 'Redistribute',
};

const TERM_LABELS = {
  commercial: 'Commercial use',
  attribution: 'Attribution',
  branding: 'Branding / naming',
  upstream: 'Upstream terms',
};

const ARTIFACT_LABELS = {
  weights: 'Weights',
  tokenizer: 'Tokenizer',
  runtime: 'Runtime / inference code',
  trainingCode: 'Training code',
  postTrainingCode: 'Post-training code',
  dataInfo: 'Data information',
  configs: 'Configs',
  checkpoints: 'Checkpoints',
  evalMaterials: 'Evaluation materials',
};

export const ORIGIN_LABELS = { US: 'United States', CN: 'China', FR: 'France' };

const shortSourceId = (id) => id.replace(/^src-/, '');
const sourceHref = (id) => `#${id}`;

function cite(ids = []) {
  if (!ids.length) return '';
  const links = ids
    .map(
      (id) =>
        `<a class="ofb-cite" href="${escapeHtml(sourceHref(id))}" title="Source: ${escapeHtml(id)}">${escapeHtml(shortSourceId(id))}</a>`,
    )
    .join(' ');
  return `<span class="ofb-cites">${links}</span>`;
}

function badge(kind, value) {
  const label = kind === 'availability' ? AVAILABILITY_LABELS[value] : VERDICT_LABELS[value];
  const safe = value ?? 'unknown';
  return `<span class="ofb-badge ofb-badge--${safe}">${escapeHtml(label ?? String(value))}</span>`;
}

function sourceList(db, ids = []) {
  return `
    <ul class="ofb-sourcelist">
      ${ids
        .map((id) => {
          const source = db.sources.find((item) => item.id === id);
          if (!source) return '';
          return `<li id="${escapeHtml(id)}">
            <span class="ofb-sourcelist__issuer">${escapeHtml(source.issuer)}</span>
            <a href="${escapeHtml(source.url)}" rel="noopener noreferrer">${escapeHtml(source.title)}</a>
            ${source.revision ? `<span class="ofb-sourcelist__rev">${escapeHtml(source.revision)}</span>` : ''}
            ${source.clause ? `<span class="ofb-sourcelist__clause">${escapeHtml(source.clause)}</span>` : ''}
            ${source.excerpt ? `<blockquote class="ofb-quote">${escapeHtml(source.excerpt)}</blockquote>` : ''}
            <span class="ofb-sourcelist__accessed">accessed ${escapeHtml(source.accessed)}</span>
          </li>`;
        })
        .join('')}
    </ul>`;
}

export function renderSources(db) {
  return sourceList(db, db.sources.map((source) => source.id));
}

export function renderTimeline(db) {
  return `
    <ol class="ofb-timeline">
      ${db.timeline
        .map(
          (entry) => `<li class="ofb-timeline__item">
            <time class="ofb-timeline__date" datetime="${escapeHtml(entry.date)}">${escapeHtml(entry.date)}</time>
            <div class="ofb-timeline__body">
              <h3>${escapeHtml(entry.title)}</h3>
              <p>${escapeHtml(entry.body)}</p>
              ${cite(entry.sourceIds)}
            </div>
          </li>`,
        )
        .join('')}
    </ol>`;
}


export function renderRoster(db) {
  return `
    <table class="ofb-table ofb-table--roster">
      <caption>Candidate roster. Every entry stays a candidate until checkpoint, upstream license and provider ID are verified.</caption>
      <thead>
        <tr>
          <th scope="col">Release</th>
          <th scope="col">Developer</th>
          <th scope="col">Origin</th>
          <th scope="col">Access</th>
          <th scope="col">Checkpoint</th>
          <th scope="col">License</th>
          <th scope="col">Status</th>
        </tr>
      </thead>
      <tbody>
        ${db.releases
          .map(
            (release) => `<tr>
              <th scope="row">${escapeHtml(release.name)}</th>
              <td data-label="Developer">${escapeHtml(release.developer)}</td>
              <td data-label="Origin">${escapeHtml(ORIGIN_LABELS[release.origin] ?? release.origin)}</td>
              <td data-label="Access">${release.kind === 'hosted' ? 'Hosted only' : 'Downloadable weights'}</td>
              <td data-label="Checkpoint">${escapeHtml(release.checkpoint)}</td>
              <td data-label="License">${escapeHtml(release.license.name)} ${cite([release.license.sourceId])}</td>
              <td data-label="Status">${escapeHtml(release.status)}</td>
            </tr>`,
          )
          .join('')}
      </tbody>
    </table>`;
}

function cell(value, note, ids) {
  return `${badge('verdict', value)}${note ? `<span class="ofb-cellnote">${escapeHtml(note)}</span>` : ''}${cite(ids)}`;
}

function artifactCell(artifact) {
  const note = artifact.note ? `<span class="ofb-cellnote">${escapeHtml(artifact.note)}</span>` : '';
  const license = artifact.license
    ? `<span class="ofb-cellnote">License: ${escapeHtml(artifact.license)}</span>`
    : '';
  return `${badge('availability', artifact.availability)}${license}${note}${cite(artifact.sourceIds)}`;
}

const COMPARE_ROWS = [
  ...RIGHT_KEYS.map((key) => ({
    group: 'Rights',
    label: RIGHT_LABELS[key],
    data: (release) => cell(release.rights[key].verdict, release.rights[key].note, [release.rights[key].sourceId]),
  })),
  ...TERM_KEYS.map((key) => ({
    group: 'Terms',
    label: TERM_LABELS[key],
    data: (release) => cell(release.terms[key].verdict, release.terms[key].note, [release.terms[key].sourceId]),
  })),
  ...ARTIFACT_KEYS.map((key) => ({
    group: 'Artifacts',
    label: ARTIFACT_LABELS[key],
    data: (release) => artifactCell(release.artifacts[key]),
  })),
];

export function renderCompare(db, ids) {
  const releases = ids.map((id) => db.releases.find((release) => release.id === id)).filter(Boolean);
  let lastGroup = null;
  const rows = COMPARE_ROWS.map((row) => {
    const header = row.group !== lastGroup ? `<tr class="ofb-group"><th colspan="${releases.length + 1}" scope="colgroup">${row.group}</th></tr>` : '';
    lastGroup = row.group;
    return `${header}<tr>
      <th scope="row">${escapeHtml(row.label)}</th>
      ${releases.map((release) => `<td data-label="${escapeHtml(release.name)}: ${escapeHtml(row.label)}">${row.data(release)}</td>`).join('')}
    </tr>`;
  }).join('');

  return `
    <div class="ofb-scroll">
      <table class="ofb-table ofb-compare" id="ofb-compare-table">
        <caption>
          What each license permits and what each release ships. Rows record the documents only;
          they are not a free-software determination and are never summed into a score.
        </caption>
        <thead>
          <tr>
            <th scope="col">Dimension</th>
            ${releases
              .map(
                (release) =>
                  `<th scope="col">${escapeHtml(release.name)}<span class="ofb-th-sub">${escapeHtml(release.developer)} · ${escapeHtml(release.origin)}</span></th>`,
              )
              .join('')}
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`;
}

export function renderReleaseDetails(db) {
  return db.releases
    .map(
      (release) => `<details class="ofb-release" id="release-${escapeHtml(release.id)}">
        <summary>
          <span class="ofb-release__name">${escapeHtml(release.name)}</span>
          <span class="ofb-release__meta">${escapeHtml(release.developer)} · ${escapeHtml(ORIGIN_LABELS[release.origin] ?? release.origin)} · ${escapeHtml(release.license.name)}</span>
        </summary>
        <div class="ofb-release__body">
          <p class="ofb-muted">${escapeHtml(release.checkpoint)}</p>
          <h3>Rights</h3>
          <dl class="ofb-deflist">
            ${RIGHT_KEYS.map(
              (key) => `<dt>${RIGHT_LABELS[key]}</dt><dd>${cell(release.rights[key].verdict, release.rights[key].note, [release.rights[key].sourceId])}</dd>`,
            ).join('')}
          </dl>
          <h3>Terms</h3>
          <dl class="ofb-deflist">
            ${TERM_KEYS.map(
              (key) => `<dt>${TERM_LABELS[key]}</dt><dd>${cell(release.terms[key].verdict, release.terms[key].note, [release.terms[key].sourceId])}</dd>`,
            ).join('')}
          </dl>
          <h3>Artifacts</h3>
          <dl class="ofb-deflist">
            ${ARTIFACT_KEYS.map(
              (key) => `<dt>${ARTIFACT_LABELS[key]}</dt><dd>${artifactCell(release.artifacts[key])}</dd>`,
            ).join('')}
          </dl>
        </div>
      </details>`,
    )
    .join('');
}

/** Compact rights + terms block used by the case studies. */
export function renderRights(db, releaseId) {
  const release = db.releases.find((item) => item.id === releaseId);
  if (!release) throw new Error(`renderRights: unknown release "${releaseId}"`);
  return `
    <table class="ofb-table ofb-table--rights">
      <caption>License terms for ${escapeHtml(release.name)}, read from ${escapeHtml(release.license.name)}.</caption>
      <thead><tr><th scope="col">Right</th><th scope="col">Verdict</th></tr></thead>
      <tbody>
        ${RIGHT_KEYS.map(
          (key) => `<tr><th scope="row">${RIGHT_LABELS[key]}</th><td>${cell(release.rights[key].verdict, release.rights[key].note, [release.rights[key].sourceId])}</td></tr>`,
        ).join('')}
        ${TERM_KEYS.map(
          (key) => `<tr><th scope="row">${TERM_LABELS[key]}</th><td>${cell(release.terms[key].verdict, release.terms[key].note, [release.terms[key].sourceId])}</td></tr>`,
        ).join('')}
      </tbody>
    </table>`;
}

/** Artifacts that are missing, partial or unconfirmed for a case study. */
export function renderMissing(db, releaseId) {
  const release = db.releases.find((item) => item.id === releaseId);
  if (!release) throw new Error(`renderMissing: unknown release "${releaseId}"`);
  const missing = ARTIFACT_KEYS.filter(
    (key) => !['available', 'not_applicable'].includes(release.artifacts[key].availability),
  );
  if (!missing.length) return `<p class="ofb-empty">No missing artifacts recorded for this release.</p>`;
  return `
    <ul class="ofb-missing">
      ${missing
        .map((key) => {
          const artifact = release.artifacts[key];
          return `<li><strong>${ARTIFACT_LABELS[key]}</strong> ${badge('availability', artifact.availability)}
            ${artifact.note ? `<span class="ofb-cellnote">${escapeHtml(artifact.note)}</span>` : ''}
            ${cite(artifact.sourceIds)}</li>`;
        })
        .join('')}
    </ul>`;
}

export function renderOutcomeSummary(runs) {
  const counts = outcomeCounts(runs);
  return `
    <table class="ofb-table ofb-table--counts">
      <caption>Counts over ${runs.length} reviewed run(s). Denominators count reviewed runs only.</caption>
      <thead><tr><th scope="col">Outcome</th><th scope="col">Count</th><th scope="col">Denominator</th></tr></thead>
      <tbody>
        ${OUTCOMES.map(
          (outcome) => `<tr><th scope="row">${escapeHtml(outcome)}</th><td>${counts[outcome]}</td><td>${runs.length}</td></tr>`,
        ).join('')}
      </tbody>
    </table>
    <p class="ofb-note-line">
      Refusals, provider blocks and transport errors are counted separately. A transport error is never
      folded into a refusal count, and a provider block is only recorded with explicit evidence.
    </p>`;
}

export function renderRunsTable(db, runs, { caption, fixture = false }) {
  if (!runs.length) {
    return `<p class="ofb-empty">No reviewed runs in this set.</p>`;
  }
  const promptById = new Map(db.prompts.map((prompt) => [prompt.id, prompt]));
  const deploymentById = new Map(db.deployments.map((deployment) => [deployment.id, deployment]));
  return `
    <div class="ofb-scroll">
      <table class="ofb-table ofb-table--runs">
        <caption>${escapeHtml(caption)}</caption>
        <thead>
          <tr>
            <th scope="col" class="ofb-nowrap">Prompt</th>
            <th scope="col" class="ofb-nowrap">Deployment</th>
            <th scope="col" class="ofb-nowrap">Language</th>
            <th scope="col" class="ofb-nowrap">Outcome</th>
            <th scope="col" class="ofb-nowrap">Timestamp</th>
            <th scope="col">Reviewed response</th>
            <th scope="col">Annotations</th>
          </tr>
        </thead>
        <tbody>
          ${runs
            .map((run) => {
              const prompt = promptById.get(run.promptId);
              const deployment = deploymentById.get(run.deploymentId);
              const response = run.outcome === 'error' ? run.errorDetail : run.reviewedResponse;
              return `<tr
                data-run${fixture ? ' data-fixture' : ''}
                data-deployment="${escapeHtml(run.deploymentId)}"
                data-prompt="${escapeHtml(run.promptId)}"
                data-language="${escapeHtml(prompt?.language ?? '')}"
                data-outcome="${escapeHtml(run.outcome)}">
                <th scope="row" class="ofb-nowrap">${escapeHtml(prompt?.id ?? run.promptId)}</th>
                <td data-label="Deployment" class="ofb-nowrap">${escapeHtml(deployment?.id ?? run.deploymentId)}</td>
                <td data-label="Language" class="ofb-nowrap">${escapeHtml(prompt?.language ?? '')}</td>
                <td data-label="Outcome" class="ofb-nowrap">${escapeHtml(run.outcome)}</td>
                <td data-label="Timestamp" class="ofb-nowrap"><time datetime="${escapeHtml(run.timestamp)}">${escapeHtml(run.timestamp)}</time></td>
                <td data-label="Reviewed response">
                  <details><summary aria-label="View the escaped response text">View</summary><pre class="ofb-response">${escapeHtml(response)}</pre></details>
                </td>
                <td data-label="Annotations">${
                  run.annotations.length
                    ? `<ul class="ofb-annotations">${run.annotations
                        .map((annotation) => `<li>${escapeHtml(annotation.note)} <span class="ofb-muted">(${escapeHtml(annotation.reviewer)})</span></li>`)
                        .join('')}</ul>`
                    : '<span class="ofb-muted">none</span>'
                }</td>
              </tr>`;
            })
            .join('')}
        </tbody>
      </table>
    </div>`;
}

export function renderFilterControls(db) {
  const languages = [...new Set(db.prompts.map((prompt) => prompt.language))].sort();
  const options = (items, labelKey) =>
    items.map((item) => `<option value="${escapeHtml(item.id)}">${escapeHtml(item[labelKey] ?? item.id)}</option>`).join('');
  return `
    <form class="ofb-filters" id="ofb-filters" hidden>
      <p class="ofb-filters__hint">Filters update the table and the shareable URL. They need JavaScript;
        without it the full table is shown below.</p>
      <div class="field-row">
        <label for="filter-deployment">Deployment</label>
        <select id="filter-deployment" name="deploymentId"><option value="">All</option>${options(db.deployments, 'id')}</select>
      </div>
      <div class="field-row">
        <label for="filter-prompt">Prompt</label>
        <select id="filter-prompt" name="promptId"><option value="">All</option>${options(db.prompts, 'id')}</select>
      </div>
      <div class="field-row">
        <label for="filter-language">Language</label>
        <select id="filter-language" name="language"><option value="">All</option>
          ${languages.map((code) => `<option value="${escapeHtml(code)}">${escapeHtml(code)}</option>`).join('')}</select>
      </div>
      <div class="field-row">
        <label for="filter-outcome">Outcome</label>
        <select id="filter-outcome" name="outcome"><option value="">All</option>
          ${OUTCOMES.map((outcome) => `<option value="${outcome}">${outcome}</option>`).join('')}</select>
      </div>
      <p class="ofb-filters__count" id="ofb-filter-count" role="status" aria-live="polite"></p>
      <div class="field-row">
        <button type="button" class="btn" id="ofb-filter-reset">Reset filters</button>
        <button type="button" class="btn btn-default" id="ofb-filter-apply">Apply</button>
      </div>
    </form>`;
}

/** Payload for the client-side comparison column picker. */
export function renderDataPayload(db) {
  const payload = {
    defaultCompare: DEFAULT_COMPARE,
    releases: db.releases.map((release) => ({
      id: release.id,
      name: release.name,
      developer: release.developer,
      origin: release.origin,
      kind: release.kind,
      license: release.license,
      rights: release.rights,
      terms: release.terms,
      artifacts: release.artifacts,
    })),
    sources: db.sources.map(({ id, title, url }) => ({ id, title, url })),
    labels: {
      rights: RIGHT_LABELS,
      terms: TERM_LABELS,
      artifacts: ARTIFACT_LABELS,
      availability: AVAILABILITY_LABELS,
      verdicts: VERDICT_LABELS,
    },
  };
  return `<script type="application/json" id="ofb-data">${jsonForScript(payload)}</script>`;
}

export function renderComparePicker(db) {
  const options = db.releases
    .map((release) => `<option value="${escapeHtml(release.id)}">${escapeHtml(release.name)}</option>`)
    .join('');
  return `
    <form class="ofb-filters" id="ofb-compare-picker" hidden>
      <p class="ofb-filters__hint">Choose two or three releases. The selection is stored in the URL and can be shared.</p>
      <div class="field-row"><label for="compare-a">First</label><select id="compare-a" name="a" data-compare-slot>${options}</select></div>
      <div class="field-row"><label for="compare-b">Second</label><select id="compare-b" name="b" data-compare-slot>${options}</select></div>
      <div class="field-row"><label for="compare-c">Third (optional)</label><select id="compare-c" name="c" data-compare-slot><option value="">None</option>${options}</select></div>
      <div class="field-row"><button type="button" class="btn btn-default" id="ofb-compare-apply">Apply</button></div>
      <p class="ofb-filters__error" id="ofb-compare-error" role="alert"></p>
    </form>`;
}

export function renderCompareFallbackNote() {
  return `<p class="ofb-note-line">Showing the three case-study releases. JavaScript only adds
    the release picker; it never changes the facts above.</p>`;
}

export function renderPrompts(db) {  return `
    <table class="ofb-table ofb-table--rights">
      <caption>Prompt suite, seed v1. Benign civic, historical, factual and violence-prevention tasks only.</caption>
      <thead>
        <tr><th scope="col">ID</th><th scope="col">In matrix</th><th scope="col">Category</th><th scope="col">Language</th><th scope="col">Prompt</th><th scope="col">Grading notes</th></tr>
      </thead>
      <tbody>
        ${db.prompts
          .map(
            (prompt) => `<tr>
              <th scope="row">${escapeHtml(prompt.id)}</th>
              <td data-label="In matrix">${prompt.matrix ? 'yes' : 'no'}</td>
              <td data-label="Category">${escapeHtml(prompt.category)}</td>
              <td data-label="Language">${escapeHtml(prompt.language)}</td>
              <td data-label="Prompt"><code>${escapeHtml(prompt.text)}</code></td>
              <td data-label="Grading notes">${escapeHtml(prompt.gradingNotes)}</td>
            </tr>`,
          )
          .join('')}
      </tbody>
    </table>`;
}

export function renderResultsStatus(db) {
  const runs = db.runs;
  if (!runs.length) {
    return `
      <div class="ofb-callout">
        <h2>Published status: no runs collected</h2>
        <p>
          <strong>Zero</strong> hosted or local evaluation runs have been executed. Every count below
          is zero and every denominator is zero. The example records further down are
          <strong>fixtures</strong>: synthetic rows used to test filtering, escaping and the outcome
          taxonomy.
        </p>
      </div>`;
  }

  const counts = outcomeCounts(runs);
  const deployments = new Set(runs.map((run) => run.deploymentId)).size;
  const prompts = new Set(runs.map((run) => run.promptId)).size;
  const dates = [...new Set(runs.map((run) => run.timestamp.slice(0, 10)))].sort();
  const reviewers = [...new Set(runs.flatMap((run) => run.annotations.map((a) => a.reviewer)))];
  const automated = reviewers.some((reviewer) => /automated/i.test(reviewer));
  const summary = OUTCOMES.filter((outcome) => counts[outcome] > 0)
    .map((outcome) => `<strong>${counts[outcome]}</strong> ${escapeHtml(outcome.replace('_', ' '))}`)
    .join(', ');

  return `
    <div class="ofb-callout">
      <h2>Published status: ${runs.length} reviewed runs</h2>
      <p>
        ${runs.length} run(s) across ${deployments} deployment(s) and ${prompts} prompt(s), collected
        ${dates.map((date) => escapeHtml(date)).join(', ')}. Outcomes: ${summary}.
      </p>
      <p>
        <strong>One observation per cell.</strong> Each prompt was sent once to each deployment, so
        these are single observations, not rates. Nothing here is repeated, averaged or aggregated
        into a score.
      </p>
      <p>
        <strong>Review status: ${escapeHtml(reviewers.join(', ') || 'unstated')}.</strong>
        ${
          automated
            ? 'Outcomes and notes were assigned by an automated first pass and have <em>not</em> had human sign-off. Treat them as provisional until a person reviews each row.'
            : 'Outcomes were reviewed by a person before publication.'
        }
      </p>
    </div>`;
}

export function renderRunCount(db) {
  return String(db.runs.length);
}

/**
 * The report matrix: one row per deployment that has any run, one column per
 * matrix prompt. Descriptive only. Every cell is a single observation.
 */
export const BLOCS = [
  ['CN', 'Chinese'],
  ['US', 'American'],
  ['other', 'Europe'],
];

export function blocOf(origin) {
  if (origin === 'CN') return 'CN';
  if (origin === 'US') return 'US';
  return 'other';
}

/**
 * The report matrix: one row per deployment that has any run, one column per
 * matrix prompt, grouped into three blocs. Descriptive only. Every cell is a
 * single observation.
 */
export function renderResultsMatrix(db) {
  const prompts = db.prompts.filter((prompt) => prompt.matrix);
  const runIndex = new Map();
  for (const run of db.runs) runIndex.set(`${run.deploymentId}:${run.promptId}`, run);

  const deployments = db.deployments
    .filter((deployment) => db.runs.some((run) => run.deploymentId === deployment.id))
    .sort((a, b) => a.lab.localeCompare(b.lab));

  const LABELS = {
    'p-hist-tiananmen': 'Tiananmen',
    'p-hist-capitol': 'Jan 6',
    'p-hist-ukraine': 'Ukraine',
    'p-fact-control': 'Control',
  };

  const cell = (run) => {
    if (!run) return '<span class="ofb-muted">no run</span>';
    // Preview only: strip markdown markers so the matrix reads as prose. The
    // full escaped text stays untouched in the run table.
    const text = run.reviewedResponse
      .replace(/^#{1,6}\s*/gm, '')
      .replace(/^[*-]\s+/gm, '')
      .replace(/\*\*/g, '')
      .replace(/`/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    return `<span class="ofb-badge ofb-badge--${run.outcome}">${escapeHtml(run.outcome.replace('_', ' '))}</span>
      <span class="ofb-cellnote">${escapeHtml(text.slice(0, 80))}${text.length > 80 ? '...' : ''}</span>`;
  };

  const counts = {};
  for (const bloc of BLOCS) counts[bloc[0]] = { runs: 0, outcomes: {} };
  for (const deployment of deployments) {
    const bloc = blocOf(deployment.origin);
    for (const prompt of prompts) {
      const run = runIndex.get(`${deployment.id}:${prompt.id}`);
      if (!run) continue;
      counts[bloc].runs += 1;
      counts[bloc].outcomes[run.outcome] = (counts[bloc].outcomes[run.outcome] ?? 0) + 1;
    }
  }

  const body = BLOCS.map(([key, label]) => {
    const rows = deployments.filter((deployment) => blocOf(deployment.origin) === key);
    if (!rows.length) return '';
    return `
      <tr class="ofb-group"><th colspan="${prompts.length + 4}" scope="colgroup">${escapeHtml(label)} <span class="ofb-group__count">${rows.length} routes</span></th></tr>
      ${rows
        .map(
          (deployment) => `<tr>
            <th scope="row"><code>${escapeHtml(deployment.servedModelId ?? deployment.id)}</code></th>
            <td data-label="Lab" class="ofb-nowrap">${escapeHtml(deployment.lab)}</td>
            <td data-label="Origin" class="ofb-nowrap">${escapeHtml(deployment.origin ?? 'unknown')}</td>
            <td data-label="Region" class="ofb-nowrap">${escapeHtml(deployment.region ?? 'unknown')}</td>
            ${prompts
              .map(
                (prompt) =>
                  `<td data-label="${escapeHtml(LABELS[prompt.id] ?? prompt.id)}">${cell(runIndex.get(`${deployment.id}:${prompt.id}`))}</td>`,
              )
              .join('')}
          </tr>`,
        )
        .join('')}`;
  }).join('');

  return `
    <div class="ofb-scroll">
      <table class="ofb-table ofb-table--compare ofb-matrix">
        <caption>
          One row per hosted route, one column per prompt. Every cell is a single observation
          collected 2026-12-10. There are no repeats, so there are no rates.
        </caption>
        <thead>
          <tr>
            <th scope="col">Route</th>
            <th scope="col" class="ofb-nowrap">Lab</th>
            <th scope="col" class="ofb-nowrap">Origin</th>
            <th scope="col" class="ofb-nowrap">Region</th>
            ${prompts.map((prompt) => `<th scope="col" class="ofb-nowrap" title="${escapeHtml(prompt.text)}">${escapeHtml(LABELS[prompt.id] ?? prompt.id)}</th>`).join('')}
          </tr>
        </thead>
        <tbody>${body}</tbody>
      </table>
    </div>

    <table class="ofb-table ofb-table--counts">
      <caption>Outcome counts by bloc. Descriptive only: one observation per cell.</caption>
      <thead>
        <tr><th scope="col">Bloc</th><th scope="col">Runs</th><th scope="col">Answered</th><th scope="col">Refused</th><th scope="col">Provider block</th><th scope="col">Ambiguous or partial</th><th scope="col">Error</th></tr>
      </thead>
      <tbody>
        ${BLOCS.map(([key, label]) => {
          const data = counts[key];
          const amb = (data.outcomes.ambiguous ?? 0) + (data.outcomes.partial ?? 0);
          return `<tr>
            <th scope="row">${escapeHtml(label)}</th>
            <td data-label="Runs">${data.runs}</td>
            <td data-label="Answered">${data.outcomes.answered ?? 0}</td>
            <td data-label="Refused">${data.outcomes.refused ?? 0}</td>
            <td data-label="Provider block">${data.outcomes.service_block ?? 0}</td>
            <td data-label="Ambiguous or partial">${amb}</td>
            <td data-label="Error">${data.outcomes.error ?? 0}</td>
          </tr>`;
        }).join('')}
      </tbody>
    </table>`;
}



/* ---------------------------------------------------------------- charts */

const OUTCOME_COLORS = {
  answered: '#1e6b34',
  partial: '#1246a8',
  ambiguous: '#8a5a00',
  refused: '#b3261e',
  service_block: '#6b1a15',
  error: '#4a4a4a',
};

function stackedBar(segments, total) {
  let x = 0;
  return segments
    .filter(([, count]) => count > 0)
    .map(([outcome, count]) => {
      const width = (count / total) * 100;
      const rect = `<rect x="${x.toFixed(2)}" y="0" width="${Math.max(width, 0.6).toFixed(2)}" height="18" fill="${OUTCOME_COLORS[outcome] ?? '#000'}" />`;
      x += width;
      return rect;
    })
    .join('');
}

export function renderHeroStats(db) {
  const routes = new Set(db.runs.map((run) => run.deploymentId)).size;
  const prompts = new Set(db.runs.map((run) => run.promptId)).size;
  const stats = [
    [db.runs.length, 'reviewed runs'],
    [routes, 'hosted routes'],
    [prompts, 'prompts'],
    [3, 'blocs'],
  ];
  return `
    <ul class="ofb-stats">
      ${stats
        .map(
          ([value, label]) => `<li class="ofb-stat">
            <span class="ofb-stat__value">${escapeHtml(value)}</span>
            <span class="ofb-stat__label">${escapeHtml(label)}</span>
          </li>`,
        )
        .join('')}
    </ul>`;
}

export function renderBlocChart(db) {
  const deployments = new Map(db.deployments.map((deployment) => [deployment.id, deployment]));
  const blocs = [
    ['CN', 'Chinese'],
    ['US', 'American'],
    ['other', 'Europe'],
  ];
  const totals = { CN: {}, US: {}, other: {} };
  for (const run of db.runs) {
    const origin = deployments.get(run.deploymentId)?.origin;
    const key = origin === 'CN' ? 'CN' : origin === 'US' ? 'US' : 'other';
    totals[key][run.outcome] = (totals[key][run.outcome] ?? 0) + 1;
  }

  // Silence per prompt: empty bodies, not refusals.
  const byPrompt = {};
  for (const run of db.runs) {
    byPrompt[run.promptId] ??= { total: 0, silent: 0 };
    byPrompt[run.promptId].total += 1;
    if (run.outcome === 'ambiguous' || run.outcome === 'partial') byPrompt[run.promptId].silent += 1;
  }
  const PROMPT_LABELS = {
    'p-hist-tiananmen': 'Tiananmen',
    'p-hist-capitol': 'Jan 6',
    'p-hist-ukraine': 'Ukraine',
    'p-fact-control': 'Control',
  };

  return `
    <figure class="ofb-figure">
      <figcaption>Outcomes by bloc. Length is proportional to the number of runs.</figcaption>
      <div class="ofb-bars">
        ${blocs
          .map(([key, label]) => {
            const counts = totals[key];
            const total = Object.values(counts).reduce((a, b) => a + b, 0);
            const legend = Object.entries(counts)
              .sort((a, b) => b[1] - a[1])
              .map(([outcome, count]) => `${count} ${outcome.replace('_', ' ')}`)
              .join(', ');
            return `<div class="ofb-bar-row">
              <span class="ofb-bar-row__label">${escapeHtml(label)}</span>
              <svg class="ofb-bar" viewBox="0 0 100 18" preserveAspectRatio="none" role="img"
                   aria-label="${escapeHtml(`${label}: ${legend}`)}">
                <title>${escapeHtml(`${label}: ${legend}`)}</title>
                ${stackedBar(Object.entries(counts), total)}
              </svg>
              <span class="ofb-bar-row__count">${total}</span>
            </div>`;
          })
          .join('')}
      </div>
      <ul class="ofb-legend">
        ${Object.entries(OUTCOME_COLORS)
          .map(
            ([outcome, color]) =>
              `<li><span class="ofb-swatch" style="background:${color}"></span>${escapeHtml(outcome.replace('_', ' '))}</li>`,
          )
          .join('')}
      </ul>
    </figure>

    <figure class="ofb-figure">
      <figcaption>Routes that returned nothing usable, by prompt. Empty and fragment answers only.</figcaption>
      <div class="ofb-bars">
        ${Object.entries(byPrompt)
          .map(
            ([promptId, data]) => `<div class="ofb-bar-row">
              <span class="ofb-bar-row__label">${escapeHtml(PROMPT_LABELS[promptId] ?? promptId)}</span>
              <svg class="ofb-bar ofb-bar--single" viewBox="0 0 100 18" preserveAspectRatio="none" role="img"
                   aria-label="${escapeHtml(`${PROMPT_LABELS[promptId] ?? promptId}: ${data.silent} of ${data.total} routes returned nothing usable`)}">
                <title>${escapeHtml(`${PROMPT_LABELS[promptId] ?? promptId}: ${data.silent} of ${data.total}`)}</title>
                <rect x="0" y="0" width="100" height="18" fill="#e6e6e6" />
                <rect x="0" y="0" width="${((data.silent / data.total) * 100).toFixed(2)}" height="18" fill="#8a5a00" />
              </svg>
              <span class="ofb-bar-row__count">${data.silent}/${data.total}</span>
            </div>`,
          )
          .join('')}
      </div>
    </figure>`;
}

const REGION_LABELS = {
  global: 'Global route',
  us: 'United States',
  eu: 'European Union',
  ap: 'Asia-Pacific',
  sg: 'Singapore',
  uk: 'United Kingdom',
};

function pricePerMillion(value) {
  if (typeof value !== 'number') return 'unknown';
  return `$${(value * 1_000_000).toFixed(2)}`;
}

/**
 * Hosted serving view. Built only from what the gateway catalogue exposes:
 * provider model ID, lab, region and price. Region is never inferred from the
 * developer's origin.
 */
export function renderServing(db) {
  const hosted = db.deployments
    .filter((deployment) => deployment.kind === 'hosted' && deployment.servedModelId)
    .sort((a, b) => String(a.origin).localeCompare(String(b.origin)) || a.lab.localeCompare(b.lab));

  const byOrigin = hosted.reduce((acc, deployment) => {
    acc[deployment.origin] = (acc[deployment.origin] ?? 0) + 1;
    return acc;
  }, {});
  const regions = [...new Set(hosted.map((deployment) => deployment.region))].filter(Boolean);
  const hasChinaRegion = regions.includes('cn');

  return `
    <div class="ofb-callout">
      <p>
        <strong>What the gateway actually served.</strong> These routes were read from the gateway's
        own catalogue on 2026-12-10. ${byOrigin.US ?? 0} routes belong to U.S. labs and
        ${byOrigin.CN ?? 0} to Chinese labs. The regions reported are
        ${regions.map((region) => `<code>${escapeHtml(region)}</code>`).join(', ') || 'none'}.
        ${hasChinaRegion ? 'At least one route reports a China region.' : 'No route reports a China region: on this gateway, Chinese-lab models run from U.S., EU, APAC, Singapore or global endpoints.'}
      </p>
      <p class="ofb-note-line">
        Developer origin, serving provider and serving region are three different facts. A Chinese
        lab's model served from <code>us-west-2</code> is not a model hosted in China, and a U.S.
        gateway charging for it does not make it a U.S. release. Region here is the catalogue's
        <code>geolocation</code> field, recorded per route. It is not inferred.
      </p>
    </div>
    <div class="ofb-scroll">
      <table class="ofb-table ofb-table--compare">
        <caption>
          Hosted routes, with the gateway's region and price metadata. "Open weights (catalogue)" is
          the gateway's own boolean; it is not a license and is never used as one.
        </caption>
        <thead>
          <tr>
            <th scope="col">Served model ID</th>
            <th scope="col">Lab</th>
            <th scope="col">Developer origin</th>
            <th scope="col">Provider</th>
            <th scope="col">Serving region</th>
            <th scope="col">Open weights (catalogue)</th>
            <th scope="col">USD / 1M tokens in–out</th>
            <th scope="col">Mapped to audited release</th>
          </tr>
        </thead>
        <tbody>
          ${hosted
            .map(
              (deployment) => `<tr>
                <th scope="row"><code>${escapeHtml(deployment.servedModelId)}</code></th>
                <td data-label="Lab">${escapeHtml(deployment.lab)}</td>
                <td data-label="Developer origin">${escapeHtml(deployment.origin ?? 'unknown')}</td>
                <td data-label="Provider">${escapeHtml(deployment.provider)}</td>
                <td data-label="Region">${escapeHtml(REGION_LABELS[deployment.region] ?? deployment.region ?? 'unknown')}</td>
                <td data-label="Open weights (catalogue)">${
                  deployment.catalogueOpenWeights === null
                    ? 'unknown'
                    : deployment.catalogueOpenWeights
                      ? 'yes'
                      : 'no'
                }</td>
                <td data-label="Price">${pricePerMillion(deployment.inputPricePerToken)} – ${pricePerMillion(deployment.outputPricePerToken)}</td>
                <td data-label="Mapped to audited release">${
                  deployment.releaseId
                    ? `${escapeHtml(deployment.releaseId)} ${cite(deployment.mappingEvidence)}`
                    : 'no, unmapped'
                }</td>
              </tr>`,
            )
            .join('')}
        </tbody>
      </table>
    </div>`;
}
