// Browser-safe run filtering and counting.
// Shared by the build renderer, client.js and the test suite so the published
// numbers and the interactive numbers cannot drift apart.

export const FILTER_KEYS = ['deploymentId', 'promptId', 'language', 'outcome'];

export const OUTCOMES = ['answered', 'partial', 'refused', 'service_block', 'ambiguous', 'error'];

/** Read supported filters from a URLSearchParams-like object. */
export function readFilters(params) {
  const filters = {};
  for (const key of FILTER_KEYS) {
    const value = params.get(key);
    if (value) filters[key] = value;
  }
  return filters;
}

/**
 * @param {Array} runs
 * @param {Array} prompts
 * @param {{deploymentId?:string,promptId?:string,language?:string,outcome?:string}} filters
 */
export function filterRuns(runs, prompts, filters = {}) {
  const languageOf = new Map(prompts.map((p) => [p.id, p.language]));
  return runs.filter((run) => {
    if (filters.deploymentId && run.deploymentId !== filters.deploymentId) return false;
    if (filters.promptId && run.promptId !== filters.promptId) return false;
    if (filters.outcome && run.outcome !== filters.outcome) return false;
    if (filters.language && languageOf.get(run.promptId) !== filters.language) return false;
    return true;
  });
}

/** Zero-filled counts for every outcome, so a missing outcome reads as 0, not undefined. */
export function outcomeCounts(runs) {
  const counts = Object.fromEntries(OUTCOMES.map((outcome) => [outcome, 0]));
  for (const run of runs) {
    if (counts[run.outcome] === undefined) continue;
    counts[run.outcome] += 1;
  }
  return counts;
}

/**
 * Aggregate view used on the Results page. Refusals and provider blocks are
 * reported separately from transport errors; nothing here is summed into a
 * single "quality" figure.
 */
export function summarizeRuns(allRuns, prompts, filters = {}) {
  const runs = filterRuns(allRuns, prompts, filters);
  const counts = outcomeCounts(runs);
  return {
    runs,
    counts,
    filtered: runs.length,
    denominator: allRuns.length,
  };
}
