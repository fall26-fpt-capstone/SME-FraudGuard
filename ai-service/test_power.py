import csv
from datetime import datetime, timezone
from http.server import ThreadingHTTPServer
import io
import json
from pathlib import Path
import threading
import unittest
from urllib.error import HTTPError
from urllib.request import Request, urlopen

import numpy as np
import torch
from model import PowerDetector
from prepare_csv import make_rows
from server import handler_for

ROOT = Path(__file__).resolve().parent


class CsvTests(unittest.TestCase):
    def test_windows_preserve_every_point_and_roundtrip_csv(self):
        values = list(range(30))
        rows = list(make_rows(values, "sample", datetime(2026, 1, 1, tzinfo=timezone.utc), 60))
        stream = io.StringIO()
        writer = csv.DictWriter(stream, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)
        parsed = list(csv.DictReader(io.StringIO(stream.getvalue())))
        self.assertEqual(len(parsed), 30)
        for i, row in enumerate(parsed):
            window = json.loads(row["power_window"])
            self.assertEqual(len(window), 16)
            self.assertEqual(window[int(row["power_index"])], values[i])
        self.assertEqual(json.loads(parsed[15]["power_window"]), values[:16])
        self.assertEqual(json.loads(parsed[16]["power_window"]), values[1:17])


class ModelTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        torch.set_num_threads(1)
        cls.detector = PowerDetector(ROOT / ".local/best.pth", ROOT / ".local/config.json", ROOT / "model-spec.json")

    def test_matches_original_upstream_model_outputs(self):
        # Captured independently with upstream Local_TCNNet at revision d80a2ff and this checkpoint.
        reference = [0.43639445304870605, 0.43639445304870605,
                     0.4820924997329712, 0.4820924997329712,
                     0.47544288635253906, 0.47544288635253906,
                     0.4904754161834717, 0.4904754161834717,
                     0.48089599609375, 0.48089599609375,
                     0.48503634333610535, 0.48503634333610535,
                     0.48412036895751953, 0.48412036895751953,
                     0.48412036895751953, 0.48412036895751953]
        np.testing.assert_allclose(self.detector.scores([699.0] * 16), reference, rtol=1e-6, atol=1e-6)
        np.testing.assert_allclose(self.detector.scores([2020.0] * 16),
                                   1 - np.asarray(reference), rtol=1e-6, atol=1e-6)

    def test_fixed_threshold_and_no_ground_truth_adjustment(self):
        values = [1000.0] * 16
        for i, score in enumerate(self.detector.scores(values)):
            result = self.detector.classify(values, i)
            self.assertEqual(result["classification"], "ANOMALY" if score >= 0.421 else "NORMAL")
            self.assertEqual(set(result), {"classification", "modelVersion"})
        self.assertEqual(self.detector.classify([100000.0] * 16, 15)["classification"], "ANOMALY")

    def test_rejects_invalid_shapes_non_finite_values_and_indices(self):
        for window in ([1] * 15, [1] * 17, [True] * 16, [float("nan")] * 16, ["1000"] * 16):
            with self.assertRaises(ValueError):
                self.detector.classify(window, 15)
        for index in (-1, 16, 0.5, True):
            with self.assertRaises(ValueError):
                self.detector.classify([1000] * 16, index)

    def test_http_auth_validation_and_real_checkpoint(self):
        token = "synthetic-private-service-test-token"
        with ThreadingHTTPServer(("127.0.0.1", 0), handler_for(self.detector, token)) as server:
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()
            origin = f"http://127.0.0.1:{server.server_port}"
            try:
                with self.assertRaises(HTTPError) as denied:
                    urlopen(origin + "/health")
                self.assertEqual(denied.exception.code, 401)
                request = Request(origin + "/health", headers={"Authorization": "Bearer " + token})
                with urlopen(request) as response:
                    self.assertEqual(json.load(response)["status"], "READY")
                request = Request(origin + "/classify", data=json.dumps({"window": [1000] * 16, "index": 15}).encode(),
                                  headers={"Authorization": "Bearer " + token, "Content-Type": "application/json"})
                with urlopen(request) as response:
                    self.assertEqual(json.load(response), self.detector.classify([1000] * 16, 15))
                request = Request(origin + "/classify", data=b'{"window":[1],"index":15}',
                                  headers={"Authorization": "Bearer " + token, "Content-Type": "application/json"})
                with self.assertRaises(HTTPError) as invalid:
                    urlopen(request)
                self.assertEqual(invalid.exception.code, 400)
            finally:
                server.shutdown()
                thread.join()


if __name__ == "__main__":
    unittest.main()
