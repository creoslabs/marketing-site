# Signal: what the Figma build removed or replaced

The Signal Design File (Figma, fileKey `mFtNWiPtaZmsyctFe9MYSo`) is the reference. Where the file has an element, the build copies it. Where the product had something the file does not show, it is removed and listed here so it can be put back.

**How to restore anything:** the last commit before the Figma build is `f4451d3`. The old code for any file is `git show f4451d3:<path>`. Everything below says which file it came from.

**Rule used while building:** the file's layout, colours, type, spacing and wording are copied exactly. Where the file shows something the product has no data for (for example "Top 18% of beauty ads"), it is not invented; it is listed under "In the file, not built" so it can be decided.

## Overview (`/signal/dashboard`, fixture `/qa/overview`)

### Removed (decided)

| ID | What was removed | Where it was | What it did |
|---|---|---|---|
| OV-1 | "Assessed" date-range dropdown (Any time, 90 days, 30 days) | `dashboard-view.tsx`, `page.tsx` | Filtered every figure on the page by assessment date. Also read `?range=` from the address. |
| OV-2 | "Campaign" dropdown and Apply button | `dashboard-view.tsx`, `page.tsx` | Filtered by campaign. Also read `?campaign=` from the address. |
| OV-3 | "Clear filters" link | `dashboard-view.tsx` | Reset the two filters. |
| OV-4 | "N analyses are running now" notice, and its `getPendingCount` call | `dashboard-view.tsx`, `page.tsx` | Said how many analyses were in progress. |
| OV-5 | Subtitle "Client A · 8 creatives assessed. Readiness rates creative against best practice; it is not a prediction of results." | `dashboard-view.tsx` | Gave the workspace, the count and the disclaimer. Now "Here's how your creative is performing." |
| OV-6 | Wording that only existed for the filters: "in this view", ", counted across the whole workspace", "Recurring weaknesses are counted across the whole workspace, not only this view." | `dashboard-view.tsx` | Explained filtered figures. |
| OV-7 | Workspace name above the heading (the old `eyebrow`) | `dashboard-view.tsx` | Showed which client workspace you were in. Now the file's date line. |
| OV-8 | Old "Recently assessed" card | `dashboard-view.tsx` | Five recent creatives as a small list. Replaced by the file's "Recent analyses" table. |

### Replaced with real data (the file's version had no data behind it)

| ID | In the file | Built as |
|---|---|---|
| OV-R1 | "Top opportunity" card: "+12 pts", "Move your key message into the first 2 seconds", "TikTok best practice", "Save" | "Most common weakness": count chip, the weakness, "Assessed on N creatives", "View these". |
| OV-R2 | "Agency benchmark": "+8.4%", "Across 38 creatives this month" | "Readiness trend" or "Readiness by month", using the real 30-day change and monthly averages. |
| OV-R3 | "Strong performer", "Top 18% of beauty ads" | The product's readiness band ("Ready for review" and so on). |
| OV-R4 | Three sub-scores: Best practice, Technical, Creative | Two: Strategic and Technical. |
| OV-R5 | Status chips Strong / Improve / Excellent | Ready / Minor fixes / Revise / Major revision. |
| OV-R6 | Column names Platform, Score, Status, Analyzed | Placement, Readiness, Band, Assessed. |
| OV-R7 | "Analyzed 24 minutes ago", "Today, 10:42 AM", "Yesterday" | The assessed date ("Dec 6"). |

### In the file, not built (no data, or not in the product)

Light/dark toggle, "⌘N" on New analysis, the hero "•••" menu, "Export report", the bell's unread dot, the drop zone ("Drop an ad here, or browse files" and the file-type line), a LinkedIn tile, "Compare" as a nav label, and the "Account" group (Settings, Help & resources).

### Still on the page, not in the file (decision pending)

Sidebar: collapse button, app switcher menu, workspace menu, "Workspace tools" and "Organisation" groups, "Organisation settings", the plan block's "left · resets" line, the profile menu. Hero: "Readiness" label and note, "TikTok +1", the "Video ·" tag, empty-card text. Right column and table: the extras listed as groups A, C, D, E in the review. The whole "Workspace health" section (F1 to F11). These stay until a decision is made.
