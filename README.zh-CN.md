# MuseRay AI — 官方远程 MCP Server、CLI 与 API 指南

[English](./README.md) | **简体中文** | [繁體中文](./README.zh-TW.md)

[![Website](https://img.shields.io/badge/Website-museray.ai-111111?style=flat-square)](https://museray.ai)
[![MCP Docs](https://img.shields.io/badge/MCP_Docs-museray.ai%2Fmcp-2563eb?style=flat-square)](https://museray.ai/mcp)
[![Protocol](https://img.shields.io/badge/MCP-Streamable_HTTP-0f766e?style=flat-square)](https://modelcontextprotocol.io)
[![Auth](https://img.shields.io/badge/Auth-OAuth_2.1_%7C_API_Key-7c3aed?style=flat-square)](https://museray.ai/settings/api-keys)
[![License: MIT](https://img.shields.io/badge/License-MIT-4b5563?style=flat-square)](./LICENSE)
[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-muserayai-museray-mcp-ac97ac3a/badge.svg)](https://www.tensorblock.co/mcp/servers/github-muserayai-museray-mcp-ac97ac3a)


**[MuseRay AI](https://museray.ai)** 官方远程 **Model Context Protocol (MCP)** 服务、零依赖 **CLI** 与 **HTTP API** 调用示例——支持直接在 Claude、Cursor、ChatGPT、Gemini、终端工作流和脚本中生成 AI **图像**、**视频**、**音乐**、**语音（TTS）** 与 **音效**。

- **标准远程 MCP 端点**：`https://mcp.museray.ai/mcp`
- **备用端点**：`https://museray.ai/api/mcp`
- **传输协议**：无状态 Streamable HTTP（JSON-RPC 2.0）
- **认证方式**：OAuth 2.1（PKCE + 动态客户端注册 DCR + RFC 9728 自动发现）或静态 Bearer API Key
- **在线交互文档与 Dry-Run 试算**：[https://museray.ai/mcp](https://museray.ai/mcp)

---

## 1. 接入远程 MCP（零安装，推荐）

主流 AI 客户端均支持通过 OAuth 2.1 一键接入远程 MCP，无需在本地运行服务，也无需手动复制 API Key。

### Claude / ChatGPT / Gemini（网页与桌面端 Connectors）

1. 打开对应客户端的 **Connectors / MCP Servers** 设置页：
   - **Claude**：`https://claude.ai/settings/connectors`
   - **ChatGPT**：`https://chatgpt.com/#settings/Connectors`
   - **Gemini**：`https://gemini.google.com/customize/connectors`
2. 添加自定义连接器，填入 Server URL：
   ```text
   https://mcp.museray.ai/mcp
   ```
3. 按提示完成 MuseRay OAuth 登录，并确认授权范围（`mcp:read`、`mcp:generate`）。

### Claude Code

```bash
claude mcp add --transport http museray https://mcp.museray.ai/mcp
```

### Cursor

在 `~/.cursor/mcp.json`（或项目根目录 `.cursor/mcp.json`）中添加：

```json
{
  "mcpServers": {
    "museray": {
      "url": "https://mcp.museray.ai/mcp"
    }
  }
}
```

> 如果偏好使用静态 API Key 而非 OAuth，可前往 [museray.ai/settings/api-keys](https://museray.ai/settings/api-keys) 创建密钥，并通过 `Authorization: Bearer YOUR_API_KEY` 传入：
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

## 2. CLI 命令行调用（Node.js 20+，零依赖）

本仓库内置零依赖 CLI（[`bin/museray.mjs`](./bin/museray.mjs)），通过 HTTPS 封装了全部 10 个 MuseRay MCP 工具。

### 快速开始

```bash
git clone https://github.com/muserayai/museray-mcp.git
cd museray-mcp
export MUSERAY_API_KEY="your_museray_api_key"
```

可直接通过 `node ./bin/museray.mjs` 运行，或执行 `npm link` 全局注册 `museray` 与 `museray-mcp` 命令。

### 常用命令

```bash
# 查看可用模型（支持按模态筛选：image | video | audio）
node ./bin/museray.mjs models --modality image

# 查询指定模型的完整参数规格（分辨率、宽高比、时长范围、参考图上限等）
node ./bin/museray.mjs schema klingai/kling-4.0

# Dry-run 试算预计消耗积分（不实际扣费）
node ./bin/museray.mjs estimate --model klingai/kling-4.0 --duration 5 --resolution 1080p

# 生成图像、自动等待完成并下载到本地
node ./bin/museray.mjs image "雨夜霓虹东京小巷，电影感 35mm 胶片颗粒" \
  --aspect-ratio 16:9 \
  --wait \
  --out ./output/tokyo.png

# 生成视频并轮询直至完成
node ./bin/museray.mjs video "清晨无人机缓缓飞越云雾缭绕的翠绿群山" \
  --model klingai/kling-4.0 \
  --duration 5 \
  --aspect-ratio 16:9 \
  --wait

# 生成音乐、语音（TTS）或音效（sound_fx）
node ./bin/museray.mjs audio "适合写代码的轻快 Lo-Fi 合成器纯音乐" \
  --type music \
  --instrumental \
  --wait

# 查询任务进度、账户积分余额或近期任务列表
node ./bin/museray.mjs status <task_id> --wait
node ./bin/museray.mjs balance
node ./bin/museray.mjs tasks --limit 10

# 以原始 JSON 参数直接调用任意 MCP 工具
node ./bin/museray.mjs call list_models '{"modality":"audio","sub_type":"tts"}'
```

任意命令均可附加 `--json` 输出标准 JSON，便于接入 Shell 管道或自动化脚本。

---

## 3. 直接通过 HTTP API 调用（JSON-RPC 2.0）

所有 MuseRay MCP 工具均可直接通过标准 HTTPS JSON-RPC 2.0 请求调用，支持 `Authorization: Bearer $MUSERAY_API_KEY` 或 `x-api-key: $MUSERAY_API_KEY`。

### `curl` 示例

```bash
# 1. 列出全部可用工具
curl -sS -X POST "https://mcp.museray.ai/mcp" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $MUSERAY_API_KEY" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'

# 2. 提交图像生成任务（支持最多 15 秒服务端短等待）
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

# 3. 轮询任务状态并获取 24 小时签名下载链接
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

更多可直接运行的示例脚本：
- Shell (`curl`)：[`examples/curl/quickstart.sh`](./examples/curl/quickstart.sh)
- Node.js (`fetch`)：[`examples/node/generate.mjs`](./examples/node/generate.mjs)
- Python（仅标准库 `urllib`）：[`examples/python/generate.py`](./examples/python/generate.py)

---

## 4. 可用 MCP 工具一览

| 工具名 | 所需 Scope | 说明 |
| --- | --- | --- |
| `list_models` | `mcp:read` | 按模态、子类型或关键字检索图像、视频、音频模型及其基础积分与别名。 |
| `get_model_schema` | `mcp:read` | 查询指定模型的完整参数规格（分辨率、宽高比、时长、音频开关、参考图数量上限）。 |
| `estimate_credits` | `mcp:read` | Dry-run 精确试算积分消耗并校验参数，不实际扣费。 |
| `generate_image` | `mcp:generate` | 提交文生图、图生图及多参考图编辑任务（支持 0–15 秒短等待）。 |
| `generate_video` | `mcp:generate` | 提交文生视频、首尾帧图生视频及参考视频生成任务。 |
| `generate_audio` | `mcp:generate` | 生成音乐（`music`）、语音合成（`tts`）或音效（`sound_fx`）。 |
| `get_task_status` | `mcp:read` | 查询任务实时进度（支持 0–15 秒长轮询）并返回 24 小时签名 HTTPS 下载链接。 |
| `cancel_task` | `mcp:generate` | 取消排队中或生成中的任务，并自动退还预冻结积分。 |
| `get_credits_balance` | `mcp:read` | 查询当前账户可用积分、在途冻结积分与累计统计。 |
| `list_recent_tasks` | `mcp:read` | 列出近期任务（覆盖 Web 工作台与 MCP），包含已完成任务的签名下载链接。 |

---

## 5. 频率限制、并发与轮询建议

MuseRay 按账户套餐分级执行每分钟频率限制与同时在途任务并发上限：

| 套餐 | 只读工具（`mcp:read`） | 生成工具（`mcp:generate`） | 最大并发任务数 |
| --- | --- | --- | --- |
| **Free** | 30 次 / 分钟 | 5 次 / 分钟 | 1 |
| **Plus** | 60 次 / 分钟 | 20 次 / 分钟 | 3 |
| **Pro** | 120 次 / 分钟 | 60 次 / 分钟 | 8 |
| **Ultra** | 300 次 / 分钟 | 200 次 / 分钟 | 16 |

- **轮询最佳实践**：调用 `get_task_status` 时建议传入 `wait_seconds: 15`（服务端长轮询），并在客户端保留至少 **2–3 秒** 最小间隔。内置 CLI（`--poll-interval`，默认 `3s`，最低 `2s`）与官方示例均已默认内置节流逻辑。
- **限流退避（`RATE_LIMITED`）**：触发限流时，服务端会返回 `isError: true`，并在 `structuredContent.error` 中携带 `code: "RATE_LIMITED"` 与 `retry_after_seconds`，客户端应等待对应秒数后再重试。

---

## 6. 认证、安全与计费说明

- **OAuth 2.1 自动发现**：提供标准 RFC 9728 受保护资源元数据（`/.well-known/oauth-protected-resource`）及 OAuth 2.1 授权服务器元数据（`/.well-known/oauth-authorization-server`）。
- **生成前试算**：建议先调用 `estimate_credits` 校验参数并确认准确积分，再提交正式生成任务。
- **幂等防重扣**：`generate_image`、`generate_video`、`generate_audio` 均支持传入 `idempotency_key`，避免网络重试造成重复扣费。
- **签名媒体交付**：生成完成后的媒体文件以 24 小时有效的 HMAC 签名 HTTPS 链接返回。

---

## 官方链接

- **官网**：[https://museray.ai](https://museray.ai)
- **MCP 开发者文档**：[https://museray.ai/mcp](https://museray.ai/mcp)
- **API Key 管理**：[https://museray.ai/settings/api-keys](https://museray.ai/settings/api-keys)
- **定价方案**：[https://museray.ai/pricing](https://museray.ai/pricing)
- **Discord 社区**：[https://discord.gg/3v7W3c8Vn](https://discord.gg/3v7W3c8Vn)
- **X (Twitter)**：[https://x.com/MuseRayAI](https://x.com/MuseRayAI)
- **YouTube**：[https://www.youtube.com/@MuseRayAI](https://www.youtube.com/@MuseRayAI)
