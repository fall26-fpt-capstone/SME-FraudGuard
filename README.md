# SME-FraudGuard

SME-FraudGuard is a multi-tenant SaaS platform for transaction anomaly detection in SMEs.

Shared coding-agent guidelines are in [`AGENTS.md`](AGENTS.md). Read them together with the instructions for the area you are changing.

## Project structure

```text
SME-FraudGuard/
├── backend/       # Spring Boot backend
├── frontend/      # Frontend application
├── ai-service/    # AI/ML service
├── infra/         # Deployment and infrastructure configuration
├── database/      # Shared database scripts and supporting assets
└── docs/          # Project documentation
    ├── 01_Registration/
    ├── 02_Reports/
    ├── 03_SelfReview/
    └── diagrams/
```

`backend/` contains auth, enterprise/personnel provisioning, plan/VNPay sandbox, onboarding/configuration, protected transaction ingestion/imports, rule/fallback detection, alerts, investigation, overview/export, notifications and audit APIs. Setup email supports optional SMTP; the opt-in Power Demand AI adapter supports the electricity CSV demo; frontend integration and production deployment are separate work. Rule samples support JSON and CSV; any enabled rule match yields Abnormal without scores. `frontend/` contains independent dashboard and landing-page applications; their READMEs describe application-specific setup and integration status. [`infra/woocommerce/`](infra/woocommerce/README.md) provides an isolated local WooCommerce cat-food store; its local helpers configure the current enterprise webhook receiver and replay paid synthetic orders. Enterprise-scoped backend connections ingest signed paid WooCommerce orders through the accepted enterprise mapping. `ai-service/` contains the [Power Demand service and API handoff](ai-service/README.md); `database/` remains a placeholder. Implemented database migrations live under `backend/src/main/resources/db/migration/`.

Use the [six selected reports](docs/README.md), especially the [main SRS](docs/02_Reports/Report3_SRS/README.md), for agreed scope and requirements. The [backend README](backend/README.md) describes implemented API contracts and gaps; the [frontend README](frontend/README.md) provides application commands. The [BIZ reference](docs/00_Reference/SOFTWARE_V1_BUSINESS_SPEC.md) preserves cited source decisions and does not override the main reports. Business-facing terminology is Enterprise / Doanh nghiệp; `workspace` remains the technical name for each enterprise's isolated scope.

## Local all-service Compose

The root `compose.yaml` runs the dashboard (3000), landing page (3001), backend (8080), Power Demand AI (8090), Miu Mart (8088), PostgreSQL (host 55411), and the shop's private MySQL in one project. It is a local demo stack, not production deployment. Existing Miu Mart volumes are reused as external volumes; never run the old shop Compose at the same time. AI supports electricity windows, not WooCommerce order classification.

Use Docker Desktop with Linux containers. Keep the shop's existing ignored `infra/woocommerce/.env`. Supply a private runtime env (default `%LOCALAPPDATA%/FraudGuard/compose-local/compose.env`) with `FG_POSTGRES_PASSWORD`, `FG_BACKEND_ENV_FILE` (absolute path to a Docker env file containing the existing backend settings and unchanged JWT/encryption/identity keys), `FG_AI_MODEL_DIR` (absolute folder containing the supplied `best.pth` and `config.json`), `FG_AI_SERVICE_TOKEN` (32+ non-whitespace ASCII characters), and `FG_AI_CONFIGURED=true`. Use forward slashes in absolute Docker bind paths. These private files must remain outside Git. Do not print `docker compose config` without `--quiet`, since its output includes credentials.

```powershell
.\infra\local\compose.ps1 -Action build
.\infra\local\compose.ps1 -Action up
.\infra\local\compose.ps1 -Action status
.\infra\local\compose.ps1 -Action stop
```

Images contain production builds; use `-Action up -Rebuild` after source changes. Stop retains all data. The AI profile is enabled by the helper; `-WithoutAi` skips it but also requires `FG_AI_CONFIGURED=false` in the private runtime env. Model files are read-only bind mounts and must match `ai-service/model-spec.json`; they are never copied into images. The existing setup-link, recovery and VNPay browser URLs must point to host-accessible local addresses, while the FE bridge uses the internal backend service name.

Before switching from native services, stop application writes, create a PostgreSQL custom-format dump with the matching major-version client, and retain the original database. Restore into a fresh Compose PostgreSQL volume using `pg_restore --no-owner --no-acl`; do not import into a nonempty database or delete the original database. The local stack uses PostgreSQL 18 to match the current QA source. Credentials alone do not migrate accounts or history. Do not run `down -v`, delete external shop volumes, or automatically reseed existing orders/stock. Backend Flyway runs only the migrations in the checked-out code.

The root stack does not configure business workspaces, subscriptions or WooCommerce webhooks automatically. Provision connections using the enterprise-scoped API. The local shop allowlist accepts only `http://host.docker.internal:8080/api/v1/ingestion/woocommerce/{connectionId}`; the updated shop helpers support this receiver. Never start the standalone shop stack while the root stack is running. Service availability alone does not prove end-to-end delivery.

Validation: `docker compose ... config --quiet` checks configuration without revealing secrets; the helper's `up` waits for health checks. Validate real model behavior with `docker compose ... exec ai python -m unittest test_power -v`. The supplied checkpoint passes hash validation and HTTP inference checks, but the current upstream-output regression test fails with the checked-in adapter (also with MKLDNN disabled); do not claim model equivalence or change the expected values to hide that failure. Backend packaging uses `-DskipTests`; image builds do not replace `backend` integration tests, dashboard regression tests or authenticated browser QA. Retain backups and compare table counts before bringing up the migrated backend.

The `webhook-worker` service starts with the stack and processes pending WooCommerce webhook deliveries in batches, pausing five seconds between batches. After updating the checkout, rerun the launcher with `-Action up` once to create the service. Use `-Action logs -Service webhook-worker` to inspect runner errors. Webhooks still require an active connection with the correct event topic, URL and secret.

## Backend

See [`backend/README.md`](backend/README.md) for backend architecture, setup, local development, build, and test instructions.
