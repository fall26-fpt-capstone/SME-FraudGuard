# SME-FraudGuard backend

This is one Spring Boot modular monolith. Auth implements credential login, JWT sessions, invitation-link password setup for new enterprise accounts, restricted initial password change for bootstrap/legacy accounts, current password change, asynchronous forgot/reset-password recovery and logout. Subscription implements plan-offer CRUD with versioned history, initial allocation, calendar validity, own-enterprise purchases and verified VNPay sandbox payments. Workspace implements scoped metadata reads/updates, concurrent Staff assignments, text-only onboarding specifications with history, and public consultation intake with Platform Admin follow-up. Member exposes scoped list/detail reads through auth's public directory queries. The operational APIs below add provisioning, personnel, protected ingestion/imports, rule/AI-fallback processing, alerts, investigation, overview/export, notifications and audit metadata. An opt-in Power Demand AI HTTP adapter supports the electricity CSV demo; optional SMTP setup-email delivery is implemented but disabled by default; API coverage does not establish production readiness or completion of all functional requirements. Legacy demo endpoints, fake authentication, numeric AI scores and case logic have been removed.

Configuration implements staff-assisted preparation and reviewed post-activation updates: declared fields, JSON/CSV mappings, flat Rules, synchronous sample preview/testing, immutable releases and technical readiness evidence. Handover acceptance gates production ingestion. Rule processing, alerts and investigation are implemented below; the Power Demand AI adapter is opt-in and Subscription processing records rule fallback when disabled, unconfigured or unavailable. Enterprise-scoped WooCommerce connections verify signed order events and feed the shared ingestion pipeline, as documented below. See the API contract below before integrating frontend configuration screens.

Java 21, Spring Boot 3.3.5, Maven Wrapper, Spring Data JPA, PostgreSQL, Flyway, JUnit 5, ArchUnit and Testcontainers are retained. Spring Security's OAuth2 Resource Server starter supplies JWT verification and Nimbus signing support; it does not add an OAuth login flow. springdoc-openapi 2.6.0 provides Swagger UI and OpenAPI documentation.

## Specification and responsibility

Use the main [Report 3 requirements](../docs/02_Reports/Report3_SRS/README.md) and [Report 4 design](../docs/02_Reports/Report4_SDD/README.md). The contracts and migrations below describe implementation; report traceability does not establish executed acceptance tests or a live-schema reconciliation.

One backend maintainer owns the application. The team reviews shared contracts/schema changes before implementation. The former Dev A/Dev B ownership split is retired.

## Agreed behavior and implementation gaps

Business-facing views use Enterprise / Doanh nghiệp. Technical `workspace` module/table/route names remain; one enterprise has one isolated workspace. This does not introduce a second customer-managed project.

The table separates implemented behavior from remaining target work:

| Area | Current implementation | Agreed target / remaining work |
| --- | --- | --- |
| Workspace identity | Login accepts string `workspaceKey`; login/session return UUID `workspaceId` and string `workspaceKey`. Workspace route `{id}` uses that UUID. V5 maps persisted auth scope from legacy keys. | Consumers must use the new input and response meanings; reconcile any unmapped legacy account keys before deploying V5. |
| Enterprise creation | Atomic enterprise/initial SME Admin provisioning plus metadata and subdomain checks. | DNS/HTTPS and domain-to-key routing remain deployment work; availability checks never reserve names. |
| Initial SME Admin | Explicit delivery address, pending delivery, single-use 24-hour setup tokens, resend invalidation and transactional replacement. | Enable and configure the SMTP adapter. Pending creation never claims an email was sent; disabled or failed delivery returns 503. Password recovery is implemented below for password-ready accounts with a configured contact email; it never unlocks a locked account. |
| Onboarding documents | Text specifications plus encrypted supporting-document upload/list/download for onboarding roles. Optional Cloudinary storage also supports immutable investigation report attachments; a synthetic live-provider upload/download has been verified. | Orphan reconciliation and production storage operations remain separate. No automatic document analysis. |
| Enterprise personnel | Assigned Staff provisions personnel on confirmed requests. Own SME Admin changes roles, locks immediately and administers field grants; Platform Admin replaces the SME Admin. | Reassign open-case responsibilities before role changes. Locking never waits for reassignment. Own SME Admin may explicitly unlock or soft-delete Operator/Investigator accounts under the lifecycle policy below; administrator replacement remains separate. |
| Handover | Current Staff readiness, Platform Admin review/return, SME change requests/acceptance, enterprise activation and initial plan allocation. | Ingestion, detection and new-case creation consume activation/entitlement gates; password setup never activates an enterprise. |
| Rule configuration | Declared fields, JSON/CSV mapping, flat Rules, sample preview/testing, release snapshots and technical readiness evidence. | Frontend integration remains separate. Library CRUD does not mutate saved drafts or the accepted operational release; post-activation updates require Staff preparation/tests/readiness, Platform Admin approval and own-enterprise SME Admin acceptance (see below). |
| Implementation order | Auth, plan catalogue, enterprise metadata, assignments, text specifications, member reads and pre-handover rule configuration/testing are implemented. | Implement independently usable agreed parts first. VNPay sandbox checkout, signed IPN and server-side QueryDR are implemented; production merchant deployment and AI support beyond the Power Demand demo remain separate work. Missing steps must not report fabricated success. |

**Identity integration contract:** SME Admin obtains the workspace UUID from login `account.workspaceId` or GET `/api/v1/auth/session` `workspaceId`, then uses it in specification routes. The separate `workspaceKey` is the readable login code. Workspace list/detail remains restricted to platform roles; no extra discovery endpoint is needed. Never send the key in `{id}` or use browser-supplied identity as authorization.

This is a breaking login contract change: replace input `workspaceId` with `workspaceKey`; legacy `workspaceId` and other unknown login properties return 400 instead of being ignored. Response `workspaceId` now means UUID. The dashboard has no backend auth client yet; other clients must update together with the backend. V5 retains legacy keys under `workspace_key`, maps UUIDs from existing verified workspace rows and enforces matching UUID/key pairs. It aborts if any enterprise account lacks a matching workspace; it never fabricates rows or guesses UUIDs. Existing enterprise sessions are retained but revoked and require login again; platform sessions retain their current state. Historical unmapped enterprise sessions remain revoked. Applied V1-V4 migrations are unchanged.

| Module | SRS | Responsibility |
| --- | --- | --- |
| `auth` | 3.2 | Credentials, login, initial/current password changes and server sessions. |
| `workspace` | 3.3, 3.5 | Enterprise/workspace metadata, concurrent Staff assignments, onboarding, readiness, handover and activation. |
| `member` | 3.6 | Enterprise members, roles and sensitive-field grants; uses auth services for credential provisioning. |
| `subscription` | 3.4 | Offers, initial allocation, purchases, verified payment effects and current/historical validity. |
| `configuration` | 3.7 | Fields, mappings, flat rules, draft revisions, temporary sample testing and explicit application. |
| `ingestion` | 3.8, 3.11.1-2, 3.11.6 | API keys, REST/Webhook/file acceptance, normalization, identity, transaction/import review and controlled field disclosure. |
| `detection` | 3.9-10, 3.11.3-5 | Rules/AI processing, fallback/recovery, alerts, flags and attempt history. |
| `investigation` | 3.12 | Cases, assignment, findings, report versions, final conclusions and assigned-case access decisions. |
| `reporting` | 3.13 | Authorized dashboard summaries, report views, generation and safe export. |
| `notification` | 3.14 | Scoped in-app notifications and independent email delivery orchestration. |
| `audit` | 3.15.2 | Safe attribution and authorized object history; required local audit writes share the business transaction. |
| `common` | Cross-cutting; 3.15.1 | Minimal config, security/error/persistence infrastructure and safe operational monitoring. |
| `integration` | External interfaces | AI, VNPay, email and protected file storage adapters. |

Configuration owns definitions; detection owns production execution and results. Sample testing must reuse production rule semantics without production records. Choose its evaluator contract during feature implementation and avoid circular service calls. Transaction views stay in ingestion, alert views in detection and case views in investigation; reporting consumes authorized summaries.

## Folder layout

Each business module has the following folders under `src/main/java/com/fraudguard`. `.gitkeep` preserves empty folders in Git; `package-info.java` documents responsibilities. Add real classes with a feature, then remove its unnecessary placeholder.

```text
investigation/
|-- package-info.java
|-- controller/
|-- service/                 # CaseService interface goes here
|   `-- impl/                # CaseServiceImpl goes here
|-- repository/
|-- entity/
|-- dto/
|   |-- request/
|   `-- response/
`-- mapper/
```

The two service names above are examples, not existing classes. Auth uses `AuthController -> AuthService -> AuthServiceImpl -> AccountRepository / AuthSessionRepository`. Its security configuration and local bootstrap are private to auth. Common infrastructure has `config`, `exception`, `security` and `persistence` packages; integration has `ai`, `payment`, `email` and `storage` packages. AI training remains outside the backend.

This replaces the former `api`/`internal` convention with the agreed layered packages. Public cross-module contracts live in service interfaces and DTOs.

## Layer rules

| Layer | Responsibility |
| --- | --- |
| `controller` | HTTP mapping, request validation and status codes. Calls service interfaces; never repositories, entities or service implementations. |
| `service` | Public interfaces using explicit DTOs/safe identifiers; never JPA entities or repositories. |
| `service/impl` | Business orchestration, current role/workspace/object checks and transaction boundaries. |
| `repository` | Workspace/object-scoped Spring Data JPA queries, private to the owning module. |
| `entity` | Persistence model and local invariants, private to the owning module; never serialized directly to HTTP. |
| `dto/request` | Validated request/command data. Caller-provided roles/workspace IDs are not authorization. |
| `dto/response` | Explicit permitted response/query data, protecting sensitive fields. |
| `mapper` | Entity/DTO conversion without database queries, authorization or business decisions. |

Follow `Controller -> Service interface -> ServiceImpl -> Repository -> database`. Use constructor injection and service transaction boundaries. Give service/integration boundaries interfaces; concrete mappers/helpers do not need interfaces by default. Do not create a generic CRUD base layer.

Other modules cannot import controllers, entities, repositories, mappers or service implementations. Common cannot depend on business modules or integration; adapters cannot depend on business modules. Avoid module cycles. Add public queries, DTOs or events only for concrete use cases. Keep business types out of common.

## Constraints for implementation

- Design real authentication before exposing business endpoints. The previous trusted-header filter and demo keys are removed. Mandatory password setup and server-side logout remain required.
- Check role, workspace, Staff assignment, case assignment and field permission separately. SME Admin manages grants without gaining plaintext access.
- Readiness, approval and enterprise activation are separate gates. Initial Subscription starts once at activation.
- Subscription uses calendar month/year terms in `Asia/Ho_Chi_Minh`, UTC instants and `[start, expiry)`. Current entitlement differs from historical recovery eligibility.
- Draft edits/tests do not activate configuration. Apply requires the exact tested revision and explicit Staff assessment. Accepted work retains its chosen context.
- All ingestion channels share normalization and atomic transaction identity. Acceptance differs from completed detection; delivery IDs differ from business transaction IDs.
- Free uses rules. Subscription uses AI first, then rules on AI failure. AI returns Normal/Anomaly plus model/service version, without numeric score/severity.
- Integration owns external transport; the calling module owns business decisions. VNPay sandbox has a bounded HTTP adapter; AI has a bounded HTTP adapter with an unavailable default; setup email supports optional SMTP with an unavailable default; encrypted payload/document storage is implemented with configured keys.
- Aggregate matched rules into one Rule Alert per attempt. Recovery preserves history and reuses the transaction's single AI Alert. Never open cases automatically.
- Case lifecycle is Open, Investigating, Pending Review, Closed. Assignment and the four conclusions are separate. Existing authorized case work survives expiry; reopening is not implied.
- Notification retries do not repeat business effects. Logs/audit/exports/notifications exclude secrets, unauthorized plaintext and temporary samples.

These are constraints; implemented features are the auth, plan-offer catalogue, workspace administration, member reads, consultation intake, pre-handover configuration/testing and enterprise webhook connections documented below. Other HTTP routes, external wire formats and target schema migrations will be designed with each feature.

## Database history

`src/main/resources/db/migration/V1__init.sql` is retained byte-for-byte. Its legacy tables, score fields and states are not the target model; no entities map to them. A fresh database still applies V1 at startup. `V2__auth_accounts_and_sessions.sql` adds auth accounts and revocable JWT sessions without changing legacy data. `V3__plan_offer_catalogue.sql` adds the offer catalogue and its attributed revision snapshots. `V4__workspace_metadata_and_assignments.sql` adds workspace metadata, Staff assignment links, text specifications and local history. V4 does not backfill or fabricate workspace rows for existing accounts. `V5__auth_workspace_uuid.sql` renames auth's old string scope to `workspace_key`, adds UUID `workspace_id`, maps exact key matches and enforces matching account/session UUID-key references to workspaces. It does not add foreign keys from workspace Staff/history records to auth actors. Add reviewed migrations for later schema changes; never rewrite applied migrations, drop tables or reset shared data.

Before deploying V5 to an existing environment, use read-only checks to identify unmapped account keys:

```sql
SELECT DISTINCT a.workspace_id AS legacy_workspace_key
FROM auth_accounts a
LEFT JOIN workspaces w ON w.workspace_key = a.workspace_id
WHERE a.workspace_id IS NOT NULL AND w.id IS NULL;
```

This query applies only before V5. Any returned key needs verified enterprise/workspace reconciliation with the team before retrying migration. Do not insert arbitrary workspaces, delete accounts or reset the database to make migration pass. Flyway's PostgreSQL transaction leaves the existing scope unchanged when V5 rejects an unmapped account.

## Build and run

From `backend/` on Windows:

```powershell
.\mvnw.cmd clean verify
docker compose up -d
# Generate a signing key for this terminal session; use a managed secret outside local development.
$env:AUTH_JWT_SECRET = [Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
# Optional, local profile only: create the first Platform Admin without a committed password.
$env:AUTH_BOOTSTRAP_LOGIN = Read-Host "Initial Platform Admin login"
$env:AUTH_BOOTSTRAP_PASSWORD = [System.Net.NetworkCredential]::new("", (Read-Host "Initial password (12+ characters)" -AsSecureString)).Password
.\mvnw.cmd spring-boot:run
```

On Unix use `./mvnw`. The local profile uses PostgreSQL at `localhost:5432/fraudguard`; `DB_URL`, `DB_USER` and `DB_PASSWORD` override local defaults. Compose credentials are local-development defaults. Check the target before running Compose/Flyway against an existing environment.

For local IntelliJ runs, `backend/.env` can hold `AUTH_JWT_SECRET`, `DB_URL`, `DB_USER` and `DB_PASSWORD`. The `local` profile imports this file when the working directory is either the repository root or `backend/`; other working directories require an explicit configuration location. Use unquoted `NAME=value` lines (Java properties syntax), without `export`. The file is ignored by Git and is not bundled in the application JAR. Environment variables still take precedence. If `.env` already contains a private signing key, skip the key-generation command above to keep existing tokens valid. PostgreSQL must still be running. Optional `AUTH_BOOTSTRAP_LOGIN` and `AUTH_BOOTSTRAP_PASSWORD` values may also be placed in this ignored local file; remove them after provisioning.

The signing key is mandatory: `AUTH_JWT_SECRET` must be Base64 encoding of at least 32 cryptographically random bytes. Keep it stable and private in deployed environments; replacing it invalidates previously issued JWTs. There is no fallback key. Automated tests use a synthetic key under `src/test/resources`, excluded from the application JAR. Bootstrap never changes an existing account or resets its password. Remove `AUTH_BOOTSTRAP_LOGIN` and `AUTH_BOOTSTRAP_PASSWORD` from the terminal environment after first use. Do not point local bootstrap at shared or production databases.

Old `/api/v1/ingest/*` and `/api/v1/dashboard/cases` routes remain removed; unauthenticated requests now receive 401 from the security boundary. The dashboard still requires frontend API integration; its demo storage does not prove these APIs are connected.

With the `local` profile (the default), open [Swagger UI](http://localhost:8080/swagger-ui/index.html). The OpenAPI JSON is available at `/v3/api-docs`. Both documentation endpoints are disabled outside the `local` profile by default. Select a non-local profile explicitly in deployed environments.

## Auth API and trying it in Swagger

| Method | Path | Input / behavior |
| --- | --- | --- |
| POST | `/api/v1/auth/login` | `loginName`, `password`, `portal` (`PLATFORM` or `ENTERPRISE`), and enterprise string `workspaceKey`; returns `accessToken`, `tokenType`, UTC `expiresAt`, and safe `account` data including UUID `workspaceId` and string `workspaceKey`. |
| GET | `/api/v1/auth/session` | Bearer JWT; returns current account ID, login name, display name, role, UUID `workspaceId`, string `workspaceKey` and `mustChangePassword`. Both workspace fields are null for platform accounts. Allowed during initial setup. |
| PUT | `/api/v1/auth/profile` | Ready Bearer session; accepts only `{ "displayName": "Nguyễn An" }` (nonblank, max 120 characters). Updates the authenticated account only and returns its session data with `Cache-Control: no-store`. |
| POST | `/api/v1/auth/initial-password` | Bootstrap/legacy setup-only Bearer JWT and `currentPassword`, `newPassword`, `confirmation`. Not the invitation-link endpoint for newly provisioned enterprise accounts. |
| POST | `/api/v1/auth/setup` | Public invitation-token flow: `{token,password,confirmation}`; 200 with `{workspaceKey,loginPath}` on success, no JWT/session returned. New enterprise recipients use this before login. |
| POST | `/api/v1/auth/password` | Fully set up Bearer JWT and the same password fields. Retains the current session. |
| POST | `/api/v1/auth/logout` | Revokes the supplied Bearer JWT's persisted session. Returns 204; repeating logout for that signed, unexpired token also returns 204. No token returns 204 without creating a session. Invalid/expired tokens return 401. |

Login `account`, session and password-change responses include `displayName`. V7 adds an optional stored name for every account role; until set, the response uses `loginName`. Profile updates trim outer whitespace and do not change login credentials, role, workspace or session validity. Initial password setup must be completed first. Invalid/unknown properties return 400, missing/invalid sessions return 401, and setup-only accounts return 403. The dashboard remains unchanged: its auth parser and shell must consume `displayName` before names appear there. Existing accounts can set their own names using the profile API in Swagger; no names are fabricated or seeded.

The following Swagger walkthrough applies to Platform Admin bootstrap or legacy accounts that already have an initial password. Newly provisioned enterprise recipients must use the invitation-link flow below, then log in with their chosen password; do not ask them for a temporary password.

1. Start PostgreSQL and the application with the environment variables above. Initial passwords must contain at least 12 characters and at most 72 UTF-8 bytes (BCrypt's input limit).
2. In Swagger, call login with the bootstrap login/password, `"portal": "PLATFORM"` and `"workspaceKey": null` (or omit the key). Enterprise accounts use `"portal": "ENTERPRISE"` and their stored string `workspaceKey`; login identifiers are distinct from contact emails. Do not send `workspaceId` in the login body.
3. Copy `accessToken`, press **Authorize**, and paste the token without the `Bearer` prefix. Swagger adds the header.
4. Call `initial-password` with the initial password and a different new password entered twice. Before this succeeds, operational endpoints and ordinary password change are forbidden.
5. Call `session`, optionally `password`, then `logout`. Calling `session` with the logged-out token returns 401. Login again using the latest password for another session.

For enterprise integration, a synthetic login body is:

```json
{
  "loginName": "admin@school-a.fg",
  "password": "<password supplied at runtime>",
  "portal": "ENTERPRISE",
  "workspaceKey": "school-a"
}
```

The login `account` object and the session response use this shape (IDs are illustrative, not seeded accounts):

```json
{
  "accountId": "6f7ce810-905a-4c55-8269-338b32ba2001",
  "loginName": "admin@school-a.fg",
  "role": "SME_ADMIN",
  "workspaceId": "550e8400-e29b-41d4-a716-446655440000",
  "workspaceKey": "school-a",
  "mustChangePassword": false
}
```

After required password setup, use `account.workspaceId` from login (or `workspaceId` from session) for GET/POST/PUT `/api/v1/workspaces/550e8400-e29b-41d4-a716-446655440000/specification`. An absent specification returns 404; POST creates it. Setup-only accounts remain forbidden from specification routes. Other-workspace UUIDs return 404, and a readable key in a UUID route returns 400. The backend still resolves current membership on every request; knowledge of a UUID is not permission.

JWTs use HS256, a fixed issuer/audience and an eight-hour default lifetime (`auth.jwt.ttl`, supported range one second to eight hours; set `AUTH_JWT_TTL=PT1H` in the ignored local `.env` or deployment environment to override). Claims contain only account/session identifiers and standard token metadata; passwords, roles and workspace data are not embedded. Every authenticated request validates the signature/expiry and checks the persisted session plus the current enabled account, role and original portal/workspace scope. There is no refresh-token flow: expiry is absolute from login, not extended by activity. A TTL change requires a backend restart and affects only new logins; existing JWTs and persisted sessions retain their original expiry. Clients must use the returned `expiresAt` rather than hard-code 15 minutes. Logout ends only the current session. Multiple logins have independent sessions. Current password changes retain existing sessions; authorization and setup restrictions are always rechecked from the database.

Tokens are accepted only through `Authorization: Bearer ...`; there is no authentication cookie or HTTP session. CSRF is disabled for this header-only API. HTTPS is required outside local development. The browser integration should keep access tokens in memory and must not log them. No refresh token is issued: expiry requires login again. The API currently has no cross-origin browser configuration; use Swagger on the backend origin until frontend integration defines allowed origins.

Missing/invalid credentials, disabled accounts and portal/workspace mismatches return a generic 401 without identifying the matching credential. Invalid request fields/password policy return 400, setup/flow restrictions return 403, and concurrent persistence conflicts return 409. The password policy currently requires a different, nonblank password of at least 12 characters and no more than 72 UTF-8 bytes. JSON validation errors do not echo passwords.

Workspace/personnel provisioning and operational audit APIs are implemented below. Real contact delivery, account recovery and login rate limiting remain unimplemented. There is no public signup. The opt-in bootstrap supplies a persisted Platform Admin; that administrator uses the protected enterprise-provisioning API. Each future business endpoint must additionally enforce its role, workspace, assignment and object rules; `ACCOUNT_READY` alone is not business authorization. Production deployment still needs login throttling and a retention policy for expired session records.

- `ArchitectureTest` checks module privacy, service interfaces, layers, infrastructure independence and cycles. Empty selections are allowed while layers contain no business classes.
- `ArchitectureRulesSelfTest` proves that illegal entity/repository access and entity-leaking service contracts are rejected; service-interface consumers are allowed.
- `AuthTest` exercises the real HTTP security chain, JWT signing/validation and service logic with mocked repositories: scope checks, setup restrictions, password validation, disabled accounts, current roles, expiry and revocation. It does not prove database transactions.
- `AuthWorkspaceMigrationIT` exercises V4-to-V5 conversion in isolated PostgreSQL schemas: UUID/key mapping, retained/revoked sessions, mismatched-pair rejection, and safe failure/retry for unmapped account keys. `WorkspaceIT` verifies that an SME Admin can use the session UUID for specifications without platform directory access. These tests require Docker; a skip is not migration validation.
- `SwaggerTest` verifies local Swagger assets, auth operations and the Bearer security scheme.
- `FraudGuardApplicationIT` starts PostgreSQL, applies migrations, validates entity mappings and tests persisted login/password/logout behavior plus protection of removed routes. Testcontainers skips it without Docker; a skipped integration test is not database validation.
- `PlanOfferIT` uses PostgreSQL and the real HTTP/JWT chain to test catalogue writes, pagination/filters, history, validation, role/setup restrictions, stale/concurrent edits and rollback if history cannot be saved. It also requires Docker.
- `WorkspaceIT` uses PostgreSQL and real JWT requests for workspace scoping, metadata versions, independent Staff assignment/removal, concurrent edits, eligible-Staff filtering, text specifications, member directory isolation, rejection of workflow-field injection and transactional history rollback. All account/workspace fixture records are synthetic and created only in isolated test containers.

## Plan-offer catalogue API

`PlanOfferController -> PlanOfferService -> PlanOfferServiceImpl -> PlanOfferRepository / PlanOfferHistoryRepository` follows the agreed layers. All catalogue operations require a current, enabled Platform Admin session with initial password setup completed. Staff and enterprise accounts cannot use this administrative catalogue, even if they know an offer UUID. The service rechecks authorization through the auth service interface; no client-supplied actor, role or workspace is trusted. Enterprise allocation, activation and payment APIs are documented separately below.

| Method | Path | Behavior |
| --- | --- | --- |
| POST | `/api/v1/plan-offers` | Create an offer; returns 201 and a Location header. |
| GET | `/api/v1/plan-offers` | List with optional `search` (literal case-insensitive name substring), `planType`, `available`, `page` and `size`. |
| GET | `/api/v1/plan-offers/{id}` | Read current metadata and version. |
| PUT | `/api/v1/plan-offers/{id}` | Replace metadata using `{ "version": currentVersion, "offer": { ... } }`. |
| POST | `/api/v1/plan-offers/{id}/retire` | Set availability to false using `{ "version": currentVersion }`; retains the offer and history. |
| GET | `/api/v1/plan-offers/{id}/history` | Read immutable saved snapshots with actor UUID and UTC timestamp, newest version first. |
| DELETE | `/api/v1/plan-offers/{id}?version={currentVersion}` | Delete an unused offer; returns 204. Missing/deleted offers return 404; stale version or usage returns 409. |

List and history responses contain `items`, zero-based `page`, `size`, `totalElements`, and `totalPages`. Page defaults to 0, size to 20; size must be 1-100 and the offset (`page * size`) must fit a signed 32-bit integer for JPA. Catalogue ordering is name then UUID. Search is limited to 100 characters; an unmatched search returns an empty page. Administrative listing includes available and retired offers unless filtered.

Create and the nested update `offer` share the following metadata fields. Availability is accepted only at creation:

| Field | Contract |
| --- | --- |
| `name` | Nonblank, at most 120 characters. Names are descriptions, not unique identifiers; UUID identifies an offer. |
| `description` | Nonblank, at most 2,000 characters; never changes backend entitlements. |
| `planType` | `FREE` or `SUBSCRIPTION` only. |
| `monthlyPrice`, `annualPrice` | Required nonnegative decimals; at most 15 integer digits and 4 fractional digits. Free requires both to be zero. These are technical storage limits, not approved product prices. |
| `currency` | Required uppercase ISO 4217 code. Recording a code does not establish payment-provider support. |
| `taxTreatment` | Required descriptive metadata, at most 500 characters. Records the commercial offer's supplied treatment; performs no tax calculation. |
| `available` | Required boolean on create only. Not accepted in a metadata update; use the retirement endpoint to stop availability. |

`PUT /api/v1/plan-offers/{id}` now uses a dedicated `PlanOfferMetadataRequest` inside `offer`. Sending `available` in this object returns 400; accepted updates preserve the existing availability. Unknown update properties are rejected. There is no reactivation endpoint in the agreed scope. This changes the earlier update payload contract: callers must omit `available` on PUT, while POST creation still requires it.

No commercial price/currency/tax default or seed offer is supplied: the administrator must enter the approved offer. Do not use test fixture amounts as product prices. Offer editing does not allocate a plan, start validity, grant permissions or process payments. DELETE is logical deletion: the offer disappears from reads/search and cannot be edited, granted or purchased, while its administrative history remains readable. Any current or historical initial allocation, purchase (including pending/failed) or Subscription term prevents deletion; use retirement instead. An allocation replaced before activation still counts as usage. Accepted allocations and purchases retain their own terms rather than reading mutable catalogue prices as historical truth.

Create starts at version 0. Updates and first retirement increment the version. Submit the version returned by GET; stale versions and optimistic locking races return 409. Invalid payloads, prices, currency or pagination return 400; unauthenticated calls return 401; disallowed accounts return 403; an authorized request for a missing UUID returns 404. Retiring an already unavailable offer at its current version is a no-op. Each successful mutation saves an attributed full snapshot in the same database transaction; failure to save history rolls back the offer mutation. Catalogue revision snapshots remain subscription-local; the operational audit API does not replace their full accepted metadata history.

To try this in Swagger, log in as Platform Admin, complete initial password setup, then Authorize with the JWT. Create a commercial offer using the fields above, copy its `id` and `version`, inspect it, submit a versioned update, retire it using the latest version, and inspect `/history`. Restart the backend to apply V3 and expose these routes. Migration/build verification uses isolated Testcontainers databases; the agent does not migrate a shared database as part of tests.

## Enterprise handover, Subscription and VNPay sandbox

Configuration calls workspace handover through its public service. Subscription orchestrates activation and initial validity in one transaction; integration/payment owns provider transport. Migrations V10–V13 add handover state, allocations, purchases, terms, history actions and logical unused-offer deletion. Existing migrations remain unchanged.

Business routes below require a current Bearer session and completed password setup. All actions recheck role and enterprise scope. Responses use `Cache-Control: no-store`. Callback GET routes are public and authenticated by the VNPay signature.

| Method | Route | Caller and request/behavior |
| --- | --- | --- |
| GET | `/api/v1/workspaces/{workspaceId}/handover` | Platform Admin, assigned Staff or own SME Admin reads stage/version/evidence. |
| POST | `/api/v1/workspaces/{workspaceId}/handover/review` | Platform Admin: `{version, releaseId, approved, comment}`. Rejection requires comment and clears readiness/approval. |
| POST | `/api/v1/workspaces/{workspaceId}/handover/changes` | Own SME Admin before activation: `{version, comment}`; renewed readiness/approval required. |
| GET | `/api/v1/workspaces/{workspaceId}/initial-plan` | Platform Admin or own SME Admin reads allocation; 404 before allocation. |
| PUT | `/api/v1/workspaces/{workspaceId}/initial-plan` | Platform Admin before activation: `{version, offerId, offerVersion, period}`. Omit/null version on create; current version on update. Free has null/omitted period; Subscription requires `MONTH`/`YEAR`. |
| POST | `/api/v1/workspaces/{workspaceId}/activation` | Own SME Admin: `{version, releaseId, accepted:true}` after current readiness, approval and allocation. |
| GET | `/api/v1/subscription/offers` | Own SME Admin reads available offers; `page=0&size=20`, size 1–100. |
| GET | `/api/v1/subscription/current` | Own SME Admin reads activation, entitlement, validity, initial allocation and gateway availability. Capability flags express eligibility; case creation also checks the current entitlement in the backend. |
| POST | `/api/v1/subscription/purchases` | Own SME Admin after activation: `{requestId, offerId, offerVersion, period}`. UUID requestId is an idempotency key. |
| GET | `/api/v1/subscription/purchases` | Own SME Admin reads scoped history with the same pagination bounds. |
| GET | `/api/v1/subscription/purchases/{purchaseId}` | Own SME Admin reads a purchase; other enterprises receive 404. |
| POST | `/api/v1/subscription/purchases/{purchaseId}/reconcile` | Own SME Admin requests server-side QueryDR for pending purchases; verified results use the same atomic effect as IPN. |
| GET | `/api/v1/payments/vnpay/ipn` | Signed provider callback; HTTP 200 `{RspCode, Message}`. |
| GET | `/api/v1/payments/vnpay/return` | Verifies the signed result and applies it atomically like IPN, then returns authoritative purchase status. |

Saving pre-activation configuration clears readiness/approval. A changed specification or revoked Staff assignment prevents activation. Repeating activation for the accepted release does not restart its initial Subscription. Activation records acceptance and selects the immutable release consumed by production ingestion/detection. Terms use calendar months/years in `Asia/Ho_Chi_Minh`, UTC instants and `[start, expiry)`. Active renewal extends the latest expiry; expired/Free starts at verified application time. Historical validity is available through internal `SubscriptionService.entitlement(workspaceId, at)` for future recovery processing. Manual adjustments, early downgrade, refunds and recurring debit remain separate work. Ingestion/detection/case APIs consume the entitlement service.

The server snapshots offer name/version, period, price, currency and tax metadata in a 15-minute quote. Clients cannot submit amounts or success flags. Later catalogue edits/retirement do not rewrite quotes. Reusing requestId with identical terms returns its original purchase; different terms return 409. VNPay accepts whole VND amounts from 5,000 within its 12-digit scaled amount limit. Catalogue storage accepts other currencies/decimals, but incompatible quotes are rejected. No commercial values are seeded.

The adapter uses v2.1.0 HMAC-SHA512, sorted URL-encoded fields and VND × 100. Duplicate/malformed parameters, wrong merchant/signature, quote mismatches and reused provider transaction numbers cannot grant validity. Both responseCode and transactionStatus must be `00`. Purchase, term and history writes are atomic; duplicate confirmation returns `02`. Other IPN codes: `01` unknown purchase, `04` quote/amount mismatch, `97` invalid verification, `99` retryable/conflicting processing. QueryDR runs outside database locks, verifies its response, then applies atomically. Unsigned/unverified provider errors return 502 without changing the purchase. Return now shares the purchase lock and atomic effect with IPN and QueryDR: a valid successful Return can complete a local payment without inbound IPN. Replayed or concurrent notifications never add another term. Invalid verification/quote mismatches return 400, unknown purchases 404, conflicts 409, and persistence failures 503 with no partial grant. Failed/cancelled/pending signed results do not grant Subscription.

Both paid entry paths record one `REVENUE_RECOGNIZED` event in `subscription_events`, with source, offer/version, period, amount, currency and tax metadata. `PLATFORM_ALLOCATION` recognizes the snapshotted initial Subscription price only at SME activation; selecting a plan during setup creates neither validity nor revenue. `VNPAY` recognizes the stored purchase amount on its first verified successful confirmation. The [Platform Admin dashboard](#platform-admin-business-dashboard-api) aggregates these events; an accounting export is not implemented. Free activation and unsuccessful payments have no revenue event. V30 adds immutable price metadata to initial allocations so later catalogue edits cannot change recognized amounts. Historical allocations remain null rather than fabricating past prices/revenue: already active enterprises keep their validity; an old unactivated Subscription allocation must be refreshed by Platform Admin before activation. Do not sum different currencies as one amount or backfill historical revenue from current catalogue prices.

Configure only in ignored `backend/.env`, preserving existing entries. Never commit merchant secrets, JWTs or signed checkout URLs:

```properties
VNPAY_ENABLED=true
VNPAY_TMN_CODE=<sandbox terminal code>
VNPAY_HASH_SECRET=<complete sandbox hash secret>
VNPAY_RETURN_URL=http://miumartdemo.localhost:3000/fraud/plan-offers
```

The adapter targets official sandbox `https://sandbox.vnpaytest.vn/paymentv2/vpcpay.html` and `https://sandbox.vnpaytest.vn/merchant_webapi/api/transaction`, matching the registered merchant email. No fake provider or production endpoint switch exists. Return URL must be fixed HTTPS (loopback HTTP and a single enterprise subdomain under `.localhost` are permitted for local sandbox testing), without query/user information/fragment. Separately register an internet-reachable HTTPS IPN URL ending `/api/v1/payments/vnpay/ipn` with VNPay. Localhost Return works in the tester's browser; localhost IPN cannot receive provider notifications. Expose only callback routes through a temporary dev proxy. Remove temporary runtime/tunnel/database after testing.

FE flow: read current state/offers; POST a fresh UUID requestId with the selected offer version/period; navigate to `checkoutUrl`; register the exact enterprise subscription page as Return URL. On return, the FE forwards the signed `vnp_` parameters through `/api/payments/vnpay/return` to backend verification, then reloads scoped purchase/current status. The browser must return to the same portal origin used for login. A backend-only callback URL can still return JSON directly, but does not navigate to or refresh the FE. Show pending until server confirmation; use reconcile if IPN is delayed. Never infer success or grant capabilities from browser URL fields. Handle 400 validation, 401 expired session, 403 role/setup, 404 scope, 409 stale/conflict, 502 unverified provider response and 503 disabled gateway.

`./mvnw.cmd clean verify` covers catalogue, handover, validity, signatures, concurrency, rollback and architecture against isolated PostgreSQL. Synthetic callback tests prove business effects, not provider delivery. Real merchant checkout was accepted and displayed “Chọn phương thức thanh toán (Test)”. No completed bank payment or real inbound IPN has been verified yet. Real QueryDR for the unpaid checkout returned unsigned code `99`/`Unexpected error`; the API correctly returned 502 and retained PENDING. Complete a sandbox bank checkout and public-IPN test before claiming end-to-end payment validation.

## Platform Admin business dashboard API

`GET /api/v1/platform/dashboard?from=2026-12-01&to=2027-01-01&granularity=DAY&currency=VND`

One aggregate endpoint supplies business dashboard cards and the revenue chart. Keep entity list/detail routes separate for search, pagination and editing; do not fetch all enterprises or purchases in the browser to compute totals. Operational health remains at `/api/v1/platform/operations`. This API adds no frontend integration or change to existing payment contracts.

Only a current, password-ready `PLATFORM_ADMIN` session can read this global summary. Unauthenticated/revoked sessions receive 401; other roles and mandatory-password-change accounts receive 403. Responses use `Cache-Control: no-store`. Reporting calls public workspace/subscription queries inside a read-only repeatable-read transaction; no customer payloads, identities, purchase references or payment-provider details are exposed.

| Parameter | Contract |
| --- | --- |
| `from`, `to` | Required ISO calendar dates. Half-open `[from,to)` in `Asia/Ho_Chi_Minh`, 1–366 days. Equal-length comparison period is `[from - numberOfDays, from)`. Both periods must fit years 1–9999. Invalid/missing dates or ranges return 400. Future dates are allowed; periods are not silently shortened to today. |
| `granularity` | `DAY` (default) or `MONTH`; other values return 400. Month buckets use the first calendar day, with only events inside the requested range included in partial months. |
| `currency` | Three uppercase letters, default `VND`. Filters revenue only, without exchange-rate conversion. A currency with no events returns zero totals and zero-filled points. Enterprise/offer counts are independent of currency. |

Response structure (field meanings are part of the integration contract):

| Field | Meaning |
| --- | --- |
| `generatedAt`, `timezone` | Server observation instant and fixed calendar zone. |
| `period` | `from`, `to`, `previousFrom`, `previousTo`, `granularity`; all date ends are exclusive. |
| `enterprises.total`, `.activated`, `.onboarding` | Current enterprise counts. Activated means handover activation, not recent login/activity. `total = activated + onboarding`. |
| `enterprises.subscription`, `.free` | Current activated enterprises with/without a valid Subscription term at `generatedAt`. Counts enterprises, not terms; validity is `[startsAt,expiresAt)`. `activated = subscription + free`. |
| `enterprises.expiredSubscription` | Enterprises with an expired historical term and no currently valid Subscription; a subset of `free`, not an additional plan category. No expiration is inferred for enterprises that never subscribed. |
| `availableOffers` | Current available, nondeleted plan offers, including Free offers. |
| `revenue.currency`, `.recognizedAmount`, `.recognitionCount` | Requested currency, sum of immutable recognition amounts, and number of recognition events in the selected period. Not transaction volume, distinct customers, MRR or accounting net revenue. |
| `revenue.previousAmount`, `.changePercent` | Sum for the preceding equal-length period, and `(current - previous) / previous * 100`, rounded half-up to two decimal places. Percent is `null` when previous revenue is zero, including when both periods are empty. |
| `revenue.sources` | `{source, amount, recognitionCount}` grouped by recognition source. `PLATFORM_ALLOCATION` and `VNPAY` are always present, including zeros. Source amounts/counts sum to the selected total. |
| `revenue.series` | Ascending `{date, amount, recognitionCount}` for every intersecting day/month, including zeros. Amounts/counts sum to the selected total; `date` is a bucket label, not a UTC timestamp. |

All monetary amounts and percentage values are **decimal strings** to preserve precision in JavaScript. Counts are JSON integers. Enterprise/offer counts reflect the current snapshot even when selecting a historical revenue period. The prior comparison uses the same number of days, not necessarily the previous calendar month/year.

Recognition is the existing application's business event, not proof of collected cash: initial platform allocations may have no online receipt. Display source totals separately when presenting VNPay collections. Amounts retain the original tax treatment; there is no tax normalization, exchange conversion, refund/reversal adjustment, accrual spreading or backfill of legacy revenue. Do not label these totals as audited accounting revenue or compute MRR from them. Empty historical periods cannot establish that no unrecorded legacy revenue existed.

V31 adds a partial recognition-time index for platform aggregation; it does not modify existing migrations or business rows. PostgreSQL performs daily/source aggregation before returning bounded rows (at most two sources per day with the current writers); the service fills chart gaps and groups calendar months without loading individual payment events. `PlatformDashboardTest` covers authorization, period validation, exact arithmetic, comparison and empty buckets. `PlatformDashboardIT` exercises real JWT/HTTP/PostgreSQL behavior, migration, recognition filtering, currency separation, Vietnam midnight/exclusive end, expired/renewed terms, cache headers and revoked sessions. Test fixtures are synthetic; they do not contact VNPay.

## Workspace administration API

These APIs implement the metadata/assignment portions of SRS 3.3.1, 3.3.3 and 3.3.4, plus text information from 3.5.1. They do not implement workspace provisioning (3.3.2), protected file uploads or a complete progress-tracking workflow. Handover/activation and plan APIs are documented separately below. POST `/api/v1/workspaces` is documented below; no workspace DELETE endpoint exists. Creation queues setup delivery; ordinary login remains unavailable until the secure setup link is consumed. A new local database has no seeded enterprises or customer accounts; create them through the provisioning API. Do not insert manual production records as a substitute for provisioning.

The workspace table holds the one-to-one enterprise/workspace administrative metadata. `workspaceKey` is immutable, lowercase alphanumeric/hyphen, at most 64 characters, and corresponds to auth account scope; `id` is the immutable UUID used in routes. Enterprise name is unique ignoring case. Neither identifier is accepted by metadata PUT.

`WorkspaceController -> WorkspaceService -> WorkspaceServiceImpl -> workspace repositories` follows the agreed layers. It uses only auth's public interfaces/DTOs for sessions and eligible Staff; it never imports auth entities or repositories.

All routes require a current enabled account with initial password setup completed:

| Method | Path | Permission and behavior |
| --- | --- | --- |
| GET | `/api/v1/workspaces` | Platform Admin lists all; Staff lists only currently assigned workspaces. Optional `search` matches enterprise name or workspace key, with pagination. |
| GET | `/api/v1/workspaces/subdomains/suggestion?enterpriseName=...` | Ready Platform Admin only: suggest a readable key from the enterprise name and check its availability. No writes or reservations. |
| GET | `/api/v1/workspaces/subdomains/availability?workspaceKey=...` | Ready Platform Admin only: check an edited key's format, reserved status and database availability. No writes or reservations. |
| GET | `/api/v1/workspaces/{id}` | Platform Admin or currently assigned Staff reads administrative metadata. |
| PUT | `/api/v1/workspaces/{id}` | Platform Admin updates only enterprise/contact metadata with the current `version`. |
| GET | `/api/v1/workspaces/{id}/history` | Platform Admin or assigned Staff reads local metadata, assignment and specification history. |
| GET | `/api/v1/workspaces/{id}/eligible-staff` | Platform Admin searches/paginates currently enabled platform Staff. Returns only Staff UUID and internal login; does not expose credentials. |
| GET | `/api/v1/workspaces/{id}/staff-assignments` | Platform Admin or assigned Staff lists active assignment references and the current `workspaceVersion`. |
| POST | `/api/v1/workspaces/{id}/staff-assignments` | Platform Admin assigns one eligible Staff using `{ "staffId": "UUID", "version": currentWorkspaceVersion }`. |
| DELETE | `/api/v1/workspaces/{id}/staff-assignments/{staffId}?version=N` | Platform Admin removes only that assignment, retains its row/history and returns the resulting assignment status/version. Does not delete an account or workspace. |
| GET | `/api/v1/workspaces/{id}/specification` | Platform Admin, currently assigned Staff or own-workspace SME Admin reads submitted text specifications. |
| POST | `/api/v1/workspaces/{id}/specification` | The same roles submit initial text specifications; returns 201. Existing specification returns 409. |
| PUT | `/api/v1/workspaces/{id}/specification` | The same roles replace text using `{ "version": currentSpecificationVersion, "specification": { ... } }`. Requires an existing specification. |
| GET | `/api/v1/workspaces/{id}/specification/history` | The same roles read only specification events. SME Admin cannot use the broader workspace administration history endpoint. |

Metadata PUT accepts `version`, `enterpriseName` (nonblank, max 255), `contactName` (nonblank, max 120), `contactEmail` (valid nonblank email, max 254), and optional `contactPhone` (max 40). Unknown properties are rejected; roles, workspace keys, assignments, activation and entitlement cannot be changed through this form. Contact email is administrative information and does not change any login identifier or send email.

Specification POST accepts `businessSpecification` (nonblank, max 10,000 characters), optional `fieldDescriptions` and optional `knownAnomalyConditions` (each max 10,000). Specification PUT wraps those fields with its current version. Unknown specification/update properties are rejected. Text storage does not upload files, analyze requirements automatically, generate rules, submit readiness, approve handover or activate production. No field claims those later workflows have completed. An absent specification returns 404, explicitly representing not yet submitted; PUT never silently creates one.

Workspace metadata and assignment mutations share the workspace's `version`. Staff mutations lock the workspace row and compare the expected version before changing one link; stale concurrent requests return 409 and must refresh. Other Staff links remain active. Assigning an already active Staff or removing an absent/inactive assignment at the current version is a no-op. Reassignment can reactivate the retained link. Removed Staff loses access on subsequent requests; specification writers serialize with assignment changes through the same workspace lock. Specifications have their own independent `version`.

Lists default to `page=0&size=20`; size is 1-100, search at most 100 characters, and offsets must fit JPA's signed 32-bit range. Workspace ordering is enterprise name then UUID; assignment ordering is Staff UUID; eligible Staff ordering is login then UUID; history ordering is newest timestamp then UUID. Invalid inputs return 400, disallowed roles 403, missing/inaccessible workspace references 404, stale/duplicate metadata or specifications 409. Unassigned Staff and cross-workspace SME Admin references do not reveal whether the workspace exists.

Required local history is committed in the same transaction as each mutation. Metadata/specification edits retain explicit before/after snapshots; assignment events record the Staff UUID without secrets. A history write failure rolls back the related change. Own-workspace SME Admin sees specification history only. This is object-scoped local history, not a global audit privilege/API.

Both workspace history endpoints also return `actorName` alongside the unchanged `actorId`. New events snapshot the authenticated account's effective display name at the time of the action (falling back to its login); later profile changes do not rewrite those events. V7 backfills existing events with the matching account's login at migration time, not a claimed historical personal name. An old event whose account cannot be found retains a null `actorName` and its original UUID. History authorization and enterprise isolation are unchanged. Frontend history parsers must retain `actorName` and views must use it, with `actorId` as a fallback for unresolved legacy events; the current frontend still displays UUIDs.

### Enterprise subdomain suggestion and availability

The proposed base domain is `fraudguard.top`, which the team is registering. A workspace key such as `htcangiang` is also the proposed subdomain label: `htcangiang.fraudguard.top`. UUID workspace identity remains separate. The returned hostname is a proposal, not proof of domain ownership, DNS, HTTPS or a working route. These endpoints do not create enterprises/accounts, send email, reserve names, rename existing keys or configure local/production subdomains.

Both GET endpoints require a current enabled Platform Admin with password setup completed and return `Cache-Control: no-store`. Other authenticated roles/setup accounts receive 403; unauthenticated callers receive 401. The static `/subdomains/...` routes do not take a workspace UUID.

Suggestion requires a nonblank enterprise name of at most 255 characters. It lowercases the name, removes Vietnamese accents (`đ` becomes `d`), normalizes whitespace, removes one leading company-type prefix and removes remaining spaces/punctuation. Prefixes cover `Công ty TNHH`, `Công ty trách nhiệm hữu hạn` (including one-/two-member variants), `Công ty Cổ phần`, `Công ty CP`, `Doanh nghiệp tư nhân`, `DNTN`, `Cty TNHH`, `Cty CP`, `Công ty` and `Cty`. Prefix removal applies only at the start, at a word boundary. Other letters/words remain. Examples:

| Enterprise name | Suggested workspace key | Proposed hostname |
| --- | --- | --- |
| ABC Fashion | `abcfashion` | `abcfashion.fraudguard.top` |
| Công ty TNHH HTC An Giang | `htcangiang` | `htcangiang.fraudguard.top` |
| Công ty Cổ phần May Việt | `mayviet` | `mayviet.fraudguard.top` |

For manual availability checks, pass the label only, not a URL or full domain. Input is trimmed and lowercased; other invalid characters are not silently removed. Labels must contain 1-63 ASCII letters/digits/hyphens, without a leading/trailing hyphen. Reserved labels are `www`, `api`, `admin`, `platform`, `auth`, `login`, `mail`, `smtp`, `static`, `assets`, `cdn`, `status` and `support`.

For example, GET `/api/v1/workspaces/subdomains/suggestion?enterpriseName=ABC%20Fashion` returns:

```json
{
  "workspaceKey": "abcfashion",
  "hostname": "abcfashion.fraudguard.top",
  "available": true,
  "status": "AVAILABLE"
}
```

| Status | Meaning |
| --- | --- |
| `AVAILABLE` | Valid, not reserved and absent from stored workspace keys at check time; `available` is true. |
| `TAKEN` | An existing workspace has the key; `available` is false. No workspace ID or customer details are disclosed. |
| `RESERVED` | Label is reserved for the platform; `available` is false. |
| `INVALID_FORMAT` | Empty result or invalid/overlong label; `available` is false and `hostname` is null. |

All four outcomes return 200 so the form can show validation results. Missing required query parameters, blank/overlong enterprise names, or availability input exceeding 255 characters return 400. A legal prefix with no remaining company name, an unconvertible name or a generated label longer than 63 characters returns `INVALID_FORMAT`; there is no truncation, guessed fallback or automatic numbered suffix. Platform Admin may edit the proposed label and check again.

Availability is advisory: another request may claim the same name later. Future enterprise creation must reuse the naming policy, recheck the final key and handle the database unique constraint on `workspace_key` atomically. Existing migrations/keys are unchanged; V4's legacy 64-character storage limit is not the acceptance limit for new subdomain proposals. `WorkspaceIT` exercises Vietnamese examples, normalization, boundaries, reserved/taken names, authorization, unchanged database counts and availability changing after a competing workspace appears. `SwaggerTest` checks discovery of both routes. This is not evidence of a working subdomain login flow or configured DNS.

## Enterprise member read API

`GET /api/v1/members?search=&page=0&size=20` and `GET /api/v1/members/{id}` implement the read portion of SRS 3.6.1. Only a current SME Admin with completed password setup can access them. Workspace scope is resolved from the persisted authenticated account; no client workspace selector is accepted. Other-workspace and platform-account IDs return 404. Lists include enabled/disabled SME Admin, Operator and Investigator accounts only, with literal case-insensitive login search, default 20/max 100 items and bounded offsets. Responses contain UUID, internal login, role, enabled state and initial-password-change state; never password hashes, tokens or contact assumptions.

`MemberController -> MemberService -> MemberServiceImpl -> AuthService -> auth repository` preserves credential ownership. The auth directory exposes safe public DTOs rather than sharing its entities/repositories or creating a duplicate member account table. The legacy read routes retain their response contract. The personnel routes below add provisioning, history and role/access/field-permission administration. Reads alone never grant plaintext or case access.

Workspace provisioning, initial setup, personnel administration, protected files, field permissions and operational workflows are documented below; SMTP setup-email delivery requires explicit local/deployment configuration. The configuration and local webhook sections below describe their implemented scope separately; those APIs do not activate production or implement the full specification.

Implement one feature at a time with its DTOs, authorization, service interface/implementation, repository, entity/migration where needed and meaningful tests. Update this README as routes become real. Runtime dependency arrows should reflect real service/event relationships after those are implemented.

## Consultation request API

Consultation intake belongs to the workspace module's pre-onboarding flow. V6 adds `consultation_requests`; V1-V5 are unchanged. It stores contact requests independently of enterprises and accounts. Submission does not provision a workspace, start a plan, send email or activate service. The existing landing-page and dashboard UIs are unchanged and still need their server bridge/client integration; these are backend endpoints, not Next.js routes. Cross-origin browser access is not configured; a same-origin server bridge can call this API without exposing the admin token to the landing page.

| Method | Path | Behavior |
| --- | --- | --- |
| POST | `/api/v1/consultation-requests` | Public intake without credentials. Saves before returning 201, a Location header and a minimal receipt. |
| GET | `/api/v1/consultation-requests?status=ALL&page=0&size=20` | Platform Admin list, newest creation time then UUID first. Status accepts `ALL` (default), `PENDING` or `CONSULTED`. |
| GET | `/api/v1/consultation-requests/{id}` | Platform Admin detail, including current version and follow-up attribution. |
| POST | `/api/v1/consultation-requests/{id}/consulted` | Platform Admin marks a request consulted with `{ "version": 0 }`, using the latest version. |

All administrative operations require a current enabled Platform Admin with password setup completed. Staff, enterprise users and incomplete-setup accounts receive 403; missing/invalid sessions receive 401. Authorization runs before administrative lookup, including unknown IDs. There is no public contact directory or receipt lookup. Every successful response uses `Cache-Control: no-store`.

Public submission accepts exactly these fields, trims outer whitespace and normalizes blank optional values to null:

| Field | Validation |
| --- | --- |
| `enterpriseName` | Required, 1-255 characters after trimming. |
| `contactName` | Required, 1-120 characters. |
| `contactEmail` | Optional, valid email with a domain suffix, at most 254 characters. Consecutive dots and a trailing dot are rejected. |
| `contactPhone` | Optional, at most 40 characters; optional leading `+`, digits and space/parenthesis/dot/hyphen formatting, 8-15 digits. |
| `website` | Optional, at most 255 characters; domain or HTTP/HTTPS URL, with no credentials or whitespace. IP addresses, localhost and other schemes are rejected. Stored as text; the server never fetches the website. |
| `message` | Required, 1-2,000 characters; internal line breaks are preserved. |

At least one of email or phone is required. If both are supplied, both must be valid. Unknown fields, including client-supplied status, version or actor, return 400. Public receipt fields are `id`, `status: "PENDING"` and UTC `createdAt`; contact data is not echoed. The Location target is admin-only. Separate submissions create separate requests, including identical messages: there is no automatic deduplication or idempotency key, so a client must not blindly retry an ambiguous successful write. Application-level spam throttling/CAPTCHA and notifications are not implemented.

Admin list/detail items match the dashboard's `ConsultationRequestItem`: `id`, `enterpriseName`, `contactName`, nullable `contactEmail`, `contactPhone`, `website`, `message`, `status`, `version`, UTC `createdAt`, `updatedAt`, nullable `consultedAt` and `consultedBy`. List envelopes contain `items`, `page`, `size`, `totalElements`, `totalPages`. Size is 1-100; page is nonnegative and `page * size` must fit a signed 32-bit integer. An empty list or page beyond the last page returns 200 with no items. Invalid filters, pagination, payloads or UUIDs return 400; authorized lookup of a missing ID returns 404.

Create starts at version 0. Marking consulted atomically records the current authenticated admin UUID and timestamp, sets status to `CONSULTED` and advances the version. Stale versions or simultaneous writes return 409 without replacing the winning admin's attribution. Repeating the action with the current version is a no-op and preserves timestamps/actor; replaying an old version returns 409. No reopening, editing contact data, DELETE or automatic enterprise conversion is implemented. The stored actor/time is local follow-up attribution, not a platform-wide audit API.

`ConsultationRequestIT` runs against isolated PostgreSQL and real JWT/HTTP security handling: public intake, persistence, field validation and boundaries, minimal receipt, admin pagination/filtering, all disallowed roles/setup accounts, disabled sessions, missing records, stale versions, repeat actions and concurrent admins. Swagger distinguishes public POST from the three Bearer-protected operations. Run `.\mvnw.cmd clean verify` from `backend/`; Docker is required for these integration tests.

## Rule configuration, mapping and sample testing

All routes below use `/api/v1/workspaces/{workspaceId}/configuration` and Bearer authentication. Workspace IDs are UUIDs. Assigned, password-ready Implementation Staff alone may save drafts, preview/test samples, publish and record technical readiness. Platform Admin, assigned Staff and the workspace's own SME Admin may read definitions, releases and count-only test receipts. Operator/Investigator have no access to these onboarding endpoints. Platform roles cannot spoof enterprise scope; every action rechecks the current session and Staff assignment. Mutation operations lock the workspace through its public service, serializing concurrent revisions and assignment removal. Responses use `Cache-Control: no-store`.

| Method and suffix | Request / behavior |
| --- | --- |
| `GET /draft` | Current draft; 404 before creation. |
| `PUT /draft` | `{ "version": null, "definition": ... }` creates a draft; subsequent writes require its current nonnegative `version`. Saving always invalidates previous test eligibility. An onboarding specification must already exist. |
| `POST /preview` | Normalize samples using the stored draft; no Rule execution or stored sample data. |
| `POST /tests` | Normalize and evaluate samples; returns transient row results plus a durable count/version receipt. |
| `GET /tests` | Count-only receipt history, `page=0&size=20`; size 1-100. |
| `GET /tests/{testId}` | A receipt scoped to this workspace; never returns sample rows. |
| `POST /releases` | Publish the exact tested draft with JSON/CSV receipt IDs, review note and explicit approval. |
| `GET /releases` | Immutable definition snapshots, paginated as above. |
| `GET /releases/{releaseId}` | A release scoped to this workspace. |
| `POST /releases/{releaseId}/readiness` | Record technical review evidence; does not approve handover, activate an enterprise or start a Subscription. |

A definition contains `fields`, `jsonMapping`, `csvMapping` and `rules`. It is an atomic configuration snapshot, not an arbitrary JSON script. The existing frontend rule library/snapshot selection can assemble the draft's `rules`; the separate library CRUD below produces explicit rule snapshots for inclusion in a draft. Frontend DTOs are not silently treated as this backend contract: adapt condition operator names, flat groups and the field catalogue explicitly.

Example definition (illustrative MiuMart policy, not a general fraud threshold):

```json
{
  "fields": [
    {"name":"amount","type":"NUMBER","required":true,"sensitive":false,"description":"Order/payment amount in the configured currency"},
    {"name":"recipient_mismatch","type":"BOOLEAN","required":true,"sensitive":false,"description":"Billing/shipping city text differs under the agreed canonical-text comparison"}
  ],
  "jsonMapping": [
    {"target":"amount","source":"/total","transform":"DECIMAL"},
    {"target":"recipient_mismatch","source":"/billing/city","otherSource":"/shipping/city","transform":"DIFFERENT_TEXT"}
  ],
  "csvMapping": [
    {"target":"amount","source":"Total","transform":"DECIMAL"},
    {"target":"recipient_mismatch","source":"Billing city","otherSource":"Shipping city","transform":"DIFFERENT_TEXT"}
  ],
  "rules": [
    {"id":"recipient-review","name":"Verify recipient on a large payment","description":"Request review; do not block or conclude fraud","enabled":true,"logic":"AND","conditions":[
      {"field":"amount","operator":"GTE","value":800000},
      {"field":"recipient_mismatch","operator":"EQ","value":true}
    ]}
  ]
}
```

### Input and evaluator semantics

- Each declared field has one mapping per channel. Internal names match `[A-Za-z_][A-Za-z0-9_]{0,63}`. `required` and `sensitive` must be explicit. Types are `STRING`, `NUMBER`, `BOOLEAN`, `INSTANT`; descriptions are optional.
- JSON sources use RFC 6901 JSON pointers, including escaped keys and nested objects. CSV sources are exact column names. Unmapped source fields are not copied into normalized output.
- Permitted transforms: `IDENTITY`, `TRIM`, `UPPERCASE`, `DECIMAL`, `BOOLEAN`, `ISO_INSTANT`, `DIFFERENT_TEXT`. A transform must agree with its target type. There is no JavaScript, SQL, expression evaluation or URL fetching.
- `DECIMAL` accepts canonical decimal text/numbers without grouping separators or currency suffixes, precision up to 28 and absolute scale up to 8. Raw JSON decimals in samples/condition values are deserialized exactly without changing other modules' Jackson behavior. No implicit currency conversion is performed; multi-currency policies must declare currency and constrain their conditions accordingly.
- `BOOLEAN` accepts booleans or trimmed lowercase `true`/`false`. `INSTANT`/`ISO_INSTANT` require an explicit ISO 8601 offset; values compare as UTC instants. Local dates/times and locale-specific numbers are rejected rather than guessed.
- `DIFFERENT_TEXT` needs `otherSource`; it trims, collapses whitespace and compares case-insensitively. This is not address validation, geocoding, accent removal or alias resolution. Both source values must exist to produce a comparison; agree on source normalization before using a mismatch flag operationally.
- Rules have unique IDs, names, an enabled flag and one flat `AND` or `OR` group. Nested groups, history/velocity calculation, field-to-field rule operands and production detection are not included. A declared precomputed field does not mean FG has collected or computed its source data.
- Operators: `EQ`, `NE`, `GT`, `GTE`, `LT`, `LTE`, `IN`, `NOT_IN`, `HAS_VALUE`, `HAS_NO_VALUE`. Ordering is restricted to numbers/instants. Lists are typed JSON arrays. Empty-value operators omit `value`; other operands must match the field type. Text comparison is case-sensitive unless mapping explicitly normalizes it.
- Missing/null/blank source values are absent. Required values invalidate that row; optional absent values never match ordinary comparisons, including `NE`/`NOT_IN`. Use the dedicated empty-value operators instead. Any enabled Rule match yields `ABNORMAL`; one match and multiple matches have the same classification, without points, scores or severity. Otherwise a valid row is `NORMAL`. Invalid rows are `INVALID`, with no Rule execution. Rule `description` is optional explanatory text (maximum 2,000 characters) and does not affect matching.
- Each result includes all enabled Rule/condition matches. Sensitive normalized fields are redacted. Mapping errors name the mapping and reason without echoing the offending value. Row numbers are 1-based data-row numbers (CSV header excluded).
- Technical bounds: 1-100 fields/rules, 1-30 conditions per rule, at least one enabled rule, 1-200 sample rows and 262,144 characters per sample document/configuration. JSON sample/operand trees additionally cap depth at 20 and nodes at 50,000. These are request-protection bounds, not commercial plan quotas. CSV supports UTF-8 BOM, CRLF/LF, quoted commas/newlines and doubled quotes; duplicate/blank headers, missing required source columns, malformed quoting and inconsistent row widths reject the request. Optional source columns may be omitted. Sample preview/testing still accepts JSON/CSV; production file imports below additionally accept Excel using the same file-channel mapping.

### Sample requests, publication and readiness

For both preview and test, `version` is the stored draft version, `channel` is `JSON` or `CSV`, and exactly one of `rows` (JSON array) or `csv` (text) is supplied. Optional `expected` is a row-aligned array of `NORMAL`/`ABNORMAL`; a null element denotes an unlabeled row. Unknown DTO properties, including client-provided results/actor IDs, are rejected. JSON sample objects also reject duplicate keys.

```json
{
  "version":0,
  "channel":"JSON",
  "rows":[
    {"total":"170000","billing":{"city":"City A"},"shipping":{"city":"City A"}},
    {"total":"900000","billing":{"city":"City A"},"shipping":{"city":"City B"}}
  ],
  "expected":["NORMAL","ABNORMAL"]
}
```

Equivalent CSV request:

```json
{
  "version":0,
  "channel":"CSV",
  "csv":"Total,Billing city,Shipping city\n170000,City A,City A\n900000,City A,City B\n",
  "expected":["NORMAL","ABNORMAL"]
}
```

A passing receipt requires no invalid rows, no labeled mismatches and both a matching and nonmatching sample for every enabled rule in that channel. Abnormal samples are expected test cases, not failures. Unlabeled samples may pass structural/coverage checks but require review against the specification; passing is not proof of fraud-detection accuracy.

Publish with `{ "version":0, "jsonTestId":"<uuid>", "csvTestId":"<uuid>", "reviewNote":"Review against specification ...", "approved":true }`. Both receipts must be passing, belong to the workspace, match the exact draft/specification/evaluator version and cover their respective channels. Client-calculated pass flags are never accepted. Repeating the same publication returns the existing release; changing its evidence returns 409. Later draft edits do not change published snapshots. An updated onboarding specification requires saving the draft and retesting before publication/readiness. Technical readiness uses `{ "confirmationReference":"Approved specification or meeting reference", "reviewed":true }`; it is historical evidence only, not a substitute for the separate Platform Admin/SME Admin activation gates.

Sample rows/results exist only during the synchronous request/response and are never written to configuration tables, files, audit events, production transactions, alerts or cases. No background job or durable sample-retention store exists. Persisted test receipts contain actor/time/version references and aggregate counts only; event records contain action/reference metadata. A frontend integrating these APIs must not persist returned sample data indefinitely in browser storage. Error/HTTP logging must remain free of request bodies.

`ConfigurationEvaluator` is the shared public contract used by configuration sample execution and production rule/fallback detection in `DetectionServiceImpl`. Production REST/key-authenticated webhook ingestion, cross-channel identity, library CRUD and rule/fallback execution are documented below. Other merchant adapters, AI support beyond the Power Demand demo and frontend operational screens remain separate work. No migration prior to V8 is modified. V8 adds configuration draft, receipt, release and metadata-event tables without seeding business data.

Validation: run `./mvnw.cmd clean verify` on Windows (Docker required). `ConfigurationEvaluatorTest` covers JSON/CSV equivalence, exact decimal boundaries, optional-empty semantics, quoted CSV, redaction, row errors, schema/type rejection and offset-aware instants. `RuleConfigurationIT` exercises real JWT/HTTP security and PostgreSQL draft/test/release/readiness behavior, stale evidence, scoped receipts, revocation, malformed inputs and concurrent edits. These API tests do not prove frontend integration or WooCommerce webhook delivery.

## WooCommerce connection model

The singleton environment-configured merchant and transport-only sandbox receiver have been removed.
Use the enterprise connection API below for local and production deployments. Previously applied
migrations and historical sandbox receipt rows are retained; no customer records are deleted.

## Operational business APIs

These routes implement the confirmed enterprise workflow. Setup email supports optional SMTP; Power Demand AI inference is opt-in. All business routes require a current Bearer session with password setup completed. The two public submission routes instead require `X-API-Key`; the setup endpoint uses a single-use token in its JSON body. Every route rechecks enterprise, role and object scope. Platform Admin/Staff cannot read production transactions, alerts or investigation reports. Investigators use assigned-case routes only. Responses containing business data or one-time credentials use `Cache-Control: no-store`.

### Provisioning and personnel

| Method | Route | Contract |
| --- | --- | --- |
| POST | `/api/v1/workspaces` | Platform Admin creates enterprise + initial SME Admin atomically. Required fields: `enterpriseName`, `workspaceKey`, `contactName`, `contactEmail`, `contactPhone`, `adminUsername`, `adminName`, `adminDeliveryEmail`. Returns 201 `{enterprise, administrator}`. |
| POST | `/api/v1/auth/setup` | Public `{token, password, confirmation}`; 200 with `{workspaceKey, loginPath}` on success. Password is 12+ characters and at most 72 UTF-8 bytes. Invalid, expired, consumed, revoked or disabled-account tokens return 400. |
| GET/POST | `/api/v1/workspaces/{workspaceId}/personnel` | Onboarding-role scoped reads. Assigned Staff alone creates Operator/Investigator using `{username, displayName, contactEmail, role, confirmationReference, requester}`. SME Admin cannot create personnel. |
| PATCH | `/api/v1/workspaces/{workspaceId}/personnel/{memberId}` | Own SME Admin sends `{version, role, lock, confirmationReference}`. Only Operator/Investigator roles are permitted. Role changes require reassignment of open-case responsibilities; locking remains immediate and revokes existing sessions. |
| GET | `/api/v1/workspaces/{workspaceId}/personnel/{memberId}/history` | Scoped account events with actor, requester/reference, role, enabled status, version and time; no password or token. |
| POST | `/api/v1/workspaces/{workspaceId}/personnel/{memberId}/setup-request` | Authorized provisioning role sends `{version}`. Queues delivery and immediately invalidates the previous link. |
| POST | `/api/v1/workspaces/{workspaceId}/personnel/{memberId}/setup-delivery` | Authorized provisioning role sends `{version}`. Attempts delivery through `SetupMailSender`; disabled SMTP or provider failure returns 503 and retains pending state. |
| GET/PUT | `/api/v1/workspaces/{workspaceId}/personnel/{memberId}/field-permissions` | Own SME Admin reads/replaces explicit sensitive-field grants; PUT `{version, fields:["contact"]}`. Fields must be declared sensitive. Reload personnel metadata for its new version after a write. Grants do not grant SME Admin plaintext access. |
| POST | `/api/v1/workspaces/{workspaceId}/personnel/administrator-replacement` | Platform Admin sends `{previousAdminId, version, username, displayName, deliveryEmail, confirmationReference}`. Successful new setup-mail delivery is required before revoking the previous administrator. Delivery failure rolls back replacement and retains old access. |

Internal usernames are `<username>@<workspaceKey>.fg`; the separately supplied delivery address is mandatory and is not inferred from that identifier or enterprise email. A provisioned account has an unguessable internal password and `setupPending=true`, so ordinary login is unavailable until setup succeeds. Raw setup tokens are never returned by an API or stored in the database. Delivery generates a cryptographically random token, stores only its SHA-256 verification hash, and starts its 24-hour lifetime; a resend request first clears the old hash. Token consumption and session revocation are atomic. `SetupMailSender` uses SMTP only when explicitly enabled; otherwise it returns 503. The default automated suite captures synthetic messages and does not prove real inbox delivery. Account unlocking, recovery and administrative deletion have no inferred endpoints.

### Enterprise invitation contract for frontend integration

The confirmed enterprise flow is **create account → email username + setup link → recipient chooses a password → normal login**. Do not email or display a generated password, or route a new invitation through the login-then-initial-password form.

1. Creation/provisioning returns safe personnel metadata with `setupPending=true` and `deliveryStatus=PENDING`; it does not automatically send an email. An authorized actor explicitly calls setup-delivery with the current version. A successful SMTP submission changes delivery status to SENT, which is not proof that password setup is complete.
2. The public FE page `/setup-password` reads `#token=...`, removes the fragment from browser history and keeps the token only for this setup interaction. It must be accessible without login and must not send the token to analytics, logs or ordinary login endpoints.
3. Ask only for a new password and confirmation. POST `{token,password,confirmation}` to backend `/api/v1/auth/setup`; no current/temporary password or Bearer token is needed. The FE provides the public page and same-origin `/api/auth/setup` bridge for this request. Passwords require 12+ characters and at most 72 UTF-8 bytes.
4. HTTP 200 completes setup, consumes the token and clears both `setupPending` and `mustChangePassword`. The JSON response supplies login navigation context from the verified account, for example `{"workspaceKey":"miumartdemo","loginPath":"/login"}`. Combine this subdomain label and path with the frontend's configured enterprise domain, scheme and port to navigate to `http://miumartdemo.localhost:3000/login` locally. Do not append the label to the current hostname or accept an arbitrary return URL from the request. Platform accounts, if provisioned for setup, return `workspaceKey: null` and `loginPath: "/platform/login"` on the configured platform portal. The response uses `Cache-Control: no-store` and contains no password, token or JWT. It does not log the recipient in or activate the enterprise. First login uses the password just chosen and must not force a second password change.

This changes the previous HTTP 204 contract. The dashboard's same-origin setup bridge and client currently expect 204; they must be updated separately to forward/read the 200 JSON response before automatic navigation works. This backend change does not implement browser navigation. Invalid tokens return no login context. Current-password changes and forgot-password recovery keep their existing response contracts.
5. Invalid, expired, consumed or revoked tokens return 400 without authenticated access. Authorized resend is setup-request followed by setup-delivery using the refreshed version; the request immediately invalidates the old link. There is no anonymous resend endpoint. Disabled accounts cannot complete setup.
6. The same link flow applies to initial SME Admin, Operator, Investigator and administrator replacement. Replacement retains its existing successful-provider-submission gate before old access is revoked. Existing bootstrap/legacy accounts with `mustChangePassword=true` still use `/auth/initial-password` after login; ordinary later changes use `/auth/password` with current-password verification.

The current FE provides `/setup-password` and its setup bridge separately from the legacy initial-change screen and current-password form. Keep those existing forms for their supported account types. Personnel onboarding should read `setupPending`, `deliveryStatus` and `setupExpiresAt` from personnel metadata rather than treating the legacy `mustChangePassword` flag as an instruction to email a password. An absent FE route produces 404 before the setup API is called; changing the backend token validation cannot repair that page.

### Forgot/reset password and personnel lifecycle

Migration V26 adds credential revisions, soft-deletion metadata, reset challenges, an independent recovery-email outbox and value-free recovery events. V1-V25 are unchanged. Recovery events support platform accounts with a nullable workspace reference; the existing enterprise audit table and its tenant restrictions are unchanged.

| Method | Route | Contract |
| --- | --- | --- |
| POST | `/api/v1/auth/forgot-password` | Public `{loginName, portal, workspaceKey}`. `portal` is `ENTERPRISE` with a readable `workspaceKey`, or `PLATFORM` with no key. Returns the same 202 message for eligible, unknown, wrong-scope, locked, deleted, setup-pending and contact-less accounts. The response never includes a token, delivery result or an existence flag. Invalid shapes/properties return 400. |
| POST | `/api/v1/auth/reset-password` | Public `{token, password, confirmation}`. The token is a 43-character URL-safe random secret. A valid, unexpired single-use token and a different matching password (12+ characters, at most 72 UTF-8 bytes) return 204. Invalid, consumed, superseded or expired requests return a generic 400. All previous server sessions are revoked atomically; the response does not log the user in. |
| POST | `/api/v1/workspaces/{workspaceId}/personnel/{memberId}/unlock` | Own SME Admin sends `{version, confirmationReference}` for a locked Operator/Investigator. Stale versions return 409; other enterprises receive 404 and other roles 403. Historical sessions and sensitive-field grants are not restored. An invitation still awaiting setup returns `setupPending=true`, `deliveryStatus=PENDING`; Staff must issue/deliver a fresh setup link. |
| DELETE | `/api/v1/workspaces/{workspaceId}/personnel/{memberId}` | Own SME Admin sends a JSON body `{version, confirmationReference}`. The Operator/Investigator must already be locked and have no assigned non-closed cases; otherwise 409. Returns safe personnel metadata including `deletedAt`. Repeating deletion with the current version is a no-op. Deleted accounts cannot be unlocked, changed or used for login/recovery. |

These administrative actions are limited to Operator/Investigator accounts. They do not allow deleting the acting SME Admin, restoring a replaced administrator, deleting platform accounts or granting new administrative powers. The existing Platform Admin administrator-replacement flow remains the way to change an enterprise administrator. Platform Admin and Staff do not acquire the SME Admin's personnel unlock/delete rights.

Deletion is logical: credentials are unusable and the account is omitted from the ordinary member directory, while personnel metadata/history retains the tombstone. Existing cases, reports, actor references, identity/contact metadata and audit records are preserved. Login names stay reserved; deletion does not permit identifier reuse, anonymize retained history, erase business data or provide an undelete operation. Locking remains immediate even when cases are assigned, so an Operator can reassign those cases before deletion.

Forgot-password requests only queue mail; they do not change credentials or revoke current sessions. The account must be enabled, password-ready, not deleted, have a configured contact email and match the requested portal/workspace. Bootstrap/legacy platform accounts without a configured contact email require administrator-assisted recovery; the service never guesses that an internal login name is a mailbox. Initial invitations still use `/auth/setup`, not this recovery flow.

Eligible requests are serialized per account and limited to one accepted request per 60 seconds and five per fixed one-hour window. Limited requests retain the same generic 202 response without invalidating the current link. Each newly accepted request invalidates the previous token and supersedes older queued link deliveries. New requests and credential/access revisions also prevent an earlier link from becoming usable after a password change, role change, lock or unlock. Unknown/ineligible requests do not create mail jobs. SMTP is performed asynchronously so a provider timeout does not expose account existence through the public response; deployment-wide HTTP abuse controls remain a separate operational concern.

Recovery email is independently enabled:

```properties
MAIL_ENABLED=true
MAIL_RESET_DISPATCH_ENABLED=true
MAIL_RESET_URL=https://your-dashboard.example/reset-password
MAIL_PORTAL_URL=https://your-dashboard.example/fraud
```

Dispatch is paused by default and disabled in the test profile. The worker polls every 10 seconds, up to 20 due jobs per poll, with a separate transaction and per-account lock for each delivery. A link job older than one hour is cancelled; transient delivery failures retry up to five total attempts with bounded exponential delay. Locked/deleted/setup-pending accounts and superseded jobs are cancelled before link delivery. Tokens are generated at dispatch, only SHA-256 hashes are persisted, and links expire 30 minutes after submission. SMTP acceptance is not proof of inbox delivery. As with setup email, an acceptance followed by database failure can leave an unusable emailed link; ambiguous provider failures can result in duplicate messages. Request a new link rather than treating a missing acknowledgement as proof that nothing was delivered.

After a successful reset, a separate `PASSWORD_CHANGED` job notifies the configured contact that the password changed and older sessions were revoked. A confirmation-email failure never rolls back or repeats the reset. Both messages use the shared FraudGuard HTML layout and plain-text alternative; they never include a password. Token links use `<MAIL_RESET_URL>#token=<token>` and must not be logged. The configured URL must end in `/reset-password`, use HTTPS outside loopback and contain no credentials, query or fragment. Public recovery responses use `Cache-Control: no-store` and `Referrer-Policy: no-referrer`.

**Frontend handoff:** These are backend APIs only. Add the public forgot-password form and `/reset-password` page in a separately authorized dashboard task; the page must read the URL fragment, remove it from browser history and POST the token/password/confirmation without logging them. Do not present the email link as a completed browser flow until that page is integrated. No frontend files are changed by this backend slice.

`AccountRecoveryIT` uses HTTP/JWT and isolated PostgreSQL to check generic/scoped/rate-limited requests, token hashing/expiry/resend/concurrent consumption, password and lock invalidation, revoked sessions, platform recovery, asynchronous delivery failure, scoped/versioned unlock, pending-invitation behavior and deletion/reassignment/history preservation. `SmtpPasswordResetMailSenderTest` checks UTF-8 alternatives, shared layout, escaping, fragment links, confirmation safety, destination validation and sanitized provider failure using only mock SMTP. The implementation follows the [OWASP forgot-password guidance](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html).

### SMTP setup email

The optional adapter uses Spring Boot Mail with authenticated SMTP, required STARTTLS, certificate hostname verification and bounded 5-second connect/read/write timeouts. Gmail defaults are `smtp.gmail.com:587`. Configure only the ignored local `backend/.env` or deployment secrets:

```properties
MAIL_ENABLED=true
MAIL_USERNAME=<sender Gmail address>
MAIL_PASSWORD=<Google App Password, without grouping spaces>
MAIL_SETUP_URL=http://localhost:3000/setup-password
# Optional SMTP provider overrides:
MAIL_HOST=smtp.gmail.com
MAIL_PORT=587
```

Use an App Password after enabling Google two-step verification, not the Google account login password. Do not commit these values or enable mail protocol/body logging. Outside loopback development, `MAIL_SETUP_URL` must be HTTPS and end with `/setup-password`, without user information, query or fragment. The sender address equals the configured authenticated username. Startup rejects unsafe URL/sender configuration when enabled. Email uses UTF-8 multipart alternatives: branded HTML with inline styles and a plain-text fallback. All outgoing emails use the shared HTML layout `src/main/resources/templates/email/fraudguard.html` through `FraudGuardMailTemplate`, with type-specific headings, text and action links plus a UTF-8 plain-text alternative. This also applies to the opt-in SMTP smoke email. The setup email retains its own account/security copy; it has a FraudGuard header, account identifier, setup button, expiry/security copy and footer, with no external fonts, images or tracking resources. Dynamic account text and links are HTML-escaped. Both alternatives include the internal login name plus `<MAIL_SETUP_URL>#token=<token>`, never a password. The fragment keeps the token out of web-server access logs. FE implements `/setup-password`, reads the fragment, removes it from browser history, and submits `{token,password,confirmation}` through its same-origin `/api/auth/setup` bridge to backend `/api/v1/auth/setup` without logging the token. The login name includes the enterprise workspace key; frontend login must retain its existing enterprise-domain routing contract.

Provisioning still returns PENDING rather than automatically emailing on account creation. Call the authorized setup-delivery endpoint with the current version; resend remains setup-request followed by setup-delivery. SMTP success means the provider accepted the message, not confirmed inbox delivery. Failure returns a fixed 503 without provider exception details and rolls back the account's token/status update. Automatic retries, bounce tracking and durable email dispatch are not implemented. Sending is synchronous inside the existing provisioning transaction: an SMTP acceptance followed by database/commit failure can leave an unusable emailed link; an ambiguous SMTP timeout may also have delivered the message. Request a new link rather than treating these situations as proof of no delivery. Replacement retains the previously agreed provider-acceptance gate; it does not prove the recipient has opened or used the new link.

`SmtpSetupMailSenderTest` checks HTML/text MIME alternatives, UTF-8 content, escaped dynamic values, token placement, header/address restrictions, URL validation and sanitized provider failure. It writes a synthetic, nonfunctional HTML preview to ignored `target/email-preview/account-setup.html`; this is the actual rendered production template with test-only identifiers and token. Normal `clean verify` never sends real emails. The explicitly selected smoke check below reads the ignored local settings and sends exactly one test message to `MAIL_USERNAME` itself, without a setup token or password. Run it only when intending to send that message; SMTP acceptance alone does not prove receipt:

```powershell
.\mvnw.cmd '-Dtest=SmtpLiveCheck' test
```

Provider references: [Spring Boot Mail](https://docs.spring.io/spring-boot/3.3/reference/io/email.html), [Gmail SMTP/TLS](https://developers.google.com/workspace/gmail/imap/imap-smtp), [Google App Passwords](https://support.google.com/accounts/answer/185833).

### Documents and rule library

| Method | Route | Contract |
| --- | --- | --- |
| POST/GET | `/api/v1/workspaces/{workspaceId}/documents` | Platform Admin, assigned Staff or own SME Admin uploads a `file` multipart part or lists metadata with `page`/`size`. Named PDF/DOCX/TXT/PNG/JPEG attachments are limited to 2 MiB. Bytes and filename are encrypted; no parsing, AI analysis or inline rendering is performed. |
| GET | `/api/v1/workspaces/{workspaceId}/documents/{id}/content` | Same scoped roles download an opaque attachment with `nosniff`; production roles cannot use onboarding documents. |
| POST/GET | `/api/v1/workspaces/{workspaceId}/rules` | Assigned Staff creates a library entry with `{rule: <Rule>}`; onboarding roles may list/read. Fields must already be declared in a saved draft. |
| GET/PUT/DELETE | `/api/v1/workspaces/{workspaceId}/rules/{id}` | Staff updates `{version, rule}` or logically deletes with `?version=...`. Code is immutable. All condition/type checks reuse the evaluator; a library entry may be disabled. |

Library CRUD never changes drafts, releases or accepted production configuration. FE copies selected rule definitions into a draft, runs JSON/CSV tests and follows release/readiness/approval/acceptance. Historical release snapshots survive later library edits/deletion. Operational processing uses the initially accepted release until the application flow below explicitly replaces it; draft/library edits never switch production.

### Applying configuration after activation

The enterprise stays operational on its existing release while an update is prepared and reviewed. The agreed flow is assigned Implementation Staff preparation/tests/readiness → Platform Admin approval → own-enterprise SME Admin acceptance. Initial handover and activation timestamps remain unchanged; applying an update never restarts or extends Subscription entitlement. V27 adds a separate operating-release pointer and immutable application events. Existing enterprises need no backfill: the initial accepted release is the default.

Staff uses the existing draft, JSON/CSV test, publish and readiness APIs, then submits an application against the currently operational release. At most one application may be pending per enterprise. Platform Admin may approve or return it with a reason. SME Admin may explicitly accept an approved application or request changes with a reason. Only acceptance switches production, under the same enterprise lock used by ingestion.

All routes below are relative to `/api/v1/workspaces/{workspaceId}/configuration`. They require ready authentication and return `Cache-Control: no-store`. Reads allow Platform Admin, assigned Staff and own SME Admin. Operators/Investigators cannot administer configuration.

| Method | Route | Contract |
| --- | --- | --- |
| GET | `/operation` | `workspaceId, activeReleaseId, releaseNumber, activatedAt, appliedAt, lastApplicationId`; 409 before activation. |
| POST | `/applications` | Assigned Staff: `{baseReleaseId, releaseId, confirmationReference}`; 201. Candidate is a different, current, tested and technically ready release in this enterprise. |
| GET | `/applications?page=0&size=20` | Paged applications; maximum page size 100. |
| GET | `/applications/{id}` | Application details, including computed `blockingReason` for pending applications. |
| POST | `/applications/{id}/review` | Platform Admin: `{version, approved, comment?}`; nonblank comment required when returning. |
| POST | `/applications/{id}/changes` | Own SME Admin: `{version, comment}`; allowed while submitted or approved. |
| POST | `/applications/{id}/apply` | Own SME Admin: `{version, accepted:true}`; approved application required. |
| GET | `/applications/{id}/history?page=0&size=20` | Immutable actor/action/version/note/time events, ordered by application version. |

Application details contain `id, workspaceId, version, baseReleaseId, releaseId, status, confirmationReference, submittedBy/At, reviewedBy/At, appliedBy/At, blockingReason`. States are `SUBMITTED → APPROVED → APPLIED`; `RETURNED`, `CHANGES_REQUESTED` and `SUPERSEDED` are terminal. A returned application needs a new submission and full review. Changed definitions need fresh tests, publication and readiness. Repeating an applied request with its current version is a no-op, even after a later release was applied. Stale versions return 409.

Submission, approval and application recheck the base release, draft/specification revisions, evaluator version and readiness Staff's current assignment. Blocking codes are `BASE_RELEASE_CHANGED`, `DRAFT_CHANGED`, `SPECIFICATION_CHANGED`, `EVALUATOR_CHANGED`, `READINESS_REQUIRED` and `READINESS_REVOKED`. A new eligible submission may supersede a stale pending application; a valid pending application cannot be silently replaced. Events and enterprise audit metadata commit with each transition. Inputs return 400 when invalid; role denial returns 403, invisible resources 404 and unmet workflow gates 409.

New individual submissions and new imports use the accepted update. An import already started keeps its captured release for every row, even when acceptance occurs between rows. Existing transaction values, outcomes, attempts and alert links remain unchanged. AI recovery uses the transaction's saved release. JSON retries of an existing business identifier normalize with its saved release before duplicate/conflict checks; new identifiers must follow the current mapping. New uploads use the current CSV mapping, so coordinate sender/template changes when mappings change. There is no automatic historical reprocessing.

Historical transaction views mask fields classified sensitive by either the original or current release. Current-sensitive condition operands are also redacted when reading historical detection evidence, without rewriting stored attempts. Revealing values still requires explicit field grants; configuration changes grant no access. Restoring an old policy requires copying its definition into a fresh draft and repeating tests, readiness, approval and acceptance; there is no shortcut rollback endpoint.

`OperationalWorkflowIT` covers the three gates, unchanged production while pending/returned, stale revisions and superseding, assignment revocation, tenant/role isolation, retained recovery/deduplication, historical redaction and applying between CSV rows.


### Ingestion, protected transaction access and imports

| Method | Route | Contract |
| --- | --- | --- |
| POST/GET | `/api/v1/workspaces/{workspaceId}/ingestion-keys` | Assigned Staff issues `{label}`; the 201 response includes `metadata` and the full `apiKey` exactly once. Onboarding roles may read metadata only. Keys are bound to one enterprise and submission permission. |
| POST | `/api/v1/workspaces/{workspaceId}/ingestion-keys/{keyId}/revoke` | Assigned Staff revokes immediately. Existing keys cannot be retrieved. Overlapping keys support controlled rotation without a seat/key quota. |
| POST | `/api/v1/ingestion/transactions` or `/api/v1/ingestion/webhooks` | Public technical routes requiring `X-API-Key: <one-time-issued-key>` and the JSON envelope below. No read access is granted by this credential. |
| GET | `/api/v1/transactions` and `/api/v1/transactions/{id}` | Own Operator reads redacted transactions and attempt history; list accepts `page`/`size`. Other enterprises receive 404 for object lookups. |
| POST | `/api/v1/transactions/{id}/reveal` | Own Operator sends `{fields:["contact"]}`; every requested field needs an explicit grant. Access history records field names, never decrypted values. |
| GET; POST | `/api/v1/cases/{caseId}/transactions/{id}`; `/api/v1/cases/{caseId}/transactions/{id}/reveal` | Case-scoped transaction read/reveal for an Operator or the currently assigned Investigator. Membership in the case and explicit field grants are checked separately. |
| POST | `/api/v1/transactions/{id}/recover-ai` | Own Operator requests recovery for a fallback transaction within a historical Subscription period. Current expiry does not invalidate that history. Unavailable AI returns 503 without fabricating a new attempt. |
| POST | `/api/v1/imports/csv` | Operator sends `{csv, idColumn, timeColumn}`. Uses the configured file-channel mappings. |
| POST | `/api/v1/imports/excel` | Operator sends multipart `file`, `idColumn`, `timeColumn`; supports a single-sheet `.xls` or `.xlsx`, at most 1 MiB, 200 rows and 100 columns. Formulas/error cells are rejected, never evaluated. Use ISO timestamp text with an offset; do not rely on locale/date formatting or numeric identifiers exceeding Excel precision. |
| GET | `/api/v1/imports` and `/api/v1/imports/{id}` | Operator reads scoped retained progress/counts and safe row outcomes; no raw file/row content is retained. |

Example technical submission envelope (field names inside `payload` remain enterprise-configured):

```json
{
  "transactionId":"payment-123",
  "occurredAt":"2026-12-05T08:00:00Z",
  "payload":{"total":"900000","contact":"sensitive value"}
}
```

The header is authenticated before reading/validating the body and rechecked under the enterprise mutation lock. Inactive enterprises cannot submit. Requests are limited to 256 KiB and one object; duplicate JSON properties and unknown envelope properties are rejected. The immutable accepted mapping normalizes only declared fields. Identity is workspace-scoped across JSON/webhook/file channels; equivalent normalized retries return `DUPLICATE` without another transaction, attempt or alert. Different normalized content or transaction time returns 409 without replacement. Decimal equivalence ignores trailing zeros; envelope time is normalized to UTC microseconds before comparison/storage. Source receipt time/channel do not redefine transaction identity. IDs are stored as keyed HMACs; normalized values are encrypted, and unmapped/original payload fields are discarded.

Successful acceptance/detection/history writes commit together before `PROCESSED` is acknowledged. This implementation runs detection synchronously; it does not return a fabricated asynchronous completion. `Receipt` contains transaction UUID, status/duplicate flag and safe detection metadata. File submissions also run synchronously with one transaction per row. Structural/header failures reject before processing; invalid/conflicting rows retain safe outcomes while valid rows commit. Batches persist `PROCESSING` progress during the request and `COMPLETED` totals afterward. Permission/system failures stop processing and mark the batch FAILED when database access remains available, rather than labeling infrastructure failure as invalid customer data; earlier row commits remain queryable and retry safely deduplicates them. A process/database outage can leave PROCESSING; re-uploading the original file is safe because transaction identity remains durable. No durable raw import-file store/background worker is added.

The production `/ingestion/webhooks` route uses this same envelope/key contract. It is not the native WooCommerce HMAC protocol and does not infer payment collection from an order-created event. Native WooCommerce uses the separate enterprise connection/signature contract documented below; the old transport-only sandbox receiver has been removed.

### Detection, cases, reports and events

| Method | Route | Contract |
| --- | --- | --- |
| GET | `/api/v1/alerts` and `/api/v1/alerts/{id}` | Own Operator/SME Admin reads safe alert evidence. Investigators receive related transaction access through assigned cases. |
| POST/GET | `/api/v1/cases` | Operator creates `{title, description, alertIds:[...]}` only with an active Subscription and unused AI Alerts from the same enterprise; all selections validate atomically. Operator/SME Admin lists own cases; Investigator lists assigned cases only. |
| GET | `/api/v1/cases/{id}` | Scoped case detail; platform roles cannot read it. |
| POST | `/api/v1/cases/{id}/assignment` | Operator sends `{version, investigatorId, note}` for an enabled password-ready Investigator. |
| POST | `/api/v1/cases/{id}/start` | Operator sends `{version, note}` to investigate directly. |
| POST/GET | `/api/v1/cases/{id}/reports` | Assigned investigating user submits `{version, findings, proposedConclusion}`; submitted versions are immutable. Authorized case readers may read report history. |
| POST | `/api/v1/cases/{id}/review` | Operator sends `{version, approved, conclusion, note}`. Approval requires explicit final conclusion; rejection preserves the report and returns the case to investigation. |
| GET | `/api/v1/cases/{id}/history` | Scoped state/assignment/report/review history with actor and version. |
| GET | `/api/v1/reporting/overview` | Own Operator/SME Admin receives current plan and transaction/detection/case counts; no synthetic dashboard statistics. |
| GET | `/api/v1/reporting/cases/{caseId}/export.csv` | Authorized case reader exports retained report versions, without transaction payloads; cells are quoted and spreadsheet formula prefixes escaped. |
| GET | `/api/v1/notifications` | Current account's own in-app notifications only, with `page`/`size`. Notifications contain a fixed kind/reference, not payloads or report text. |
| POST | `/api/v1/notifications/{id}/read` | Marks only an owned notification read; repetition preserves the original read time. |
| GET | `/api/v1/audit-events` | Own SME Admin reads paginated operational metadata; no payloads, credentials or decrypted values. Detailed account/workspace/configuration/case histories remain in their owning modules. |

Free executes rules. Subscription uses the AI HTTP adapter first when the persisted global connection switch is enabled; an unconfigured provider, disabled switch, invalid model input, provider error or timeout produces `RULE_FALLBACK`. The Power Demand wire contract and CSV input are documented in [the AI service handoff](../ai-service/README.md). Available AI normal results do not also run rules. One enabled rule match and multiple matches both mean `ABNORMAL`, with one Rule Alert containing all matching explanations and comparison operands. Operands for sensitive fields are redacted even when the alert is visible. Rule alerts never open cases automatically. Recovery preserves prior attempts and reconciles one AI attempt/alert per stored transaction. Tests supply synthetic AI results through the adapter; there is no production API that lets a browser declare itself an AI result.

Cases follow `OPEN → INVESTIGATING → PENDING_REVIEW → CLOSED`; requested additional work returns to `INVESTIGATING`. Assignment is separate from the final conclusion. Confirmed codes are `CONFIRMED_FRAUD`, `ABNORMAL_LEGITIMATE`, `FALSE_ALERT`, `INSUFFICIENT_EVIDENCE`; none automatically becomes a training label. Expiry prevents new cases but does not prevent authorized completion/reports/review of existing cases. Closed-case reopening is not inferred. Case narratives, reports and history notes are encrypted at rest; all read/export operations still enforce enterprise/assignment scope. Notifications and operational audit records share the business transaction, so failure cannot acknowledge a half-recorded action.

### Alert follow-up, findings, enterprise reports and operations

These additive APIs implement the remaining non-AI slices of SRS 3.11.3, 3.12.4, 3.13.3-4, 3.14.2 and 3.15.1. Existing clients remain compatible; alert responses now also contain `version` and `flagged`. V22 adds alert review state/history, V23 stores immutable aggregate reports, and V24 adds a durable business-email outbox. V1-V21 are unchanged.

| Method | Route | Contract |
| --- | --- | --- |
| PUT | `/api/v1/alerts/{id}/review` | Own Operator sends `{version, flagged}` for a Rule Alert. Stale versions return 409; AI Alerts reject this action. An unchanged flag is a no-op. Evidence never changes. |
| GET | `/api/v1/alerts/{id}/review-history` | Own Operator/SME Admin reads paginated actor, version, flag and timestamp metadata with `page`/`size`. No plaintext or free-form review notes. |
| POST | `/api/v1/cases/{id}/notes` | Currently assigned investigating Operator/Investigator sends `{version, findings, transactionIds:[]}`. Findings are at most 20,000 characters; at most 100 transaction references must already belong to the case. Saves an immutable encrypted `FINDINGS_SAVED` event and increments the case version without submitting a report. Existing case work remains allowed after plan expiry. |
| POST | `/api/v1/reporting/reports` | Own Operator/SME Admin sends `{from, to, category}`. UTC instants define `[from,to)`, at most 366 days; `category` is `DETECTION`, `INVESTIGATION` or `ALL`. Returns 201 with a persisted `COMPLETED` aggregate snapshot, criteria, creator and timestamp. Generation is synchronous and atomic; errors never create a successful report. |
| GET | `/api/v1/reporting/reports/{id}` | Same enterprise reporting roles read the immutable snapshot after a fresh authorization check. An empty result contains zero counts. |
| GET | `/api/v1/reporting/reports/{id}/export.csv` | Same roles download quoted, formula-safe aggregate CSV after another access check. No transaction payloads, findings or sensitive-field values. |
| GET | `/api/v1/platform/operations?from=...&to=...` | Platform Admin only, at most 31 days. Returns retained import status counts and detection-source counts for records created in `[from,to)`, plus current enterprise activation/onboarding totals. Query success establishes database availability at observation time; AI remains `UNKNOWN` without a live probe. Email status means configured/paused/disabled, not provider health. |

`GET /cases/{id}/history` returns saved findings in the encrypted event's authorized `note`, encoded as JSON containing `findings` and `transactionIds`. Arbitrary attachment URLs are not accepted as evidence. Saving findings does not modify previously submitted report versions.

Enterprise report counts use transaction **acceptance** time, detection **attempt creation** time and case **opening** time, respectively. Recovery attempts are counted separately. `currentlyClosedCases` means cases opened in the requested period that are closed at generation time; it is not a count of historical closing transitions. Repeatable-read generation keeps the aggregate snapshot consistent. This release supports aggregate counts and CSV, not unconfirmed custom columns or formats.

Operations exposes up to 1,000 recent HTTP failures handled by this instance, with generated `X-Request-ID` correlation references, time, fixed category and status only. It never retains paths, query strings, request/response bodies, exception text or account identities. This bounded telemetry resets on restart, is not shared across replicas, and is explicitly labeled with its start time and coverage limits. Database outages can prevent the endpoint itself from returning. No absent probe is reported healthy.

### Investigation frontend lookup contract

Both lookups require the existing bearer session and return `Cache-Control: no-store`.
The enterprise comes from the verified session; neither endpoint accepts a workspace override.
These are additive endpoints; existing case responses and directory permissions are unchanged.

| Method | Route | Response and access |
| --- | --- | --- |
| GET | `/api/v1/cases/{id}/investigators` | Operator only, for an existing case in the same enterprise. Returns a JSON array of `{id, displayName}`. Includes only enabled, non-deleted, setup-complete Investigators from that enterprise, using the same eligibility predicate as assignment. An empty selection returns `[]`. No email, login name or personnel administration metadata is returned. |
| GET | `/api/v1/cases/{id}/alerts` | Operator/SME Admin in the same enterprise, or the currently assigned Investigator. Returns only alerts linked to this case, using the existing safe alert DTO: `{id, transactionId, attemptId, source, rules, createdAt, version, flagged}`. Sensitive rule operands remain redacted; transaction payloads are not included. |

Example assignment selection response:

```json
[{"id":"11111111-1111-4111-8111-111111111111","displayName":"Investigator name"}]
```

Example case alert response (AI alert with no rule evidence):

```json
[{"id":"22222222-2222-4222-8222-222222222222","transactionId":"33333333-3333-4333-8333-333333333333","attemptId":"44444444-4444-4444-8444-444444444444","source":"AI","rules":[],"createdAt":"2026-12-01T00:00:00Z","version":0,"flagged":false}]
```

Frontend flow: the Operator loads eligible Investigators for the case, then submits the selected
`id` as `investigatorId` with the current case `version` and a `note` to the existing
`POST /api/v1/cases/{id}/assignment`. Assignment revalidates eligibility; refresh the selection
if an account was locked or changed after loading. On opening an assigned case, the Investigator
loads its alerts and uses each returned `transactionId` with
`GET /api/v1/cases/{id}/transactions/{transactionId}`. Sensitive-field reveal still requires
the separate field grant and existing `/reveal` operation. Do not use the global `/alerts/{id}`
endpoint for Investigator access.

Missing/invalid authentication returns 401; forbidden roles or mandatory password change return
403. A missing/foreign case or an Investigator without the current assignment receives 404.
After reassignment the previous Investigator immediately loses lookup access. These reads do
not require an active Subscription, so existing authorized case work remains available after
expiry. Candidate listing does not promise that the case is assignable: the existing assignment
operation still validates case status (OPEN/INVESTIGATING), version and current target eligibility.

### Durable business email delivery

New in-app notifications create a matching outbox entry in the same business transaction. Historical notifications are not backfilled or emailed. External sending runs separately after commit, using the account's current configured contact email, never its internal login identifier. Disabled or setup-pending recipients cancel delivery. Business messages use the shared blue FraudGuard layout, with a human-readable event label, notification UUID and configured portal URL. `ALERT_CREATED` emphasizes “Phát hiện giao dịch bất thường” in red within the content; investigation labels use blue for assignment/start, amber for pending review, red for additional work, and green for saved findings/closure. Only content labels change color; the header accent and action button stay blue. Colors describe the event or workflow state, not fraud severity or a legitimate transaction conclusion. This highlights an abnormal transaction without assigning a severity or confirming fraud; opening the portal requires normal authentication.

Investigation emails have event-specific Vietnamese subjects, headings and instructions in both HTML and plain text. They contain only notification metadata and the configured portal link; case titles, descriptions, findings, reviewer notes, conclusions and report attachments are never copied into email. The portal rechecks the recipient's current permissions. A delayed assignment email describes a recorded event and asks the recipient to check their current assignment; it does not grant continuing case access.

| Investigation event | Email recipient | Message/action |
| --- | --- | --- |
| `INVESTIGATOR_ASSIGNED` | The newly assigned Investigator | Check the current assignment and authorized case in the app. |
| `SELF_INVESTIGATION_STARTED` | The Operator investigating directly | Continue investigation and prepare the report in the app. |
| `FINDINGS_SAVED` | The currently assigned investigating user | Findings were saved; saving findings is separate from submitting a report. |
| `REPORT_SUBMITTED` | Enabled Operators in the same enterprise | A report was submitted in the app; sign in to read and review it or request additional work. The email does not contain or attach the report. |
| `ADDITIONAL_WORK_REQUESTED` | The currently assigned investigating user | Read the request, update findings and resubmit the report in the app. |
| `CASE_CLOSED` | The currently assigned investigating user | Sign in to read the official conclusion and handling history. |

Each committed event queues its notification/outbox records atomically. Rejected or stale operations do not queue another email. Delivery retries use the existing event and never repeat case transitions. A disabled or setup-pending recipient is checked again and cancelled before SMTP dispatch. The current event recipients are unchanged; this slice adds tailored email copy and recipient/delivery regression coverage.

Reuse the SMTP settings above, then explicitly enable background dispatch in ignored local/deployment configuration:

```properties
MAIL_ENABLED=true
MAIL_BUSINESS_DISPATCH_ENABLED=true
MAIL_PORTAL_URL=https://your-dashboard.example/fraud
```

`MAIL_PORTAL_URL` must use HTTPS except on loopback, without credentials, query or fragment. Dispatch is paused by default, including automated tests; enabling it can send pending business notifications. The scheduler checks every 30 seconds, processes at most 20 due deliveries per poll, and serializes each delivery under its own database lock/transaction. Failures retry up to five total attempts with bounded exponential delay, then remain `FAILED`. Provider errors are replaced by a fixed failure code. SMTP acceptance is `SUBMITTED`, not proof of inbox delivery. An SMTP acceptance followed by database failure can cause a duplicate email on retry; business effects are never replayed.

| Method | Route | Contract |
| --- | --- | --- |
| GET | `/api/v1/notifications/{id}/email` | Recipient only reads version, status, attempts, next attempt, submission time and safe failure code. Other recipients/enterprises receive 404. |
| POST | `/api/v1/notifications/{id}/email/retry` | Recipient sends `{version}` for a `FAILED` delivery. Resets the bounded retry cycle; stale versions return 409. Cannot override contact address, message content or business outcome. |

### Enterprise WooCommerce connections: backend contract

Connections are persisted per enterprise, with independent generated HMAC signing secrets encrypted
under tenant/connection-bound AES-GCM context. A shop is configured through authenticated APIs, not
server environment variables. The existing REST ingestion keys remain separate, verification-only
credentials for generic REST clients; native WooCommerce uses its connection signature and does not
require a recoverable plaintext ingestion key. Do not expose either credential in logs or URLs.

**Management permission:** assigned Implementation Staff can create connections, enable/disable them
and rotate secrets. Platform Admin, assigned Staff and own-enterprise SME Admin may read safe metadata.
Operator/Investigator cannot manage or inspect connection credentials. Every operation resolves the
current session, enterprise and Staff assignment on the server. Management responses use
`Cache-Control: no-store`; no browser-supplied role or workspace identity grants permission.

All management routes below have prefix `/api/v1/workspaces/{workspaceId}/woocommerce-connections`:

| Method | Suffix | Input and response |
| --- | --- | --- |
| POST | (collection) | `{label, sourceUrl}`; 201 `{connection, secret}`. Label is nonblank, at most 120 characters; source at most 500. The generated 32-byte random secret is returned only in this response. |
| GET | (collection) | `?page=0&size=20`, maximum 100. Returns a JSON array of safe connection metadata for this enterprise. |
| GET | `/{id}` | Returns safe connection metadata. No plaintext secret, ciphertext or ingestion key is returned. |
| POST | `/{id}/status` | `{version, enabled}`; 200 saved metadata. Disabling immediately rejects new deliveries; re-enabling keeps the same connection identity. |
| POST | `/{id}/rotate-secret` | `{version}`; 200 `{connection, secret}` with a new one-time secret. The old secret immediately stops working. Update both shop webhooks before sending again. |

Connection metadata is `{id, workspaceId, label, sourceUrl, webhookUrl, version, enabled, state,
createdBy, createdAt, updatedAt, lastPingAt, verifiedAt, lastReceivedAt, lastOutcome}`.
Timestamps are nullable UTC instants where an event has not occurred. Configuration `version`
increments on secret rotation or enabled-state changes; deliveries/pings do not invalidate it.
Repeating the same enabled state at the current version is a no-op. Stale versions return 409.
Missing/invalid authentication returns 401; forbidden roles return 403; inaccessible enterprises,
unassigned Staff or foreign/missing connection IDs return 404. Concurrent duplicate shop creation
returns 409. There is one stable connection per canonical shop URL per enterprise, without a delete
or arbitrary source-edit operation: reuse, disable or rotate it so repeated orders keep their identity.

Example creation:

```json
{"label":"MiuMart","sourceUrl":"https://shop.example/"}
```

The response's `connection.webhookUrl` is the delivery URL to copy into WooCommerce; `secret` goes
into its Secret field. It is not an API key or a login password. Do not persist the one-time secret in
browser storage. Metadata reloads never recover it; rotate if the integration contact loses it.

**Receiver:** `POST /api/v1/ingestion/woocommerce/{connectionId}` is a public technical route.
An enabled connection is resolved from the database. The body is limited to 256 KiB; duplicate JSON
keys, trailing JSON and nesting over 20 levels are rejected. Native JSON delivery requires
`X-WC-Webhook-Signature` (Base64 HMAC-SHA256 of exact body bytes), `X-WC-Webhook-Source` exactly matching
the canonical `sourceUrl`, and topic `order.created` or `order.updated`. Invalid signatures return
401, invalid source/topic/order data 400, unknown/disabled connection 404 and oversized body 413.
Neither source URL nor a guessed connection ID substitutes for a valid signature. Shop URLs are
never fetched by the backend.

| State | Meaning |
| --- | --- |
| `AWAITING_SETUP` | Enabled, no setup ping or successful signed delivery since creation/rotation. |
| `REACHABLE_UNVERIFIED` | An unsigned native setup ping reached the endpoint; shop identity is not verified. |
| `VERIFIED` | A signed, valid order event was successfully handled using the current secret. This records evidence of a past delivery, not continuous shop/provider health. |
| `DISABLED` | Further setup pings and order deliveries are rejected. Historical timestamps remain available. |

Native setup uses a form body containing exactly one positive `webhook_id`. Query parameters,
duplicate IDs and extra fields are rejected. Response is `200 {"status":"PING_ONLY"}`. It updates
`lastPingAt` only and never creates a transaction, runs detection or marks the shop verified.
Once verified, a later unsigned ping cannot downgrade the connection. Rotation clears current
verification and ping evidence; `lastReceivedAt`/`lastOutcome` retain the last successful historical
handling. There is no API that fabricates a verified state by sending a backend-generated self-test.

Only signed `processing`/`completed` orders with a real `date_paid_gmt` enter ingestion. Unpaid,
cancelled and refunded events return `IGNORED_NOT_PAID` without creating transactions; this can verify
transport before onboarding activation. Paid events still require activation and the accepted JSON
mapping. This trusts the signed shop's payment timestamp; COD status alone is not payment proof and
VNPay payments for FraudGuard subscriptions do not establish shop-order payment.

The base allowlisted payload is `{total, currency, paymentMethod}`. Declare/map the fields needed by
the accepted configuration, e.g. `amount` from `/total`. Native paid orders additionally expose:

| Mapping path | Signed shop data / calculation |
| --- | --- |
| `/gross_amount`, `/discount_amount` | Sum of line subtotals; gross minus sum of line totals, excluding tax. |
| `/shipping_amount`, `/tax_amount`, `/fees_amount` | Shipping total, total tax (including shipping tax once), and sum of signed fee totals. |
| `/total_qty`, `/max_sku_qty` | Positive integer quantities summed across lines; largest quantity grouped by exact SKU, falling back to product/variation IDs. |
| `/discount_pct` | Discount / gross * 100, rounded to eight decimal places; zero when gross is zero. |
| `/abs_total_delta` | Absolute difference between order total and gross - discount + shipping + fees + tax. |
| `/customer_type` | `guest` for `customer_id=0`, otherwise `registered`. |
| `/recipient_mismatch` | Billing/shipping first and last names differ after Unicode, case and whitespace normalization. Missing, null or blank name parts omit this value. |
| `/wholesale_approved`, `/promo_approved`, `/gift_confirmed` | Boolean or `yes`/`no` order metadata `_fraudguard_wholesale_approved`, `_fraudguard_promo_approved`, `_fraudguard_gift_confirmed`. Missing means `false`; malformed/duplicate approvals are rejected. |

Numeric context uses plain decimal strings. Native line items require valid amounts, quantities,
shipping, tax and fee arrays; malformed context is rejected rather than filled with invented zeros.
Three-field payloads without line items remain supported for three-field mappings. Protect approval
metadata in the merchant backend so only authorized shop staff can set it; never copy customer notes
or checkout input into approvals. A valid shop signature does not prove who authored its metadata.
No checkout approval controls are added by this change. Raw names, addresses, billing/contact details,
unmapped order fields and raw order bodies are discarded. `date_paid_gmt` is interpreted as UTC;
amount, currency, payment method and positive order ID are validated before ingestion. The response
is `{status, transaction}` with `PROCESSED`/`DUPLICATE` and the existing safe receipt, or
`IGNORED_NOT_PAID` with `transaction: null`.

Transaction identity is `woocommerce:<stable connection UUID>:<order ID>`. Secret rotation and
pause/resume keep this identity. Equivalent retries use the existing transaction; conflicting paid
times or mapped values return 409 without replacement. Enterprise and connection locks use one
consistent order for deliveries and management to serialize concurrent rotation, disable and
retries. Connection evidence commits with successful handling; failures do not acknowledge business
success. No automatic refunds, reversals, bank verification or arbitrary merchant integrations are
introduced by this connection management slice.

**Deployment setting, not a shop credential:** set `INGESTION_PUBLIC_BASE_URL` once to the backend's
externally reachable HTTPS origin, for example `https://api.example`. This builds `webhookUrl`
without trusting a browser Host header. Production rejects HTTP. The local/test profile also allows
HTTP loopback or `host.docker.internal`, defaulting to `http://localhost:8080`. For a Docker-hosted
WooCommerce talking to a Windows backend, use `http://host.docker.internal:8080`. HTTPS shop URLs
are required in production; local/test additionally accepts loopback/Docker-host HTTP. Shop source
URLs reject credentials, query and fragment and canonicalize the host/default port/trailing slash.
Keep `DATA_ENCRYPTION_KEY` stable so existing secrets remain decryptable. There is no automatic
import of legacy env secrets: create a connection through the new API and update the shop once.

**Two-sided setup for the integration contact:**

1. Assigned Staff creates a connection using the shop's actual base URL and privately hands its
   returned `webhookUrl` and one-time secret to the SME's authorized integration contact.
2. In WooCommerce, create native `Order created` and `Order updated` webhooks, API v3, with the same
   delivery URL and secret; enable and save them. Saving sends an unsigned reachability ping.
3. Reload the connection metadata. A ping may show `REACHABLE_UNVERIFIED`; only a successfully
   handled signed order event changes it to `VERIFIED`. A signed unpaid order can verify the link
   without fabricating a payment. Use WooCommerce delivery logs to diagnose source-side failures.
4. To disconnect, Staff disables this connection. To replace a leaked/lost credential, Staff rotates
   it and the shop administrator updates both webhook entries. No backend restart is needed per shop.

Official references: [WooCommerce native webhooks](https://woocommerce.com/document/webhooks/),
[v3 signature and event contract](https://developer.woocommerce.com/docs/apis/rest-api/v3/webhooks/).
Migration V29 adds the connection table; earlier migrations and retained sandbox history are unchanged.
V30 adds the initial subscription price snapshot after V29; V31 adds the revenue reporting index.
The earlier uncommitted local V28 prototype is not part of this migration history. Environments that
applied that prototype need a separately reviewed migration reconciliation before switching to main;
do not delete migration history, reset data, or rename an applied migration.
The removed `/api/v1/sandbox/webhooks/woocommerce/*` routes and `WOOCOMMERCE_*`/`sandbox.woocommerce.*`
settings are no longer supported. The local [shop helpers](../infra/woocommerce/README.md#local-webhook-connection) now configure both
native order topics against this receiver and permit only its Docker-host URL in the local guard.
Use an API-issued connection URL/secret, not legacy sandbox environment settings. Replay checks
require a paid synthetic order and may create a real local transaction/detection result; they never
mark a shop order paid. The backend does not modify remote shop settings or bypass network policies.

### Cloudinary local demo: onboarding and investigation report files

The optional backend adapter stores encrypted files as Cloudinary `raw/authenticated` assets.
It uses signed server-side Upload API requests and signed `asset/download` requests. Credentials,
provider references and signed URLs are never returned to the browser. The backend rechecks
enterprise/object permissions before each download, decrypts the content and returns an attachment
with `Cache-Control: no-store` and `X-Content-Type-Options: nosniff`. Cloudinary sees encrypted `.txt`
assets under random public IDs, so its console does not preview the original PDF/image.
See the [Cloudinary Upload API](https://cloudinary.com/documentation/image_upload_api_reference)
and [authenticated asset access](https://cloudinary.com/documentation/control_access_to_media).

Use the **local** credentials from your Cloudinary product environment. Fill the already prepared
block in the appropriate ignored file; preserve all existing database/auth/encryption settings:

| How the demo runs | File to edit |
| --- | --- |
| Container deployment | Pass `CLOUDINARY_*` to the backend container environment; the separate local Compose stack uses root `.env`. |
| Backend directly from IntelliJ/Maven with the `local` profile | `backend/.env`. |

```properties
CLOUDINARY_ENABLED=true
CLOUDINARY_CLOUD_NAME=your_local_cloud_name
CLOUDINARY_API_KEY=your_local_api_key
CLOUDINARY_API_SECRET=your_local_api_secret
CLOUDINARY_FOLDER=fraudguard-local
CLOUDINARY_TIMEOUT_MS=15000
```

Fill all three credentials before enabling and restart the backend. The API key alone is not
enough; the API secret signs requests. Keep production credentials separate and never use
`NEXT_PUBLIC_*` for these values. `backend/.env.example` contains empty placeholders. Both actual `.env`
files are ignored by Git and excluded from the backend image. Changing a local file requires a
backend restart; recreate the backend container after changing its environment for a Compose deployment.
Production can use server environment variables or a secret manager without any `.env` file.
The adapter supports a timeout of 100–30000 ms and fixed HTTPS Cloudinary endpoints;
it does not follow provider redirects or accept browser-supplied storage URLs.

Disabled is the default: new file content stays encrypted inline in the database. Existing
onboarding documents remain readable without migration. Enabling changes only where **new** files
are stored; it does not move old content. Disabling later does not erase Cloudinary files, but
downloading those files requires re-enabling the same Cloudinary environment and keeping the data
encryption key. Switching cloud names does not migrate assets. Missing credentials with the switch
enabled fail startup; provider failure returns a sanitized 503, without silently storing a second
copy in the database or reporting upload success.

**Onboarding:** existing upload/list/download routes and `DocumentResponse` stay unchanged.
`POST /api/v1/workspaces/{workspaceId}/documents` continues to take multipart part `file` and return
201. Existing onboarding roles and Staff assignment checks remain in force; Operator/Investigator
do not gain onboarding access.

**Investigation reports:** existing JSON submission remains supported. An assigned investigating
Operator/Investigator can alternatively submit **one file with each new report version**:

| Method | Route | Contract |
| --- | --- | --- |
| POST | `/api/v1/cases/{id}/reports` | `multipart/form-data`: part `report` has content type `application/json` with `{version, findings, proposedConclusion}`; part `file` is the attachment. Same status/version/current-assignment checks as JSON submission. Returns 200 with the saved report and `attachment: {fileName, byteSize}`. |
| GET | `/api/v1/cases/{id}/reports/{reportId}/attachment/content` | Current authorized case readers (own Operator/SME Admin or assigned Investigator) download that report version's file. Cross-enterprise, unassigned Investigator, foreign report or missing attachment returns 404; platform roles receive 403. |

`GET /api/v1/cases/{id}/reports` now includes nullable `attachment` metadata for each version;
historical/text-only reports return `attachment: null`. No storage reference is exposed. The file
is part of the immutable report snapshot: there is no append, replace or delete endpoint for a
submitted version. After additional work is requested, submit a new report version with its own
optional file. Downloaded bytes use a safe generated filename; FE can save them using the metadata
`fileName`. New metadata fits the existing encrypted report/document columns; no migration or
dependency change is required.

Example browser multipart construction (send through the authenticated application client):

```javascript
const body = new FormData();
body.append("report", new Blob([JSON.stringify({
  version: currentCase.version,
  findings,
  proposedConclusion: "FALSE_ALERT"
})], { type: "application/json" }));
body.append("file", selectedFile);
// POST /api/v1/cases/{caseId}/reports with body; let the browser set the multipart boundary.
```

Both file flows accept nonempty PDF, DOCX, TXT, PNG and JPEG filenames up to 200 characters and
content up to 2 MiB. Invalid names/extensions return 400; oversized requests/files return 413.
Validation checks the name, extension and size; this demo does not inspect document semantics or
scan for malware. Plan expiry still allows work on an existing authorized case.

Demo limit: the external upload and database commit are separate operations. A database/audit
failure or lost provider response can leave an unreferenced encrypted Cloudinary asset; no success
is returned for a failed database operation. There is no automatic provider retry, deletion,
migration, reconciliation or production retention/backup system in this slice. Reconciliation is
required before production use. Automated adapter tests use synthetic credentials and a mocked
HTTP transport; they never contact Cloudinary. After filling local keys, smoke-test one onboarding
upload/download and one multipart report submission/download against your local running backend.

### Storage configuration and validation limits

Configure independent Base64-encoded 32-byte random `DATA_ENCRYPTION_KEY` and `DATA_IDENTITY_KEY` outside Git before accepting production transactions or documents. Local profile reads ignored `backend/.env`; preserve existing values. Missing keys return 503, not plaintext fallback. AES-256-GCM uses a fresh 96-bit nonce and tenant/object-bound associated data; HMAC-SHA256 protects transaction identifiers. The stored envelope identifies format `v1`; this is not a managed rotation/backup/key-service implementation. Keep keys stable and backed up: replacing a key without migration makes existing data unreadable or breaks identity continuity. Never reuse the JWT/VNPay secret for these purposes.

New migrations V14–V24 retain existing migrations and records. `EnterpriseProvisioningIT` uses isolated PostgreSQL and captured synthetic email for setup/resend/expiry/replacement/session behavior. `OperationalWorkflowIT` tests actual JWT/HTTP/database behavior for release activation, production ingestion, concurrent/cross-channel duplicates, encryption/redaction, grants, CSV/XLS/XLSX, fallback/recovery, case/report/review/expiry, notifications/audit/export, documents and library isolation. `PayloadProtectionTest` checks nonce randomness, tamper/context rejection and fail-closed missing keys. Run `./mvnw.cmd clean verify` from `backend/` with Docker.

`BusinessJourneyIT` includes a native form ping and signed order upload/retry/disable journey for enterprise merchant connections and additionally starts the actual HTTP server on a random port and uses Java's HTTP client against an isolated PostgreSQL container. Its journeys cover Free webhook/CSV deduplication and key revocation, enterprise merchant connections, and Subscription fallback/recovery/investigation through each of the four final conclusions. Enterprise creation, account setup/login, Staff assignment, specification, offer creation, configuration testing/release and activation all use HTTP; only initial platform identities are seeded. External mail and AI use synthetic test adapters. This is backend end-to-end coverage, not a browser/frontend, merchant-provider or completed bank-payment test. The temporary server and database stop when the test process exits. To run just these journeys from PowerShell:

```powershell
.\mvnw.cmd '-Dtest=none' '-Dsurefire.failIfNoSpecifiedTests=false' '-Dit.test=BusinessJourneyIT' verify
```

`OperationalWorkflowIT` also verifies versioned Rule Alert follow-up, encrypted findings independent of report submission, immutable period-report snapshots and tenant-scoped CSV downloads, business-email failure/retry without repeated business effects, safe Platform Admin monitoring, and signed merchant deliveries through actual ingestion/detection, connection creation/rotation/disable, tenant isolation and concurrent retries. `WooCommerceIngestionTest` checks unpaid COD/refund exclusion, UTC/payment payload allowlisting, HMAC/parser failures, controller body limits and harmless pings. `SmtpBusinessMailSenderTest` uses a mock transport for minimal UTF-8 content, address/link validation and sanitized failures; `OperationalTelemetryTest` checks bounded storage and absence of request contents. Automated tests never send real business emails or contact a merchant provider.

Remaining integration/decisions: AI support and calibration beyond the supplied Power Demand demo; live merchant payment-provider validation and refund/reversal handling; domain registration/DNS/HTTPS/host binding; production key management/backup; frontend API integration; completed VNPay bank payment/public IPN validation. These are not proven by the isolated business tests.


## Power Demand AI connection API

The user-confirmed electricity demo uses CSV uploads, Subscription-first AI detection, rule fallback on failure, and a Platform Admin connection switch. No frontend implementation is included here. See [the AI service setup and FE/agent handoff](../ai-service/README.md) for model provenance, normalization, CSV generation/mappings and the full wire contract.

| Method | Path | Contract |
| --- | --- | --- |
| GET | `/api/v1/platform/ai-connection` | Ready Platform Admin only; returns `enabled`, `configured`, `available`, `state`, nullable `modelVersion`, setting `version`, nullable `updatedAt`/`updatedBy`. |
| PUT | `/api/v1/platform/ai-connection` | Ready Platform Admin only; `{enabled: boolean, version: nonnegative integer}`. Returns the saved status; 409 on stale/concurrent updates, 400 on invalid input. |

States are `DISABLED`, `NOT_CONFIGURED`, `READY` and `UNAVAILABLE`, in that priority. `available` is provider health independent of the switch; display `state` for effective routing. Responses use `Cache-Control: no-store`; 401/403 enforce current session/role. Enabling a stopped provider saves the preference but remains `UNAVAILABLE`. V25 adds a single global setting and dedicated platform AI connection audit events; no enterprise audit schema is weakened. Repeating the same preference does not create a new revision/event. The switch survives restart, affects all enterprises and subsequent AI calls, and does not stop Python or cancel in-flight calls.

Backend settings are `AI_CONFIGURED=false` by default, `AI_SERVICE_URL=http://127.0.0.1:8090`, shared private `AI_SERVICE_TOKEN` (at least 32 characters when configured) and `AI_TIMEOUT_MS=3000` (100-30000). The model service is stateless and private; its credentials and source readings are never returned to Platform Admin. Other data domains are not supported by this electricity checkpoint.

Free continues to use rules without any AI request. Subscription uses the supplied Power Demand checkpoint for valid mapped windows; errors fall back to the accepted rules. Existing recovery authorization and historical entitlement rules remain unchanged: disabled/unavailable AI returns 503, successful recovery preserves fallback history and reuses the single AI Alert. Numeric model scores and the calibration threshold are not added to business API responses.
