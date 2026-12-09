# Report 1 context diagram

This figure answers: what data does SME-FraudGuard exchange with its users and external systems? Place it in Report 1, section 3, and reuse the same boundary in Report 3, section 1.

Status: **accepted for the user-finalized Report 1 on 8 December 2026**. This records the user's content and diagram acceptance, not supervisor approval. The files in this folder are the accepted source and synchronized exports; regenerate them in place rather than accumulating numbered copies. Paste the PNG after the problem table in section 3 and before section 4, replacing the earlier context image if present. Use the caption below. The current native placement, italic centered caption and exported figure page were checked during the cross-report consistency review.

Report formatting rule: italicize and center-align diagram captions beneath their figures throughout the report set. Preserve the template's caption typography and keep each caption on the same page as its figure.

Retain the accepted editable source, renderer, flow catalogue and publication exports. This folder contains one current set and no obsolete candidate copies to remove. Generated review renders are temporary. Retain the original guideline/template library separately from publication assets.

- [Editable draw.io source](context-diagram.drawio)
- [SVG](context-diagram.svg) and [publication PNG](context-diagram.png)
- [One-way data-flow catalogue](data-flows.tsv), for alignment with Report 3 external interfaces

Regenerate from the repository root with `python docs/diagrams/report-1-context/render_context.py`. The renderer uses the existing Pillow installation and Windows Calibri fonts. It creates nine external entities and eighteen directed data flows, with no internal module or external-to-external connection.

The five user roles, electricity/order domains, ingestion channels and internally delivered AI capability follow approved registration v3, section 3.2. Account setup, protected document handling and online subscription purchase follow the agreed business specification (ACC-04, WF-01 and PLN-08). Email, VNPay and Cloudinary boundaries follow the existing Report 4 architecture sources. Provider names identify selected integrations; this figure does not assert deployment or test completion.

The AI Service, rules, portals and database belong inside the SME-FraudGuard product boundary and are intentionally not decomposed here. Customer Data Systems represents the external electricity-data or order-data source for the customer's agreed deployment. Human-operated CSV/Excel input is represented through Operator and sample configuration through Implementation Staff. Email dispatch acceptance/failure is a provider response, not a guarantee of recipient delivery. Authentication exchanges are common to all user roles; the labelled flows focus on each role's business data.

The figure follows the SEP490 Wiegers-style context guidance: one system ellipse, one rectangle per external entity, separate one-way arrows and noun-based data labels. Its caption is: “SME-FraudGuard exchanges operational data with five user roles and four external systems while retaining detection and investigation within its product boundary.”

Reuse this accepted boundary and data-flow catalogue when preparing Report 3. Repository peer review and the AI-use declaration in Report 2 remain separate requirements; user acceptance does not assert those checks or supervisor approval.

The current native figure captions include full-size SVG links for detailed review. Reduced A4 workflow figures may require zooming; this does not certify a minimum printed label size.
