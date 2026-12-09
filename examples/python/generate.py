"""
Minimal Python 3 example calling MuseRay Remote MCP over HTTP (stdlib only).
Includes polite polling interval + automatic RATE_LIMITED backoff.

Usage:
  export MUSERAY_API_KEY="your_api_key"
  python3 examples/python/generate.py "A serene Japanese garden in autumn rain"
"""

import json
import os
import sys
import time
import urllib.request

ENDPOINT = os.environ.get("MUSERAY_MCP_URL", "https://mcp.museray.ai/mcp")
API_KEY = os.environ.get("MUSERAY_API_KEY", "").strip()
MIN_POLL_INTERVAL_SEC = 3.0
MAX_WAIT_SEC = 300.0

if not API_KEY:
    print(
        "Set MUSERAY_API_KEY first (create one at https://museray.ai/settings/api-keys).",
        file=sys.stderr,
    )
    sys.exit(1)


class McpToolError(RuntimeError):
    def __init__(self, message: str, code: str = "TOOL_ERROR", retry_after: int = 5):
        super().__init__(message)
        self.code = code
        self.retry_after = retry_after


def call_mcp_tool(name: str, arguments: dict | None = None) -> dict:
    body = json.dumps(
        {
            "jsonrpc": "2.0",
            "id": int(time.time() * 1000),
            "method": "tools/call",
            "params": {"name": name, "arguments": arguments or {}},
        }
    ).encode("utf-8")

    req = urllib.request.Request(
        ENDPOINT,
        data=body,
        method="POST",
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {API_KEY}",
        },
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        payload = json.loads(resp.read().decode("utf-8"))

    if "error" in payload:
        raise RuntimeError(payload["error"].get("message", "JSON-RPC error"))

    result = payload.get("result", {})
    if result.get("isError"):
        err = result.get("structuredContent", {}).get("error", {})
        raise McpToolError(
            err.get("message", "MCP tool error"),
            code=err.get("code", "TOOL_ERROR"),
            retry_after=int(err.get("retry_after_seconds", 5) or 5),
        )

    return result.get("structuredContent", result)


def main() -> None:
    prompt = (
        " ".join(sys.argv[1:]).strip()
        or "Minimalist ceramic coffee cup on warm travertine stone, morning sunlight"
    )

    result = call_mcp_tool(
        "generate_image",
        {
            "prompt": prompt,
            "aspect_ratio": "1:1",
            "wait_seconds": 15,
        },
    )

    deadline = time.monotonic() + MAX_WAIT_SEC
    while (
        result.get("task_id")
        and result.get("status") not in ("success", "failed", "cancelled")
        and time.monotonic() < deadline
    ):
        started_at = time.monotonic()
        print(f"Waiting for task {result['task_id']} ({result.get('status')})...")
        try:
            result = call_mcp_tool(
                "get_task_status",
                {"task_id": result["task_id"], "wait_seconds": 15},
            )
        except McpToolError as err:
            if err.code == "RATE_LIMITED":
                print(f"Rate limited, retrying in {err.retry_after}s...")
                time.sleep(max(1, err.retry_after))
                continue
            raise

        remaining_gap = MIN_POLL_INTERVAL_SEC - (time.monotonic() - started_at)
        if remaining_gap > 0:
            time.sleep(remaining_gap)

    print(json.dumps(result, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
