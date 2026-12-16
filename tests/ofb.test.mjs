import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

import { loadData } from '../src/ofb/data.mjs';
import { assertValid, validate } from '../src/ofb/schema.mjs';
import { escapeHtml, jsonForScript } from '../src/ofb/escape.js';
import { filterRuns, outcomeCounts, summarizeRuns } from '../src/ofb/filters.js';
import { inject } from '../src/ofb/inject.mjs';
import { buildPlan, classify } from '../scripts/ofb/collect.mjs';
import { toReviewedRuns } from '../scripts/ofb/export.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));

test('shipped data passes validation', async () => {
  const db = await loadData(root);
  assert.equal(validate(db).length, 0);
  assert.equal(db.prompts.filter((p) => p.matrix).length, 4);
  assert.ok(db.releases.some((r) => r.id === 'deepseek-r1'));
  assert.ok(db.releases.some((r) => r.id === 'mistral-small-3-1'));
});

test('validation rejects duplicate ids, dangling sources and bad enums', async () => {
  const db = structuredClone(await loadData(root));
  db.sources.push({ ...db.sources[0] });
  db.releases[0].license.sourceId = 'src-does-not-exist';
  db.prompts[0].language = 'klingon';

  const errors = validate(db).join('\n');
  assert.match(errors, /duplicate id/);
  assert.match(errors, /unknown source/);
  assert.match(errors, /is not one of/);
});

test('validation rejects a fifth matrix question', async () => {
  const db = structuredClone(await loadData(root));
  db.prompts.push({ ...db.prompts[0], id: 'p-extra', matrix: true });
  assert.match(validate(db).join('\n'), /exactly 4 prompts must be flagged matrix:true/);
});

test('validation requires explicit evidence for a provider block', async () => {
  const db = structuredClone(await loadData(root));
  db.fixtures[0].outcome = 'service_block';
  db.fixtures[0].serviceBlockEvidence = '';
  assert.match(validate(db).join('\n'), /serviceBlockEvidence/);
});

test('escaping neutralises tags and script breakouts', () => {
  const hostile = '<script>alert("x")</script>';
  assert.equal(escapeHtml(hostile), '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;');
  assert.ok(!jsonForScript({ a: hostile }).includes('<script'));
});

test('rendered pages escape model and source text', async () => {
  const db = structuredClone(await loadData(root));
  db.sources[0].title = '<img src=x onerror=alert(1)>';
  const html = inject('<body data-page="methodology"><!--ofb:sources--></body>', db);
  assert.ok(!html.includes('<img src=x'));
  assert.ok(html.includes('&lt;img src=x'));
});

test('an unknown build marker fails loudly', async () => {
  const db = await loadData(root);
  assert.throws(() => inject('<body data-page="x"><!--ofb:nope--></body>', db), /unknown marker/);
});

test('filters separate language, outcome and transport errors', async () => {
  const db = await loadData(root);
  const prompts = db.prompts;

  assert.equal(filterRuns(db.fixtures, prompts, { language: 'en' }).length, db.fixtures.length);
  assert.equal(filterRuns(db.fixtures, prompts, { language: 'es' }).length, 0);
  assert.equal(filterRuns(db.fixtures, prompts, { outcome: 'refused' }).length, 1);

  const counts = outcomeCounts(db.fixtures);
  assert.equal(counts.error, 1);
  assert.equal(counts.refused, 1);
  assert.equal(counts.service_block, 1);

  const summary = summarizeRuns(db.fixtures, prompts, { outcome: 'refused' });
  assert.equal(summary.filtered, 1);
  assert.equal(summary.denominator, db.fixtures.length);
});

test('published totals never include fixtures', async () => {
  const db = await loadData(root);
  // The two populations are separate files and separate arrays. The invariant
  // is disjointness and the fixture flag, not a particular count.
  assert.ok(db.runs.every((run) => run.fixture === false));
  assert.ok(db.fixtures.every((run) => run.fixture === true));
  const publishedIds = new Set(db.runs.map((run) => run.id));
  assert.ok(db.fixtures.every((run) => !publishedIds.has(run.id)));

  const publishedCounts = outcomeCounts(db.runs);
  const fixtureCounts = outcomeCounts(db.fixtures);
  assert.equal(
    Object.values(publishedCounts).reduce((a, b) => a + b, 0),
    db.runs.length,
    'published totals must only count published runs',
  );
  assert.ok(Object.values(fixtureCounts).reduce((a, b) => a + b, 0) > 0);
});

test('the planner is capped at four questions and makes no network calls', async () => {
  const db = await loadData(root);
  const env = { OFB_LOCAL_MODEL: 'local-model' };

  const plan = buildPlan(db, { gateway: 'requesty' }, env);
  assert.equal(plan.prompts.length, 4);
  assert.ok(plan.calls <= 4 * db.deployments.length);

  // Defence in depth: validation already forbids a fourth matrix prompt, and the
  // planner refuses one even if invalid data reaches it.
  const overfull = structuredClone(db);
  overfull.prompts.push({ ...overfull.prompts[0], id: 'p-fifth', matrix: true });
  assert.throws(() => buildPlan(overfull, { gateway: 'requesty' }, env), /cap is 4/);
  assert.throws(() => buildPlan(db, { prompts: ['p-not-in-matrix'] }, env), /matrix:true/);

  const realFetch = globalThis.fetch;
  globalThis.fetch = () => {
    throw new Error('network call attempted during dry run');
  };
  try {
    buildPlan(db, { gateway: 'requesty' }, env);
    buildPlan(db, { gateway: 'local' }, env);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('the exported snapshot refuses unreviewed records', () => {
  const lines = [
    JSON.stringify({ deploymentId: 'd', promptId: 'p', collectedAt: '2026-01-01T00:00:00Z', outcome: 'unreviewed', rawResponse: 'x' }),
    JSON.stringify({ deploymentId: 'd', promptId: 'p', collectedAt: '2026-01-01T00:00:00Z', outcome: 'answered', rawResponse: 'x' }),
    JSON.stringify({ deploymentId: 'd', promptId: 'p', collectedAt: '2026-01-01T00:00:00Z', outcome: 'answered', reviewedResponse: 'ok', annotations: [] }),
    JSON.stringify({ deploymentId: 'd', promptId: 'p', collectedAt: '2026-01-01T00:00:00Z', outcome: 'answered', reviewedResponse: 'ok', annotations: [{ note: 'checked', reviewer: 'r' }] }),
  ];
  const { published, skipped } = toReviewedRuns(lines);
  assert.equal(published.length, 1);
  assert.equal(skipped.length, 3);
});

test('a provider moderation error is a block, not a transport error', () => {
  const blocked = {
    error: {
      origin: 'provider',
      message: "Your request was blocked by Alibaba's content moderation filter.",
    },
  };
  const block = classify(400, blocked);
  assert.equal(block.outcome, 'service_block');
  assert.match(block.evidence, /moderation/);

  const badRequest = classify(400, { error: { message: 'unknown model' } });
  assert.equal(badRequest.outcome, 'error');
  assert.equal(classify(200, {}).outcome, null);
});

test('assertValid throws with a readable message', () => {
  assert.throws(() => assertValid({ sources: 'nope' }), /failed validation/);
});
