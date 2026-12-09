# FraudGuard Dashboard

Next.js App Router, React, TypeScript and CSS Modules. This app lives in the shared repository under `frontend/LCS`.

## Install and run

Use Node.js 22 LTS (22.13 or newer) or Node.js 24 LTS, and npm 10 or newer. `.nvmrc` records the minimum supported Node 22 version. Use the same npm lockfile; do not introduce yarn or pnpm lockfiles.

```sh
npm ci
npm run dev
```

Open http://localhost:3000. Landing page is a separate application in `../LCS_landingpage` on port 3001. Phase 1 connects real authentication and server-backed session handling through a same-origin Next.js route bridge (`src/app/api/auth/[action]/route.ts`) to `FRAUDGUARD_BACKEND_URL` (defaulting to `http://127.0.0.1:8080` outside production). Unintegrated business workflow screens display explicit unavailable states and do not load demo fixtures into authenticated sessions.

Backend JWTs default to eight hours from login, configurable with backend `AUTH_JWT_TTL` up to eight hours. The auth bridge follows backend `expiresAt` for the HttpOnly cookie, capped at eight hours; missing expiry retains the conservative 15-minute fallback. Existing tokens/cookies keep their original expiry, so restart the backend and log in again after changing TTL. There is no refresh-token or sliding-session flow.

New enterprise invitations use the [backend setup-link contract](../../backend/README.md#enterprise-invitation-contract-for-frontend-integration): email the username and a single-use 24-hour link, set the password before login, and do not require a second initial change after successful setup. Public `/setup-password` and its same-origin `/api/auth/setup` bridge are implemented separately from the existing authenticated bootstrap/legacy initial-change form. Backend setup accepts `{token,password,confirmation}` without current password or Bearer and returns 204 without logging the user in. Account creation and explicit setup-email delivery are separate API actions. Keep the existing initial-change form for bootstrap/legacy accounts and the current-password form for ordinary later changes.

## Directory responsibilities

Enterprise users open the login page on their assigned subdomain (for example, `http://school-a.localhost:3000/login` in local development). The server uses the single subdomain label as the readable workspace key. For deployment, set `FRAUDGUARD_ENTERPRISE_DOMAIN` to the parent domain, route enterprise subdomains to the dashboard, and preserve the original Host header at the reverse proxy. Platform users sign in at `/platform/login`.

| Directory | Responsibility |
| --- | --- |
| `public/` | Files served by URL; currently reserved |
| `src/app/` | Next.js URL routes, root layout, loading/error boundaries and global CSS |
| `src/assets/` | Imported assets; reserved until needed |
| `src/components/` | Dashboard views, reusable controls, dialogs and their CSS Modules |
| `src/config/` | Shared configuration, permission matrix and bilingual translations |
| `src/context/` | Language and toast providers |
| `src/hooks/` | Shared React hooks, including accessible dialog focus |
| `src/layouts/` | Dashboard navigation/sidebar and product header |
| `src/routes/` | Shared desktop/mobile menus and role home views; not a separate router |
| `src/services/` | Approved backend API clients and same-origin server bridge handlers (Phase 1: `auth.ts`) |
| `src/types/` | Shared TypeScript domain/UI contracts |
| `src/utils/` | Detection, lifecycle, validation, import/export, permissions and enterprise scope helpers |
| `src/data/` | Demo fixtures only; access checks belong in utils |
| `tests/` | Node test runner regression scenarios |
| `docs/ui/` | UI rules and historical design references |

Git does not track empty directories. Reserved directories contain only `.gitkeep`; these files contain no implementation.

### Routing note

The reference folder structure is adapted to Next.js rather than switching frameworks. `src/app/page.tsx`, `src/app/login/page.tsx` (Enterprise Workspace sign-in), `src/app/platform/login/page.tsx` (Platform Administration sign-in) and `src/app/fraud/layout.tsx` are the application entry points. They compose existing components. Do not add `.tsx` screens to `src/pages`: Next.js would register them as Pages Router URLs. Keep view components in `src/components` and register actual routes through `src/app`.

Use `@/types/fraudguard`, `@/context/LanguageContext`, `@/hooks/useDialogFocus` and `@/utils/...` for shared imports. CSS remains beside its owning components; moving files must not change visual behavior.

The authenticated dashboard uses `/fraud` for the role's home view and `/fraud/[section]` for sidebar links. Its shared layout keeps the shell mounted during navigation. The old `/fraud-monitoring` URL redirects to `/fraud`.

Authenticated account identity, role and mandatory password-setup state come from `/api/v1/auth/session` through `src/services/auth.ts`. Permission checks live in `src/utils/permissions.ts`; enterprise access and usage helpers live in `src/utils/enterprise.ts`. The display permission matrix is in `src/config/permissions.ts`. Enterprise and permission matrix types are in `src/types`. Frontend helpers control UI presentation only, not backend authorization.

Sidebar and ProductHeader intentionally reuse `src/components/fraudguard-dashboard/SecurityDashboard.module.css`. Their location in `layouts` does not make their styling independent of the dashboard.

## Shared commands

### Dashboard demo cleanup verification status

The legacy dashboard preview and runtime demo fixtures have been removed. Pure domain and permission regression tests remain, with test-only fixtures under `tests/helpers/`. The implementation handoff reports lint, typecheck, production build and all 240 tests with `--test-concurrency=2` passing. Local review independently passed the 56 restored rule/navigation tests. The default `npm run check` run failed four existing Staff tests (two in `staff-assigned-workspaces`, one in `staff-workspace-specification-create`, and one in `staff-workspace-specification-edit`); the cause is not yet confirmed. Investigation and a repeat of the default command, plus authenticated browser QA for all five roles, are deferred at the user's request. Do not treat the default check as passing.

### Step 8C verification status

Investigation case integration on `feat/investigation-case-api` incorporates `origin/main` and the latest backend contracts:
- Operator Investigator assignment uses `GET /api/cases/{id}/investigators` (`{ id, displayName }`) without calling `/personnel` or requiring manual Investigator UUID input.
- Case alerts lookup uses `GET /api/cases/{id}/alerts` for Operator, Investigator, and SME Admin (including newly assigned cases without `FINDINGS_SAVED`), allowing direct `GET /api/cases/{id}/transactions/{transactionId}` inspection and clean 403/404 handling after reassignment.
- Case-scoped sensitive-field reveal (`POST /api/cases/{caseId}/transactions/{id}/reveal`) requires confirmation and keeps revealed values strictly in memory for the open transaction drawer.
- Case CSV export (`GET /api/reporting/cases/{caseId}/export.csv`) streams exact bytes with safe filenames.
- Investigation report submission (`POST /api/cases/{id}/reports`) supports JSON text-only reports as well as `multipart/form-data` (`report` JSON part + `file` part validated for PDF/DOCX/TXT/PNG/JPEG up to 2 MiB), nullable `attachment` metadata, and attachment download via `GET /api/cases/{id}/reports/{reportId}/attachment/content`.

The implementation handoff reports passing typecheck, lint, all 320 tests (`node --test --test-concurrency=2 tests/*.test.cjs`), and production build. The eight focused case/alert tests also passed locally. Cloudinary and encryption settings have been configured locally and the backend restarted successfully on port 8080. Authenticated end-to-end case testing and actual Cloudinary upload/download remain pending user testing; startup does not verify external storage delivery.








### Step 11C verification status

Unused plan-offer deletion passed all seven focused deletion/list tests locally. The implementation handoff reports lint, typecheck, all 315 tests with `--test-concurrency=2`, and production build passing. Backend-connected QA remains pending user testing of unused-offer deletion and rejection of deletion for used offers. See the Step 8C verification status for the subsequent investigation integration, including case CSV export and case-scoped sensitive-field reveal.

### Step 11B verification status

Ingestion key management and transaction list/reveal/AI recovery integration passed the three focused tests locally. The implementation handoff reports lint, typecheck, all 313 tests with `--test-concurrency=2`, and production build passing. Backend-connected QA remains pending user testing of one-time key issuance/revocation, sensitive-field access with and without grants, and AI recovery outcomes. Use dedicated QA keys and transactions; never persist issued secrets or revealed values in browser storage or test reports.

### Step 11A verification status

Personnel lifecycle and sensitive-field permission integration passed all eleven focused personnel tests locally. The implementation handoff reports lint, typecheck, all 310 tests with `--test-concurrency=2`, and production build passing. Backend-connected QA remains pending user testing of SME Admin replacement and setup delivery, prior-session revocation, personnel unlock/soft deletion, and sensitive-field grant/revocation. Use dedicated QA accounts when testing replacement or deletion.

### Step 10C verification status

Post-activation configuration applications passed the four focused application/draft tests locally. The implementation handoff reports lint, typecheck, all 308 tests with `--test-concurrency=2`, and production build passing. Backend-connected QA remains pending user testing of Staff submission, Platform Admin return/approval, SME Admin change request/acceptance and verification that new ingestion uses the newly applied release. Production configuration changes only after successful acceptance through the application API.

### Step 10B verification status

Rule library CRUD and copying rules into the configuration draft passed the five focused library/draft tests locally. The implementation handoff reports lint, typecheck, all 306 tests with `--test-concurrency=2`, and production build passing. Authenticated QA with the backend remains pending user testing, including library create/update/delete, concurrent version conflicts and copying a rule through draft save, sample tests and release/readiness. Library changes do not automatically change accepted production configuration.

### Step 10A verification status

Forgot-password and reset-password integration passed focused automated tests (3/3). The implementation handoff reports lint, typecheck, all 303 tests with `--test-concurrency=2`, and production build passing. Live QA of recovery email delivery, token consumption, login with the new password and revocation of previous sessions remains pending user testing. Enterprise users must return to their issued enterprise subdomain to log in.

### Step 9C verification status

Platform operations, AI connection controls and enterprise audit integration passed automated verification. After removing test-only loader guards and fixing shell mocks, the nine affected tests passed locally. The implementation handoff reports lint, typecheck and production build passing. Authenticated browser testing against the backend, including AI toggle confirmation and enterprise audit refresh, is deferred to the user. Restore the original global AI setting after any QA toggle test.

### Step 8A verification status

Operator CSV/Excel import integration is implemented. Live testing with an authenticated QA Operator and the active enterprise mapping remains pending at the user's request. CSV import, Excel import, retained history/detail after reload, and mixed accepted/duplicate/conflict/invalid outcomes still require backend-connected browser verification before this workflow is considered fully verified.

The focused import tests passed locally (3/3). The implementation handoff reports lint, typecheck, all 288 tests with `--test-concurrency=2`, and production build passing. Default-concurrency runs encountered timeouts in existing Staff tests. Synthetic test results do not establish live import behavior. The sample file must match the activated release's CSV mapping and use fresh QA transaction identifiers.

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server, port 3000 |
| `npm run lint` | Next.js framework lint rules, zero warnings |
| `npm run typecheck` | Generate route types and validate TypeScript |
| `npm test` | Existing rule, access, import/export and workflow tests |
| `npm run check` | Lint, typecheck and tests |
| `npm run build` | Production compilation and route generation |
| `npm start` | Serve the completed production build |

The build currently downloads Inter through `next/font/google`, so it requires network access. Dependencies are installed per app, not through a machine-specific junction. The ESLint configuration deliberately starts with Next.js rules; it does not claim full accessibility or business validation. The parser and plugin it imports are declared directly in package.json.

## UI and AI collaboration

Start with `AGENTS.md`, [UI_RULES.md](docs/ui/UI_RULES.md) and [DESIGN_SYSTEM.md](docs/ui/DESIGN_SYSTEM.md). UI_RULES covers business-facing behavior and language. DESIGN_SYSTEM covers font, header/sidebar dimensions, theme tokens, component states, responsive behavior and known legacy differences. This README owns folder and package setup. Older UI guides contain superseded examples and are historical references, not current specifications.

Before pushing, run `npm run check` and `npm run build`, then inspect `git diff` from the repository root. Commit only the intended frontend changes to a feature branch and let the team leader merge the PR.

All dashboard workflows require an authenticated session backed by the API (`/login` for enterprise accounts and `/platform/login` for Platform Admin). The legacy `/demo` preview route and sample role switcher have been removed.

## VNPay browser return

When using the enterprise subscription screen as the registered Return URL, set backend `VNPAY_RETURN_URL` to its exact address, for example `http://miumartdemo.localhost:3000/fraud/plan-offers` for a local sandbox enterprise. Use the enterprise's real HTTPS address outside local testing. The portal origin must match the one used to log in so its host-scoped session cookie is available. Do not add query parameters or a fragment to the configured URL.

On return, the subscription screen forwards all `vnp_` parameters through the same-origin `/api/payments/vnpay/return` bridge to the backend verification endpoint. Only the backend verifies the signature and applies the stored purchase; the browser response code never grants access. The screen then reloads current entitlement and purchase history and opens the confirmed purchase. Invalid or unavailable confirmations show an error rather than claiming payment success. Return/IPN retries share the backend's existing idempotent payment processing. Provider credentials and signature verification remain on the backend.
