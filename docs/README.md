# Documentation workspace

The six reports below are the only active report baseline, selected by the team. Each native document retains its main tab; each report folder contains one matching PDF. Older report/diagram sets are removed from the working tree. Historical committed assets remain in Git history, including the `review-2` tag; it does not identify this documentation baseline or certify a software release.

| Report | Editing authority | Selected snapshot |
| --- | --- | --- |
| R1 — Project Introduction | [Native report](https://docs.google.com/document/d/15msYwNoNTVS8EOwOGVKU15uraGM-94HjaPmV-g2O8DA/edit?tab=t.f7hpuuokeh9m) | [PDF](02_Reports/Report1_ProjectIntroduction/SEP490_FA26SE215_Report1_ProjectIntroduction_v2.pdf) |
| R2 — Project Management Plan | [Native report](https://docs.google.com/document/d/1NGwbX6gPZvaInbTGgmfvxWdRBS2pBH-kR5nuP8EhU50/edit?tab=t.hmn449c2i6a3) | [PDF](02_Reports/Report2_ProjectManagementPlan/SEP490_FA26SE215_Report2_ProjectManagementPlan_v2.pdf) |
| R3 — Software Requirements Specification | [Native report](https://docs.google.com/document/d/1HiJnq5W_VxXMD3-4cvueYZQ__frEhbConCEk0zPV54E/edit?tab=t.455bedfypkvv) | [PDF](02_Reports/Report3_SRS/SEP490_FA26SE215_Report3_SRS_v2.pdf) |
| R4 — Software Design Description | [Native report](https://docs.google.com/document/d/1mDsSmFO3WhotavmjuqLDiMffQZpjJftQtttvYGJf-a4/edit?tab=t.r4w97aueyv22) | [PDF](02_Reports/Report4_SDD/SEP490_FA26SE215_Report4_SDD_v2.pdf) |
| R5 — Test Documentation | [Native report](https://docs.google.com/document/d/1wYk7fiQqEdySSm8AwL2fUi29o7t_wNj449oRdj9OjhU/edit?tab=t.4pi494j382x8) | [PDF](02_Reports/Report5_TestDocumentation/SEP490_FA26SE215_Report5_TestDocumentation_v2.pdf) |
| R6 — Software User Guides | [Native report](https://docs.google.com/document/d/1T4YRUhyrmFH02vaWKkgolFC4Iom4xrz9aK1uo4xClYo/edit?tab=t.q8p34o9sj8a2) | [PDF](02_Reports/Report6_UserGuides/SEP490_FA26SE215_Report6_UserGuides_v2.pdf) |

## Scope and traceability

Register v3 and the main SRS control scope. The SRS contains 77 FRs, 71 BRs, 44 UC identifiers and 18 UI identifiers. The SDD maps all 77 FRs; the test document retains the same requirement statements and BR references. WF-01 is setup/handover, WF-02 CSV detection, WF-03 REST event detection and WF-04 investigation/reporting. Effective Free/Subscription routing applies inside detection workflows; authenticated Webhooks remain an additional ingestion channel.

There are 45 selected illustrations: [R1 context](diagrams/report-1-context/README.md), [R2 schedule](diagrams/report-2-gantt/README.md), [18 R3 figures](diagrams/report-3-srs/v2/README.md) and [25 R4 figures](diagrams/report-4-sdd/v2/README.md). Keep their source files, PNG/SVG exports and renderer dependencies together. Figure captions are italic and centered; full-size SVG links support dense complete workflows. R6 retains four screenshot positions awaiting real synthetic-demo captures.

The three students and one supervisor have the same package ownership in R1/R2. Review 1 is 30 September, construction starts 1 October and completion is planned for 6 December 2026. Planning dates and historical document dates do not establish actual completion or execution results. Current Sheets are workbook revision 2.1 with 171 unique TC IDs; test/evaluation evidence remains as recorded in R5.

## Required supporting material

- [Register v3](01_Registration/Phieu_FA26SE215_v3.docx); earlier submitted registration copies and BM03 remain formal provenance, not competing report baselines.
- [BIZ business specification](00_Reference/SOFTWARE_V1_BUSINESS_SPEC.md) and [FRS function reference](00_Reference/Software_v1_Function_Reference.md), retained because the SRS cites them. Use the main SRS when a source statement differs.
- `00_Reference/` retains original guidelines and workflow references. `03_SelfReview/`, `04_DesignBrief/` and `05_PostReview2/` retain submitted BM forms and the commitment referenced by R2.
- [R4 generated source evidence](02_Reports/Report4_SDD/generated/README.md) and [R5 synthetic fixtures](02_Reports/Report5_TestDocumentation/test-data/fixture-manifest.json) support the selected reports.

Keep changes in the existing main tabs and refresh only their matching snapshots after team review. Preserve original guidelines, real execution evidence, credentials, model assets and customer data independently of report cleanup. Documentation selection and automated checks are not supervisor approval or business-test acceptance.
