# Power Demand AI integration

This service runs the supplied Power Demand checkpoint for the electricity CSV demo. It detects unusual readings, not proven fraud. The backend retains plan selection, tenant isolation, rules, alerts and recovery. Frontend implementation is separate work.

## Model and calibration

- Source: [tutu1002/Layerwise-Learning](https://github.com/tutu1002/Layerwise-Learning), revision `d80a2ff5b2b1b07b39958d1a0e3179a804144d2b`. `model.py` adapts the inference portions of `tcnNet.py`, `tcnBlock2.py`, `constantDecoder.py`, `mask.py` and `model_testing.py`; it does not retrain the model.
- Supplied `best.pth` SHA-256: `eec9038ff3e945a9f839ba01267e59ec4c9c84ac348e2effd7c63ce6a45c6927`. The service refuses other weights until the specification is deliberately updated and recalibrated.
- Supplied configuration: `pd`, one input feature, `b_tcn`, channels `[32,32,32,32]`, window and predicted length both 16, mask value 0.
- The supplied training file has 18,145 rows. `ds_reader.py` takes column 0 as float32, with minimum **699** and maximum **2020**. All inference uses `(x - 699) / 1321`; never normalize separately per upload or clip out-of-range readings.
- The checkpoint owner supplied threshold **0.421** for this checkpoint. This is not a raw electricity limit. No new calibration or accuracy claim is made here.
- Preserve the actual upstream code: the `b_tcn` implementation uses ReLU, kernel 3 and dilation 2 in every block even though the training configuration says `activation=gelu`. Do not substitute GELU or increasing dilation based on the CLI labels.
- Upstream normal testing masks the **entire** window to zero because `w == predicted_length == 16`. Use final-layer reconstruction, L2 error across features, and `score >= 0.421`. No ground-truth labels, threshold search or point adjustment are used in this service. Full masking also means this checkpoint's predictions do not use the observed temporal context inside the window; preserve that behavior for reproducibility rather than claiming context-dependent detection.
- Model version: `pd-btcn-eec9038ff3e9-v1`. The public backend returns classification/version only; internal reconstruction scores stay inside the service.

## Local setup (Windows PowerShell)

Run from `ai-service/`, using Python 3.10+ with a supported PyTorch wheel. CPU inference is supported; no CUDA is required.

```powershell
python -m venv .venv
.venv/Scripts/python -m pip install -r requirements.txt --index-url https://download.pytorch.org/whl/cpu
New-Item -ItemType Directory -Force .local
Copy-Item E:/Donwload/best.pth .local/best.pth
Copy-Item E:/Donwload/config.json .local/config.json
# Generate once, keep private, and configure the same token in the backend terminal.
$env:AI_SERVICE_TOKEN = [Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
.venv/Scripts/python server.py
```

The model files, generated CSVs and virtual environment are ignored by Git. Do not commit tokens or source data. Model startup uses `torch.load(..., weights_only=True, map_location='cpu')`, verifies the hash and loads weights strictly before serving health checks. The server binds to `127.0.0.1:8090` by default. For deployment use a private network, TLS termination and process supervision; this small stdlib HTTP server is intended for the local capstone demo.

In the backend terminal set these values before starting Spring Boot:

```powershell
$env:AI_CONFIGURED = 'true'
$env:AI_SERVICE_URL = 'http://127.0.0.1:8090'
$env:AI_SERVICE_TOKEN = '<same private token as Python service>'
$env:AI_TIMEOUT_MS = '3000'
./mvnw.cmd spring-boot:run
```

Alternatively put those values in the existing ignored `backend/.env` for the local profile. The default is `AI_CONFIGURED=false`: other enterprises continue to use explicit rule fallback until the provider is configured. A global admin switch cannot configure a missing URL/token. Backend startup rejects invalid configured origins/tokens and timeouts outside 100-30000 ms. Use a trusted fixed AI origin; clients cannot supply one.

## CSV preparation and enterprise setup

The existing FG importer processes independent rows and stores their normalized values encrypted. This integration therefore includes a bounded window in each row instead of keeping mutable sequence state in Python or joining readings across enterprises. Recovery uses the same stored input, including after restart. No ingestion contract or historical migration is rewritten.

Create a dedicated electricity enterprise, assign Staff and Operator, test/release the configuration in [`power-configuration.json`](power-configuration.json), allocate Subscription, complete readiness/handover and accept activation through the existing APIs. Do not merely insert a plan string or bypass onboarding. The configuration JSON is the `definition` property of the existing draft API request. Rule limits 900 and 1700 are illustrative demo policy, independent of the AI threshold. Change them through the normal configuration/release process if the team chooses another policy.

CSV columns:

| Column | Meaning |
| --- | --- |
| `reading_id` | Stable external ID; use different prefixes for separate demo submissions |
| `occurred_at` | ISO-8601 UTC timestamp, supplied explicitly as demo metadata |
| `power_demand` | The current raw reading, mapped as NUMBER |
| `power_window` | CSV-quoted JSON text with exactly 16 finite raw readings, mapped as STRING and marked sensitive |
| `power_index` | Integer 0-15 selecting the current reading inside that window, mapped as NUMBER |

`power_window[power_index]` must equal `power_demand`. Missing/malformed/inconsistent AI inputs return unavailable and use rules under Subscription; they never fabricate an AI result. Required fields that fail the existing normalization contract are rejected by ingestion as before. Other transaction domains are not automatically supported by this electricity checkpoint.

Generate files from the supplied raw, one-number-per-line `power_data.txt`:

```powershell
.venv/Scripts/python prepare_csv.py E:/Donwload/power_data.txt .local/power-ai.csv --prefix power-ai --start 2026-12-06T00:00:00Z --interval-seconds 60 --offset 28378 --count 200
.venv/Scripts/python prepare_csv.py E:/Donwload/power_data.txt .local/power-fallback.csv --prefix power-fallback --start 2026-12-06T00:00:00Z --interval-seconds 60 --offset 28378 --count 200
```

These dates and 60-second spacing are **synthetic metadata**, not timestamps or sampling frequency recovered from the source. The physical unit was not supplied; do not label readings as kW/kWh. The selected offset is a demonstration segment, not an independent accuracy test. Each output has 16-200 rows, matching the existing import limit, and output files are never overwritten silently.

The first 16 rows share the first complete window with indices 0-15; each later row uses its trailing window and index 15. This matches upstream evaluation stitching and avoids fabricated padding or dropping the first 15 readings. The initial window uses later readings, so this is an offline CSV demo, not a claim of immediate online detection.

Operator sends the UTF-8 CSV text to `POST /api/v1/imports/csv`:

```json
{"csv":"<file text including header>","idColumn":"reading_id","timeColumn":"occurred_at"}
```

Use `GET /api/v1/imports/{id}` and the existing transaction/alert APIs to inspect outcomes. Re-uploading identical IDs/content is deduplicated and does not run the model again. Do not use the same IDs to demonstrate a new fallback attempt.

## Platform Admin / frontend handoff

New backend routes require a valid ready Platform Admin Bearer session. Staff, SME Admin, Operator and Investigator receive 403; unauthenticated requests receive 401. Both routes return `Cache-Control: no-store`. No enterprise readings or provider credentials are returned.

| Method | Route | Request / response |
| --- | --- | --- |
| GET | `/api/v1/platform/ai-connection` | Current switch and fresh provider health |
| PUT | `/api/v1/platform/ai-connection` | `{ "enabled": false, "version": 0 }`; use the version from the latest GET/PUT |

Example response (timestamps/actor are null before the first change):

```json
{"enabled":true,"configured":true,"available":true,"state":"READY","modelVersion":"pd-btcn-eec9038ff3e9-v1","version":0,"updatedAt":null,"updatedBy":null}
```

- `enabled`: persisted global routing switch, across all enterprises and backend restarts. Default true in migration V25; provider configuration remains opt-in.
- `configured`: backend has opted into the provider; not a network health claim.
- `available`: current authenticated provider health probe, independent of the routing switch. It can be true while disabled. Use `state` for the effective status.
- `state`: `DISABLED` takes precedence, then `NOT_CONFIGURED`, `READY`, or `UNAVAILABLE`.
- `modelVersion`: available provider version or null. `version` is the optimistic-lock setting revision, not the model version.
- PUT accepts only a boolean `enabled` and nonnegative integer `version`; missing/invalid values return 400. A stale or concurrently changed version returns 409; reload and let the user retry. No-op saves preserve the version and do not add duplicate audit events.
- Changes are persisted with safe actor/time metadata and audit action `AI_CONNECTION_ENABLED` / `AI_CONNECTION_DISABLED`. The switch prevents subsequent classifications; it does not stop Python, change entitlements, rewrite history, cancel in-flight work or schedule automatic recovery.
- UI should show loading/errors and use only the server-confirmed switch value after saving. On enable, `UNAVAILABLE` remains a valid saved state: enabling a connection cannot repair a stopped provider. Provider errors do not make this admin status route fabricate a 503.

Demo sequence: AI enabled + CSV A -> `AI`; disable + CSV B -> `RULE_FALLBACK`; enable + Operator `POST /api/v1/transactions/{id}/recover-ai` -> `AI`, preserving prior fallback and reusing the single AI Alert. Recovery while disabled/unavailable returns 503 without another attempt. Free always uses `RULE`, never consumes AI. Classification errors, HTTP errors, bad provider responses and timeouts fall back to rules.

The internal service uses authenticated `GET /health` and `POST /classify` with `{ "window": [16 raw numbers], "index": 15 }`. It returns `{ "classification": "NORMAL" | "ANOMALY", "modelVersion": "..." }`. Never call it from the browser or accept browser-provided classification as authoritative.

## Validation

```powershell
# From ai-service/, with the supplied artifacts in .local/
.venv/Scripts/python -m unittest -v test_power
# From backend/, Docker is needed for the PostgreSQL integration suite
./mvnw.cmd clean verify
# Optional full suite plus the real-model CSV/admin/fallback/recovery HTTP journey, from ai-service/
.venv/Scripts/python verify_backend.py
```

Python checks load the real supplied checkpoint, verify preprocessing/scoring, windows and HTTP authentication/validation. Java tests check adapter errors/timeouts and PostgreSQL-backed admin authorization, optimistic locking, fallback and recovery. `verify_backend.py` starts an ephemeral authenticated real-checkpoint HTTP service, generates a temporary token in memory, sets `FG_POWER_AI_SMOKE=true` for the optional `BusinessJourneyIT` electricity test and runs Maven `clean verify`. It stops the service afterward. The electricity journey delegates the test's AI mock to the real HTTP adapter; the remaining backend journeys keep their synthetic adapters. Without that environment the real-model test is skipped. These checks do not establish model accuracy or a completed browser demo. The checkpoint has no supplied labeled holdout here; precision/recall have not been established for this integration.
