# FraudGuard Frontend Design System

Design standards for the `frontend/LCS` dashboard, for team members and AI to read before coding. Checked against source code on 28/10/2026. This is frontend documentation, not a backend architecture or API design. The landing page is a separate application; do not automatically apply the entire dashboard layout to it.

## 1. What to read before starting

1. Read `../../AGENTS.md`: task scope and validation workflow.
2. Read `../../README.md`: directory structure, packages and run commands.
3. Read `UI_RULES.md`: business presentation in the UI, roles, language and permissions.
4. Read this document: fonts, dimensions, colors and component behavior.
5. Read the actual component and CSS for the screen you will change; also check overrides and media queries at the end of the file.

The approved proposal governs business scope. `UI_RULES.md` governs business presentation; this document governs appearance and interaction standards. If the two current standards conflict, report it before making changes. `FRAUDGUARD_UI_SYSTEM_SPEC.md` and `FRAUDGUARD_DASHBOARD_UI_GUIDE_NEXTJS.md` are historical references only.

Tables marked **current** describe existing CSS, without asserting that every screen already complies. Sections marked **standard for new/modified UI** are requirements for the assigned work; do not update the entire application merely for consistency.

## 2. Implementation sources

| Source | Responsibility |
| --- | --- |
| `src/app/layout.tsx` | Loads Inter through `next/font/google`, with latin and vietnamese support |
| `src/app/globals.css` | Themes, color/dimension tokens, base font and focus |
| `src/components/fraudguard-dashboard/SecurityDashboard.module.css` | Shared CSS for the dashboard, sidebar, header and screens |
| `src/components/auth/Login.module.css` | Separate login layout |
| `src/layouts/Sidebar.tsx`, `ProductHeader.tsx` | Navigation shell; still uses shared dashboard CSS |
| `src/routes/navigation.ts`, `role-home.ts` | Shared desktop/mobile menus and role home views |
| `src/config/translations.ts` | Shared Vietnamese/English content |
| `src/hooks/useDialogFocus.ts` | Dialog focus management |

`src/...` paths are relative to the LCS directory. Use CSS Modules; do not add Tailwind, a UI framework or a new font for a single screen. Do not invent tokens in documentation and then use them before they exist in CSS.

## 3. Fonts and typography hierarchy

Primary font: **Inter**, loaded in the root layout. Base CSS declares the fallback `"Segoe UI", Arial, sans-serif`. The current body size is **14px**. Inputs, selects and buttons inherit the font; new textareas must explicitly inherit it to avoid a different default font.

| Location | Representative current CSS | Standard for new/modified UI |
| --- | --- | --- |
| Page heading `.pageHeading h1` | 26px, weight 600; 23px at ≤680px | Reuse the class, one h1 per page |
| Page description `.pageHeading p` | 13px | 13–14px, muted or secondary color, short content |
| Panel heading `.panelHeader h2` | 13px, weight 600 | Preserve existing panel variants; large sections may use 16px/600 as in the workflow panel |
| Main content | Body 14px, many controls 12px | Prefer 14px for SME content; do not shrink it to fit more data |
| Label/control | Existing classes are usually 12–13px | 12–14px, clear labels, weight 500–600 when emphasis is needed |
| KPI `.statValue` | 31px/600, line-height 1.1 | Use StatCard; rule-set summaries have a 28px variant |
| Metadata | Some classes are 11px; legacy classes remain at 9–10px | At least 11px; do not use for important instructions |
| Table | Legacy headers 10px/600, cells 11px | Prefer 12–14px when modifying SME tables; do not establish 10px text as a new standard |

Weights: 400 for content, 500 for labels/moderate action emphasis, 600 for headings/values, 700 for brief emphasis. Multiline descriptions use line-height 1.5–1.6; this is a standard for additions, not an existing global line-height token. Preserve Vietnamese diacritics; do not uppercase entire paragraphs. Technical JSON/code may use monospace in a separate detail area.

## 4. Colors and themes

Always use tokens instead of copying hex values into components. The values below were checked against `globals.css`; update the documentation when changing tokens.

| Token | Dark | Light | Usage |
| --- | --- | --- | --- |
| `--security-bg` | #17181c | #fbfbfd | Page background |
| `--security-header` | #1c1d22 | #ffffff | Header (frosted translucent backdrop) |
| `--security-panel` | #1c1d22 | #ffffff | Card, panel, and modal surface |
| `--security-panel-hover` | #25272e | #f5f5f7 | Row/card hover |
| `--security-surface-subtle` | #23252c | #f5f5f7 | Table headers, secondary items, nested cards |
| `--security-control` | #23252c | #ffffff | Interactive input/button surface |
| `--security-control-hover` | #2e3039 | #f5f5f7 | Control hover |
| `--security-border` | #2c2f3a | #e5e5ea | Hairline separators and panel edges |
| `--security-border-strong` | #6b7280 | #86868b | Interactive control borders (>= 3:1 UI contrast) |
| `--security-text` | #f5f5f7 | #1d1d1f | Primary text |
| `--security-text-secondary` | #b8bac6 | #48484f | Supporting text |
| `--security-muted` | #989ba8 | #5c5c64 | Descriptions and metadata (>= 6:1 contrast) |
| `--security-subtle` | #989ba8 | #5c5c64 | Subtle text (>= 6:1 contrast) |
| `--security-blue` | #64b5ff | #0071e3 | Links, focus, selection |
| `--action-bg` / `--action-bg-hover` / `--action-text` | #0071e3 / #0077ed / #ffffff | #0071e3 / #0077ed / #ffffff | Primary action buttons (4.70:1) |
| `--security-tab-active-bg` / `-border` / `-text` | #172d47 / #64b5ff / #93c5fd | #eef5ff / #0071e3 / #0058b0 | Active tabs and active sidebar item |

Badges use the existing token trios `--critical-text/bg/border`, `--high-text/bg/border`, `--medium-text/bg/border`, `--low-text/bg/border`. Do not infer risk scores or add business outcome levels from legacy token names. States always have text, not only color. Do not assume every current color pair meets contrast requirements; changed areas must be checked for at least 4.5:1 for normal text and 3:1 for large text.

## 5. Dimensions and layout

| Element | Current value/behavior |
| --- | --- |
| Header | `--product-header-height: 60px`; at ≤680px its height may grow when wrapping, with a 60px minimum |
| Expanded sidebar | `--sidebar-width: 240px`; 210px at ≤1150px; hidden at ≤900px and replaced by a mobile menu |
| Content area | `--content-max-width: 1900px`; padding 24px 28px 40px; horizontal padding 18px at ≤1150px; 20px 14px 0 at ≤680px |
| Panel | `--panel-radius: 14px`; 1px hairline border + `--shadow-card`; 16px padding on mobile, 20–24px on desktop |
| Modal / Floating surface | `--modal-radius: 16px`; `--shadow-floating` (modals) and `--shadow-drawer` (drawers); unified surface with top hairline section dividers instead of nested bordered boxes |
| Control | `--control-radius: 10px`; common control groups in `.root` have min-height 40px (44px for form inputs and mobile tap targets) |
| Badge | `--badge-radius: 6px`; padding 3px 8–9px |
| Motion | `--motion-ease: cubic-bezier(0.16, 1, 0.3, 1)`; `--motion-fast: 160ms`; animations disabled under `prefers-reduced-motion: reduce` |
| Spacing | New standard: 4/8/12/16/20/24/28/32px; do not add arbitrary values for the same kind of layout |
| Icon | Use lucide-react; new standard: 16px in buttons/tables, 18–20px for navigation, 20–24px at section starts |

Icon size is not touch-target size: new icon buttons need at least 40px on desktop, 44px on mobile. Smaller legacy header/collapse buttons still exist; do not propagate them as the standard.

Breakpoints use `max-width` (including the boundary). At ≤680px, toolbars stack vertically and content must wrap; charts become a single column. Standard KPIs become two columns; case metrics specifically become one column at ≤420px. Do not force all grid types to have the same number of columns. The mobile menu uses the same permission list as desktop and closes after selection.

## 6. Components and interactions

| Element | Usage rules |
| --- | --- |
| Panel | Reuse `Panel.tsx`: title, description, action, children, className; do not add multiple nested panel wrappers |
| KPI | Reuse `StatCard.tsx`: label, value, description, tone; metrics have clear scopes and units |
| Button | Currently uses button elements + CSS classes; no shared Button component exists yet. Use `.button`, `.btnPrimary`, `.btnSecondary` as appropriate; do not import nonexistent components |
| Input/select/textarea | Always-visible labels; placeholders are examples only. Use existing controls, errors next to fields and `aria-invalid`/`aria-describedby` where appropriate |
| Table | Use semantic tables with th/td and a separate horizontal scroll area; clearly named actions; an empty state instead of a confusing blank table |
| Rule details | Reuse `ReadableConditions.tsx`; prioritize business explanations, with JSON only in an expandable technical section |
| Dialog/drawer | Reuse existing structure and `useDialogFocus`; title, initial focus, Tab trapping, Escape, focus restoration; keep content within the viewport |
| Toast | Use `ToastProvider`; report results only after actual success, and give guidance for errors |
| Menu/dropdown | Limit height and scroll internally; keyboard-operable, without hiding the last action; close on selection/menu dismissal |

Required states where applicable:

- **Default/hover:** keep dimensions stable; use control-hover/panel-hover without changing layout on hover.
- **Focus:** preserve the globals outline `2px solid var(--security-blue)`, offset 3px; do not remove it without an equivalent replacement.
- **Selected:** text and background indicate selection; add `aria-current`, `aria-selected` or the semantically appropriate attribute, rather than only changing color.
- **Disabled:** use the actual disabled attribute, with a visible reason when users need to know the next step. Opacity is not an authorization check.
- **Loading:** prevent duplicate submissions, keep labels understandable, and use aria-busy where appropriate. Do not create fake loading for synchronous local actions.
- **Error/empty/success:** distinguish system errors, no data and no filter results; provide appropriate actions without fabricating success.

Existing overlays use several z-index values; there is no unified overlay token system yet. Reuse the component's overlay layer and check menus/dialogs/toasts when open together; do not fix overlap by arbitrarily adding `z-index: 99999`. The dashboard already reduces animations/transitions for `prefers-reduced-motion: reduce`.

## 7. Code organization for team collaboration

README is the complete source for directory descriptions. Quick decision rules:

- Root URLs/layouts → `app`; screens and controls → `components`; sidebar/header shell → `layouts`.
- Menus and role home views → `routes`; do not create another router or `pages`.
- Shared state/providers → `context`; reusable React logic → `hooks`.
- Data types → `types`; pure processing/permission functions → `utils`; configuration and translations → `config`.
- Sample data → `data`; imported assets → `assets`; URL-accessible files → `public`.
- `services` still contains only `.gitkeep` until the team finalizes the API contract. Do not turn mocks into fake APIs.

No new package is needed for this documentation/standard. Use npm and the current package-lock; Node and package guidance is in README. The UI must remain understandable to SMEs; do not expose directory names, schemas or implementation details in business workflows.

## 8. Rollout status, known differences, and checklist

### Apple-inspired dashboard redesign rollout

- **Applied in Phase 1 (Operator pilot):**
  - Shared tokens in `src/app/globals.css` (Light/Dark Apple-inspired neutral surfaces, `#0071e3` primary action, hairline borders, `--panel-radius`, `--modal-radius`, `--control-radius`, `--badge-radius`, `--shadow-card`, `--shadow-floating`, `--shadow-drawer`, `--motion-ease`).
  - Shared shell refinements in `SecurityDashboard.module.css` (Sidebar hairline border and active item highlight, frosted `ProductHeader`, primary vs secondary button hierarchy).
  - Operator Alerts list (`AlertsView.tsx`, `AlertsView.module.css`): refined triage tabs, filter controls, table panel, alert title and details cue, clean code wrapping, and pagination.
  - Operator Investigation Case Detail modal (`CasesView.tsx`, `CaseReportWorkflowPanel.tsx`, `SecurityDashboard.module.css`): status badge in modal header, unified surface with section dividers instead of nested heavy borders, distinct multi-alert items and per-alert report cards, improved form spacing/textarea sizing, and 3-column Processing History table (`Event`, `Performed by`, `Date/time`).
  - Alert Detail drawer above Case Detail modal (`AlertCaseDrawer.tsx`, `SecurityDashboard.module.css`): ambient floating shadow, frosted sticky header, layered above modal (`z-index: 52/53`) with topmost `Escape` and focus restoration via `useDialogFocus`.
- **Applied in Phase 2 (Platform Admin -> Enterprise Setup):**
  - Platform Workspace directory (`PlatformWorkspaceListView.tsx`, `SecurityDashboard.module.css`): distinct clickable enterprise trigger with `Details` cue vs subtle monospace `workspaceKey` badge, widened `780px` Apple-style floating detail modal with unified hairline section dividers, persistent enterprise title + `workspaceKey` in header, role-scoped segmented section bar (`Overview`, `Business specification`, plus Admin-only `Assigned staff` and `History`), landing-page-aligned form inputs (`44px` min-height, `10px` radius, pinned footer `Save` button), and explicit target summary before confirming staff assignment/removal.
- **Applied in Phase 3 (All-role Dashboard UI Consistency):**
  - Unified `globals.css` (`textarea` font inheritance and light-theme `.skeleton` shimmer) and eliminated all 29 missing CSS Module class references across `SmeSubscriptionView.module.css` (`.headerRow`, `.title`, `.subtitle`, `.grid`), `WorkspaceConfigurationDraftPanel.module.css` (`.root`, `.badgeSuccess`, `.badgeWarning`, `.badgeDanger`, `.badgeNeutral`, deduplicated `.paginationRow`), and `SecurityDashboard.module.css` (`.authForm`, `.authField`, `.authLabel`, `.authInput`, `.authInputInvalid`, `.authErrorBanner`, `.authFormActions`).
  - Standardized shared card, form, control, badge, table, pagination, and empty/loading/error primitives across all 5 roles (`--panel-radius: 14px`, `--control-radius: 10px`, `--modal-radius: 16px`, `--badge-radius: 6px`, `--shadow-card`, `--shadow-floating`, `40px` desktop / `44px` mobile control height, `.sectionHeader` + `.sectionBody` / `.sectionToolbar` / `.stateBox` padding rules, and distinct active left-accent vs hover states in `Sidebar`).
  - Aligned Overview (`WorkspaceReportingOverviewView`), Platform Operations (`PlatformOperationsView`), Reports (`WorkspaceReportsView`), Audit (`EnterpriseAuditEventsView`), Subscriptions (`SmeSubscriptionView`), Alerts (`WorkspaceAlertsView`), Investigation Cases (`WorkspaceCasesView`), Data Import (`OperatorDataImportView`), Transactions (`OperatorTransactionsView`), Documents (`WorkspaceDocumentsPanel`), Plan Offers modal (`PlatformPlanOfferModal`), WooCommerce Connections (`WorkspaceWooCommerceConnectionsPanel`), and shared modal/confirmation layers (`z-index: 100` detail modal, `z-index: 120` confirmation dialog).
- **Applied in Phase 4 (Dashboard Navigation, Row Indexing & Operations Overview Polish):**
  - Standardized leading row index column (`STT` / `#`) across record tables across all 5 roles: `page * size + index + 1` for server-paginated lists and `index + 1` for unpaginated or page-filtered lists, while preserving UUIDs as action identifiers and React keys and omitting `STT` from menus, KPI cards, forms, and key/value tables.
  - Standardized configuration sample test history pagination to `size=10` per page with compact summary columns and detail inspection without altering internal release receipt scans.
  - Moved the read-only Permission Matrix out of `UserProfileMenu` into a dedicated Platform Admin sidebar route (`/fraud/permissions`) and synchronized browser `document.title`, breadcrumb, sidebar, and `<h1>` across VI/EN.
  - Split Implementation Staff workspace functions into 6 dedicated sidebar routes (`/fraud/assigned-workspaces`, `/fraud/specifications`, `/fraud/documents`, `/fraud/configuration`, `/fraud/woocommerce`, `/fraud/personnel`) reusing `PlatformWorkspaceListView` with `?workspaceId=` URL restoration, per-feature lazy loading, and unsaved draft guards while keeping `Doanh nghiệp được phân công` detail modal scoped to general/admin info only.
  - Upgraded `PlatformOperationsView` into an overview dashboard using existing semantic emphasis card modifiers (`.statCardPrimary`, `.statCardSuccess`, `.statCardWarning`, `.statCardDanger` in `SmeSubscriptionView.module.css`) and horizontal `recharts` bar charts with explicit units, truthful zero handling, and separation between current service state and period-scoped counts.
  - Added light/dark semantic card surface tint tokens in `src/app/globals.css` (`--card-tint-blue-*`, `--card-tint-indigo-*`, `--card-tint-teal-*`, `--card-tint-amber-*`, `--card-tint-green-*`, `--card-tint-slate-*`) for scoped full-card tints and section headers on SME Admin's Enterprise Overview (`WorkspaceReportingOverviewView`) and Subscription & Renewal (`SmeSubscriptionView`) pages while keeping dark surfaces deep and low-glare and keeping multi-row tables neutral and readable.

### Known differences

Some areas still have 8–10px labels/badges, 26–34px header controls, legacy 15/17px padding and 8px radius on some dialogs. CSS still contains 34px declarations overridden by `.root` near the end of the file. These are existing conditions to be aware of, not standards for new screens. No application-wide UI alignment was performed outside the Phase 1 Operator pilot.

Before handing off UI changes:

1. Check the changed area at 375px, 768px, desktop and in both themes; check the 900px/680px boundaries when changing layouts.
2. Check long Vietnamese text, 200% zoom, keyboard/focus, table scrolling, menus and dialogs.
3. Check empty/error/disabled/loading states and relevant roles/enterprise scopes.
4. Run `npm run check` and `npm run build` as required by AGENTS.md; they do not replace visual inspection.
5. State what was checked, what was not checked and remaining exceptions. Push a separate branch; the leader reviews/merges.
