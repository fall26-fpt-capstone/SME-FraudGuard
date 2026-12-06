"""Run the backend suite against a temporary authenticated real-model HTTP service."""
from http.server import ThreadingHTTPServer
import os
from pathlib import Path
import secrets
import subprocess
import threading

import torch
from model import PowerDetector
from server import handler_for


def main():
    root = Path(__file__).resolve().parent
    torch.set_num_threads(1)
    detector = PowerDetector(root / ".local/best.pth", root / ".local/config.json", root / "model-spec.json")
    token = secrets.token_hex(32)
    with ThreadingHTTPServer(("127.0.0.1", 0), handler_for(detector, token)) as server:
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        environment = os.environ.copy()
        environment.update(FG_POWER_AI_SMOKE="true", FG_POWER_AI_URL=f"http://127.0.0.1:{server.server_port}",
                           FG_POWER_AI_TOKEN=token)
        command = ["cmd", "/c", "mvnw.cmd", "clean", "verify"] if os.name == "nt" else ["./mvnw", "clean", "verify"]
        try:
            print("Verifying backend with an ephemeral real Power Demand service; PostgreSQL uses Testcontainers.", flush=True)
            result = subprocess.run(command, cwd=root.parent / "backend", env=environment, check=False)
        finally:
            server.shutdown()
            thread.join()
    raise SystemExit(result.returncode)


if __name__ == "__main__":
    main()
