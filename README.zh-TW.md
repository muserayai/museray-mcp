# MuseRay AI — 官方遠端 MCP Server、CLI 與 API 指南

[English](./README.md) | [简体中文](./README.zh-CN.md) | **繁體中文**

[![Website](https://img.shields.io/badge/Website-museray.ai-111111?style=flat-square)](https://museray.ai)
[![MCP Docs](https://img.shields.io/badge/MCP_Docs-museray.ai%2Fmcp-2563eb?style=flat-square)](https://museray.ai/mcp)
[![Protocol](https://img.shields.io/badge/MCP-Streamable_HTTP-0f766e?style=flat-square)](https://modelcontextprotocol.io)
[![Auth](https://img.shields.io/badge/Auth-OAuth_2.1_%7C_API_Key-7c3aed?style=flat-square)](https://museray.ai/settings/api-keys)
[![License: MIT](https://img.shields.io/badge/License-MIT-4b5563?style=flat-square)](./LICENSE)
[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-muserayai-museray-mcp-ac97ac3a/badge.svg)](https://www.tensorblock.co/mcp/servers/github-muserayai-museray-mcp-ac97ac3a)


**[MuseRay AI](https://museray.ai)** 官方遠端 **Model Context Protocol (MCP)** 服務、零相依 **CLI** 與 **HTTP API** 呼叫範例——支援直接在 Claude、Cursor、ChatGPT、Gemini、終端機工作流程與指令碼中生成 AI **圖像**、**影片**、**音樂**、**語音（TTS）** 與 **音效**。

- **標準遠端 MCP 端點**：`https://mcp.museray.ai/mcp`
- **備用端點**：`https://museray.ai/api/mcp`
- **傳輸協定**：無狀態 Streamable HTTP（JSON-RPC 2.0）
- **驗證方式**：OAuth 2.1（PKCE + 動態用戶端註冊 DCR + RFC 9728 自動探索）或靜態 Bearer API Key
- **線上互動文件與 Dry-Run 試算**：[https://museray.ai/mcp](https://museray.ai/mcp)

---

## 1. 連接遠端 MCP（免安裝，推薦）

主流 AI 用戶端皆支援透過 OAuth 2.1 一鍵連接遠端 MCP，無需在本機啟動伺服器，也無需手動複製 API Key。

### Claude / ChatGPT / Gemini（網頁與桌面版 Connectors）

1. 開啟對應客戶端的 **Connectors / MCP Servers** 設定頁：
   - **Claude**：`https://claude.ai/settings/connectors`
   - **ChatGPT**：`https://chatgpt.com/#settings/Connectors`
   - **Gemini**：`https://gemini.google.com/customize/connectors`
2. 新增自訂連接器，填入 Server URL：
   ```text
   https://mcp.museray.ai/mcp
   ```
3. 依照提示完成 MuseRay OAuth 登入，並確認授權範圍（`mcp:read`、`mcp:generate`）。

### Claude Code

```bash
claude mcp add --transport http museray https://mcp.museray.ai/mcp
```

### Cursor

在 `~/.cursor/mcp.json`（或專案根目錄 `.cursor/mcp.json`）中加入：

```json
{
  "mcpServers": {
    "museray": {
      "url": "https://mcp.museray.ai/mcp"
    }
  }
}
```

> 若偏好使用靜態 API Key 而非 OAuth，可前往 [museray.ai/settings/api-keys](https://museray.ai/settings/api-keys) 建立金鑰，並透過 `Authorization: Bearer YOUR_API_KEY` 傳入：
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

## 2. CLI 命令列呼叫（Node.js 20+，零相依）

本儲存庫內建零相依 CLI（[`bin/museray.mjs`](./bin/museray.mjs)），透過 HTTPS 封裝全部 10 個 MuseRay MCP 工具。

### 快速開始

```bash
git clone https://github.com/muserayai/museray-mcp.git
cd museray-mcp
export MUSERAY_API_KEY="your_museray_api_key"
```

可直接透過 `node ./bin/museray.mjs` 執行，或使用 `npm link` 全域註冊 `museray` 與 `museray-mcp` 指令。

### 常用指令

```bash
# 查看可用模型（支援依模態篩選：image | video | audio）
node ./bin/museray.mjs models --modality image

# 查詢指定模型的完整參數規格（解析度、長寬比、時長範圍、參考圖上限等）
node ./bin/museray.mjs schema klingai/kling-4.0

# Dry-run 試算預計消耗點數（不會實際扣點）
node ./bin/museray.mjs estimate --model klingai/kling-4.0 --duration 5 --resolution 1080p

# 生成圖像、自動等待完成並下載至本機
node ./bin/museray.mjs image "雨夜霓虹東京小巷，電影感 35mm 底片顆粒" \
  --aspect-ratio 16:9 \
  --wait \
  --out ./output/tokyo.png

# 生成影片並輪詢直到完成
node ./bin/museray.mjs video "清晨無人機緩緩飛越雲霧繚繞的翠綠群山" \
  --model klingai/kling-4.0 \
  --duration 5 \
  --aspect-ratio 16:9 \
  --wait

# 生成音樂、語音（TTS）或音效（sound_fx）
node ./bin/museray.mjs audio "適合寫程式的輕快 Lo-Fi 合成器純音樂" \
  --type music \
  --instrumental \
  --wait

# 查詢任務進度、帳戶點數餘額或近期任務清單
node ./bin/museray.mjs status <task_id> --wait
node ./bin/museray.mjs balance
node ./bin/museray.mjs tasks --limit 10

# 以原始 JSON 參數直接呼叫任意 MCP 工具
node ./bin/museray.mjs call list_models '{"modality":"audio","sub_type":"tts"}'
```

任何指令皆可加上 `--json` 輸出標準 JSON，方便串接 Shell 管線或自動化腳本。

---

## 3. 直接透過 HTTP API 呼叫（JSON-RPC 2.0）

所有 MuseRay MCP 工具皆可直接透過標準 HTTPS JSON-RPC 2.0 請求呼叫，支援 `Authorization: Bearer $MUSERAY_API_KEY` 或 `x-api-key: $MUSERAY_API_KEY`。

### `curl` 範例

```bash
# 1. 列出全部可用工具
curl -sS -X POST "https://mcp.museray.ai/mcp" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $MUSERAY_API_KEY" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'

# 2. 送出圖像生成任務（支援最多 15 秒伺服器端短等待）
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

# 3. 輪詢任務狀態並取得 24 小時簽章下載連結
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

更多可直接執行的範例指令碼：
- Shell (`curl`)：[`examples/curl/quickstart.sh`](./examples/curl/quickstart.sh)
- Node.js (`fetch`)：[`examples/node/generate.mjs`](./examples/node/generate.mjs)
- Python（僅標準函式庫 `urllib`）：[`examples/python/generate.py`](./examples/python/generate.py)

---

## 4. 可用 MCP 工具一覽

| 工具名稱 | 所需 Scope | 說明 |
| --- | --- | --- |
| `list_models` | `mcp:read` | 依模態、子類型或關鍵字檢索圖像、影片、音訊模型及其基礎點數與別名。 |
| `get_model_schema` | `mcp:read` | 查詢指定模型的完整參數規格（解析度、長寬比、時長、音訊開關、參考圖上限）。 |
| `estimate_credits` | `mcp:read` | Dry-run 精確試算點數消耗並驗證參數，不實際扣點。 |
| `generate_image` | `mcp:generate` | 送出文生圖、圖生圖與多參考圖編輯任務（支援 0–15 秒短等待）。 |
| `generate_video` | `mcp:generate` | 送出文生影片、首尾影格圖生影片與參考影片生成任務。 |
| `generate_audio` | `mcp:generate` | 生成音樂（`music`）、語音合成（`tts`）或音效（`sound_fx`）。 |
| `get_task_status` | `mcp:read` | 查詢任務即時進度（支援 0–15 秒長輪詢）並回傳 24 小時簽章 HTTPS 下載連結。 |
| `cancel_task` | `mcp:generate` | 取消排隊中或生成中的任務，並自動退還預凍結點數。 |
| `get_credits_balance` | `mcp:read` | 查詢目前帳戶可用點數、進行中凍結點數與累計統計。 |
| `list_recent_tasks` | `mcp:read` | 列出近期任務（涵蓋 Web 工作台與 MCP），包含已完成任務的簽章下載連結。 |

---

## 5. 頻率限制、並行數與輪詢建議

MuseRay 依帳戶方案分級執行每分鐘頻率限制與同時進行中的任務並行上限：

| 方案 | 唯讀工具（`mcp:read`） | 生成工具（`mcp:generate`） | 最大並行任務數 |
| --- | --- | --- | --- |
| **Free** | 30 次 / 分鐘 | 5 次 / 分鐘 | 1 |
| **Plus** | 60 次 / 分鐘 | 20 次 / 分鐘 | 3 |
| **Pro** | 120 次 / 分鐘 | 60 次 / 分鐘 | 8 |
| **Ultra** | 300 次 / 分鐘 | 200 次 / 分鐘 | 16 |

- **輪詢最佳實踐**：呼叫 `get_task_status` 時建議傳入 `wait_seconds: 15`（伺服器端長輪詢），並在用戶端保留至少 **2–3 秒** 最小間隔。內建 CLI（`--poll-interval`，預設 `3s`，最低 `2s`）與官方範例皆已自動套用節流機制。
- **限流退避（`RATE_LIMITED`）**：觸發限流時，伺服器會回傳 `isError: true`，並在 `structuredContent.error` 中提供 `code: "RATE_LIMITED"` 與 `retry_after_seconds`，用戶端應等待對應秒數後再重試。

---

## 6. 驗證、安全與計費說明

- **OAuth 2.1 自動探索**：提供標準 RFC 9728 受保護資源中繼資料（`/.well-known/oauth-protected-resource`）與 OAuth 2.1 授權伺服器中繼資料（`/.well-known/oauth-authorization-server`）。
- **生成前試算**：建議先呼叫 `estimate_credits` 驗證參數並確認精確點數，再送出正式生成任務。
- **冪等防重複扣點**：`generate_image`、`generate_video`、`generate_audio` 皆支援傳入 `idempotency_key`，避免網路重試造成重複扣款。
- **簽章媒體交付**：生成完成後的媒體檔案以 24 小時有效的 HMAC 簽章 HTTPS 連結回傳。

---

## 官方連結

- **官網**：[https://museray.ai](https://museray.ai)
- **MCP 開發者文件**：[https://museray.ai/mcp](https://museray.ai/mcp)
- **API Key 管理**：[https://museray.ai/settings/api-keys](https://museray.ai/settings/api-keys)
- **定價方案**：[https://museray.ai/pricing](https://museray.ai/pricing)
- **Discord 社群**：[https://discord.gg/3v7W3c8Vn](https://discord.gg/3v7W3c8Vn)
- **X (Twitter)**：[https://x.com/MuseRayAI](https://x.com/MuseRayAI)
- **YouTube**：[https://www.youtube.com/@MuseRayAI](https://www.youtube.com/@MuseRayAI)
