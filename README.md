# MuseRay AI — Official Remote MCP Server, CLI & API

**English** | [简体中文](./README.zh-CN.md) | [繁體中文](./README.zh-TW.md)

[![Website](https://img.shields.io/badge/Website-museray.ai-111111?style=flat-square)](https://museray.ai)
[![MCP Docs](https://img.shields.io/badge/MCP_Docs-museray.ai%2Fmcp-2563eb?style=flat-square)](https://museray.ai/mcp)
[![Protocol](https://img.shields.io/badge/MCP-Streamable_HTTP-0f766e?style=flat-square)](https://modelcontextprotocol.io)
[![Auth](https://img.shields.io/badge/Auth-OAuth_2.1_%7C_API_Key-7c3aed?style=flat-square)](https://museray.ai/settings/api-keys)
[![License: MIT](https://img.shields.io/badge/License-MIT-4b5563?style=flat-square)](./LICENSE)
[![Glama MCP Server](https://glama.ai/mcp/servers/muserayai/museray-mcp/badges/score.svg)](https://glama.ai/mcp/servers/muserayai/museray-mcp)
[![Glama MCP Connector](https://glama.ai/mcp/connectors/ai.museray/mcp/badges/score.svg)](https://glama.ai/mcp/connectors/ai.museray/mcp)
[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-muserayai-museray-mcp-ac97ac3a/badge.svg)](https://www.tensorblock.co/mcp/servers/github-muserayai-museray-mcp-ac97ac3a)


Official Remote **Model Context Protocol (MCP)** server, zero-dependency **CLI**, and **HTTP API** examples for **[MuseRay AI](https://museray.ai)** — generate AI **images**, **videos**, **music**, **speech (TTS)**, and **sound effects** directly from Claude, Cursor, ChatGPT, Gemini, terminal workflows, and scripts.

- **Canonical Remote MCP Endpoint**: `https://mcp.museray.ai/mcp`
- **Fallback Endpoint**: `https://museray.ai/api/mcp`
- **Transport**: Stateless Streamable HTTP (JSON-RPC 2.0)
- **Authentication**: OAuth 2.1 (PKCE + Dynamic Client Registration + RFC 9728 discovery) or static Bearer API Key
- **Interactive Docs & Dry-Run Explorer**: [https://museray.ai/mcp](https://museray.ai/mcp)
- **Glama Directory**: [Server listing](https://glama.ai/mcp/servers/muserayai/museray-mcp) · [Remote Connector](https://glama.ai/mcp/connectors/ai.museray/mcp) (browse tools, quality score, and test online with MCP Inspector)

---

## 1. Connect via Remote MCP (Zero Install)

Most modern AI clients support Remote MCP with automatic OAuth 2.1 sign-in — no local server or API key copying required.

### Claude / ChatGPT / Gemini (Web & Desktop Connectors)

1. Open your client's **Connectors / MCP Servers** settings:
   - **Claude**: `https://claude.ai/settings/connectors`
   - **ChatGPT**: `https://chatgpt.com/#settings/Connectors`
   - **Gemini**: `https://gemini.google.com/customize/connectors`
2. Add a new custom connector with the Server URL:
   ```text
   https://mcp.museray.ai/mcp
   ```
3. Complete the MuseRay OAuth sign-in flow and approve the requested scopes (`mcp:read`, `mcp:generate`).

### Claude Code

```bash
claude mcp add --transport http museray https://mcp.museray.ai/mcp
```

### Cursor

Add to `~/.cursor/mcp.json` (or `.cursor/mcp.json` in your project):

```json
{
  "mcpServers": {
    "museray": {
      "url": "https://mcp.museray.ai/mcp"
    }
  }
}
```

> Prefer static API Key authentication instead of OAuth? Create a key at [museray.ai/settings/api-keys](https://museray.ai/settings/api-keys) and pass `Authorization: Bearer YOUR_API_KEY`:
>
> ```json
> {
>   "mcpServers": {
>     "museray": {
>       "url": "https://mcp.museray.ai/mcp",
>       "headers": {
>         "Authorization": "Bearer YOUR_MUSERAY_API_KEY"
>       }
>     }
>   }
> }
> ```

---

## 2. CLI Usage (Node.js 20+, Zero Dependencies)

This repository includes a zero-dependency CLI ([`bin/museray.mjs`](./bin/museray.mjs)) that wraps all 10 MuseRay MCP tools over HTTPS.

### Setup

```bash
git clone https://github.com/muserayai/museray-mcp.git
cd museray-mcp
export MUSERAY_API_KEY="your_museray_api_key"
```

You can run it directly with `node ./bin/museray.mjs` or link it globally via `npm link` (which exposes both `museray` and `museray-mcp`).

### Common Commands

```bash
# List available models (filter by modality: image | video | audio)
node ./bin/museray.mjs models --modality image

# Inspect supported resolutions, aspect ratios, and limits for a model
node ./bin/museray.mjs schema klingai/kling-4.0

# Dry-run credit estimate without charging your account
node ./bin/museray.mjs estimate --model klingai/kling-4.0 --duration 5 --resolution 1080p

# Generate an image, wait for completion, and save to disk
node ./bin/museray.mjs image "Cinematic neon rainy Tokyo alley, 35mm film grain" \
  --aspect-ratio 16:9 \
  --wait \
  --out ./output/tokyo.png

# Generate a video and poll until complete
node ./bin/museray.mjs video "Slow drone flyover above misty emerald mountains at sunrise" \
  --model klingai/kling-4.0 \
  --duration 5 \
  --aspect-ratio 16:9 \
  --wait

# Generate music, speech (TTS), or sound effects
node ./bin/museray.mjs audio "Upbeat lo-fi synthwave instrumental for coding" \
  --type music \
  --instrumental \
  --wait

# Check task status, balance, or recent tasks
node ./bin/museray.mjs status <task_id> --wait
node ./bin/museray.mjs balance
node ./bin/museray.mjs tasks --limit 10

# Call any MCP tool directly with raw JSON arguments
node ./bin/museray.mjs call list_models '{"modality":"audio","sub_type":"tts"}'
```

Add `--json` to any command to output machine-readable JSON for shell pipelines.

---

## 3. Direct HTTP API (JSON-RPC 2.0)

Every MuseRay MCP tool can be invoked directly over HTTPS using standard JSON-RPC 2.0 with your API key (`Authorization: Bearer $MUSERAY_API_KEY` or `x-api-key: $MUSERAY_API_KEY`).

### `curl` Quickstart

```bash
# 1. List available tools
curl -sS -X POST "https://mcp.museray.ai/mcp" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $MUSERAY_API_KEY" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'

# 2. Submit an image generation task (with up to 15s short wait)
curl -sS -X POST "https://mcp.museray.ai/mcp" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $MUSERAY_API_KEY" \
  -d '{
    "jsonrpc": "2.0",
    "id": 2,
    "method": "tools/call",
    "params": {
      "name": "generate_image",
      "arguments": {
        "prompt": "Minimalist ceramic coffee cup on warm travertine stone, morning sunlight",
        "aspect_ratio": "1:1",
        "wait_seconds": 15
      }
    }
  }'

# 3. Poll task status and retrieve 24-hour signed download URLs
curl -sS -X POST "https://mcp.museray.ai/mcp" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $MUSERAY_API_KEY" \
  -d '{
    "jsonrpc": "2.0",
    "id": 3,
    "method": "tools/call",
    "params": {
      "name": "get_task_status",
      "arguments": {
        "task_id": "ai_your_task_id",
        "wait_seconds": 15
      }
    }
  }'
```

More runnable examples:
- Shell (`curl`): [`examples/curl/quickstart.sh`](./examples/curl/quickstart.sh)
- Node.js (`fetch`): [`examples/node/generate.mjs`](./examples/node/generate.mjs)
- Python (`urllib` / zero deps): [`examples/python/generate.py`](./examples/python/generate.py)

---

## 4. Available MCP Tools

| Tool | Scope | Description |
| --- | --- | --- |
| `list_models` | `mcp:read` | List available image, video, and audio models with base credit costs, aliases, and input modes. |
| `get_model_schema` | `mcp:read` | Retrieve full parameter specifications (resolutions, aspect ratios, durations, audio flags, reference limits). |
| `estimate_credits` | `mcp:read` | Dry-run exact credit cost and parameter validation without deducting credits. |
| `generate_image` | `mcp:generate` | Text-to-image, image-to-image, and multi-reference image generation (supports 0–15s short wait). |
| `generate_video` | `mcp:generate` | Text-to-video, first/last keyframe image-to-video, and reference-to-video generation. |
| `generate_audio` | `mcp:generate` | Generate music (`music`), text-to-speech (`tts`), or sound effects (`sound_fx`). |
| `get_task_status` | `mcp:read` | Check generation progress (0–15s long-poll) and return 24-hour signed HTTPS download URLs. |
| `cancel_task` | `mcp:generate` | Cancel an in-progress task and automatically refund frozen credits. |
| `get_credits_balance` | `mcp:read` | Inspect available credits, frozen credits, and usage totals. |
| `list_recent_tasks` | `mcp:read` | List recent tasks across both Web Studio and MCP with signed media URLs. |

---

## 5. Rate Limits, Concurrency & Polling

MuseRay enforces per-account rate limits and active-task concurrency limits by plan tier:

| Plan | Read Tools (`mcp:read`) | Generate Tools (`mcp:generate`) | Max Concurrent Tasks |
| --- | --- | --- | --- |
| **Free** | 30 req / min | 5 req / min | 1 |
| **Plus** | 60 req / min | 20 req / min | 3 |
| **Pro** | 120 req / min | 60 req / min | 8 |
| **Ultra** | 300 req / min | 200 req / min | 16 |

- **Polling Best Practices**: Always pass `wait_seconds: 15` to `get_task_status` (server-side long-polling) and keep at least a **2–3 second** client-side minimum gap between requests. The built-in CLI (`--poll-interval`, default `3s`, min `2s`) and official examples enforce this automatically.
- **Handling `RATE_LIMITED`**: When a limit is exceeded, the server returns `isError: true` with `structuredContent.error.code = "RATE_LIMITED"` and `retry_after_seconds`. Wait `retry_after_seconds` before retrying.

---

## 6. Authentication, Security & Billing Notes

- **OAuth 2.1 Discovery**: Exposes RFC 9728 Protected Resource Metadata (`/.well-known/oauth-protected-resource`) and OAuth 2.1 Authorization Server Metadata (`/.well-known/oauth-authorization-server`).
- **Pre-flight Cost Estimation**: Call `estimate_credits` before generation to validate parameters and verify exact credit cost without spending credits.
- **Idempotency**: `generate_image`, `generate_video`, and `generate_audio` accept an optional `idempotency_key` to prevent duplicate billing on retries.
- **Signed Media Delivery**: Completed assets are returned as short-lived (24-hour) HMAC-signed HTTPS URLs.

---

## Links

- **Website**: [https://museray.ai](https://museray.ai)
- **MCP Developer Hub**: [https://museray.ai/mcp](https://museray.ai/mcp)
- **API Keys**: [https://museray.ai/settings/api-keys](https://museray.ai/settings/api-keys)
- **Pricing**: [https://museray.ai/pricing](https://museray.ai/pricing)
- **Discord**: [https://discord.gg/3v7W3c8Vn](https://discord.gg/3v7W3c8Vn)
- **X (Twitter)**: [https://x.com/MuseRayAI](https://x.com/MuseRayAI)
- **YouTube**: [https://www.youtube.com/@MuseRayAI](https://www.youtube.com/@MuseRayAI)
