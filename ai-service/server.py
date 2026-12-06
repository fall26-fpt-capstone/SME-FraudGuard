"""Private, stateless CPU inference endpoint. Run behind a private network boundary."""
import argparse
import hmac
import json
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import torch
from model import PowerDetector


def handler_for(detector, token):
    class Handler(BaseHTTPRequestHandler):
        def setup(self):
            super().setup()
            self.connection.settimeout(5)

        def log_message(self, *_):
            pass  # Requests and readings must not enter server logs.

        def reply(self, status, payload):
            body = json.dumps(payload, allow_nan=False).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)

        def authorized(self):
            supplied = self.headers.get("Authorization", "")
            if not hmac.compare_digest(supplied.encode(), ("Bearer " + token).encode()):
                self.reply(401, {"error": "Unauthorized"})
                return False
            return True

        def do_GET(self):
            if not self.authorized():
                return
            if self.path != "/health":
                self.reply(404, {"error": "Not found"})
                return
            self.reply(200, {"status": "READY", "modelVersion": detector.version})

        def do_POST(self):
            if not self.authorized():
                return
            if self.path != "/classify":
                self.reply(404, {"error": "Not found"})
                return
            try:
                length = int(self.headers.get("Content-Length", "0"))
                if not 0 < length <= 4096 or self.headers.get("Transfer-Encoding"):
                    raise ValueError("Invalid body size")
                if self.headers.get_content_type() != "application/json":
                    raise ValueError("Expected JSON")
                body = json.loads(self.rfile.read(length))
                if not isinstance(body, dict) or set(body) != {"window", "index"}:
                    raise ValueError("Expected window and index")
                result = detector.classify(body["window"], body["index"])
            except (ValueError, TypeError, OverflowError, UnicodeError):
                self.reply(400, {"error": "Provide window: 16 finite numbers, index: integer 0-15"})
                return
            except Exception:
                self.reply(503, {"error": "Inference unavailable"})
                return
            self.reply(200, result)

    return Handler


def main():
    root = Path(__file__).resolve().parent
    parser = argparse.ArgumentParser()
    parser.add_argument("--checkpoint", type=Path, default=root / ".local/best.pth")
    parser.add_argument("--config", type=Path, default=root / ".local/config.json")
    parser.add_argument("--spec", type=Path, default=root / "model-spec.json")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8090)
    args = parser.parse_args()
    token = os.environ.get("AI_SERVICE_TOKEN", "")
    if len(token) < 32 or not token.isascii() or any(c.isspace() for c in token):
        parser.error("AI_SERVICE_TOKEN must have at least 32 ASCII characters without whitespace")
    torch.set_num_threads(1)
    detector = PowerDetector(args.checkpoint, args.config, args.spec)
    print(f"Power Demand AI ready: {detector.version}; {args.host}:{args.port}", flush=True)
    with ThreadingHTTPServer((args.host, args.port), handler_for(detector, token)) as server:
        server.serve_forever()


if __name__ == "__main__":
    main()
