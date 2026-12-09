# Report 2 schedule Gantt

This figure answers which demonstrable increment is planned for each iteration and when reports and release gates are due, for the team leader and supervisor. It belongs in **Report 2, section 3**, after Table 3-2 and before the iteration-review procedure.

- [SVG for enlarged viewing](gantt.svg) and [publication PNG](gantt.png).
- [Editable Mermaid Gantt](gantt.mmd), [canonical dates](schedule.json) and [renderer](render_gantt.py).
- [Native Report 2](https://docs.google.com/document/d/1NGwbX6gPZvaInbTGgmfvxWdRBS2pBH-kR5nuP8EhU50/edit?tab=t.hmn449c2i6a3).

Regenerate from the repository root with `python docs/diagrams/report-2-gantt/render_gantt.py`. The renderer uses the existing Pillow installation and Windows Calibri fonts. `schedule.json` controls the synchronized SVG, PNG and Mermaid outputs. Bar end dates are inclusive; Mermaid task durations include the final day. Weekly ticks, zero-duration diamond milestones and straight dependency segments follow the SEP490 Gantt guideline. Preparation is not counted as an iteration.

The baseline matches R2 Tables 3-1 and 3-2: Review 1 on 30 September 2026, coding from 1 October, six construction iterations, Reports 5–6 on 4 December, release candidate on 5 December and Report 7/final handover on 6 December. Each iteration-end diamond is a planned demo, not an executed result. The combined AI/integrated checkpoint is planned for 29 November; it does not assert supervisor approval of Research Component parts 1–4. That approval date and later course appointments remain unconfirmed and are not invented as dated milestones.

Caption, centered beneath the image: **Figure 3-1. Six demonstrable iterations follow Review 1 and lead to planned handover on 6 December 2026.**

Status: inserted in the current R2 tab; the exported PDF places the complete image and its italic, centered caption together on page 13. Rendering assertions check date order, consecutive iterations and label fit outside the timeline. The diagram self-check confirms the report/delivery dates and four-workflow mapping. The separate research sign-off date is still unconfirmed, and a repository PR review has not been performed. Mermaid source is generated from the same dates; the inspected publication exports use the included Python renderer.

Keep this one current source/export set and regenerate in place. User acceptance, supervisor approval and repository PR review are separate checks; none is inferred from rendering or insertion. The report's AI verification policy remains in section 8.

The current native figure captions include full-size SVG links for detailed review. Reduced A4 workflow figures may require zooming; this does not certify a minimum printed label size.
