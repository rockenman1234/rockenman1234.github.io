#!/usr/bin/env node
// Validates the Open for Business datasets without touching the network or the build.
import { loadData } from '../../src/ofb/data.mjs';

try {
  const db = await loadData(process.cwd());
  const counts = Object.entries(db)
    .map(([name, items]) => `${name}=${items.length}`)
    .join(' ');
  console.log(`Open for Business data OK: ${counts}`);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
