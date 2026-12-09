# Report 3 SRS v2 diagrams

This working set supports the **Report 3 – SRS v2** tab of the [native Report 3](https://docs.google.com/document/d/1HiJnq5W_VxXMD3-4cvueYZQ__frEhbConCEk0zPV54E/edit?tab=t.455bedfypkvv). The requirements baseline is Register v3, finalized Report 1 and that SRS tab. These are business requirements diagrams, not implementation or test-execution evidence. Superseded report tabs and diagram directories are removed from the active workspace.

The set contains **18 figures**: one overall activity, four complete workflow activities, one principal-goal use-case overview, eight detailed use-case views, two state machines and two screen flows. The eight detailed use-case views cover all 44 catalogue identifiers exactly once; the overview deliberately repeats selected principal goals.

Status: inserted and revised in the existing SRS v2 tab on 9 December 2026. All eighteen image/caption pairs were checked in the exported PDF: each caption is italic and centered below its image on the same page, with preserved aspect ratio. At the user's explicit request, each workflow remains one complete diagram, without page parts or C-code connectors. The dense activities need enlarged SVG viewing; the printed-page font-size limitation remains disclosed rather than marked as passed. Only the main native tab is retained after team selection. This records insertion and layout verification, not supervisor approval or PR review.

## Current sources and exports

- `layouts.json` and `render_layouts.py`: controlled positions and labels for all eighteen diagrams, with collision and text-fit checks.
- `activity-*.drawio`, `uc-*.drawio`, `state-*.drawio`, `screen-*.drawio`: editable positioned sources for diagrams.net.
- `exports/*.png`: publication images; `exports/*.svg`: scalable images of the same current figures.

For native Google Docs insertion, keep a workflow PNG below the provider's 25-megapixel limit by proportionally reducing a temporary copy (for example, to fit within 3800 × 6000 pixels). Keep the full-resolution repository export and SVG unchanged. Fit the inserted image within 440 × 580 pt while preserving its aspect ratio and keeping the italic, centered caption on the same page.

The generated draw.io sources contain editable shapes and explicit connector waypoints. Layout edits made there must also be carried back into `layouts.json` before regeneration. Regeneration replaces the current exports; do not accumulate numbered candidates alongside this set.

Use-case associations are solid, unlabelled and have no arrowheads. A short actor-side margin keeps every fan outside the actor figure and its name. The remaining association segment is direct and straight. There are no curved connectors. Screen arrows identify navigation rather than lifecycle transitions; state-machine labels use event `[guard] / action`. Activity decisions cite the governing BR and retain important failure paths.

In `uc-access`, **Account holder (PA / ST / SA / OP / IN)** is a visual grouping of the five existing human roles for their identical access/notification goals. It adds no sixth role, role inheritance or extra authorization. Email Service supports initial setup within UC-02; ordinary password changes do not imply an email exchange. Scheduler in `uc-detection` supplies the time checks used by FR-15 / UC-42, rather than acting as a new data-ingestion source. Actor–goal links do not override the detailed permission matrix.

## Paste locations and captions

Use the full-resolution PNG, preserve its aspect ratio, and **italicize and center the caption beneath the image on the same page** using the supplied template's caption typography. Keep each image with its caption. The caption is a conclusion, not a second copy of the diagram title. Check readability at the actual pasted size; complex activities may need a wider figure area. Do not shrink a diagram until its labels are unreadable.

| Figure | PNG | Paste location in the SRS v2 tab | Caption |
| --- | --- | --- | --- |
| 4.1-0 | [activity-overall.png](exports/activity-overall.png) | After the overall-flow text, before WF-01. | Customer setup, detection and human investigation form one controlled business flow; the assigned-Investigator path is illustrated, and Operator may also investigate directly under BR-58. |
| 4.1-1 | [activity-wf01.png](exports/activity-wf01.png) | After the WF-01 paragraph, before WF-02. | Account setup permits specification submission before production activation; the current configuration still requires Staff readiness, Platform Admin approval and SME Admin acceptance. |
| 4.1-2 | [activity-wf02.png](exports/activity-wf02.png) | After the WF-02 paragraph, before WF-03. | Electricity and order-count CSV inputs use rules under Free or AI under Subscription; valid rows continue despite row errors, and AI failure uses rule fallback. |
| 4.1-3 | [activity-wf03.png](exports/activity-wf03.png) | After the WF-03 paragraph, before WF-04. | Authenticated REST events support per-event rules or interval-based AI; Operator reviews alert reasons while SME Admin follows enterprise-scoped trends. |
| 4.1-4 | [activity-wf04.png](exports/activity-wf04.png) | After the WF-04 paragraph, before section 4.2. | Related eligible AI Alerts form one case; Investigator submits the report, Operator requests more evidence or confirms closure, and SME Admin views the confirmed outcome. |
| 4.2-0 | [uc-overview.png](exports/uc-overview.png) | Section 4.2, after the overview explanation and before the eight detailed views. | Principal actor goals connect onboarding, ingestion, anomaly review and investigation; detailed views cover the remaining goals and integrations. |
| 4.2-1 | [uc-access.png](exports/uc-access.png) | After Figure 4.2-0 and before Table 4.2-1; first of the eight detailed UC figures. | Shared account and notification goals apply to the five existing human roles, with safe monitoring reserved for Platform Admin. |
| 4.2-2 | [uc-customers-plans.png](exports/uc-customers-plans.png) | Immediately after Figure 4.2-1. | Customer provisioning, personnel administration and paid entitlement remain separated by role and verified gateway participation. |
| 4.2-3 | [uc-specification.png](exports/uc-specification.png) | Immediately after Figure 4.2-2. | Assigned Staff configures and tests the agreed specification while authorized onboarding roles access protected specification records. |
| 4.2-4 | [uc-handover.png](exports/uc-handover.png) | Immediately after Figure 4.2-3. | Handover, configuration releases and integration credentials require the distinct actions permitted to each role. |
| 4.2-5 | [uc-ingestion.png](exports/uc-ingestion.png) | Immediately after Figure 4.2-4. | REST, Webhook and file submissions share scoped validation and expose reconciled ingestion outcomes. |
| 4.2-6 | [uc-detection.png](exports/uc-detection.png) | Immediately after Figure 4.2-5. | Operator reviews detection signals and history while shared processing applies the specified entitlement and observation context. |
| 4.2-7 | [uc-investigation.png](exports/uc-investigation.png) | Immediately after Figure 4.2-6. | Operator controls case initiation and conclusions while an Investigator acts only within the current assignment and field permissions. |
| 4.2-8 | [uc-reporting.png](exports/uc-reporting.png) | Immediately after Figure 4.2-7, then retain Table 4.2-1 and the detailed specifications. | Reporting remains scoped to each role, with Investigator report access restricted to currently assigned cases. |
| 4.4-1 | [state-onboarding.png](exports/state-onboarding.png) | Section 4.4 A, after its introductory label and before the onboarding-state table. | Initial onboarding reaches Operational only through the required confirmations, and revision requests return it for renewed approval. |
| 4.4-2 | [state-investigation.png](exports/state-investigation.png) | Section 4.4 B, after its introductory label and before the case-state table. | Investigation progresses through report review, with additional work returning to Investigating and only Operator confirming Closed. |
| 5-1 | [screen-platform.png](exports/screen-platform.png) | Section 5, after its introductory requirements and before Table 5-1; first screen-flow figure. | Platform navigation exposes customer administration, configuration and review functions according to platform role and current assignment. |
| 5-2 | [screen-customer.png](exports/screen-customer.png) | Immediately after Figure 5-1, before Table 5-1. | Customer navigation separates organization administration, operational review and assigned-case handling while rechecking access at each target. |

Prefix each pasted caption with `Figure <number>.` The numbering is local to this SRS tab and is independent of the similarly numbered tables. References to the Report 1 context diagram remain unchanged; the ERD belongs in Report 4.

## Regenerate and check

Requires Python with the existing Pillow package and Windows Calibri fonts. No application dependency or downloaded rendering binary is needed.

From the repository root:

```powershell
.\docs\diagrams\report-3-srs\v2\render.ps1
```

For only the controlled layouts:

```powershell
python docs/diagrams/report-3-srs/v2/render_layouts.py
```

The layout renderer fails for overlapping node bounds, text outside its shape, diagonal segments outside the intentionally direct use-case associations, connectors crossing another node, connectors returning through their own actor/name area, and navigation/transition labels colliding with nodes, other labels or other connectors. Activity checks require a single initial node, labelled decision branches, explicit alternative-flow merges, reachability of every flow node, and an ending reachable from every node. These checks complement visual inspection; they do not certify all UML semantics or final document page fit.

The four workflow activities follow the [declared end-to-end workflows](https://ongoing.f-caps.net/#/wf). WF-01 starts with Platform Admin provisioning after consultation: SME Admin sets up the account and enters the workspace before submitting specifications. Staff readiness, current-revision Platform Admin approval and SME Admin activation remain separate gates. WF-02 imports electricity or order-count CSV data, retains valid rows from mixed imports and uses rules for Free or AI for Subscription, with rule fallback on AI failure. WF-03 ingests order events through authenticated REST API; rules assess events and AI assesses order-count intervals. WF-04 illustrates first assignment to an Investigator, report submission, requests for additional evidence and Operator-confirmed closure, followed by SME Admin access to the confirmed report. Direct Operator investigation remains an alternative under BR-58.

The four workflow activities use separate role swimlanes, straight connectors, explicit merge nodes and short BR-labelled decisions. Rule fallback creates an alert only when a rule matches; Normal outcomes do not create a new alert. System partitions have additional width for alternative system outcomes. Action labels are concise; use the adjacent SRS text, Business Rules and detailed use cases for complete guards, cleanup obligations, error semantics and permitted alternatives. Full workflow SVGs support zooming without raster blur. Recovery reanalysis remains in the detailed requirements rather than replacing the CSV workflow's main purpose.

## Retention

Keep this single synchronized source/export set. Superseded report diagram folders and rejected publication candidates have been removed after team selection. Original guidelines and the citation sources required by the main reports remain available.

The current native figure captions include full-size SVG links for detailed review. Reduced A4 workflow figures may require zooming; this does not certify a minimum printed label size.
