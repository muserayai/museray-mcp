/**
 * Minimal Node.js 20+ example calling MuseRay Remote MCP over HTTP (zero dependencies).
 * Includes polite polling interval + automatic RATE_LIMITED backoff.
 *
 * Usage:
 *   export MUSERAY_API_KEY="your_api_key"
 *   node examples/node/generate.mjs "A serene Japanese garden in autumn rain"
 */

const ENDPOINT = process.env.MUSERAY_MCP_URL || 'https://mcp.museray.ai/mcp';
const API_KEY = process.env.MUSERAY_API_KEY;
const MIN_POLL_INTERVAL_MS = 3000;
const MAX_WAIT_MS = 300_000;

if (!API_KEY) {
  console.error(
    'Set MUSERAY_API_KEY first (create one at https://museray.ai/settings/api-keys).'
  );
  process.exit(1);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function callMcpTool(name, args = {}) {
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${API_KEY}`,
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: Date.now(),
      method: 'tools/call',
      params: { name, arguments: args },
    }),
  });

  const payload = await res.json();
  if (!res.ok || payload.error) {
    throw new Error(payload?.error?.message || `HTTP ${res.status}`);
  }
  if (payload.result?.isError) {
    const errObj = payload.result.structuredContent?.error || {};
    const err = new Error(errObj.message || 'Tool error');
    err.code = errObj.code;
    err.retryAfterSeconds = errObj.retry_after_seconds;
    throw err;
  }
  return payload.result.structuredContent;
}

const prompt =
  process.argv.slice(2).join(' ') ||
  'Minimalist ceramic coffee cup on warm travertine stone, morning sunlight';

let result = await callMcpTool('generate_image', {
  prompt,
  aspect_ratio: '1:1',
  wait_seconds: 15,
});

const deadline = Date.now() + MAX_WAIT_MS;
while (
  result.task_id &&
  !['success', 'failed', 'cancelled'].includes(result.status) &&
  Date.now() < deadline
) {
  const startedAt = Date.now();
  console.log(`Waiting for task ${result.task_id} (${result.status})...`);
  try {
    result = await callMcpTool('get_task_status', {
      task_id: result.task_id,
      wait_seconds: 15,
    });
  } catch (err) {
    if (err.code === 'RATE_LIMITED') {
      const retryMs = (Number(err.retryAfterSeconds) || 5) * 1000;
      console.log(`Rate limited, retrying in ${retryMs / 1000}s...`);
      await sleep(retryMs);
      continue;
    }
    throw err;
  }

  const remainingGap = MIN_POLL_INTERVAL_MS - (Date.now() - startedAt);
  if (remainingGap > 0) {
    await sleep(remainingGap);
  }
}

console.log(JSON.stringify(result, null, 2));
