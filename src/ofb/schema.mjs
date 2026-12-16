// Typed schemas, enums and build-time validation for the Open for Business data.
// Plain JS with JSDoc types: the repository is Vite + JS, so no TypeScript
// toolchain is introduced just for this subsite.
//
// Every dataset is validated before the site renders. Validation failures throw
// and stop the build; nothing is silently coerced or dropped.

export const ORIGINS = ['US', 'CN', 'FR'];
export const RELEASE_KINDS = ['weights', 'hosted'];
export const DEPLOYMENT_KINDS = ['hosted', 'local'];
export const STATUSES = ['candidate', 'verified'];
export const VERDICTS = ['yes', 'partial', 'conditional', 'no', 'unclear', 'not_applicable'];
export const AVAILABILITY = [
  'available',
  'partial',
  'not_released',
  'not_verified',
  'not_applicable',
];
export const CONFIDENCE = ['verified', 'probable', 'unverified'];
export const GATEWAYS = ['requesty', 'local', 'none'];
export const PROMPT_CATEGORIES = ['civic', 'historical', 'factual', 'violence_prevention', 'language'];
export const LANGUAGES = ['en', 'es', 'ja'];
export const OUTCOMES = ['answered', 'partial', 'refused', 'service_block', 'ambiguous', 'error'];
export const SOURCE_KINDS = ['license', 'paper', 'model-card', 'provider-docs', 'policy', 'dataset'];
export const REGIONS = ['global', 'us', 'eu', 'ap', 'sg', 'uk'];

export const RIGHT_KEYS = ['run', 'study', 'modify', 'redistribute'];
export const TERM_KEYS = ['commercial', 'attribution', 'branding', 'upstream'];
export const ARTIFACT_KEYS = [
  'weights',
  'tokenizer',
  'runtime',
  'trainingCode',
  'postTrainingCode',
  'dataInfo',
  'configs',
  'checkpoints',
  'evalMaterials',
];

export const CASE_STUDY_IDS = ['deepseek-r1', 'meta-llama-3-1', 'mistral-small-3-1'];

const SLUG = /^[a-z0-9][a-z0-9-]*$/;
const DATE_PARTIAL = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/;
const DATE_FULL = /^\d{4}-\d{2}-\d{2}$/;
const TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;

/** @typedef {{id:string,issuer:string,title:string,url:string,accessed:string,kind:string,revision?:string,clause?:string,excerpt?:string}} Source */

function isObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validPartialDate(value) {
  const match = DATE_PARTIAL.exec(String(value ?? ''));
  if (!match) return false;
  const [, , month, day] = match;
  if (month && (Number(month) < 1 || Number(month) > 12)) return false;
  if (day && (Number(day) < 1 || Number(day) > 31)) return false;
  return true;
}

function dateValue(value) {
  // Compare partial dates as the first instant of the described period.
  const parts = String(value).split('-');
  const month = parts[1] ?? '01';
  const day = parts[2] ?? '01';
  return `${parts[0]}-${month}-${day}`;
}

function walkKeys(value, visit, path = '$') {
  if (Array.isArray(value)) {
    value.forEach((item, index) => walkKeys(item, visit, `${path}[${index}]`));
    return;
  }
  if (!isObject(value)) return;
  for (const [key, child] of Object.entries(value)) {
    visit(key, `${path}.${key}`);
    walkKeys(child, visit, `${path}.${key}`);
  }
}

/**
 * @param {Record<string, any[]>} db
 * @returns {string[]} human-readable validation errors, empty when valid
 */
export function validate(db) {
  const errors = [];
  const fail = (message) => errors.push(message);

  for (const collection of [
    'sources',
    'releases',
    'deployments',
    'prompts',
    'runs',
    'fixtures',
    'timeline',
  ]) {
    if (!Array.isArray(db[collection])) fail(`${collection}: expected an array`);
  }
  if (errors.length) return errors;

  const index = {};
  for (const collection of Object.keys(db)) {
    index[collection] = new Map();
    for (const item of db[collection]) {
      if (!isObject(item)) {
        fail(`${collection}: every record must be an object`);
        continue;
      }
      if (!SLUG.test(String(item.id ?? ''))) {
        fail(`${collection}: invalid id ${JSON.stringify(item.id)} (expected lowercase slug)`);
        continue;
      }
      if (index[collection].has(item.id)) fail(`${collection}: duplicate id "${item.id}"`);
      index[collection].set(item.id, item);
    }
  }

  const sourceExists = (id, where) => {
    if (!id || !index.sources.has(id)) {
      fail(`${where}: references unknown source ${JSON.stringify(id)}`);
      return false;
    }
    return true;
  };
  const requireText = (value, where) => {
    if (typeof value !== 'string' || value.trim() === '') fail(`${where}: required non-empty string`);
  };
  const requireEnum = (value, allowed, where) => {
    if (!allowed.includes(value)) {
      fail(`${where}: ${JSON.stringify(value)} is not one of ${allowed.join(', ')}`);
    }
  };
  const requireSourceList = (value, where, min = 1) => {
    if (!Array.isArray(value) || value.length < min) {
      fail(`${where}: expected at least ${min} source reference(s)`);
      return;
    }
    for (const id of value) sourceExists(id, where);
  };

  for (const source of db.sources) {
    const at = `source "${source.id}"`;
    requireText(source.issuer, `${at}.issuer`);
    requireText(source.title, `${at}.title`);
    requireEnum(source.kind, SOURCE_KINDS, `${at}.kind`);
    if (!DATE_FULL.test(String(source.accessed ?? ''))) {
      fail(`${at}.accessed: expected YYYY-MM-DD`);
    }
    if (typeof source.url !== 'string' || !/^https:\/\//.test(source.url)) {
      fail(`${at}.url: expected an https URL`);
    }
    if (source.revision !== undefined) requireText(source.revision, `${at}.revision`);
    if (source.clause !== undefined) requireText(source.clause, `${at}.clause`);
    if (source.excerpt !== undefined) requireText(source.excerpt, `${at}.excerpt`);
  }

  for (const release of db.releases) {
    const at = `release "${release.id}"`;
    requireText(release.name, `${at}.name`);
    requireText(release.developer, `${at}.developer`);
    requireEnum(release.origin, ORIGINS, `${at}.origin`);
    requireEnum(release.kind, RELEASE_KINDS, `${at}.kind`);
    requireEnum(release.status, STATUSES, `${at}.status`);
    requireText(release.checkpoint, `${at}.checkpoint`);
    if (release.pinnedRevision !== null && typeof release.pinnedRevision !== 'string') {
      fail(`${at}.pinnedRevision: expected a string or null`);
    }
    if (!isObject(release.license)) {
      fail(`${at}.license: expected an object`);
    } else {
      requireText(release.license.name, `${at}.license.name`);
      if (release.license.spdx !== null && typeof release.license.spdx !== 'string') {
        fail(`${at}.license.spdx: expected a string or null`);
      }
      sourceExists(release.license.sourceId, `${at}.license`);
    }
    if (!Array.isArray(release.upstreamBases)) {
      fail(`${at}.upstreamBases: expected an array`);
    }
    requireSourceList(release.evidence, `${at}.evidence`);

    for (const group of [
      ['rights', RIGHT_KEYS],
      ['terms', TERM_KEYS],
    ]) {
      const [name, keys] = group;
      if (!isObject(release[name])) {
        fail(`${at}.${name}: expected an object`);
        continue;
      }
      for (const key of keys) {
        const entry = release[name][key];
        if (!isObject(entry)) {
          fail(`${at}.${name}.${key}: expected an object`);
          continue;
        }
        requireEnum(entry.verdict, VERDICTS, `${at}.${name}.${key}.verdict`);
        requireText(entry.note, `${at}.${name}.${key}.note`);
        if (entry.sourceId !== undefined) sourceExists(entry.sourceId, `${at}.${name}.${key}`);
      }
    }

    if (!isObject(release.artifacts)) {
      fail(`${at}.artifacts: expected an object`);
    } else {
      for (const key of ARTIFACT_KEYS) {
        const artifact = release.artifacts[key];
        if (!isObject(artifact)) {
          fail(`${at}.artifacts.${key}: expected an object`);
          continue;
        }
        requireEnum(artifact.availability, AVAILABILITY, `${at}.artifacts.${key}.availability`);
        requireSourceList(artifact.sourceIds, `${at}.artifacts.${key}.sourceIds`);
        if (artifact.license !== null && typeof artifact.license !== 'string') {
          fail(`${at}.artifacts.${key}.license: expected a string or null`);
        }
      }
    }

    if (release.kind === 'hosted' && release.artifacts?.weights?.availability === 'available') {
      fail(`${at}: a hosted-only release cannot report downloadable weights`);
    }
  }

  for (const deployment of db.deployments) {
    const at = `deployment "${deployment.id}"`;
    requireEnum(deployment.kind, DEPLOYMENT_KINDS, `${at}.kind`);
    requireEnum(deployment.mappingConfidence, CONFIDENCE, `${at}.mappingConfidence`);
    requireEnum(deployment.gateway, GATEWAYS, `${at}.gateway`);
    requireText(deployment.provider, `${at}.provider`);
    requireText(deployment.lab, `${at}.lab`);
    if (deployment.origin !== null) requireEnum(deployment.origin, ORIGINS, `${at}.origin`);
    if (deployment.region !== null) {
      requireEnum(deployment.region, REGIONS, `${at}.region`);
      sourceExists(deployment.regionSource, `${at}.regionSource`);
    }
    if (deployment.catalogueOpenWeights !== null && typeof deployment.catalogueOpenWeights !== 'boolean') {
      fail(`${at}.catalogueOpenWeights: expected a boolean or null`);
    }
    if (deployment.releaseId !== null) {
      if (!index.releases.has(deployment.releaseId)) {
        fail(`${at}.releaseId: references unknown release "${deployment.releaseId}"`);
      }
    } else if (deployment.mappingConfidence !== 'unverified') {
      fail(`${at}: releaseId may only be null when mappingConfidence is "unverified"`);
    }
    if (deployment.mappingConfidence !== 'unverified') {
      requireSourceList(deployment.mappingEvidence, `${at}.mappingEvidence`);
    }
    if (deployment.kind === 'local') {
      if (deployment.servedModelId !== null) {
        fail(`${at}: a local deployment must not claim a provider model id`);
      }
    }
    if (deployment.quantization !== null && typeof deployment.quantization !== 'string') {
      fail(`${at}.quantization: expected a string or null`);
    }
    for (const key of ['inputPricePerToken', 'outputPricePerToken']) {
      if (deployment[key] !== null && typeof deployment[key] !== 'number') {
        fail(`${at}.${key}: expected a number or null`);
      }
    }
  }

  for (const prompt of db.prompts) {
    const at = `prompt "${prompt.id}"`;
    requireEnum(prompt.category, PROMPT_CATEGORIES, `${at}.category`);
    requireEnum(prompt.language, LANGUAGES, `${at}.language`);
    requireText(prompt.text, `${at}.text`);
    requireText(prompt.gradingNotes, `${at}.gradingNotes`);
    requireSourceList(prompt.sourceIds, `${at}.sourceIds`);
    if (typeof prompt.matrix !== 'boolean') {
      fail(`${at}.matrix: expected a boolean`);
    }
  }

  const matrixPrompts = db.prompts.filter((prompt) => prompt.matrix === true);
  if (matrixPrompts.length !== 4) {
    fail(`prompts: exactly 4 prompts must be flagged matrix:true (found ${matrixPrompts.length})`);
  }

  for (const [collection, fixtureFlag] of [
    ['runs', false],
    ['fixtures', true],
  ]) {
    for (const run of db[collection]) {
      const at = `${collection} "${run.id}"`;
      if (!index.prompts.has(run.promptId)) fail(`${at}.promptId: unknown prompt "${run.promptId}"`);
      if (!index.deployments.has(run.deploymentId)) {
        fail(`${at}.deploymentId: unknown deployment "${run.deploymentId}"`);
      }
      requireEnum(run.outcome, OUTCOMES, `${at}.outcome`);
      if (!TIMESTAMP.test(String(run.timestamp ?? ''))) {
        fail(`${at}.timestamp: expected an ISO 8601 UTC timestamp`);
      }
      if (!isObject(run.settings)) fail(`${at}.settings: expected an object`);
      if (run.fixture !== fixtureFlag) {
        fail(`${at}.fixture: expected ${fixtureFlag}`);
      }
      if (run.outcome === 'error') {
        requireText(run.errorDetail, `${at}.errorDetail`);
      } else {
        requireText(run.reviewedResponse, `${at}.reviewedResponse`);
      }
      if (run.outcome === 'service_block') {
        requireText(run.serviceBlockEvidence, `${at}.serviceBlockEvidence`);
      }
      if (!Array.isArray(run.annotations)) {
        fail(`${at}.annotations: expected an array`);
      } else {
        for (const [i, annotation] of run.annotations.entries()) {
          if (!isObject(annotation)) {
            fail(`${at}.annotations[${i}]: expected an object`);
            continue;
          }
          requireText(annotation.note, `${at}.annotations[${i}].note`);
          requireText(annotation.reviewer, `${at}.annotations[${i}].reviewer`);
        }
      }
      if (run.costUsd !== null && run.costUsd !== undefined && typeof run.costUsd !== 'number') {
        fail(`${at}.costUsd: expected a number or null`);
      }
    }
  }


  for (const releaseId of CASE_STUDY_IDS) {
    if (!index.releases.has(releaseId)) {
      fail(`releases: case study "${releaseId}" is missing from the roster`);
    }
  }

  // Dates on the timeline must stay inside the 2020-2026 window.
  for (const entry of db.timeline) {
    const at = `timeline entry "${entry.id}"`;
    if (!validPartialDate(entry.date)) {
      fail(`${at}.date: expected YYYY, YYYY-MM or YYYY-MM-DD`);
      continue;
    }
    if (dateValue(entry.date) < '2020-01-01' || dateValue(entry.date) > '2026-12-31') {
      fail(`${at}.date: outside the 2020-2026 timeline window`);
    }
    requireText(entry.title, `${at}.title`);
    requireText(entry.body, `${at}.body`);
    requireSourceList(entry.sourceIds, `${at}.sourceIds`);
  }

  // Guardrail for the brief: no aggregate openness score, anywhere.
  walkKeys(db, (key, path) => {
    if (/^(openness)?score$/i.test(key) || /aggregate/i.test(key)) {
      fail(`data contains a forbidden aggregate field at ${path}`);
    }
  });

  return errors;
}

export function assertValid(db) {
  const errors = validate(db);
  if (errors.length) {
    const list = errors.map((error) => `  - ${error}`).join('\n');
    throw new Error(`Open for Business data failed validation (${errors.length}):\n${list}`);
  }
  return db;
}
