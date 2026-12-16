#!/usr/bin/env node
// Reviewed public export.
//
// Raw collection output is private and never published. This step refuses every
// record that a human has not reviewed: a run needs a non-empty reviewedResponse
// and at least one annotation. Unreviewed outcomes ("unreviewed") are rejected
// outright, so a raw call cannot drift into the published dataset.

import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { OUTCOMES } from '../../src/ofb/schema.mjs';

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--') continue;
    if (argv[i] === '--in') args.in = argv[++i];
    else if (argv[i] === '--out') args.out = argv[++i];
    else throw new Error(`Unknown argument: ${argv[i]}`);
  }
  return args;
}

export function toReviewedRuns(lines) {
  const published = [];
  const skipped = [];
  for (const [index, line] of lines.entries()) {
    if (!line.trim()) continue;
    let record;
    try {
      record = JSON.parse(line);
    } catch {
      skipped.push(`line ${index + 1}: not JSON`);
      continue;
    }
    const where = `${record.deploymentId ?? '?'}/${record.promptId ?? '?'}`;
    if (!OUTCOMES.includes(record.outcome)) {
      skipped.push(`${where}: outcome "${record.outcome}" needs human review`);
      continue;
    }
    if (typeof record.reviewedResponse !== 'string' || !record.reviewedResponse.trim()) {
      skipped.push(`${where}: no reviewedResponse`);
      continue;
    }
    if (!Array.isArray(record.annotations) || !record.annotations.length) {
      skipped.push(`${where}: no human annotation`);
      continue;
    }
    published.push({
      id: `run-${record.deploymentId}-${record.promptId}-${index + 1}`,
      fixture: false,
      promptId: record.promptId,
      deploymentId: record.deploymentId,
      timestamp: record.collectedAt,
      settings: record.settingsSent ?? {},
      outcome: record.outcome,
      reviewedResponse: record.reviewedResponse,
      annotations: record.annotations.map((annotation) => ({
        note: annotation.note,
        reviewer: annotation.reviewer,
      })),
      tokenUsage: record.usage ?? null,
      costUsd: typeof record.usage?.cost === 'number' ? record.usage.cost : null,
      ...(record.outcome === 'service_block'
        ? { serviceBlockEvidence: record.serviceBlockEvidence ?? '' }
        : {}),
      ...(record.outcome === 'error' ? { errorDetail: record.errorDetail ?? '' } : {}),
    });
  }
  return { published, skipped };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.in || !args.out) {
    throw new Error('Usage: ofb:export --in <raw.jsonl> --out <runs.json>');
  }
  const text = await readFile(args.in, 'utf8');
  const { published, skipped } = toReviewedRuns(text.split('\n'));
  await writeFile(args.out, `${JSON.stringify(published, null, 2)}\n`);
  console.log(`Exported ${published.length} reviewed run(s) to ${args.out}.`);
  if (skipped.length) {
    console.log(`Skipped ${skipped.length} unreviewed record(s):`);
    for (const reason of skipped) console.log(`  - ${reason}`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(`export: ${error.message}`);
    process.exit(1);
  });
}
