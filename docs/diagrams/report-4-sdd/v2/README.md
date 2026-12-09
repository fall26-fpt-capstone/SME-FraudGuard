# Report 4 v2 illustrations

These 25 illustrations are the selected sources and exports for the main SDD. Superseded figure sets and unused alternatives are removed. Captions are italic and centered; native captions include full-size SVG links. Team selection does not certify supervisor approval or executed acceptance tests.

The logo architecture is authored directly in `exports/component.svg`; its logo bytes are embedded and their attribution is retained in `architecture-logo-sources.json`. This SVG is both the editable source and the selected vector publication file. Keep it when regenerating the other figures.

## Figure catalogue

| Figure | View | Editable source | SVG | PNG |
| --- | --- | --- | --- | --- |
| Figure 1.1-1 | System architecture and intended hosted technology profile | [Editable SVG](exports/component.svg) | [SVG](exports/component.svg) | [PNG](exports/component.png) |
| Figure 1.2-1 | Local Docker deployment profile | [Source](render_publication.py) | [SVG](exports/deployment.svg) | [PNG](exports/deployment.png) |
| Figure 2.1-1a | Conceptual view — customer preparation and plans | [Source](concept-setup.puml) | [SVG](exports/concept-setup.svg) | [PNG](exports/concept-setup.png) |
| Figure 2.1-1b | Conceptual view — observations and detection | [Source](concept-detection.puml) | [SVG](exports/concept-detection.svg) | [PNG](exports/concept-detection.png) |
| Figure 2.1-1c | Conceptual view — investigation and retained outcomes | [Source](concept-cases.puml) | [SVG](exports/concept-cases.svg) | [PNG](exports/concept-cases.png) |
| Figure 2.2-1a | Identity and credential history | [Source](logical-identity.puml) | [SVG](exports/logical-identity.svg) | [PNG](exports/logical-identity.png) |
| Figure 2.2-1b | Enterprise preparation and handover | [Source](logical-onboarding.puml) | [SVG](exports/logical-onboarding.svg) | [PNG](exports/logical-onboarding.png) |
| Figure 2.2-1c | Offers, purchases and entitlement | [Source](logical-commercial.puml) | [SVG](exports/logical-commercial.svg) | [PNG](exports/logical-commercial.png) |
| Figure 2.2-2a | Versioned configuration and application | [Source](logical-configuration.puml) | [SVG](exports/logical-configuration.svg) | [PNG](exports/logical-configuration.png) |
| Figure 2.2-2b | Accepted input and file outcomes | [Source](logical-ingestion.puml) | [SVG](exports/logical-ingestion.svg) | [PNG](exports/logical-ingestion.png) |
| Figure 2.2-2c | Attempts, alerts and AI controls | [Source](logical-detection.puml) | [SVG](exports/logical-detection.svg) | [PNG](exports/logical-detection.png) |
| Figure 2.2-3a | Investigation lifecycle and reports | [Source](logical-investigation.puml) | [SVG](exports/logical-investigation.svg) | [PNG](exports/logical-investigation.png) |
| Figure 2.2-3b | Reporting, notices, audit and field access | [Source](logical-reporting.puml) | [SVG](exports/logical-reporting.svg) | [PNG](exports/logical-reporting.png) |
| Figure 3.1-1 | Core responsibilities — configuration and detection | [Source](render_publication.py) | [SVG](exports/class-detection.svg) | [PNG](exports/class-detection.png) |
| Figure 3.1-2 | Core responsibilities — cases, payment and delivery | [Source](render_publication.py) | [SVG](exports/class-cases.svg) | [PNG](exports/class-cases.png) |
| Figure 3.2-1 | Exact-revision readiness, approval and activation | [Source](sequence-handover.puml) | [SVG](exports/sequence-handover.svg) | [PNG](exports/sequence-handover.png) |
| Figure 3.2-2 | Accepted identity, AI fallback and retained recovery | [Source](sequence-detection.puml) | [SVG](exports/sequence-detection.svg) | [PNG](exports/sequence-detection.png) |
| Figure 3.2-3 | Case linkage and immutable report review | [Source](sequence-investigation.puml) | [SVG](exports/sequence-investigation.svg) | [PNG](exports/sequence-investigation.png) |
| Figure 3.2-4 | Verified payment and one-time entitlement | [Source](sequence-payment.puml) | [SVG](exports/sequence-payment.svg) | [PNG](exports/sequence-payment.png) |
| Figure 3.2-5 | Committed notices and independent email dispatch | [Source](sequence-email.puml) | [SVG](exports/sequence-email.svg) | [PNG](exports/sequence-email.png) |
| Figure 3.3-1 | Algorithm 1 — normalization and plan routing | [Source](algorithm-routing.puml) | [SVG](exports/algorithm-routing.svg) | [PNG](exports/algorithm-routing.png) |
| Figure 3.3-2 | Algorithm 2 — pinned electricity inference | [Source](algorithm-electricity.puml) | [SVG](exports/algorithm-electricity.svg) | [PNG](exports/algorithm-electricity.png) |
| Figure 3.5-1 | Configuration and sample evidence | [Source](render_publication.py) | [SVG](exports/ui-configuration.svg) | [PNG](exports/ui-configuration.png) |
| Figure 3.5-2 | Import outcomes and detection | [Source](render_publication.py) | [SVG](exports/ui-observations.svg) | [PNG](exports/ui-observations.png) |
| Figure 3.5-3 | Case report and Operator review | [Source](render_publication.py) | [SVG](exports/ui-investigation.svg) | [PNG](exports/ui-investigation.png) |

## Regeneration

Run from the repository root with Java 21, PlantUML 1.2026.9, Graphviz and Python (Pillow for publication images). Point `PLANTUML_JAR` at the local PlantUML installation; the jar is not committed.

```powershell
python docs/02_Reports/Report4_SDD/generated/generate_inventory.py
python docs/diagrams/report-4-sdd/v2/build_figures.py
java -DPLANTUML_LIMIT_SIZE=20000 -jar $env:PLANTUML_JAR -charset UTF-8 -checkonly docs/diagrams/report-4-sdd/v2
java -DPLANTUML_LIMIT_SIZE=20000 -jar $env:PLANTUML_JAR -charset UTF-8 -tsvg -o exports docs/diagrams/report-4-sdd/v2
java -DPLANTUML_LIMIT_SIZE=20000 -jar $env:PLANTUML_JAR -charset UTF-8 -Sdpi=144 -tpng -o exports docs/diagrams/report-4-sdd/v2
python docs/diagrams/report-4-sdd/v2/render_publication.py
```

Run the publication renderer last. The authored architecture SVG and PNG are preserved by the generators. It provides controlled orthogonal layouts for class/deployment views and adds the UI plates. The corresponding PlantUML class/deployment files retain the selected semantic relationships; their automatic layout differs from the publication images. The renderer reuses the repository's Report 3 routing primitives; retain that source when regenerating. Its connector assertions cover those controlled layouts, not every automatic PlantUML path.

## Interpretation and evidence limits

- Conceptual views use business concepts and cardinalities without physical keys, types or junction tables. Shared enterprise/account concepts refer to the same objects across views.
- Logical views cover 46 currently mapped tables and display keys, unique-group columns and lifecycle fields. Full columns and cross-view references remain in Report 4 Table 2.2-1, `schema-evidence.json` and the ordered migration source. A unique group does not make each member column independently unique. Solid relationships represent declared foreign keys; dashed revision relationships are checked by services. One edge may summarize multiple foreign-key roles between the same two tables; inspect the listed columns and migration evidence for each role.
- The physical baseline is source-derived through Flyway V29. Four legacy V1 tables and Flyway's schema-history table are distinguished from the 46 mapped domain tables. No live database/schema reconciliation or migration execution is certified.
- Deployment depicts the local Compose profile described in Report 6. Intended hosted infrastructure remains a separate design. The figure is not proof that every container, callback, email provider or production endpoint was exercised.
- Class members and sequence messages use selected source names. Common actor/session parameters are omitted in class views. Diagram responsibility mappings do not certify executed tests or coverage.
- Initial input acceptance and detection share a database transaction; no durable acceptance queue is claimed. Email dispatch has a separate retry/transaction boundary.
- The electricity model adapter is distinguished from a generic order-count detector. The supplied 0.421 reconstruction threshold is not an agreed precision/recall/F1 target, risk score or accuracy result. Quality targets and the acceptance deadline remain unconfirmed.
- UI plates are schematic design illustrations with synthetic data and explicit empty/loading/error/ready behavior. They are not runtime screenshots or an approved prototype.

The report PDF is the team-selected document snapshot; it does not certify an accepted software release. Full-size SVG links support detailed inspection of dense views; reduced A4 figures are not claimed to preserve a minimum printed label size.


The architecture reflects the intended AWS/Cloudflare/Neon profile; Figure 1.2-1 describes the separate local installation. The 4 November 2026 record refers to the earlier design baseline at revision `421adda`, rather than dating the later template migration or asserting supervisor approval.
