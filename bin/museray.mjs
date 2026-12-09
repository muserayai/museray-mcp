#!/usr/bin/env node

import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const DEFAULT_ENDPOINT = 'https://mcp.museray.ai/mcp';
const TERMINAL_STATUSES = new Set(['success', 'failed', 'cancelled']);
const DEFAULT_POLL_INTERVAL_SEC = 3;
const MIN_POLL_INTERVAL_SEC = 2;

class McpToolError extends Error {
  constructor(message, code, details = {}) {
    super(message);
    this.name = 'McpToolError';
    this.code = code;
    this.details = details;
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getEndpoint(flags) {
  return (
    flags.endpoint ||
    process.env.MUSERAY_MCP_URL ||
    DEFAULT_ENDPOINT
  ).replace(/\/$/, '');
}

function getApiKey(flags) {
  const key = flags['api-key'] || process.env.MUSERAY_API_KEY || '';
  if (!key) {
    throw new Error(
      'Missing API key. Set MUSERAY_API_KEY or pass --api-key <key>. Create one at https://museray.ai/settings/api-keys'
    );
  }
  return key.trim();
}

function parseArgs(argv) {
  const positionals = [];
  const flags = {};

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--') {
      positionals.push(...argv.slice(i + 1));
      break;
    }
    if (token.startsWith('--')) {
      const eqIdx = token.indexOf('=');
      if (eqIdx !== -1) {
        const key = token.slice(2, eqIdx);
        const value = token.slice(eqIdx + 1);
        appendFlag(flags, key, value);
      } else {
        const key = token.slice(2);
        const next = argv[i + 1];
        if (next !== undefined && !next.startsWith('--')) {
          appendFlag(flags, key, next);
          i += 1;
        } else {
          flags[key] = true;
        }
      }
    } else if (token === '-h') {
      flags.help = true;
    } else {
      positionals.push(token);
    }
  }

  return { positionals, flags };
}

function appendFlag(flags, key, value) {
  if (flags[key] === undefined) {
    flags[key] = value;
  } else if (Array.isArray(flags[key])) {
    flags[key].push(value);
  } else {
    flags[key] = [flags[key], value];
  }
}

function toStringArray(value) {
  if (value === undefined || value === true) return undefined;
  const list = Array.isArray(value) ? value : [value];
  return list
    .flatMap((item) => String(item).split(','))
    .map((s) => s.trim())
    .filter(Boolean);
}

function toNumber(value, name) {
  if (value === undefined || value === true) return undefined;
  const n = Number(value);
  if (Number.isNaN(n)) {
    throw new Error(`Flag --${name} must be a valid number.`);
  }
  return n;
}

async function rpcRequest({ endpoint, apiKey, method, params }) {
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: Date.now(),
      method,
      ...(params !== undefined ? { params } : {}),
    }),
  });

  const text = await res.text();
  let payload;
  try {
    payload = text ? JSON.parse(text) : {};
  } catch {
    throw new Error(`HTTP ${res.status}: ${text.slice(0, 300)}`);
  }

  if (!res.ok) {
    const msg =
      payload?.error?.message || payload?.error || `HTTP ${res.status}`;
    throw new Error(msg);
  }

  if (payload.error) {
    throw new Error(
      `JSON-RPC Error (${payload.error.code}): ${payload.error.message}`
    );
  }

  return payload.result;
}

async function callTool({ endpoint, apiKey, name, args = {} }) {
  const result = await rpcRequest({
    endpoint,
    apiKey,
    method: 'tools/call',
    params: {
      name,
      arguments: args,
    },
  });

  if (result?.isError) {
    const errObj = result?.structuredContent?.error;
    const msg = errObj
      ? `[${errObj.code}] ${errObj.message}`
      : result?.content?.[0]?.text || `Tool "${name}" failed.`;
    throw new McpToolError(msg, errObj?.code || 'TOOL_ERROR', errObj || {});
  }

  return result?.structuredContent ?? result;
}

async function pollUntilDone({
  endpoint,
  apiKey,
  taskId,
  timeoutSec = 300,
  pollIntervalSec = DEFAULT_POLL_INTERVAL_SEC,
}) {
  const safeIntervalMs = Math.max(MIN_POLL_INTERVAL_SEC, pollIntervalSec) * 1000;
  const deadline = Date.now() + timeoutSec * 1000;
  let lastData = null;

  while (Date.now() < deadline) {
    const attemptStartedAt = Date.now();
    const remainingSec = Math.max(
      1,
      Math.min(15, Math.ceil((deadline - attemptStartedAt) / 1000))
    );

    try {
      lastData = await callTool({
        endpoint,
        apiKey,
        name: 'get_task_status',
        args: { task_id: taskId, wait_seconds: remainingSec },
      });
    } catch (err) {
      if (err instanceof McpToolError && err.code === 'RATE_LIMITED') {
        const retrySec = Number(err.details?.retry_after_seconds) || 5;
        const waitMs = Math.min(
          Math.max(1000, retrySec * 1000),
          Math.max(0, deadline - Date.now())
        );
        if (waitMs <= 0) break;
        await sleep(waitMs);
        continue;
      }
      throw err;
    }

    const status = lastData?.status;
    if (status && TERMINAL_STATUSES.has(status)) {
      return lastData;
    }

    // Enforce a minimum client-side interval between polls to stay well within read rate limits
    const elapsedMs = Date.now() - attemptStartedAt;
    const sleepMs = Math.min(
      Math.max(0, safeIntervalMs - elapsedMs),
      Math.max(0, deadline - Date.now())
    );
    if (sleepMs > 0) {
      await sleep(sleepMs);
    }
  }

  throw new Error(
    `Timed out after ${timeoutSec}s waiting for task ${taskId} (last status: ${lastData?.status ?? 'unknown'}).`
  );
}

async function downloadFirstAsset(data, outPath) {
  const assets = Array.isArray(data?.assets) ? data.assets : [];
  if (assets.length === 0 || !assets[0]?.url) {
    throw new Error('Task completed without downloadable asset URLs.');
  }
  const assetUrl = assets[0].url;
  const res = await fetch(assetUrl);
  if (!res.ok) {
    throw new Error(`Failed to download asset (${res.status}): ${assetUrl}`);
  }
  const buffer = Buffer.from(await res.arrayBuffer());
  const resolved = path.resolve(outPath);
  await mkdir(path.dirname(resolved), { recursive: true });
  await writeFile(resolved, buffer);
  return { path: resolved, bytes: buffer.length, url: assetUrl };
}

function printResult(data, asJson) {
  if (asJson) {
    console.log(JSON.stringify(data, null, 2));
    return;
  }
  console.log(JSON.stringify(data, null, 2));
}

function printHelp() {
  console.log(`MuseRay AI CLI (Remote MCP over Streamable HTTP)

Usage:
  museray <command> [arguments] [options]

Commands:
  tools                               List raw MCP tools exposed by the server
  models                              List available AI models
    --modality <all|image|video|audio>
    --sub-type <all|image|video|music|tts|sound_fx>
    --search <keyword>
  schema <model>                      Get full parameter schema for a model
  estimate --model <id>               Dry-run credit estimate without charging
    [--modality image|video|audio] [--prompt <text>] [--resolution <res>]
    [--aspect-ratio <ratio>] [--quality <tier>] [--duration <sec>]
    [--audio] [--refs <count>]
  image <prompt>                      Generate or edit an image
    [--model <id>] [--aspect-ratio <ratio>] [--resolution <res>]
    [--quality <tier>] [--format default|gif|svg] [--ref <url>...]
    [--wait] [--timeout <sec>] [--out <file>] [--idempotency-key <key>]
  video <prompt>                      Generate a video
    [--model <id>] [--aspect-ratio <ratio>] [--resolution <res>]
    [--duration <sec>] [--audio] [--first-frame <url>] [--last-frame <url>]
    [--ref <url>...] [--ref-video <url>...] [--ref-audio <url>...]
    [--task-type auto|reference|edit|extend]
    [--wait] [--timeout <sec>] [--out <file>] [--idempotency-key <key>]
  audio <prompt>                      Generate music, speech (TTS), or sound FX
    [--type music|tts|sound_fx] [--model <id>] [--lyrics <text>]
    [--instrumental] [--voice <id>] [--duration <sec>]
    [--wait] [--timeout <sec>] [--out <file>] [--idempotency-key <key>]
  status <task_id>                    Check task status and signed media URLs
    [--wait] [--timeout <sec>] [--out <file>]
  cancel <task_id>                    Cancel an in-progress task and refund credits
  balance                             Check current credit balance
  tasks                               List recent generation tasks
    [--modality all|image|video|audio]
    [--status all|generating|success|failed|cancelled]
    [--limit <1-25>]
  call <tool_name> [json_args]        Invoke any MCP tool directly

Global Options:
  --api-key <key>                     Override MUSERAY_API_KEY env var
  --endpoint <url>                    Override MUSERAY_MCP_URL (default: ${DEFAULT_ENDPOINT})
  --poll-interval <sec>               Minimum seconds between status polls (min: ${MIN_POLL_INTERVAL_SEC}, default: ${DEFAULT_POLL_INTERVAL_SEC})
  --json                              Output formatted JSON
  -h, --help                          Show this help message
`);
}

async function handleGeneration({ endpoint, apiKey, toolName, args, flags }) {
  let data = await callTool({ endpoint, apiKey, name: toolName, args });
  const taskId = data?.task_id;
  const shouldWait = Boolean(flags.wait || flags.out);

  if (shouldWait && taskId && !TERMINAL_STATUSES.has(data?.status)) {
    const timeoutSec = toNumber(flags.timeout, 'timeout') ?? 300;
    const pollIntervalSec =
      toNumber(flags['poll-interval'], 'poll-interval') ??
      DEFAULT_POLL_INTERVAL_SEC;
    data = await pollUntilDone({
      endpoint,
      apiKey,
      taskId,
      timeoutSec,
      pollIntervalSec,
    });
  }

  if (flags.out && data?.status === 'success') {
    const saved = await downloadFirstAsset(data, String(flags.out));
    data = { ...data, downloaded_to: saved.path, downloaded_bytes: saved.bytes };
  }

  printResult(data, Boolean(flags.json));

  if (data?.status === 'failed') {
    process.exitCode = 1;
  }
}

async function main() {
  const { positionals, flags } = parseArgs(process.argv.slice(2));
  const command = positionals[0];

  if (!command || command === 'help' || flags.help) {
    printHelp();
    return;
  }

  const endpoint = getEndpoint(flags);
  const apiKey = getApiKey(flags);

  if (command === 'tools') {
    const result = await rpcRequest({ endpoint, apiKey, method: 'tools/list' });
    printResult(result, Boolean(flags.json));
    return;
  }

  if (command === 'models') {
    const args = {};
    if (flags.modality) args.modality = String(flags.modality);
    if (flags['sub-type']) args.sub_type = String(flags['sub-type']);
    if (flags.search) args.search = String(flags.search);
    const data = await callTool({ endpoint, apiKey, name: 'list_models', args });
    printResult(data, Boolean(flags.json));
    return;
  }

  if (command === 'schema') {
    const model = positionals[1] || flags.model;
    if (!model) throw new Error('Usage: museray schema <model>');
    const data = await callTool({
      endpoint,
      apiKey,
      name: 'get_model_schema',
      args: { model: String(model) },
    });
    printResult(data, Boolean(flags.json));
    return;
  }

  if (command === 'estimate') {
    const model = flags.model || positionals[1];
    if (!model) throw new Error('Usage: museray estimate --model <model_id>');
    const args = { model: String(model) };
    if (flags.modality) args.modality = String(flags.modality);
    if (flags.prompt) args.prompt = String(flags.prompt);
    if (flags.resolution) args.resolution = String(flags.resolution);
    if (flags['aspect-ratio']) args.aspect_ratio = String(flags['aspect-ratio']);
    if (flags.quality) args.quality = String(flags.quality);
    if (flags.duration !== undefined) {
      args.duration = toNumber(flags.duration, 'duration');
    }
    if (flags.audio) args.generate_audio = true;
    if (flags.refs !== undefined) {
      args.reference_count = toNumber(flags.refs, 'refs');
    }
    const data = await callTool({
      endpoint,
      apiKey,
      name: 'estimate_credits',
      args,
    });
    printResult(data, Boolean(flags.json));
    return;
  }

  if (command === 'image') {
    const prompt = positionals.slice(1).join(' ') || flags.prompt;
    if (!prompt) throw new Error('Usage: museray image "<prompt>" [options]');
    const args = { prompt: String(prompt) };
    if (flags.model) args.model = String(flags.model);
    if (flags['aspect-ratio']) args.aspect_ratio = String(flags['aspect-ratio']);
    if (flags.resolution) args.resolution = String(flags.resolution);
    if (flags.quality) args.quality = String(flags.quality);
    if (flags.format) args.output_format = String(flags.format);
    const refs = toStringArray(flags.ref);
    if (refs?.length) args.reference_image_urls = refs;
    if (flags.wait || flags.out) args.wait_seconds = 15;
    if (flags['idempotency-key']) {
      args.idempotency_key = String(flags['idempotency-key']);
    }
    await handleGeneration({
      endpoint,
      apiKey,
      toolName: 'generate_image',
      args,
      flags,
    });
    return;
  }

  if (command === 'video') {
    const prompt = positionals.slice(1).join(' ') || flags.prompt;
    if (!prompt) throw new Error('Usage: museray video "<prompt>" [options]');
    const args = { prompt: String(prompt) };
    if (flags.model) args.model = String(flags.model);
    if (flags['aspect-ratio']) args.aspect_ratio = String(flags['aspect-ratio']);
    if (flags.resolution) args.resolution = String(flags.resolution);
    if (flags.duration !== undefined) {
      args.duration = toNumber(flags.duration, 'duration');
    }
    if (flags.audio) args.generate_audio = true;
    if (flags['first-frame']) args.first_frame_url = String(flags['first-frame']);
    if (flags['last-frame']) args.last_frame_url = String(flags['last-frame']);
    const refs = toStringArray(flags.ref);
    if (refs?.length) args.reference_urls = refs;
    const refVideos = toStringArray(flags['ref-video']);
    if (refVideos?.length) args.reference_video_urls = refVideos;
    const refAudios = toStringArray(flags['ref-audio']);
    if (refAudios?.length) args.reference_audio_urls = refAudios;
    if (flags['task-type']) args.task_type = String(flags['task-type']);
    if (flags['idempotency-key']) {
      args.idempotency_key = String(flags['idempotency-key']);
    }
    await handleGeneration({
      endpoint,
      apiKey,
      toolName: 'generate_video',
      args,
      flags,
    });
    return;
  }

  if (command === 'audio') {
    const prompt = positionals.slice(1).join(' ') || flags.prompt;
    if (!prompt) throw new Error('Usage: museray audio "<prompt>" [options]');
    const args = {
      prompt: String(prompt),
      sub_type: String(flags.type || 'music'),
    };
    if (flags.model) args.model = String(flags.model);
    if (flags.lyrics) args.lyrics = String(flags.lyrics);
    if (flags.instrumental) args.instrumental = true;
    if (flags.voice) args.voice = String(flags.voice);
    if (flags.duration !== undefined) {
      args.duration = toNumber(flags.duration, 'duration');
    }
    if (flags.wait || flags.out) args.wait_seconds = 15;
    if (flags['idempotency-key']) {
      args.idempotency_key = String(flags['idempotency-key']);
    }
    await handleGeneration({
      endpoint,
      apiKey,
      toolName: 'generate_audio',
      args,
      flags,
    });
    return;
  }

  if (command === 'status') {
    const taskId = positionals[1] || flags['task-id'];
    if (!taskId) throw new Error('Usage: museray status <task_id> [--wait]');
    let data;
    if (flags.wait || flags.out) {
      const timeoutSec = toNumber(flags.timeout, 'timeout') ?? 300;
      const pollIntervalSec =
        toNumber(flags['poll-interval'], 'poll-interval') ??
        DEFAULT_POLL_INTERVAL_SEC;
      data = await pollUntilDone({
        endpoint,
        apiKey,
        taskId: String(taskId),
        timeoutSec,
        pollIntervalSec,
      });
    } else {
      data = await callTool({
        endpoint,
        apiKey,
        name: 'get_task_status',
        args: { task_id: String(taskId) },
      });
    }
    if (flags.out && data?.status === 'success') {
      const saved = await downloadFirstAsset(data, String(flags.out));
      data = { ...data, downloaded_to: saved.path, downloaded_bytes: saved.bytes };
    }
    printResult(data, Boolean(flags.json));
    return;
  }

  if (command === 'cancel') {
    const taskId = positionals[1] || flags['task-id'];
    if (!taskId) throw new Error('Usage: museray cancel <task_id>');
    const data = await callTool({
      endpoint,
      apiKey,
      name: 'cancel_task',
      args: { task_id: String(taskId) },
    });
    printResult(data, Boolean(flags.json));
    return;
  }

  if (command === 'balance') {
    const data = await callTool({
      endpoint,
      apiKey,
      name: 'get_credits_balance',
      args: {},
    });
    printResult(data, Boolean(flags.json));
    return;
  }

  if (command === 'tasks') {
    const args = {};
    if (flags.modality) args.modality = String(flags.modality);
    if (flags.status) args.status = String(flags.status);
    if (flags.limit !== undefined) args.limit = toNumber(flags.limit, 'limit');
    const data = await callTool({
      endpoint,
      apiKey,
      name: 'list_recent_tasks',
      args,
    });
    printResult(data, Boolean(flags.json));
    return;
  }

  if (command === 'call') {
    const toolName = positionals[1];
    if (!toolName) {
      throw new Error('Usage: museray call <tool_name> [json_args]');
    }
    const rawJson = positionals[2];
    let args = {};
    if (rawJson) {
      try {
        args = JSON.parse(rawJson);
      } catch {
        throw new Error('Invalid JSON arguments passed to `museray call`.');
      }
    }
    const data = await callTool({ endpoint, apiKey, name: toolName, args });
    printResult(data, Boolean(flags.json));
    return;
  }

  throw new Error(`Unknown command "${command}". Run "museray --help" for usage.`);
}

main().catch((err) => {
  console.error(`Error: ${err.message}`);
  process.exit(1);
});
