"""Power Demand inference adapted from tutu1002/Layerwise-Learning.

Preserves b_tcn's actual ReLU, dilation=2, fixed readouts and full-window mask.
See README for upstream revision and the difference from the training CLI labels.
"""
import hashlib
import json
from pathlib import Path

import numpy as np
import torch
from torch import nn
from torch.nn import functional as F


class CausalConv1d(nn.Module):
    def __init__(self, inputs, outputs):
        super().__init__()
        self.conv = nn.Conv1d(inputs, outputs, kernel_size=3, dilation=2)

    def forward(self, x):
        return self.conv(F.pad(x, (4, 0)))


class TemporalBlock(nn.Module):
    def __init__(self, inputs, outputs):
        super().__init__()
        self.conv1 = CausalConv1d(inputs, outputs)
        self.norm1 = nn.BatchNorm1d(outputs)
        self.conv2 = CausalConv1d(outputs, outputs)
        self.norm2 = nn.BatchNorm1d(outputs)
        self.residual_projection = (
            nn.Conv1d(inputs, outputs, 1) if inputs != outputs else nn.Identity()
        )

    def forward(self, x):
        x = x.transpose(1, 2).contiguous()
        residual = self.residual_projection(x)
        # Dropout is inactive in eval mode, as in the upstream evaluator.
        y = F.relu(self.norm1(self.conv1(x)))
        y = F.relu(self.norm2(self.conv2(y)))
        return F.relu(y + residual).transpose(1, 2).contiguous()


class FixedReadout(nn.Module):
    def __init__(self):
        super().__init__()
        self.register_buffer("readout_matrix", torch.ones(32, 1))

    def forward(self, x):
        return x @ self.readout_matrix


class PowerTCN(nn.Module):
    def __init__(self):
        super().__init__()
        self.net = nn.ModuleList([
            nn.ModuleList([TemporalBlock(1 if i == 0 else 32, 32), FixedReadout()])
            for i in range(4)
        ])

    def forward(self, x):
        reconstruction = None
        for block, readout in self.net:
            x = block(x)
            reconstruction = readout(x)
        return reconstruction


class PowerDetector:
    def __init__(self, checkpoint: Path, config: Path, spec: Path):
        self.spec = json.loads(spec.read_text(encoding="utf-8"))
        cfg = json.loads(config.read_text(encoding="utf-8"))
        expected = {"dataset": "pd", "dimension": 1, "encoder": "b_tcn",
                    "w": 16, "predicted_length": 16, "tcn_channels": [32] * 4,
                    "masked_value": 0.0}
        if any(cfg.get(key) != value for key, value in expected.items()):
            raise ValueError("Unsupported Power Demand model configuration")
        digest = hashlib.sha256(checkpoint.read_bytes()).hexdigest()
        if digest != self.spec["checkpoint_sha256"]:
            raise ValueError("Checkpoint does not match the calibrated model specification")
        if not (self.spec["train_max"] > self.spec["train_min"]
                and np.isfinite(self.spec["threshold"]) and self.spec["threshold"] >= 0):
            raise ValueError("Invalid normalization or threshold")
        self.version = self.spec["model_version"]
        self.net = PowerTCN()
        saved = torch.load(checkpoint, map_location="cpu", weights_only=True)
        self.net.load_state_dict(saved["model"], strict=True)
        self.net.eval()
        for value in self.net.state_dict().values():
            if not torch.isfinite(value).all():
                raise ValueError("Non-finite checkpoint weights")

    def scores(self, window):
        if (not isinstance(window, list) or len(window) != 16
                or any(type(x) not in (int, float) or not np.isfinite(x) for x in window)):
            raise ValueError("Provide exactly 16 finite numeric readings")
        with np.errstate(over="ignore", invalid="ignore"):
            values = np.asarray(window, dtype=np.float32)
            normalized = ((values - self.spec["train_min"])
                          / (self.spec["train_max"] - self.spec["train_min"]))
        if not np.isfinite(normalized).all():
            raise ValueError("Readings exceed the supported numeric range")
        target = torch.from_numpy(normalized).reshape(1, 16, 1)
        with torch.inference_mode():
            # Upstream normal testing masks all 16 values when w == predicted_length.
            reconstruction = self.net(torch.zeros_like(target))
            scores = torch.linalg.vector_norm(reconstruction - target, ord=2, dim=2)[0]
        if not torch.isfinite(scores).all():
            raise RuntimeError("Non-finite model output")
        return scores.tolist()

    def classify(self, window, index):
        if type(index) is not int or not 0 <= index < 16:
            raise ValueError("index must be an integer from 0 to 15")
        score = self.scores(window)[index]
        return {"classification": "ANOMALY" if score >= self.spec["threshold"] else "NORMAL",
                "modelVersion": self.version}
