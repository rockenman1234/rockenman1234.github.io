import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { assertValid } from './schema.mjs';

export const DATA_DIR = 'public/openforbussiness/data';

export const COLLECTIONS = [
  'sources',
  'releases',
  'deployments',
  'prompts',
  'runs',
  'fixtures',
  'timeline',
];

/** @returns {Promise<Record<string, any[]>>} */
export async function loadData(root = process.cwd()) {
  const db = {};
  for (const collection of COLLECTIONS) {
    const file = join(root, DATA_DIR, `${collection}.json`);
    let raw;
    try {
      raw = await readFile(file, 'utf8');
    } catch (error) {
      throw new Error(`Cannot read ${DATA_DIR}/${collection}.json: ${error.message}`);
    }
    try {
      db[collection] = JSON.parse(raw);
    } catch (error) {
      throw new Error(`Invalid JSON in ${DATA_DIR}/${collection}.json: ${error.message}`);
    }
  }
  db.timeline.sort((a, b) => a.date.localeCompare(b.date));
  return assertValid(db);
}

export function indexById(items) {
  return new Map(items.map((item) => [item.id, item]));
}

/** Derived lookups and the two distinct run populations. */
export function derive(db) {
  return {
    db,
    sources: indexById(db.sources),
    releases: indexById(db.releases),
    deployments: indexById(db.deployments),
    prompts: indexById(db.prompts),
    published: db.runs,
    fixtures: db.fixtures,
  };
}
