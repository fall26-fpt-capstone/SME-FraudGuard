# Supporting business specification (BIZ)

This historical source is retained because the main SRS cites its policy identifiers and sections as BIZ. The recorded statements below preserve their source context; scope, approval and implementation-status notes may be superseded. They do not override the [main SRS](../02_Reports/Report3_SRS/README.md), the [six selected reports](../README.md) or current implementation contracts in the [backend README](../../backend/README.md).

The current baseline covers electricity readings and order counts, with WF-02 for CSV and WF-03 for REST ingestion. Use the main SRS for the current 77 FRs, 71 BRs, role boundaries and acceptance conditions. Do not apply this source's earlier payment-only description, two-channel summary or deferred-feature notes as current requirements.

## Original source

# SME-FraudGuard v1 software business specification

Compiled on: 02/11/2026. Status: consolidated draft for team review, serving as input to the SRS, SDD, ERD and work allocation. This document describes target behavior; it does not confirm that the current code implements it.

## 1. Scope sources and usage

- Use the [Review 2 registration snapshot](../01_Registration/SEP490_FA26SE215_R2_Registration.pdf) and its [BM03 record of changes](../01_Registration/SEP490_R2_BM03_Record_of_Changes.docx) as the baseline. The [registration v3 draft](../01_Registration/Phieu_FA26SE215_v3.docx) is the reference for the two ingestion channels described here.
- This document consolidates business decisions discussed with the team leader and adds software implementation details. It does not replace or independently amend the proposal, or confirm that the review board has approved the changes.
- Sections marked **confirmed** contain decisions confirmed in discussion. Sections marked **proposed** or **pending confirmation** must not be treated as official requirements during coding without approval.
- Differences from the proposal must be recorded and agreed with the team before updating official reports. Current code/demo behavior is not a basis for expanding scope.
- Coding agents should read this document with the [general guidelines](../../AGENTS.md), README and relevant module instructions. This is a product specification, not an agent's personal log or memory.

## 2. v1 goals and boundaries

**Confirmed:** SME-FraudGuard is a multi-tenant B2B SaaS solution supporting anomaly detection in online payment transactions for SMEs across multiple industries. The platform ingests, normalizes, detects, alerts and supports investigation; business response decisions belong to the enterprise.

| In v1 | Outside v1 or pending confirmation |
| --- | --- |
| One enterprise, one workspace, one active rule set | Multiple projects or independent business configuration sets within a workspace |
| REST API with an API key and CSV/Excel import, with one mapping per channel | Multiple input formats active simultaneously within one channel |
| Dynamic rules on standard and custom fields, evaluated per transaction | Historical aggregation and time-window rules; consider for v2 |
| Free and Subscription, initial platform allocation and online purchase/renewal after enterprise activation | Payment implementation is deferred; unconfirmed payment methods or wire contracts are not implied |
| AI Alert and investigation workflow, testable with simulated AI | AI algorithms, data, contracts and retraining workflow not yet finalized |
| Backend authorization; protection of sensitive data | No promise that the platform is entirely unable to decrypt data |

- No shared 0–100 risk score mechanism. Do not add Low/Medium/High severity levels; these are not currently required. Additional AI outputs await review in section 10.
- Do not automatically block customer accounts, cancel orders, reject payments or execute measures in customer systems.
- V1 does not set commercial quotas for accounts, rules, transactions or storage. This does not remove technical limits needed to protect the service; those limits must be defined in NFRs.
- The team prioritizes completing the software before integrating the model. Simulated AI is only for clearly labeled tests/demos; it must not be presented as real model output.
- Electricity consumption and e-commerce are the two demo scenarios. Use workspace-configured fields, mappings and detection settings to support other domains with compatible inputs and detection needs. Demo field names, thresholds and sample values belong in demo configurations and test data. Apply validation, authorization and tenant isolation to every workspace.
- No experimental results yet demonstrate that AI outperforms rules.

### 2.1 Incremental implementation

Implement independently usable parts of a workflow once their behavior and shared contracts are agreed. Each implemented part still requires input validation, authorization, tenant isolation, error handling and appropriate tests. Catalogue CRUD does not require checkout to be implemented first. Webhook integration, rule configuration/testing and payment processing are deferred implementation work, not removed business requirements. Do not simulate successful completion of missing steps in production APIs.

The [backend README](../../backend/README.md) records actual routes and gaps, including the implemented UUID/key contract and V5 deployment requirements. Target behavior below must not be presented as current implementation. Provisioning, secure setup delivery and protected uploads still require coordinated contracts before their dependent features are implemented.

## 3. Terminology

| Term | Meaning |
| --- | --- |
| Enterprise / Doanh nghiệp | Customer-facing business term for the enterprise using the service |
| Workspace / tenant | Technical data and operational scope of one enterprise; one enterprise has one workspace, not a second customer-managed project |
| `workspaceId` | UUID identifying the workspace row and used in business API references; returned by backend login/session after V5 |
| `workspaceKey` | Separate readable string code, for example `school-a`; it is not the UUID and must not be substituted for it |
| Proposed subdomain | Requested enterprise address under `fraudguard.top`; its label equals `workspaceKey` and follows ACC-12. Domain registration, DNS/HTTPS and routing are separate from name availability |
| Internal field | A field with consistent meaning and data type within a workspace, used to configure rules |
| Mapping | Mapping a channel's input fields to internal fields, including conversion rules |
| Transaction | An online payment transaction submitted for evaluation |
| Detection result | The result of one transaction evaluation, with its source and relevant version information |
| Rule Alert | An alert that a transaction matches one or more rules |
| AI Alert | An alert that AI detected an abnormal transaction |
| Case | An investigation case that an Operator opens from one or more eligible AI Alerts |
| Import batch | One file upload and processing run, with its own progress and results |
| Plan | A service plan definition, introductory information, pricing and availability status |
| Workspace subscription | A workspace's time-limited plan entitlement; distinct from the plan definition |
| Platform Admin / SME Admin | Platform administrator / enterprise administrator; do not use the shared name “Admin” when writing requirements |

## 4. Accounts, workspaces and roles

### 4.1 Confirmed rules

- ACC-01: One enterprise has one workspace. Use Enterprise / Doanh nghiệp in business-facing views; existing technical workspace names may remain. Platform Admin enters enterprise name, phone, enterprise email and a proposed subdomain. Check subdomain availability during entry and enforce uniqueness again when saving, including concurrent submissions. The team is registering `fraudguard.top`; a proposed address such as `htcangiang.fraudguard.top` is not evidence of completed registration or DNS deployment. ACC-12 defines naming and key mapping.
- ACC-02: Enterprise accounts are provisioned by the platform, belong to one workspace and one role, and cannot log into other workspaces. Google/Facebook/GitHub login is outside the discussed scope.
- ACC-03: Usernames follow `username@<workspaceKey>.fg`, for example `admin@nhanhoa.fg`. The suffix uses the readable workspace code, not its UUID. This is an internal identifier, not necessarily a real mailbox. Personal email/contact addresses for receiving account information are stored separately.
- ACC-04: Enterprise provisioning sends the internal username and a time-limited, single-use password-setup link to the designated contact email. The recipient sets their own password before ordinary login; never email a plaintext password. Account setup permits onboarding access only until enterprise handover and operational activation are complete. Setup links are single-use and valid for 24 hours; requesting a resend invalidates the previous link. The delivery email is an explicit required input, without an implicit default. Recovery and provider delivery/retry handling remain separate policies. The backend supports optional SMTP setup-link delivery; the initial-password-change flow remains only for bootstrap/legacy accounts. A new enterprise recipient completes token setup before login and is not required to change the chosen password again at first login.
- ACC-05: The backend checks identity, workspace, role, plan and object scope. Do not infer permissions from username suffixes, subdomains or UI button states.
- ACC-06: Platform Admin and Staff accounts belong to the platform. Do not infer from SME account rules that each needs a separate account in customer workspaces; Staff work in the platform portal.
- ACC-07: Platform Admin provisions the initial SME Admin and handles replacement of the enterprise administrator. Assigned Implementation Staff provisions Operator/Investigator accounts only for their assigned workspaces, using a personnel list confirmed by the SME Admin or authorized enterprise contact. SME Admin cannot create accounts or grant platform roles.
- ACC-08: The personnel list contains each person's name, contact email and requested enterprise role. It may accompany onboarding specifications or arrive through an external communication channel. Record the requester, confirmation reference, provisioning actor and time; v1 does not require an in-system chat or account-request module. Additional accounts after handover follow the same confirmed-request process through the platform.
- ACC-09: SME Admin may change existing personnel between Operator and Investigator, immediately lock their access, and grant/revoke explicit sensitive-field viewing permissions in their own workspace. These actions do not grant SME Admin plaintext access. Role changes recheck case responsibilities and preserve history; locking must not wait for case reassignment, delete records or close cases. Locked users cannot log in or continue protected requests through existing sessions.
- ACC-10: Platform provisioning controls the issuance process; it does not establish a numerical account quota. No new plan quota, seat billing or automatic account-limit feature is introduced by this decision.
- ACC-11: Use `workspaceId` as UUID and `workspaceKey` as a separate string. Enterprise login accepts `workspaceKey`; login/session responses expose both fields so subsequent calls can use the workspace UUID. Backend V5 maps legacy account/session keys to verified workspace rows without rewriting V1-V4. Unmapped account keys stop migration; enterprise sessions are retained but revoked and require login again. Clients must replace the old login input `workspaceId`; it is rejected rather than silently ignored. Workspace/member authorization uses the persisted UUID, not a supplied key or username suffix.
- ACC-12: Suggest the subdomain label from the company name: remove a leading company-type prefix, lowercase, remove Vietnamese accents (`đ` to `d`), spaces and punctuation. For example, `ABC Fashion` becomes `abcfashion` and `Công ty TNHH HTC An Giang` becomes `htcangiang`. Platform Admin may edit/check the suggestion before creation; do not add numeric suffixes or truncate silently. The final label equals `workspaceKey`, contains 1-63 ASCII lowercase letters/digits/hyphens, and cannot start/end with a hyphen. Reserve `www`, `api`, `admin`, `platform`, `auth`, `login`, `mail`, `smtp`, `static`, `assets`, `cdn`, `status` and `support`. Existing keys are not renamed. Suggestion/availability checks are Platform Admin-only and advisory, without reservation, enterprise creation or DNS configuration. The backend README specifies routes, supported prefix variants and response statuses.

### 4.2 Confirmed business permission matrix

“Pending confirmation” is not a default permission. The SRS must specify read/write permissions per object before the relevant implementation.

| Activity | Platform Admin | Implementation Staff | SME Admin | Operator | Investigator |
| --- | --- | --- | --- | --- | --- |
| Manage enterprises, workspaces and Staff assignments | Administer | View assigned scope | Own workspace | No | No |
| Manage plan catalogue, pricing and enterprise terms | Administer | No | View own plan | No administration | No administration |
| Upload onboarding specifications | Yes | Yes, as assigned | Yes, own workspace | Pending confirmation | No |
| Analyze, map, configure rules and run tests | Track progress; no direct implementation | Perform as assigned | Coordinate confirmation; no self-configuration | No | No |
| Review and complete handover | Review readiness, approve or return work, and view SME requests for changes | Confirm readiness after testing and submit for approval | Request changes or confirm acceptance and activate | No | No |
| Provision enterprise accounts | Initial SME Admin and administrator replacement | Operator/Investigator in assigned workspaces, on confirmed request | No | No | No |
| Administer existing enterprise personnel | Administrator replacement | No role/access administration beyond provisioning | Change Operator/Investigator role, lock access and manage explicit field-view permissions in own workspace | No | No |
| View production data and investigation reports | No | No | Overview/reports as permitted | Operate within workspace | Only data related to assigned cases |
| Open cases, investigate directly or assign | No | No | No involvement in handling | Yes, subject to plan entitlement | Cannot open/assign; receives assigned cases |
| Prepare investigation reports | No | No | View reports | Yes, when investigating directly | Yes, assigned cases |
| Confirm final conclusions | No | No | No | Yes | No |
| View sensitive fields in plaintext | No | No | No | Subject to permission and object scope | Subject to permission and assigned case |

Platform Admin has full CRUD rights within platform administration; this does not grant rights to read/edit enterprise transactions or investigation reports. Deletion of enterprises, workspaces and accounts with history needs a separate lifecycle policy; cascading deletion must not be inferred as permitted.

## 5. Onboarding and handover

### 5.1 Confirmed workflow

1. Customers contact the team from the landing page and indicate a plan of interest; their needs may still change after consultation.
2. Platform Admin enters the enterprise name, phone, enterprise email and proposed subdomain, checks availability, and creates the enterprise, workspace and initial SME Admin. The system emails the username and secure password-setup link. The SME Admin delivery address is a separate required input and may differ from the enterprise email; do not infer a default.
3. SME Admin sets their password through the link, logs in and enters the enterprise onboarding view. They may provide specifications and track progress, but cannot yet operate in production. Completing account setup does not activate the enterprise or start its Subscription term.
4. Platform Admin assigns Staff. Staff work on the workspace object in the platform portal, rather than logging into the customer's subdomain.
5. Staff and the enterprise confirm specifications, fields, mappings and detection conditions. In-system exchange is optional; discussions may use external channels, but retain the final agreed specification and enterprise confirmation reference in the system. Platform Admin, assigned Staff and own-enterprise SME Admin may upload supporting documents to protected storage. The enterprise also confirms its personnel list; assigned Staff provisions Operator/Investigator accounts under ACC-07/08. Specification files are for humans to read/analyze; automatic AI analysis is not assumed.
6. Implementation Staff tests the current configuration revision with sample data, assesses the results and explicitly confirms readiness for handover review.
7. Platform Admin reviews the readiness submission and approves the current configuration revision or returns it to Implementation Staff with comments.
8. After Platform Admin approval, SME Admin reviews the handover and confirms acceptance to activate the workspace. Activation enables production and starts the term of any Subscription already granted during onboarding.
9. If SME Admin requests changes before first activation, Platform Admin can see the request and the workspace returns to implementation. Implementation Staff revises and tests the configuration, confirms readiness again and resubmits it to Platform Admin. The earlier approval remains in history. Activation requires Platform Admin approval of the current revision followed by SME Admin acceptance.
10. Staff continue supporting configuration changes and confirmed requests for additional personnel accounts after handover. Enterprises cannot edit mappings or rules themselves, or create accounts.

- ONB-01: Record the actor, time, comments and applicable configuration revision for readiness, approval, requests for changes and acceptance.
- ONB-02: Activation requires current Staff readiness, Platform Admin approval of the current configuration revision and SME Admin acceptance. A Subscription granted during onboarding starts its term at activation.
- ONB-03: Onboarding and plan entitlement are independent conditions; granting a Subscription does not bypass handover.
- ONB-04: Staff may process specifications/samples for onboarding, but cannot view production transactions.
- ONB-05: Password setup and operational enterprise activation are separate events. Only the latter requires current Staff readiness, Platform Admin approval and SME Admin acceptance, and starts an initially allocated Subscription. Onboarding document upload or external correspondence cannot bypass these gates.

### 5.2 Onboarding states

`Implementation in Progress → Awaiting Handover Review → Awaiting Activation → Operational`.

Platform Admin can return a submission from `Awaiting Handover Review` to `Implementation in Progress`. An SME Admin request for changes before first activation returns the workspace from `Awaiting Activation` to `Implementation in Progress` and requires renewed readiness and approval. These names describe business states. Workspace suspension remains a separate policy. Post-activation configuration updates follow the independent review/application lifecycle below.

### 5.3 Configuration updates after activation

- ONB-06: Keep the enterprise operational on its accepted configuration while Staff prepares a new revision, passes JSON and CSV tests, publishes a release and confirms technical readiness. Library edits, draft saves and readiness alone must not affect production.
- ONB-07: Require Platform Admin approval followed by explicit own-enterprise SME Admin acceptance before applying the release. Retain actor, time, revision and comments for each transition. Either reviewer may return it for changes; a changed revision requires renewed tests, readiness and approval.
- ONB-08: Apply the accepted update atomically for new inputs without repeating initial activation or changing the Subscription term. Recheck the current base release, specification, draft, evaluator version and readiness assignment at approval and application. Prevent stale or concurrent requests from silently overwriting production.
- ONB-09: Keep the release used by each transaction, detection attempt and in-progress import. Do not rewrite historical results when applying an update; AI recovery retains the original transaction configuration. Historical sensitive data stays protected, including fields newly classified sensitive by the current configuration. Restore an earlier policy through a fresh tested and approved release rather than bypassing acceptance.

See the backend README for implemented application routes and states. Frontend integration remains separate.

## 6. Fields, mappings and ingestion channels

### 6.1 Confirmed rules

- ING-01: Support two channels: REST API authenticated by an API key and CSV/Excel import. Customer systems can automatically submit business events through the same REST API. Each channel has one active format configuration in v1.
- ING-02: Multiple files may be uploaded in the configured format. CSV and Excel belong to the same import channel; do not assume they have two independent mappings.
- ING-03: Field names may differ between the two channels. Assigned staff map them to the same internal field set before configuring rules.
- ING-04: Support custom fields for enterprise domains. Each field has a name, data type, required status and sensitivity classification. Rules may select only declared fields.
- ING-05: Documentation describes transaction fields generically according to workspace configuration, including types, required status and conversions. The team has not finalized a mandatory standard field list or shared date/time format; do not turn test sample fields into the product data contract.
- ING-06: Mappings must define type conversions, such as how amounts and date/time values are parsed. Missing required fields or invalid types produce errors and must not undergo detection.
- ING-07: The REST API accepts individual submissions. File imports process batches row by row. Both channels use the same business rules after normalization.
- ING-08: The same normalized data and detection context/version must be evaluated consistently. Do not require identical AI results across runs unless the model contract guarantees that.
- ING-09: Unreadable files or files missing required columns are rejected before processing. For row-level errors, process valid rows and clearly report invalid rows; provide progress, row counts and results per import.

Illustrative example, not an API contract:

| Internal field | REST API | CSV/Excel |
| --- | --- | --- |
| Transaction identifier | `payment_id` | `Payment identifier` |
| Amount | `total` | `Total amount` |
| Transaction time | `paid_at` | `Payment date` |
| Device type, custom field | `device_type` | `Device` |

### 6.2 Duplicate transactions and conflicts

**Confirmed:** check transaction identifiers within a workspace across both channels. An equivalent retry or cross-channel submission must create no additional transaction, detection attempt or alert. Enforce this in the backend for concurrent submissions.

| Scenario | Target behavior |
| --- | --- |
| New ID | Accept and run detection according to the plan |
| Existing ID, equivalent normalized data | Record a duplicate submission; do not create another transaction or detection attempt merely due to resubmission |
| Existing ID, different content | Report a conflict; do not silently overwrite or treat the new submission as an independent transaction |

**Proposal requiring explicit confirmation:** Operators may select individual conflicting submissions to “Test the resubmitted version”, view field differences and detection results, without replacing the original or creating production alerts/cases. Returning later to run a test requires protected temporary storage of the conflicting submission; retention, permissions and AI entitlement for this action are not finalized.

- The definition of “equivalent” after normalization, compared fields and interaction with mapping changes need design. Do not treat submission channel/receipt time as transaction content differences.
- Rerunning after AI fallback is another processing attempt for a stored transaction, not a new transaction; it must not be blocked simply because the ID is the same.
- There is no workflow yet for correcting accepted transactions. Two sources assigning the same ID to different transactions must be addressed in the transaction identifier contract, rather than ignored.

## 7. Rule Engine

**Confirmed:** v1 evaluates conditions on individual transactions, supports standard and custom fields, and does not allow arbitrary code execution. Staff configure names, descriptions, conditions and rule enable/disable settings. Transactions are evaluated against all active rules in the workspace.

| Type / scenario | v1 operations |
| --- | --- |
| Numbers, date/time | Equal, not equal, greater than, less than, greater than or equal, less than or equal |
| Strings | Equal, not equal, in list, not in list |
| Boolean | True / false |
| Empty values | Has value / has no value |
| Multiple conditions | AND or OR within one rule, without multilevel nesting yet |

- RUL-01: Empty optional fields cause ordinary comparisons to return no match, including “not equal” and “not in list”. Detecting empty values requires a dedicated condition.
- RUL-02: A transaction matching multiple rules creates one Rule Alert containing all matching rules/reasons, rather than one alert per rule.
- RUL-03: Rule explanations include the name, description and actual matched conditions; they must not disclose sensitive fields without permission.
- RUL-04: Operators can view Rule Alerts, matched conditions and alert history. The Rule Alert action for recording review or flagging follow-up remains open. Only eligible AI Alerts can be used to open investigation cases.
- RUL-05: Do not assign risk or severity to rules on your own. Frequency/history-based rules are outside v1 and must not be assumed to be supported by AI either.

The SRS needs to specify string case sensitivity, empty-value definitions, timezones/numeric precision and rule/mapping version management. Do not choose defaults that change business meaning.

## 8. Configuration testing

### 8.1 Confirmed

- TST-01: Assigned Implementation Staff tests the REST API mapping with JSON and the file import mapping with CSV/Excel.
- TST-02: Use the same mapping, validation and Rule Engine logic as production. Testing does not mean bypassing data checks.
- TST-03: Display errors or normal/abnormal results, with matched rules, conditions and descriptions.
- TST-04: Do not create production transactions, alerts, cases, training feedback or statistics.
- TST-05: Do not retain test files/payloads long-term. Data is processed temporarily, cleaned up afterward and not logged in plaintext.
- TST-06: Retain only an audit trail: runner, time, configuration version and result/error counts; do not retain sample transaction content in that trail.
- TST-07: Humans assess satisfactory/unsatisfactory results; test completion must not trigger automatic handover.

### 8.2 Design needed

Temporary-file cleanup timing, failed-job handling, file size, timeouts, result formats and configuration version references. Customer specification documents retained for onboarding differ from test sample files; do not apply test-file deletion rules to all specification documents.

## 9. Free, Subscription and the plan catalogue

### 9.1 Confirmed entitlements and lifecycle

| Rule | Free | Subscription |
| --- | --- | --- |
| Term | Unlimited | 1 month or 1 year |
| Detection for new transactions | Rule Engine | AI; rule fallback when AI fails |
| Alerts | Rule Alert | AI Alert, or Rule Alert during fallback |
| Open cases from AI Alerts | No | Operator decides whether to open |
| Mapping/rule configuration | Staff-assisted | Staff-assisted |
| Target purchase/renewal | None | SME Admin purchases/renews online after enterprise activation; implementation deferred |

- PLN-01: Plans apply per workspace; roles and object scope are still checked separately.
- PLN-02: The landing-page selection expresses initial needs. Platform Admin allocates the agreed initial plan during onboarding; allocation does not activate production or start an initial Subscription. Post-activation purchase/renewal follows verified payment under PLN-08. Exceptional manual term adjustments require a separately agreed policy.
- PLN-03: A Subscription granted during onboarding starts its term when SME Admin accepts the approved handover and activates the workspace. An upgrade for an operational workspace starts on successful activation.
- PLN-04: Renewal while active extends the current expiry date; after expiry, the term starts on reactivation. Use calendar months/years; if the corresponding day does not exist, use the last day of the month.
- PLN-05: On expiry or early downgrade to Free by Admin: new transactions use rules, and no new cases may be opened, including from old AI Alerts. Existing cases may continue to investigation completion; old history/reports remain accessible according to permissions.
- PLN-06: AI unavailability does not remove the enterprise's Subscription. Use fallback and record the detection source.
- PLN-07: Enforce entitlements in the backend and processing flows, rather than only hiding UI. Direct API calls to open cases on Free must still be rejected.
- PLN-08: Online Subscription purchase/renewal by own-enterprise SME Admin after operational activation remains in the target SRS scope. Implement payment processing later than independent catalogue CRUD. Only verified server-side payment confirmation may apply a paid entitlement, once; browser return values and catalogue edits are not payment proof. Payment and entitlement wire contracts remain deferred.

### 9.2 Confirmed plan catalogue administration

- Platform Admin creates/views/edits plan information, names, descriptions, monthly/yearly prices and availability status.
- V1 keeps two fixed entitlement sets: Free/Subscription. Creating a plan record does not create a new entitlement type. Editing feature descriptions must not automatically change backend permissions.
- New prices apply to the next grant/renewal; retain the price at grant/renewal time so history does not change. Specific prices, currency and taxes are not finalized; do not use reference-image prices as product prices.
- Unused plans may be deleted; plans with usage history may only be discontinued. On discontinuation, existing users keep entitlements until expiry, and the plan cannot be newly granted or renewed.
- Record who changed what and when. Platform Admin still cannot view customer investigation data.
- The target enterprise UI has plan comparison cards, term-based prices and a “Current plan” status, with purchase/renewal after activation. Current backend catalogue APIs do not implement checkout, payment confirmation or enterprise entitlement changes.

Design needed: exact expiry/timezone boundaries, requests in progress during downgrades, duplicate grants/concurrent renewals, plans discontinued during onboarding and manual Admin adjustments. Do not assume exceptions may all bypass discontinued status.

## 10. AI, fallback and feedback

### 10.1 Confirmed

- AIM-01: Classification targets normal/abnormal, which is not equivalent to legitimate/fraudulent.
- AIM-02: Subscription uses AI as the primary path, without running rules simultaneously under normal conditions; rules are used when AI is unavailable.
- AIM-03: Anomalies create AI Alerts. Cases are not created automatically; the Operator reviews and decides whether to open one.
- AIM-04: Transactions processed by rule fallback during AI failure are reanalyzed after AI recovery if the transaction time falls within a valid Subscription period. Reanalysis remains allowed after the current plan has expired; distinguish processing attempts, do not overwrite old sources/results and do not bypass the conditions for opening new cases.
- AIM-05: A business outcome of “abnormal but legitimate” does not automatically mean the AI was wrong. Distinguish business conclusions from model evaluation labels.
- AIM-06: Retain investigation results as a potential feedback source. There is no commitment to automatic retraining or production deployment of a new model after confirmation.

### 10.2 Awaiting the AI team

- Dataset, features, algorithms, metrics and evidence of detecting scenarios missed by rules.
- Request/response contract, features and model/service version information. The confirmed output is Normal/Anomaly with version; confidence, explanation/evidence and risk scores are not required.
- Timeouts, retries, fallback triggers and batch inference.
- Recovery reanalysis policy still needs agreement: scheduling/rerun mechanism, creation/reconciliation of AI Alerts after fallback Rule Alerts and duplicate-alert prevention. Entitlement based on transaction time is confirmed in AIM-04 and does not depend on current plan expiry.
- Sensitive-field usage and conversion of conclusions into evaluation/training labels.

Plan entitlements and workflows can be tested with a controlled simulated adapter without waiting for the model. A shared contract must be agreed before frontend/backend integration with real AI; consumers must not invent endpoints or assume schemas.

## 11. Alerts, cases and investigation

### 11.1 Confirmed

- CAS-01: Operators review Rule Alerts for monitoring and look up their history. Investigation cases originate from eligible AI Alerts.
- CAS-02: With an active Subscription, an Operator can create one case by selecting one or more related, eligible AI Alerts from the same workspace. Validate all selected alerts before creating the case. Each AI Alert can be linked to at most one case.
- CAS-03: Operators may investigate, prepare reports and confirm conclusions themselves; enterprises with limited staff do not need a second person.
- CAS-04: Operators may assign an Investigator. Investigators access only assigned cases and data needed for them, and submit reports; the Operator gives final confirmation.
- CAS-05: SME Admin views overviews/reports without directly participating in handling. All handling steps need history for enterprise lookup.
- CAS-06: On loss of Subscription, allow completion of existing cases under PLN-05; do not allow new cases by renaming the action.
- CAS-07: Creating a case sets it to `Open`. The first assignment or the Operator starting their own investigation moves it to `Investigating`. Submitting a report moves it to `Pending Review`. The Operator confirms the final conclusion to move it to `Closed`, or requests additional work to return it to `Investigating` while retaining the submitted report. Record reassignment separately from case status.

- The confirmed conclusion codes are `CONFIRMED_FRAUD`, `ABNORMAL_LEGITIMATE`, `FALSE_ALERT` and `INSUFFICIENT_EVIDENCE`. Only an Operator confirms the final conclusion. None automatically creates a model-training label.

### 11.2 Proposed, not fully confirmed

- Allow Operators to reopen closed cases with a mandatory reason; preserve old reports/conclusions and add new history. Reopening rights after Subscription expiry need agreement.
- Cases with multiple transactions need verification results per transaction for accurate feedback; do not apply one label to all transactions merely because they share a case.

## 12. REST API credentials and event submissions

### 12.1 Confirmed API key rules

- KEY-01: The platform issues keys for customer systems to submit data; these differ from login accounts.
- KEY-02: Assigned Staff issue keys; SME Admin receives them and forwards them to the integration contact. A key is bound to a workspace and submission permission, without data-read or investigation access.
- KEY-03: Display the full key only once at issuance; store verification information, with no feature to retrieve old keys. Do not put keys in logs or the repository.
- KEY-04: Revocation stops acceptance immediately. For replacement: issue a new key, have the customer update/test, then revoke the old key; two keys are allowed during transition.

### 12.2 Automated event submissions

- Customer systems send events over HTTPS to the REST ingestion API using a workspace-scoped API key. Authenticate the key and check submission permission before validating, normalizing or accepting the payload.
- Persist acceptance durably before acknowledging success. An acceptance response and detection completion are separate outcomes. Apply the duplicate and conflict rules in section 6.2 to retries and cross-channel submissions.
- Confirm the endpoint, key header, payload and response formats, and retry behavior in the API contract.

## 13. Sensitive data protection

### 13.1 Confirmed requirements

- SEC-01: Both standard and custom fields may be sensitive. UI-only masking is insufficient; list/detail APIs must not return sensitive plaintext by default.
- SEC-02: Viewing plaintext is a separate action: the backend checks workspace, role and object/case permissions, then returns only permitted fields; record access history without decrypted values.
- SEC-03: Platform Admin and Staff cannot view production plaintext. Investigators may view it only for assigned cases and with explicit field permission. SME Admin administers explicit field-view permissions for Operator/Investigator but does not receive plaintext access.
- SEC-04: Apply protection to mapped data, original payloads/files, test data, errors, logs, notifications and exports. Do not leave plaintext elsewhere while protecting only the main table.
- SEC-05: Customers send data needed for detection through HTTPS. Masking before submission loses information; masking outgoing API responses differs from protecting ingestion transport.

### 13.2 Proposed technical approach

The initial requirement was hashing; it was later clarified that data must be recoverable for investigation. Since hashing is irreversible, backend encryption with decryption authorization is proposed for recoverable fields. Subsequent discussion confirmed API-level protection; library choices, key management and detailed permissions require review during SDD work.

- Use authenticated encryption such as AES-GCM through standard libraries; version data keys per workspace, keep protecting keys separate from the database/repository and use an appropriate key service in production.
- HMAC may be added for identifiers requiring matching. Do not hash amounts/timestamps and expect calculations and comparisons to remain possible. HMAC does not automatically make data fully anonymous.
- Account passwords use dedicated password hashing; do not use the same mechanism as business data encryption.
- Define key lifecycle, rotation, backup/recovery and lost-key handling. Do not invent algorithms.
- Precise commitment: only authorized enterprise users may view plaintext through the application. The backend still has the technical ability to decrypt for detection; do not describe this as an architecture in which the platform cannot decrypt.

References: [OWASP Cryptographic Storage](https://cheatsheetseries.owasp.org/cheatsheets/Cryptographic_Storage_Cheat_Sheet.html), [OWASP Key Management](https://cheatsheetseries.owasp.org/cheatsheets/Key_Management_Cheat_Sheet), [Google Cloud pseudonymization](https://docs.cloud.google.com/sensitive-data-protection/docs/pseudonymization).

## 14. Acceptance criteria for developing test cases

These describe target behavior, not executed test results. Each test needs seed data, preconditions, execution steps and specific pass/fail results when incorporated into the Test Plan.

| ID | Scenario | Result to verify | Rules |
| --- | --- | --- | --- |
| AC-01 | A workspace A account accesses workspace B through a direct API call | Rejected without disclosing B's data | ACC-02, ACC-05 |
| AC-02 | An account that has not completed mandatory password setup calls a protected business feature | Blocked until credential setup succeeds; setup completion alone does not bypass onboarding/activation | ACC-04, ONB-05 |
| AC-03 | A workspace has a Subscription before handover | Production remains unavailable; the term does not run during onboarding | ONB-02, ONB-03 |
| AC-04 | After Platform Admin approval and before first activation, SME Admin requests changes | Platform Admin sees the request. Retain the prior approval in history. Reject activation until Staff retests and confirms readiness, Platform Admin approves the revised configuration, and SME Admin accepts | ONB-01, ONB-02 |
| AC-05 | The same valid transaction passes through each corresponding mapping | Normalizes to the same meaning; test each channel independently without duplicate-data interference | ING-03, ING-07 |
| AC-06 | Two channels submit the same ID and content concurrently | One production transaction; no duplicate detection/alerts due to repeated ingestion | Section 6.2 |
| AC-07 | Missing required field / invalid type | Clear errors; no detection on invalid data | ING-06 |
| AC-08 | File contains valid and invalid rows | Valid rows are processed; errors are identified by row | ING-09 |
| AC-09 | File lacks a required column | File rejected before processing | ING-09 |
| AC-10 | Empty optional field with “not equal to X” condition | No match; only “has no value” matches | RUL-01 |
| AC-11 | A transaction matches 5 rules while another rule is disabled | One Rule Alert with 5 reasons; disabled rule does not participate | RUL-02, section 7 |
| AC-12 | Staff test a sample capable of triggering an alert | Results/reasons are shown; no production data is created; audit trail contains no sample data | TST-01..07 |
| AC-13 | Free directly calls the open-case API | Backend rejects it even if the UI/request is modified | PLN-07 |
| AC-14 | Subscription receives an AI Alert | No automatic case opening; Operator decides | AIM-03 |
| AC-15 | Investigator accesses an unassigned case | Rejected even if the workspace has a Subscription | CAS-04 |
| AC-16 | Expiry or early Admin downgrade | Rules for new transactions; no new cases; complete old cases and view history as permitted | PLN-05 |
| AC-17 | Renewal before/after expiry and at month-end | Correct boundaries under PLN-03/04; test timezones once agreed | PLN-03, PLN-04 |
| AC-18 | Admin changes prices or discontinues a plan with existing users | Price history unchanged; active entitlements preserved; discontinued plan cannot be renewed | Section 9.2 |
| AC-19 | AI fails, then recovers | Fallback source recorded; recovery reanalysis creates no new transaction and does not overwrite old results | AIM-02, AIM-04 |
| AC-20 | Key revoked or submitted to another workspace | Rejected; the new key works in the correct workspace during transition | KEY-02..04 |
| AC-21 | Default API returns a transaction with sensitive fields | Response contains no plaintext, including fields hidden in the UI | SEC-01 |
| AC-22 | Unauthorized user calls the plaintext-view API | Rejected; authorized users see only permitted objects, with an audit trail | SEC-02, SEC-03 |
| AC-23 | Operator selects multiple eligible AI Alerts from one workspace under an active Subscription | One Open case contains the selected alerts. Reject ineligible selections without creating partial links | CAS-02 |
| AC-24 | Investigator submits a report, then Operator requests more work and later accepts the revised report | Case moves from Investigating to Pending Review, back to Investigating and then through Pending Review to Closed. Retain the earlier report and review history | CAS-04, CAS-07 |
| AC-25 | SME Admin attempts member creation through a direct request | Reject without creating an account, even if browser controls are modified | ACC-05, ACC-07 |
| AC-26 | Assigned Staff provisions personnel during onboarding or after handover | Require an enterprise-confirmed request and valid assignment; create only Operator/Investigator accounts in that workspace, with separate contact email and attributable history | ACC-03, ACC-04, ACC-07, ACC-08 |
| AC-27 | Staff attempts provisioning without confirmation, outside an assigned workspace, or with an SME Admin/platform role | Reject without creating an account | ACC-05, ACC-07, ACC-08 |
| AC-28 | SME Admin changes a personnel role or field-view permission | Enforce own-workspace scope, permitted roles and case responsibilities; preserve authorship/history and recheck access on subsequent requests | ACC-05, ACC-09 |
| AC-29 | SME Admin locks an employee who has an active session and assigned cases | Immediately deny login and subsequent protected requests; retain cases, assignments and reports for authorized follow-up without waiting for reassignment | ACC-09 |
| AC-30 | Two Platform Admins submit the same available proposed subdomain concurrently | At most one enterprise is created with that subdomain; report the conflict without a partial usable account. An earlier availability result does not reserve the name | ACC-01 |
| AC-31 | A recipient uses an expired or already consumed password-setup link | Reject setup; never expose a password or grant an authenticated operational session | ACC-04 |
| AC-32 | SME Admin completes password setup before handover | Permit authorized onboarding only; production remains unavailable and an initial Subscription term has not started | ACC-04, ONB-02, ONB-05 |
| AC-33 | Platform Admin requests a suggestion for ABC Fashion or Công ty TNHH HTC An Giang | Return `abcfashion` or `htcangiang` with proposed hostname under `fraudguard.top` and current availability; preserve an unavailable suggestion without inventing a numbered alternative | ACC-12 |
| AC-34 | Platform Admin checks an invalid, reserved or stored subdomain label | Return the corresponding unavailable status; invalid format has no hostname. Do not disclose enterprise details or write/reserve a workspace | ACC-12 |
| AC-35 | Staff, enterprise personnel or an incomplete-setup account calls a subdomain check | Deny access; a prior AVAILABLE result does not bypass creation-time uniqueness | ACC-05, ACC-12 |

Add tests for conflict handling, case reopening and REST delivery details as those designs are finalized.

## 15. Inputs to ERD, SRS and SDD

### 15.1 Data concepts to consider

This is a list of business concepts, not a requirement for one table per row or an approved schema:

| Group | Concepts / relationships to represent |
| --- | --- |
| Customers | Enterprise, workspace, account/role; distinguish platform accounts from SME accounts |
| Implementation | Staff assignment, specifications, progress, handover requests, confirmation/requests for additions |
| Configuration | Internal fields, sensitivity classification, channel mappings, rule sets, conditions, version references |
| Testing | Runs and metrics/audit trails; no long-term sample retention |
| Ingestion | Transactions, workspace-scoped business identifiers, channels/ingestion attempts, batches and row errors |
| Detection | A transaction may have multiple processing attempts, such as fallback then AI; sources and versions must not be lost |
| Investigation | Alerts, cases, alert/transaction links, assignment, reports, conclusions, history; feedback labels need agreement |
| Plans | Plan catalogue, term prices, fixed v1 entitlements, grants/renewals and adjustment history |
| Integration/security | API keys, event processing states, encryption key references, audit |

### 15.2 Next documentation work

1. SRS: convert rules into FRs by actor, preconditions, main/exception flows and acceptance criteria; define NFRs with metrics/thresholds/measurement methods.
2. ERD: agree identifiers, cardinality, tenant scope, history and retention; do not add entities from the proposed list before they are needed.
3. SDD: describe module boundaries, API contracts, transaction boundaries, concurrency handling, background jobs, idempotency and key management.
4. Test Plan: link FR → workflow → test case; include direct API authorization, submission-channel errors, plan expiry and response protection.
5. Allocation: the team has divided workflows, but details were not provided in the discussion; do not assign member names/owners on your own. Each workflow needs a team-confirmed owner.

Do not claim that new rules in this document already match the code. A separate comparison must state what exists, is missing, differs, and remains only demo/stub behavior.

## 16. Open decisions

| ID | Decision needed | Impact |
| --- | --- | --- |
| OPEN-01 | Required fields; empty-value definitions, types/formats, timezones, unique transaction identifiers | Mapping, validation, ERD |
| OPEN-02 | Mapping and rule release/versioning; old data after configuration changes | Traceability, consistency |
| OPEN-03 | Testing conflicting submissions, permissions, temporary storage/retention and comparison | Ingestion, UI, security |
| OPEN-04 | Closed-case reopening and per-transaction conclusions | ERD, permissions, feedback |
| OPEN-05 | AI inputs/outputs, dataset/features, timeouts, recovery reanalysis and labels | AI integration and evaluation |
| OPEN-06 | REST ingestion endpoint, key header, payload and response formats, and retry behavior | Contract and operations |
| OPEN-07 | Sensitive-field list, plaintext viewers, keys/backup/retention | Security SDD |
| OPEN-08 | Durable email dispatch/retry/recovery, unlocking and administrative data deletion. Setup links are single-use for 24 hours, resend invalidates the old token and delivery email is explicitly required. Replacement requires current-admin/version confirmation and successful setup-mail delivery before revoking the previous admin. | IAM and data lifecycle |
| OPEN-09 | Realtime/batch performance, upload limits, system load, storage, backup/recovery | Measurable NFRs |
| OPEN-10 | Dashboard, report, export, in-app/email and platform monitoring details | Required by proposal, not yet analyzed in detail |
| OPEN-11 | Exact expiry boundaries, in-flight requests, concurrent grants/renewals and plan exceptions | Subscription lifecycle |
| OPEN-12 | Whether the Rule Alert action records review or flags the alert for follow-up | Operator workflow, UI, tests |
| OPEN-13 | Environment-specific V5 rollout: reconcile verified workspace rows for any unmapped account keys, update external clients to `workspaceKey` input and require enterprise re-login; the backend UUID/key contract is implemented | Deployment, frontend integration and legacy data reconciliation |
| OPEN-14 | Complete registration of `fraudguard.top`, DNS/HTTPS, local/production hostname routing and domain-to-key enforcement. Naming, reserved labels and equality with workspace key are defined in ACC-12; creation remains unimplemented | Deployment and enterprise provisioning |

## 17. Compare with the proposal before releasing official documentation

| Topic | Treatment |
| --- | --- |
| Risk Score Gateway and 0–100 scores | BM03 already describes removing the shared mechanism; do not reintroduce it into the software |
| AI confidence, explanation/evidence | Still required by the proposal; awaiting AI review, removal not confirmed |
| Dynamic rules, onboarding and configuration | Elaborate in the SRS; do not assume all demo UI behavior is approved scope |
| Plans/pricing, subdomains, data-viewing rights and handover | Detailed decisions from discussion; trace to FRs and review with the team |
| AI recovery reanalysis, conflict testing, case reopening | Distinguish confirmed decisions from proposals in each section; assess scope impact |
| AI detects cases missed by rules | A goal requiring experimental evidence, not a proven result |

The original proposal and review forms were not modified in this consolidation. This document does not replace the BM02 self-review using the standard prompt or prove that the repository is ready for a review-2 tag.
