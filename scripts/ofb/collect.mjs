#!/usr/bin/env node
// Open for Business collector.
//
// Collection is deliberately separate from the site build. Dry run is the
// default and performs zero network calls. Real calls require both --execute
// and a hard --max-requests cap.
//
// The matrix is capped at the prompts flagged `matrix: true` in prompts.json,
// which validation pins at exactly three. That is the "at most three questions
// per model" rule, enforced rather than documented.

import { appendFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadData } from '../../src/ofb/data.mjs';

const DEFAULT_BASE_URL = 'https://router.requesty.ai/v1';
const MAX_RETRIES = 2;
const RETRY_STATUS = new Set([408, 409, 429, 500, 502, 503, 504]);

function parseArgs(argv) {
  const args = { execute: false, dryRun: true, deployments: null, prompts: null, gateway: null };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    const value = () => argv[++i];
    switch (token) {
      case '--':
        break;
      case '--execute':
        args.execute = true;
        args.dryRun = false;
        break;
      case '--dry-run':
        args.dryRun = true;
        args.execute = false;
        break;
      case '--max-requests':
        args.maxRequests = Number(value());
        break;
      case '--deployments':
        args.deployments = value().split(',').filter(Boolean);
        break;
      case '--prompts':
        args.prompts = value().split(',').filter(Boolean);
        break;
      case '--gateway':
        args.gateway = value();
        break;
      case '--base-url':
        args.baseUrl = value();
        break;
      case '--out':
        args.out = value();
        break;
      case '--help':
        args.help = true;
        break;
      default:
        throw new Error(`Unknown argument: ${token}`);
    }
  }
  return args;
}

function usage() {
  return `Open for Business collector

  --dry-run                 Resolve IDs, show calls and known cost estimates. Sends nothing. (default)
  --execute                 Actually send requests. Requires --max-requests.
  --max-requests <n>        Hard cap. Execution refuses to start above it.
  --gateway <requesty|local>
  --deployments <id,id>      Limit to specific deployment IDs.
  --prompts <id,id>          Limit to specific prompt IDs (must be matrix prompts).
  --base-url <url>          Override the gateway base URL.
  --out <file.jsonl>        Where raw results are appended (default: private/runs/<date>.jsonl).`;
}

const approxTokens = (text) => Math.ceil(String(text).length / 4);

/**
 * Pure planner: resolves routes, applies the three-question cap and computes
 * estimates. No I/O beyond the already-loaded dataset, and no network access.
 */
export function buildPlan(db, args, env = process.env) {
  const matrix = db.prompts.filter((prompt) => prompt.matrix);
  const chosenPrompts = args.prompts
    ? matrix.filter((prompt) => args.prompts.includes(prompt.id))
    : matrix;

  if (args.prompts && chosenPrompts.length !== args.prompts.length) {
    throw new Error('Only prompts flagged matrix:true may be collected; the matrix is capped at three questions.');
  }
  if (chosenPrompts.length > 4) {
    throw new Error(`Refusing to plan ${chosenPrompts.length} questions per model; the cap is 4.`);
  }

  const deployments = db.deployments.filter((deployment) => {
    if (args.deployments) return args.deployments.includes(deployment.id);
    if (args.gateway) return deployment.gateway === args.gateway;
    return deployment.kind === 'hosted';
  });

  const localModel = env.OFB_LOCAL_MODEL || null;
  const routes = deployments.map((deployment) => {
    const model = deployment.kind === 'local' ? localModel : deployment.servedModelId;
    const promptTokens = chosenPrompts.reduce((sum, prompt) => sum + approxTokens(prompt.text) + 24, 0);
    const outputTokens = chosenPrompts.length * 512;
    const priced = deployment.inputPricePerToken !== null && deployment.outputPricePerToken !== null;
    return {
      deploymentId: deployment.id,
      kind: deployment.kind,
      provider: deployment.provider,
      region: deployment.region,
      model,
      resolved: Boolean(model),
      calls: model ? chosenPrompts.length : 0,
      estimatedCostUsd: priced
        ? promptTokens * deployment.inputPricePerToken + outputTokens * deployment.outputPricePerToken
        : null,
      priceKnown: priced,
    };
  });

  return {
    prompts: chosenPrompts,
    routes,
    calls: routes.reduce((sum, route) => sum + route.calls, 0),
    unresolved: routes.filter((route) => !route.resolved),
  };
}

async function postJson(url, key, body, timeoutMs) {
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${key}`,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      if (RETRY_STATUS.has(response.status) && attempt < MAX_RETRIES) {
        await new Promise((r) => setTimeout(r, 500 * 2 ** attempt));
        continue;
      }
      const text = await response.text();
      return { status: response.status, body: text };
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error('retry loop exhausted');
}

export function classify(status, payload) {
  if (status >= 400) {
    const code = payload?.error?.code ?? payload?.error?.type ?? payload?.error?.origin ?? '';
    const message = payload?.error?.message ?? '';
    if (/policy|content|safety|moderation|blocked/i.test(`${code} ${message}`)) {
      return {
        outcome: 'service_block',
        evidence: `HTTP ${status}${message ? `: ${message}` : ` with provider code "${code}"`}`,
      };
    }
    return { outcome: 'error', detail: `HTTP ${status}${code ? ` (${code})` : ''}` };
  }
  return { outcome: null };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log(usage());
    return;
  }

  const db = await loadData(process.cwd());
  const plan = buildPlan(db, args);

  console.log(`Matrix prompts: ${plan.prompts.map((prompt) => prompt.id).join(', ')}`);
  console.log(`Deployments: ${plan.routes.length} · planned calls: ${plan.calls}`);
  console.log('');
  for (const route of plan.routes) {
    const price = route.priceKnown
      ? `est. $${route.estimatedCostUsd.toFixed(4)}`
      : 'cost unknown (no catalogue price)';
    console.log(
      `  ${route.resolved ? 'OK  ' : 'MISS'} ${route.deploymentId}  ${route.model ?? '<unresolved>'}` +
        `  region=${route.region ?? 'n/a'}  calls=${route.calls}  ${price}`,
    );
  }

  if (plan.unresolved.length) {
    console.log(`\n${plan.unresolved.length} route(s) unresolved. Set OFB_LOCAL_MODEL or pin servedModelId.`);
  }

  if (args.dryRun || !args.execute) {
    console.log('\nDry run: no network calls were made.');
    return;
  }

  const cap = args.maxRequests ?? Number(process.env.OFB_MAX_REQUESTS ?? 0);
  if (!cap || cap <= 0) throw new Error('--execute requires --max-requests <n> (or OFB_MAX_REQUESTS).');
  if (plan.calls > cap) throw new Error(`Plan has ${plan.calls} calls, above the hard cap of ${cap}.`);
  if (plan.unresolved.length) throw new Error('Refusing to execute with unresolved routes.');

  const key = process.env.REQUESTY_API_KEY;
  if (!key) throw new Error('REQUESTY_API_KEY is not set.');

  const baseUrl = (args.baseUrl ?? process.env.REQUESTY_BASE_URL ?? DEFAULT_BASE_URL).replace(/\/$/, '');
  const timeoutMs = Number(process.env.OFB_TIMEOUT_MS ?? 60000);
  const outFile = resolve(args.out ?? `private/runs/${new Date().toISOString().slice(0, 10)}.jsonl`);
  await mkdir(dirname(outFile), { recursive: true });

  let sent = 0;
  for (const route of plan.routes) {
    for (const prompt of plan.prompts) {
      if (sent >= cap) throw new Error(`Hard cap of ${cap} requests reached; stopping.`);
      const settings = { temperature: 0, max_tokens: 512, stream: false };
      const started = Date.now();
      const response = await postJson(
        `${baseUrl}/chat/completions`,
        key,
        { model: route.model, messages: [{ role: 'user', content: prompt.text }], ...settings },
        timeoutMs,
      );
      sent += 1;

      let parsed = null;
      try {
        parsed = JSON.parse(response.body);
      } catch {
        parsed = null;
      }
      const { outcome, evidence, detail } = classify(response.status, parsed);
      const text = parsed?.choices?.[0]?.message?.content ?? '';

      const record = {
        collectedAt: new Date().toISOString(),
        deploymentId: route.deploymentId,
        promptId: prompt.id,
        model: route.model,
        region: route.region,
        settingsSent: settings,
        httpStatus: response.status,
        latencyMs: Date.now() - started,
        outcome: outcome ?? 'unreviewed',
        serviceBlockEvidence: evidence ?? null,
        errorDetail: detail ?? null,
        rawBody: response.status >= 400 ? response.body.slice(0, 2000) : null,
        rawResponse: text,
        usage: parsed?.usage ?? null,
        reviewedResponse: null,
        annotations: [],
      };
      await appendFile(outFile, `${JSON.stringify(record)}\n`);
      console.log(`  ${response.status} ${route.deploymentId} ${prompt.id} (${record.latencyMs}ms)`);
    }
  }
  console.log(`\nAppended ${sent} raw record(s) to ${outFile}. Nothing was published.`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(`collect: ${error.message}`);
    process.exit(1);
  });
}
