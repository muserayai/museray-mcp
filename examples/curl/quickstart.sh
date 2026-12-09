#!/usr/bin/env bash
set -euo pipefail

ENDPOINT="${MUSERAY_MCP_URL:-https://mcp.museray.ai/mcp}"
API_KEY="${MUSERAY_API_KEY:?Set MUSERAY_API_KEY first (create at https://museray.ai/settings/api-keys)}"

echo "==> 1. Listing available MCP tools"
curl -sS -X POST "$ENDPOINT" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $API_KEY" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
echo ""

echo "==> 2. Checking credit balance"
curl -sS -X POST "$ENDPOINT" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $API_KEY" \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"get_credits_balance","arguments":{}}}'
echo ""

echo "==> 3. Estimating cost for an image task (dry-run, 0 credits deducted)"
curl -sS -X POST "$ENDPOINT" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $API_KEY" \
  -d '{
    "jsonrpc": "2.0",
    "id": 3,
    "method": "tools/call",
    "params": {
      "name": "estimate_credits",
      "arguments": {
        "model": "openai/gpt-image-2.6-sunburst",
        "aspect_ratio": "16:9"
      }
    }
  }'
echo ""
