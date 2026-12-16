// Progressive enhancement only. Every page is complete without this file:
// the comparison table, all run rows and all prose are rendered at build time.
// This adds the release picker and the result filters, both of which write
// their state to the URL so a comparison can be shared.

import { escapeHtml as esc } from './escape.js';

const BASE = '/openforbussiness/';

function readPayload() {
  const node = document.getElementById('ofb-data');
  if (!node) return null;
  try {
    return JSON.parse(node.textContent);
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ compare */

const GROUP_ORDER = ['Rights', 'Terms', 'Artifacts'];

function badge(value, label) {
  return `<span class="ofb-badge ofb-badge--${esc(value)}">${esc(label)}</span>`;
}

function cites(ids, payload) {
  if (!ids || !ids.length) return '';
  const links = ids
    .map((id) => {
      const source = payload.sources.find((item) => item.id === id);
      const title = source ? source.title : id;
      return `<a class="ofb-cite" href="#${esc(id)}" title="Source: ${esc(title)}">${esc(id.replace(/^src-/, ''))}</a>`;
    })
    .join(' ');
  return `<span class="ofb-cites">${links}</span>`;
}

function cellHtml(verdict, note, sourceId, payload) {
  const label = payload.labels.verdicts[verdict] ?? verdict;
  return `${badge(verdict, label)}${note ? `<span class="ofb-cellnote">${esc(note)}</span>` : ''}${cites(sourceId ? [sourceId] : [], payload)}`;
}

function artifactHtml(artifact, payload) {
  const label = payload.labels.availability[artifact.availability] ?? artifact.availability;
  const license = artifact.license ? `<span class="ofb-cellnote">License: ${esc(artifact.license)}</span>` : '';
  const note = artifact.note ? `<span class="ofb-cellnote">${esc(artifact.note)}</span>` : '';
  return `${badge(artifact.availability, label)}${license}${note}${cites(artifact.sourceIds, payload)}`;
}

function buildRows(payload) {
  const rows = [];
  for (const key of ['run', 'study', 'modify', 'redistribute']) rows.push({ group: 'Rights', key, kind: 'verdict', label: payload.labels.rights[key] });
  for (const key of ['commercial', 'attribution', 'branding', 'upstream']) rows.push({ group: 'Terms', key, kind: 'verdict', label: payload.labels.terms[key] });
  for (const key of ['weights', 'tokenizer', 'runtime', 'trainingCode', 'postTrainingCode', 'dataInfo', 'configs', 'checkpoints', 'evalMaterials']) {
    rows.push({ group: 'Artifacts', key, kind: 'artifact', label: payload.labels.artifacts[key] });
  }
  return rows;
}

function renderCompareTable(selected, payload) {
  const table = document.getElementById('ofb-compare-table');
  if (!table) return;
  const releases = selected.map((id) => payload.releases.find((release) => release.id === id)).filter(Boolean);
  if (releases.length < 2) return;

  const thead = table.querySelector('thead tr');
  thead.innerHTML =
    '<th scope="col">Dimension</th>' +
    releases
      .map(
        (release) =>
          `<th scope="col">${esc(release.name)}<span class="ofb-th-sub">${esc(release.developer)} · ${esc(release.origin)}</span></th>`,
      )
      .join('');

  let lastGroup = null;
  const body = buildRows(payload)
    .map((row) => {
      const groupHeader =
        row.group !== lastGroup && GROUP_ORDER.includes(row.group)
          ? `<tr class="ofb-group"><th colspan="${releases.length + 1}" scope="colgroup">${esc(row.group)}</th></tr>`
          : '';
      lastGroup = row.group;
      const cells = releases
        .map((release) => {
          const value =
            row.kind === 'artifact'
              ? artifactHtml(release.artifacts[row.key], payload)
              : cellHtml(release[row.group.toLowerCase()][row.key].verdict, release[row.group.toLowerCase()][row.key].note, release[row.group.toLowerCase()][row.key].sourceId, payload);
          return `<td data-label="${esc(release.name)} — ${esc(row.label)}">${value}</td>`;
        })
        .join('');
      return `${groupHeader}<tr><th scope="row">${esc(row.label)}</th>${cells}</tr>`;
    })
    .join('');

  table.querySelector('tbody').innerHTML = body;

  const caption = table.querySelector('caption');
  if (caption) {
    caption.textContent = `Selected: ${releases.map((release) => release.name).join(', ')}. Rows record the documents only; they are not a free-software determination and are never summed into a score.`;
  }
}

function initCompare() {
  const form = document.getElementById('ofb-compare-picker');
  if (!form) return;
  const payload = readPayload();
  if (!payload) return;

  const slots = [...form.querySelectorAll('[data-compare-slot]')];
  const errorNode = document.getElementById('ofb-compare-error');
  const params = new URLSearchParams(window.location.search);

  const current = slots
    .map((slot, index) => params.get(['a', 'b', 'c'][index]) ?? '')
    .filter(Boolean);

  const initial = current.length
    ? current
    : (payload.defaultCompare ?? []).slice(0, slots.length);

  slots.forEach((slot, index) => {
    if (initial[index]) slot.value = initial[index];
  });

  form.hidden = false;

  const apply = () => {
    const picked = slots
      .map((slot) => slot.value)
      .filter(Boolean);
    const unique = [...new Set(picked)];
    if (unique.length < 2) {
      if (errorNode) errorNode.textContent = 'Choose at least two different releases.';
      return;
    }
    if (errorNode) errorNode.textContent = '';

    const next = new URLSearchParams(window.location.search);
    ['a', 'b', 'c'].forEach((key) => next.delete(key));
    unique.forEach((id, index) => next.set(['a', 'b', 'c'][index], id));
    window.history.replaceState(null, '', `${window.location.pathname}?${next.toString()}`);
    renderCompareTable(unique, payload);
  };

  form.querySelector('#ofb-compare-apply')?.addEventListener('click', apply);
  slots.forEach((slot) => slot.addEventListener('change', apply));

  if (current.length >= 2) renderCompareTable([...new Set(current)], payload);
}

/* ------------------------------------------------------------------ results */

function initFilters() {
  const form = document.getElementById('ofb-filters');
  if (!form) return;

  const fields = {
    deploymentId: form.querySelector('#filter-deployment'),
    promptId: form.querySelector('#filter-prompt'),
    language: form.querySelector('#filter-language'),
    outcome: form.querySelector('#filter-outcome'),
  };
  const countNode = document.getElementById('ofb-filter-count');
  const params = new URLSearchParams(window.location.search);

  for (const [key, field] of Object.entries(fields)) {
    if (!field) continue;
    const value = params.get(key);
    if (value) field.value = value;
  }

  form.hidden = false;
  // Fixtures are examples, not evidence: they are excluded from filtering and counts.
  const rows = [...document.querySelectorAll('tr[data-run]:not([data-fixture])')];

  const apply = () => {
    const active = Object.fromEntries(
      Object.entries(fields).map(([key, field]) => [key, field ? field.value : '']),
    );

    let shown = 0;
    for (const row of rows) {
      const match =
        (!active.deploymentId || row.dataset.deployment === active.deploymentId) &&
        (!active.promptId || row.dataset.prompt === active.promptId) &&
        (!active.language || row.dataset.language === active.language) &&
        (!active.outcome || row.dataset.outcome === active.outcome);
      row.hidden = !match;
      if (match) shown += 1;
    }

    if (countNode) {
      countNode.textContent = rows.length
        ? `Showing ${shown} of ${rows.length} reviewed rows.`
        : 'No reviewed rows in this set.';
    }

    const next = new URLSearchParams(window.location.search);
    for (const [key, value] of Object.entries(active)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    const query = next.toString();
    window.history.replaceState(null, '', query ? `${window.location.pathname}?${query}` : window.location.pathname);
  };

  form.querySelector('#ofb-filter-apply')?.addEventListener('click', apply);
  form.querySelector('#ofb-filter-reset')?.addEventListener('click', () => {
    for (const field of Object.values(fields)) {
      if (field) field.value = '';
    }
    apply();
  });
  for (const field of Object.values(fields)) {
    field?.addEventListener('change', apply);
  }

  apply();
}

initCompare();
initFilters();

/* ------------------------------------------------------------------- clock */

function updateClock() {
  const clock = document.getElementById('menuClock');
  if (!clock) return;
  const now = new Date();
  const hours = now.getHours();
  const minutes = now.getMinutes().toString().padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  const displayHours = hours % 12 || 12;
  clock.innerHTML = `${displayHours}:${minutes} <span class="menu-meridiem">${ampm}</span>`;
}

updateClock();
setInterval(updateClock, 30000);
