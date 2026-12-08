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

`backend/` contains auth, enterprise/personnel provisioning, plan/VNPay sandbox, onboarding/configuration, protected transaction ingestion/imports, rule/fallback detection, alerts, investigation, overview/export, notifications and audit APIs. Setup email supports optional SMTP; the opt-in Power Demand AI adapter supports the electricity CSV demo; frontend integration and production deployment are separate work. Rule samples support JSON and CSV; any enabled rule match yields Abnormal without scores. `frontend/` contains independent dashboard and landing-page applications; rule configuration screens still require API integration. [`infra/woocommerce/`](infra/woocommerce/README.md) provides an isolated local WooCommerce cat-food store; its local helpers configure the current enterprise webhook receiver and replay paid synthetic orders. Enterprise-scoped backend connections ingest signed paid WooCommerce orders through the accepted enterprise mapping. `ai-service/` contains the [Power Demand service and API handoff](ai-service/README.md); `database/` remains a placeholder. Implemented database migrations live under `backend/src/main/resources/db/migration/`.

Use [the business specification](docs/02_Reports/SOFTWARE_V1_BUSINESS_SPEC.md) for agreed target behavior, [the backend README](backend/README.md) for implemented API contracts and gaps, and [the frontend README](frontend/README.md) for application commands. Business-facing terminology is Enterprise / Doanh nghiệp; `workspace` remains the technical name for each enterprise's isolated scope.

## Backend

See [`backend/README.md`](backend/README.md) for backend architecture, setup, local development, build, and test instructions.
