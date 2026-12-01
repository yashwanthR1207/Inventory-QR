#!/usr/bin/env python3
"""Arduino UNO Q Edge AI Bridge Server for StockQR.

Run this script on the Arduino UNO Q Debian Linux MPU to expose an HTTP
/api/chat and /health endpoint that forwards prompts to the board's local
Edge AI runtime (Ollama or llama.cpp) and answers StockQR queries.
"""

from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
import urllib.error
import urllib.request

PORT = int(os.environ.get("PORT", "5000"))
LOCAL_AI_URL = os.environ.get("LOCAL_AI_URL", "http://127.0.0.1:11434/api/chat").strip()
LOCAL_AI_MODEL = os.environ.get("LOCAL_AI_MODEL", "qwen3.5:0.8b").strip()
REQUEST_TIMEOUT_SEC = float(os.environ.get("UNOQ_TIMEOUT_SEC", "20"))


def build_payload(body):
    message = str(body.get("message") or body.get("prompt") or "").strip()
    system = str(
        body.get("system")
        or "You are Uno Q AI running on an Arduino UNO Q Edge AI board for StockQR."
    )
    history = body.get("history") if isinstance(body.get("history"), list) else []
    model = str(body.get("model") or LOCAL_AI_MODEL).strip()

    safe_history = [
        {
            "role": "assistant" if item.get("role") == "assistant" else "user",
            "content": str(item.get("content", "")),
        }
        for item in history[-8:]
        if isinstance(item, dict) and isinstance(item.get("content"), str)
    ]

    messages = [{"role": "system", "content": system}, *safe_history, {"role": "user", "content": message}]
    lower_url = LOCAL_AI_URL.lower()

    if "/v1/chat/completions" in lower_url:
        return {"model": model, "messages": messages, "temperature": 0.3, "stream": False}
    if "/api/generate" in lower_url:
        return {"model": model, "system": system, "prompt": message, "stream": False}
    return {"model": model, "messages": messages, "stream": False}


def extract_reply(data):
    if not isinstance(data, dict):
        return ""
    msg = data.get("message")
    if isinstance(msg, dict) and isinstance(msg.get("content"), str):
        return msg["content"].strip()
    choices = data.get("choices")
    if isinstance(choices, list) and choices:
        choice_msg = choices[0].get("message")
        if isinstance(choice_msg, dict) and isinstance(choice_msg.get("content"), str):
            return choice_msg["content"].strip()
    for key in ("reply", "response", "answer", "output", "text", "content"):
        val = data.get(key)
        if isinstance(val, str) and val.strip():
            return val.strip()
    return ""


class UnoQHandler(BaseHTTPRequestHandler):
    def _send_json(self, status, payload):
        raw = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_OPTIONS(self):
        self._send_json(204, {})

    def do_GET(self):
        if self.path.split("?")[0] in ("/health", "/api/health"):
            self._send_json(
                200,
                {
                    "status": "ok",
                    "board": "arduino-uno-q",
                    "localAiUrl": LOCAL_AI_URL,
                    "model": LOCAL_AI_MODEL,
                },
            )
            return
        self._send_json(404, {"status": "error", "message": "Not found"})

    def do_POST(self):
        if self.path.split("?")[0] not in ("/api/chat", "/chat"):
            self._send_json(404, {"status": "error", "message": "Not found"})
            return

        length = int(self.headers.get("Content-Length", "0"))
        try:
            raw_body = self.rfile.read(length).decode("utf-8")
            body = json.loads(raw_body) if raw_body.strip() else {}
        except Exception:
            self._send_json(400, {"status": "error", "message": "Invalid JSON body"})
            return

        payload = build_payload(body)
        req = urllib.request.Request(
            LOCAL_AI_URL,
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )

        try:
            with urllib.request.urlopen(req, timeout=REQUEST_TIMEOUT_SEC) as resp:
                ai_json = json.loads(resp.read().decode("utf-8"))
        except urllib.error.URLError as err:
            self._send_json(
                502,
                {"status": "error", "message": f"Local UNO Q Edge AI unreachable: {err.reason}"},
            )
            return
        except Exception as err:
            self._send_json(500, {"status": "error", "message": str(err)})
            return

        reply = extract_reply(ai_json)
        if not reply:
            self._send_json(502, {"status": "error", "message": "Empty Edge AI response"})
            return

        self._send_json(
            200,
            {
                "reply": reply,
                "model": ai_json.get("model", LOCAL_AI_MODEL),
                "board": "arduino-uno-q",
            },
        )


if __name__ == "__main__":
    server = ThreadingHTTPServer(("0.0.0.0", PORT), UnoQHandler)
    print(f"Arduino UNO Q Edge AI bridge listening on http://0.0.0.0:{PORT}")
    print(f"Forwarding inference to {LOCAL_AI_URL} (model: {LOCAL_AI_MODEL})")
    server.serve_forever()
