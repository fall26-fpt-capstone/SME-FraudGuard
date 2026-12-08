"""Check the worker loop with fake WP-CLI; no Docker, orders or network needed."""
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest


class WebhookWorkerTest(unittest.TestCase):
    def test_startup_and_queue_failures(self):
        git_bash = Path(os.environ.get("ProgramFiles", "C:/Program Files")) / "Git/bin/bash.exe"
        bash = str(git_bash) if git_bash.exists() else shutil.which("bash")
        self.assertIsNotNone(bash, "Bash is required (Git Bash on Windows).")
        worker = Path(__file__).resolve().parents[1] / "woocommerce/webhook-worker.sh"
        for scenario in ("not-installed", "no-scheduler", "ready", "queue-failure"):
            with self.subTest(scenario=scenario), tempfile.TemporaryDirectory() as folder:
                directory = Path(folder)
                (directory / "wp").write_text(
                    '#!/bin/sh\n'
                    'echo "$*" >> "$CALLS"\n'
                    'case "$*" in\n'
                    '  "core is-installed") [ "$SCENARIO" != not-installed ] ;;\n'
                    '  "cli has-command action-scheduler run") [ "$SCENARIO" != no-scheduler ] ;;\n'
                    '  "action-scheduler run "*) [ "$SCENARIO" != queue-failure ] ;;\n'
                    '  *) exit 98 ;;\n'
                    'esac\n', encoding="utf-8"
                )
                # Stop after one loop; reaching sleep proves a queue failure did not exit the worker.
                (directory / "sleep").write_text(
                    '#!/bin/sh\n[ "$1" = 5 ] || exit 98\nexit 99\n', encoding="utf-8"
                )
                for name in ("wp", "sleep"):
                    (directory / name).chmod(0o755)
                calls = directory / "calls"
                result = subprocess.run(
                    [bash, "-c", 'export PATH="$PWD:$PATH"; sh "$WORKER"'],
                    cwd=directory,
                    env={**os.environ, "SCENARIO": scenario, "CALLS": calls.as_posix(),
                         "WORKER": worker.as_posix()},
                    capture_output=True, text=True, timeout=15,
                )
                self.assertEqual(result.returncode, 99, result.stderr)
                expected = ["core is-installed"]
                if scenario != "not-installed":
                    expected.append("cli has-command action-scheduler run")
                if scenario in ("ready", "queue-failure"):
                    expected.append("action-scheduler run --hooks=woocommerce_deliver_webhook_async "
                                    "--batch-size=25 --batches=1 --quiet")
                self.assertEqual(calls.read_text().splitlines(), expected)
                self.assertEqual("queue runner failed" in result.stderr, scenario == "queue-failure")


if __name__ == "__main__":
    unittest.main()
