# Signal: what the Figma build removed or replaced

The Signal Design File (Figma, fileKey `mFtNWiPtaZmsyctFe9MYSo`) is the reference. Where the file has an element, the build copies it. Where the product had something the file does not show, it is removed and listed here so it can be put back.

**How to restore anything:** the Overview as built is in commit `1abff13`, and everything not yet rebuilt is unchanged in it. The old code for any screen is `git show 1abff13:<path>` (for the Overview itself, use `f4451d3`). Everything below says which file it came from.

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


## New analysis (`/signal/analyze`, fixture `/qa/analyze`)

Files: `analyze/page.tsx`, `analyze/analyze-dropzone.tsx` (layout replaced, upload and run logic kept), new `analyze/analyze.module.css`, `analyze/analyze-header.tsx`.

### Removed (not in the file)

| ID | What was removed | What it did |
|---|---|---|
| NA-1 | "Workspace and campaign" section: the workspace dropdown, the inline "create workspace" option, and the remembered last workspace | Let you pick which client workspace an upload was filed under. Now an upload goes to the workspace chosen in the sidebar (or to none when "all workspaces" is selected). |
| NA-2 | Campaign field (with suggestions from existing campaigns) | Tagged an upload with a campaign. Uploads no longer carry one. |
| NA-3 | Page header "Analyse creative" with organisation and workspace names and the sentence about format detection | Replaced by the file's centred header. |
| NA-4 | The monthly allowance meter beside the header ("Analyses this month 42 of 1,000, resets…") | Showed credits used and left. The over-limit message still appears if you go over. |
| NA-5 | The sentence under the objective dropdown describing the chosen objective | Explained how each objective changes scoring. |
| NA-6 | "Where it will run": the three preset chips (All Meta placements, All YouTube placements, Short-form video), every individual placement chip (Reels, Stories, Feed, Shorts, Demand Gen, In-Stream, TikTok, Snapchat, Pinterest), and the "Primary placement" dropdown with its explanation | Let you mix any placements. Replaced by the file's three platform cards, each standing for a fixed set (below). Snapchat and Pinterest can no longer be chosen at upload, and placements across platforms can no longer be mixed. |
| NA-7 | The remembered placement choice | Now the chosen platform card is remembered instead. |
| NA-8 | The sticky bottom bar: the summary ("2 creatives · 3 placements"), the "Uses N analysis credits" tag, and "One credit per creative, however many placements. Re-analysing a file you've already analysed is free, and failed analyses aren't counted." | Showed what a run would cost. |
| NA-9 | Wording: "Videos and images · several at once · up to 500 MB each", "Choose files", "Analyse creative" | Now the file's "MP4, MOV, JPG, PNG or GIF · Up to 500 MB", "Choose file", "Run analysis". Several files can still be chosen at once. |

### Mapping used for the platform cards (not drawn in the file)

Meta = Reels, Stories and Feed (Reels is primary). TikTok = TikTok. YouTube = In-Stream, Demand Gen and Shorts (In-Stream is primary). The first placement listed is the primary one, as before.

### Kept although the file does not draw them (needed for the page to work)

The list of chosen files with per-file progress and retry, the results scorecard, "Analyse more" and "Go to library", the aspect-ratio heads-up, the over-allowance message, and the "used its analyses for the month" and view-only cards. They are restyled with the file's colours.

### Different from the file on purpose

The objective dropdown starts on "General best practices" (the product's scoring default); the file shows "Conversions". The three steps change with progress (Upload, then Configure once a file is chosen, then Analyze while running); the file draws only step 1. "Run analysis" with no file chosen opens the file picker.

### In the file, not built

"⌘N" on the sidebar's New analysis row, the light/dark toggle, the bell's unread dot (shell items, as on the Overview).


## Creative library (`/signal`, fixture `/qa/library`)

Files: `signal/page.tsx` (rewritten), new `signal/library-view.tsx` and `signal/library-view.module.css`. The old `library-grid.tsx`, `library-table.tsx` and `setup-checklist.tsx` are still in the code, unused, so putting any of this back means switching the page to them again (`git show 1abff13:src/app/signal/page.tsx` has the old page). `Thumb` from `library-grid.tsx` is still used.

### Removed (not in the file)

| ID | What was removed | What it did |
|---|---|---|
| LB-1 | The summary line under the heading ("Client A · 8 creatives (10 analyses) · 3 need revision · Median video readiness 78 …") and the Export button beside the page actions | Counts and medians at a glance, and CSV or summary-PDF export of the whole library. |
| LB-2 | The setup checklist at the top for owners who haven't finished setup | Reminded new accounts what to do next. |
| LB-3 | The "most common weakness" banner with "View these creatives", and the "Showing the N creatives where X is weak. Show everything" banner (the `?issue=` filter) | Filtered the library to creatives sharing one weakness. |
| LB-4 | The integrations prompt bar | Suggested connecting Slack, Email, Sheets or Notion. |
| LB-5 | The Video / Static filter, and the whole "Filters" panel: placement, campaign, readiness, date range, review status, messaging angle, hook tactic, funnel stage, tag, score range, "unclassified only" | Narrowed the grid. Also removed the address filters `?readiness=`, `?review=` and `?classified=no`. |
| LB-6 | The sort dropdown (Most recent, Highest readiness, Lowest readiness, Needs attention first) | Now always newest first. |
| LB-7 | The list (table) view, its column chooser, sortable columns, and the remembered view | A spreadsheet-style view of the library. |
| LB-8 | Selecting creatives: the per-card checkbox, select all, and the bulk bar (set review status, set campaign, add tag, archive or restore, export, start a comparison) | Acted on many creatives at once, and was the main way to start a comparison from the library. |
| LB-9 | The per-card "…" menu (Open report, Rename, Delete) | Renamed or deleted a creative from the library. |
| LB-10 | Card extras: the review-status tag, campaign tag, version tag, revision chips ("+13 vs original", "2 revisions"), "other analyses of this file" grouped under the card, workspace name, the video duration pill, and the readiness pill over the picture | Extra context on each card. |
| LB-11 | "Show archived" and the archived count | Archived creatives are now hidden and can't be restored from the library. |
| LB-12 | Search matching on campaign and tags | Search now matches the name and the client name. |

### Different from the file because the product cannot match it

The platform chips are All plus whichever of Meta, TikTok, YouTube, Snapchat and Pinterest have creatives (the file shows Meta, TikTok and LinkedIn; LinkedIn is not a supported placement). The folder button is drawn but does nothing, because the product has no folder or collection view. The score colour follows the product's readiness bands, so a 71 shows yellow where the file shows amber. The footer label is the band ("Ready", "Minor fixes", "Revise") in place of "Strong / Needs work / Excellent". The meta line is "Platform · Placement · ratio" with no ad type ("In-feed", "Carousel"), which the product does not record. The card picture is the creative's own image (the file draws sample art). A "Show more" button was kept after 60 creatives. Spelling follows the file ("Analyze creative", "organize", "analyzed"), where the product used Australian English.

### Consequences to know about

The Overview's tiles and "weakness" links still point at `/signal?readiness=…`, `/signal?review=…` and `/signal?issue=…`, which now show the whole library. Compare can still be started from a report, but no longer from the library. Rename and delete are no longer reachable from the library.


## Integrations (`/signal/integrations`, fixture `/qa/integrations`)

Files: `signal/integrations/page.tsx` (rewritten), new `signal-integrations.tsx`, `signal-integrations.module.css`, `integrations-intro.tsx`. The shared `components/integrations/integrations-view.tsx` is unchanged, so the Outlier and Workspace integrations pages still show every provider. Old Signal page: `git show 1abff13:src/app/signal/integrations/page.tsx`.

### Removed from the Signal page (not in the file)

| ID | What was removed | What it did |
|---|---|---|
| IN-1 | The **Email** card (alerts and weekly digests to any inbox; address confirmation) | Connected an email address for digests and alerts. |
| IN-2 | The **Google Sheets** card and its "Connect Google Sheets" dialog (sheet name) | Appended one row per result to a Sheet. |
| IN-3 | The "Export" row (download the Signal library or the Outlier feed as CSV) | The only remaining way to get a CSV of the library. With the library's Export menu also gone (LB-1), **no CSV export is reachable from the Signal screens now.** |
| IN-4 | The note "Integrations only send results out. None of them read from or connect to your Instagram, TikTok, Meta or YouTube accounts." | A privacy reassurance. The file's note ("Review access before connecting…") replaces it. |
| IN-5 | The old heading ("Settings · Integrations / Integrations. Where results go. / Send results to the tools your team already use.") | Replaced by the file's heading. |
| IN-6 | Extra lines on a connected card: the Slack channel name under the description, "Database: …" for Notion, "Choose where pages are created." | The connected name now shows in the status line ("Connected to #channel"). |

If someone already connected Email or Sheets, those connections keep delivering results but cannot be managed or disconnected from the Signal page. They can still be managed from the Outlier or Workspace integrations pages.

### Different from the file on purpose

Slack and Notion connect, show their connected state, open the existing manage panel, and report errors for real. Google Drive, Dropbox, Asana and Zapier are drawn exactly as in the file, but the product has no connection for them, so their Connect button shows "… isn't available yet". The "Connected" tab counts real connections (Slack and Notion only). Search and the two tabs work. The OAuth success toast and the error and "not set up on this server" alerts were kept because the file does not draw those states. The header's right padding is 36px on this screen, as in the file.

### In the file, not built

The sidebar's "Settings" item as the active row (the product's sidebar has no Settings page; Integrations is the active row instead).


## First-time setup (`/signal/welcome`, fixture `/qa/welcome?step=1` to `?step=4`)

Files: `signal/welcome/welcome.tsx` (rewritten), `welcome.module.css` (new), `welcome/page.tsx`, and `signal-chrome.tsx` (hides the sidebar and top bar on this route). Old version: `git show 1abff13:src/app/signal/welcome/welcome.tsx`.

### Removed (not in the file)

| ID | What was removed | What it did |
|---|---|---|
| OB-1 | The **"First client"** step (name your first client workspace; it was created and selected) | New accounts started with a client workspace. Now they start with none and add one from the workspace menu. Until then uploads are not filed under a client. |
| OB-2 | The **"Your team"** step (invite up to five teammates by email, with a role of member, viewer or admin; "Send invites and start") | Invites from setup. They can still be sent from Organisation settings. |
| OB-3 | The welcome line ("Welcome, {first name}"), "Three quick steps and you're ready to score your first creative.", and the old three-step bar (Your agency, First client, Your team) | Replaced by the file's header and four-step bar. |
| OB-4 | The old step 1 wording: "What should we call your agency?", "Agency or company name", and the note that the name appears on exported reports | The field still saves the organisation's name, now worded as the file's "Workspace name". |
| OB-5 | The sidebar and top bar around setup | Setup is now a full page of its own, as in the file. |

### Different from the file on purpose

The workspace name saves to the organisation, as before. The chosen primary platform is remembered and becomes the default platform card on New analysis. On the Integrations step, Slack and Notion go to their real connect flow (which leaves setup; setup stays open until finished), and Google Drive says it isn't available yet. Setup is marked complete only when "Go to overview" or "Upload first creative" is used; "Go to overview" goes to `/signal/dashboard`. A save or finish error shows as red text under the buttons (the file does not draw errors). The preview panels are the file's illustrations ("Solace · Spring Serum", "84 / 100", "Meta Reels"), labelled "Example" there, not the person's data.

### In the file, not built

Nothing from these four frames is missing.


## Report (`/signal/report/[id]`, fixtures `/qa/report` and `/qa/shell`)

Files: `report/[id]/page.tsx` (now renders one new view for video and static), new `figma-report.tsx` and `figma-report.module.css`. The old `video-report.tsx`, `static-report.tsx` and the parts they use (`report-overview.tsx`, `report-tab-content.tsx`, `report-assessment.tsx`, `report-breakdown.tsx`, `report-strategy.tsx`, `report-parts.tsx`, `report-revisions.tsx`, `report-review.tsx`, `report-brand.tsx` and so on) are still in the code, unused, so putting a view back means pointing the page at it again (`git show 1abff13:src/app/signal/report/[id]/page.tsx`). This is the largest change in the build.

### Removed (the file has four tabs and none of this)

| ID | What was removed | What it did |
|---|---|---|
| RP-1 | The **Recommendations** tab | The full worklist: each recommendation's complete instructions ("What to change"), the benefit, the evidence behind it, the review notes, which placements it matters for, and a link to the moment in the video. The new lists show only the title and one sentence. |
| RP-2 | The **Analysis** tab and its three modes: **Strategy** (story beats, momentum chart, "creative structure"), **Checks** (every strategic check and technical requirement with its evidence, sources and score weighting), **Evidence** (a frame viewer with findings pinned to moments, the safe-zone toggle, keyboard shortcuts) | The deep detail behind the score. |
| RP-3 | Recommendation **status controls**: outstanding, in progress, resolved, dismissed | Tracked each fix. Now one button: "Add to action list" sets "in progress" and a second click clears it. Resolved or dismissed recommendations stay hidden from the lists but can no longer be set. |
| RP-4 | The **placement selector** (switch the whole report between placements) | The report now leads with the first placement; the others appear under Platform readiness and the Platform tab. |
| RP-5 | The explanations around the score: how it is weighted, "this rests on too little evidence", the provisional-score note, the "scored with older criteria" note, and the derived-score difference note | Told people how far to trust a number. The disclaimer about readiness not being a prediction is no longer on this page. |
| RP-6 | **Revision tools**: "Version 2 of 3", previous and next version links, the "+13 vs original" line, the revision history panel, and the Compare button | "Upload revision" is kept. History, comparison from the report and version links are gone. |
| RP-7 | The header's **"…" menu**: Rename, Send to (Slack, Notion, Email, Sheets, CSV), the review-status entry, "Analysis details" (objective, campaign, scoring method, file name) and Revision history | Rename and send-out actions from the report. Share and Export PDF are kept as the file's buttons. |
| RP-8 | The **human review** panel (status, reviewer, notes, approve for testing) and the **brand** panel (per-client report branding) | Review workflow and branding controls. |
| RP-9 | The breadcrumb's workspace step (Creative library > client) and the header's objective, campaign and "YouTube In-Stream + Demand Gen" line | Now "Analyses > title", with the first placement only. |
| RP-10 | Creative context and its correction ("what the model understood"), the silent-file notice, the fix plan (hook lines, call-to-action lines), test ideas beyond the first three, the sampled-frame caveat, and the beat timeline | Extra guidance and corrections. |
| RP-11 | Upgrade prompts for plan-gated parts (beat-by-beat view, technical PDF notes) | Prompts to upgrade. |
| RP-12 | The median readiness chip and the old benchmark card | Replaced by the file's "Performance benchmark" bar, shown only on plans with advanced benchmarking and enough comparable creatives. |
| RP-13 | The separate static-ad report | Static ads now use the same four tabs (no play button, duration or timeline). |

### Built from real data in place of the file's sample text

Score band and sentence: the readiness band and the assessment's own first sentences (the file shows "Strong performer", "Well positioned to launch with a few high-impact improvements"). Sub-scores: "Best practice" is the strategic score with "n / total checks strong"; "Technical" is the technical pass rate with the number of requirements not met. The findings lists are the report's own recommendations (title, one-sentence summary, impact from priority, the moment or the criterion as the label), split by type: Creative (all non-technical), Technical (technical), Platform (those tied to a placement). Each list ends with one "Passed" card from a real strength or met requirement. The "5 opportunities found" counts are real. The right column: Platform readiness uses the real placements and their requirement checks; the Attention timeline uses sampled frames, the strongest moment (highest momentum) and the first weak finding; "Present to client" opens the share dialog; "Next creative test" shows the report's own test ideas. The creative score box shows the strategic score. The technical preview overlay is the file's illustration drawn over the real frame.

### In the file, not built

"Analyzed today at 10:42 AM · Updated against May 2025 platform guidance" (no guidance date is recorded), "Compared with 2,840 beauty creatives analyzed in the last 90 days" (the product knows only how the creative ranks among your own), the "Creative" and "Platform fit" sub-scores (no such scores exist), the "+8 pts" gain on each finding (no per-recommendation estimate), the sample "CTA at risk" box and its "SHOP THE NEW SERUM" label on the technical overlay, a 1080 × 1920 line under each placement, the "Delivery" and "Export" category labels (the criterion name is used), and the "Automated policy scan passed" card (no policy scan exists; the Platform tab ends with the file's own "An automated scan is not platform approval" note).


## Report PDF (`/api/signal/report-pdf`, preview at `/qa/pdf`)

Files: new `lib/signal/report-html-figma.ts` (the three pages), `app/api/signal/report-pdf/route.ts` (now calls it). The old renderer `lib/signal/report-html.ts` is still in the code, unused: `git show 1abff13:src/app/api/signal/report-pdf/route.ts` shows the old call. The file draws three A4 pages; the new PDF is exactly three pages.

### Removed (not in the file)

| ID | What was removed | What it did |
|---|---|---|
| PD-1 | The **technical report** type and everything only it carried: the criteria-by-placement matrix, per-placement sections, the full findings list, methodology, sources and "specs verified" appendix | A long report for engineers. The export dialog still offers "client" and "technical", but both now produce the same three pages. |
| PD-2 | The **light or dark theme** choice | The PDF is always the file's light page with the dark masthead. |
| PD-3 | **Include evidence** (sampled frames and findings with pictures) | The frame-by-frame evidence pages. The dialog option now has no effect. |
| PD-4 | **Notes** (the free-text note added to a report) | Printed on the report. It is no longer printed. |
| PD-5 | The custom **accent colour**, the footer line, the contact line and the "powered by" mark of white-label reports | Branding beyond the masthead. The masthead still uses the agency's name and logo when white-labelled; the yellow rule and accents are the file's. |
| PD-6 | **Running headers, footers and page numbers by page margin**, and automatic pagination | Replaced by the file's fixed footer ("title" and "01 / 03"). **Anything that does not fit its page is cut off**, so a report with many recommendations shows only the first three creative changes, two next steps and three readings. |
| PD-7 | Every page past the third: the cover, recommendation detail, evidence frames, platform sections and sources | |

### Built from real data in place of the file's sample text

The title, the platform and shape line, "Platform guidance verified {date}", the cover still (the creative's own frame), the readiness number, band and assessment sentence, the benchmark ("Top n%", shown only when the comparison exists), the category boxes (the report's own bars: best practice and technical), the first two recommendations as next steps, the creative recommendations as "Recommended changes" with one "Keep" card from a real strength, the timeline from the sampled frames (the first recommendation's moment as the edit range), the placement table from the real assessments (status "Ready" when readiness is 85 or more and nothing is unmet, otherwise "Review"), the export readings from the recorded technical rows, and the notes at the foot from the first technical recommendations or priorities. The Meta Reels safe-area diagram is the file's illustration.

### In the file, not built

"Strong performer", "Compared with 2,840 beauty creatives analyzed in the last 90 days", the separate "Creative" and "Platform fit" scores, "2 export fixes", the "Compare two openings" test plan (the first suggested change is shown there instead), the bitrate (3.8 Mbps) and audio peak (−5.2 dBFS) readings (the product does not measure these; the recorded technical rows are shown), the "CTA at risk" box and label on the diagram, and "Automated policy scan passed".

## Side menu (every Signal page)

Files: `src/app/signal/signal-chrome.tsx` (the menu's list), `src/components/app/AppSidebar.tsx`, the Signal block at the end of `components/app/app.module.css`, icons in `public/brand/signal/nav/`. The menu is now exactly the file's: **Workspace** (Overview, New analysis with a "⌘ N" hint, Creative library, Compare, Insights) and **Account** (Settings, Help & resources), then the plan block and the profile. Old menu: `git show 4ff677e:src/app/signal/signal-chrome.tsx`.

### Removed from the menu (not in the file)

| ID | What was removed | Where it goes now |
|---|---|---|
| SM-1 | **Creative opportunities** (`/signal/opportunities`) | No link anywhere. The page still exists at its address. |
| SM-2 | **Brand profile** (`/signal/brand`) | No link anywhere. The page still exists. |
| SM-3 | **All workspaces** (`/signal/overview`, owners and admins) | No link anywhere. The page still exists. |
| SM-4 | **Integrations** (`/signal/integrations`) | No link anywhere. The page still exists. |
| SM-5 | The "Workspace tools" and "Organisation" group headings, and the **Organisation settings** row at the bottom | "Settings" now opens the same organisation settings page (`/signal/team`). |
| SM-6 | The yellow **New analysis button** above the list | Now a row in the Workspace group. |
| SM-7 | The **collapse sidebar button** and the collapsed (icons only) state | Hidden on Signal. The narrow-screen drawer still works. |
| SM-8 | Plan block wording "58 left · resets 1 Jan" | Now "{n} analyses used this month", as in the file. |
| SM-9 | The profile menu's small chevron | Now the file's "•••". The menu itself (Your account, Help and support, Sign out) is unchanged. |

### Different from the file on purpose

"Help & resources" opens an email to Creos Labs support (the product has no help centre). "Settings" is the organisation settings page. The "⌘ N" hint is drawn and wired, but browsers usually keep Cmd+N for a new window, so it may not reach the page. The workspace tile shows two initials from the workspace's name ("NS" for Northline Studio; the file shows "NL", which cannot be derived from the name).

### Shell icons (kept from before)

The search, bell and plus icons in the top bar, and the workspace chevron, keep the product's icons.

## Settings (`/signal/team`, fixture `/qa/signal-settings`) and where the pages the menu dropped now live

No Figma frame: built from the Signal design system (decision D8 applied) with every handler and API call kept. Files: `signal/team/{page.tsx, settings-view.tsx, settings-panels.tsx, settings-panels.module.css, settings-view.module.css}`. The original panels (`team-panels.tsx`) are unchanged because `/workspace/team` still uses them. Old page: `git show bcfe0a4:src/app/signal/team/page.tsx`.

| ID | What changed | Notes |
|---|---|---|
| ST-1 | One long page with anchored sections is now tabs, one section at a time, chosen by `?tab=general\|workspaces\|team\|branding\|billing` | Links that used `#workspaces` now use `?tab=workspaces` (workspace switcher, portfolio page, setup checklist) |
| ST-2 | Header: eyebrow is the organisation's name, title "Settings" (was "Organisation / Settings / name") | |
| ST-3 | Members: cards with an always-visible roles legend are now a table; the legend is behind "What each role can do" | |
| ST-4 | Invite: one panel with labelled fields; the role's description sits under the role; pending invitations are their own table | Enter still sends |
| ST-5 | Workspaces: a table with creative counts; rename, archive, delete as row actions; archived workspaces behind a disclosure | "All workspaces overview" button added for owners and admins (it has no other entry now) |
| ST-6 | Report branding: radio list is now option cards; plan label is a pill | Same options, same save |
| ST-7 | Billing: same facts, same "Plan and billing" button | |

**Integrations and Brand profile** (decision D13): they stay separate pages and appear as the last two tabs of Settings, and the sidebar's Settings row stays highlighted on them (this also matches the Figma Integrations frame, which shows Settings as active). **Benchmarks and Creative opportunities**: two buttons in the Insights header, and the sidebar's Insights row stays highlighted on them. **All workspaces** (`/signal/overview`): the button in Settings, Client workspaces. Compare is unchanged.

## Client share page (`/share/signal/[token]`, fixture `/qa/share`)

The page a client opens from a link now renders the new four-tab report in a read-only "shared" mode. Files: `share/signal/[token]/page.tsx`, `signal/report/[id]/figma-report.tsx` (`shared` prop) and its CSS. Old renderer: `share/signal/[token]/shared-report.tsx`, still in the code, unused.

| ID | What was removed | What it did |
|---|---|---|
| SH-1 | The three views (Executive, Creative production, Comprehensive) and the switcher | The link's `view` now only chooses the tab it opens on (executive: Overview, production: Creative, comprehensive: Technical). A client can open any of the four tabs |
| SH-2 | The section navigation (Summary, Placements, Action plan, Evidence, Assessment) | Replaced by the four tabs |
| SH-3 | The depth of the Comprehensive view: full edit instructions, evidence frames, assessment text, methodology | The same reduction as the internal report (RP-1, RP-2). Clients now see title and one sentence per recommendation |
| SH-4 | Page heading "[Client] - Creative assessment" with the creative's name as a subtitle | The creative's title is the heading; the workspace's logo or name and "Prepared by ..." are in a top bar |
| SH-5 | Silent-file notice and the creative context box | |
| SH-6 | The workspace's accent being `#ffd60a` in Signal mode | Signal mode now uses Signal's own yellow; a custom accent in co-branded and white-label mode is still applied (text colour chosen to stay legible) |

Kept: the three branding modes, logo, footer and contact line, link-preview privacy, no Signal or Creos text in white-label (an automated check on the fixture confirms it), and the same "not available" answer for every bad link (now on the Signal auth frame). Never shown to a client: the comparison with the workspace's other creatives, Share, Export, Upload revision, Add to action list, "Present to client", the Analyses breadcrumb.

Not checked here: the real route (it reads the database).

## Compare, Insights, Brand profile and All workspaces (no Figma frames)

Rebuilt from the Signal design system, with every query, request, calculation and permission unchanged. Fixtures: `/qa/compare`, `/qa/insights`, `/qa/brand`, `/qa/workspaces`. Each has a presentational screen (`compare-screen.tsx`, `insights-screen.tsx`, `brand-screen.tsx`, the existing `portfolio-view.tsx`) that the page and the fixture both render. Old versions: `git show bcfe0a4:<path>`.

**Compare** (`/signal/compare`). Compare had no frame, so this is derived from the report and Overview patterns (decision D9: the layout needs your approval).

| ID | What changed |
|---|---|
| CP-1 | The custom dropdown on each side is a native select (same options, taken ones disabled) |
| CP-2 | The light "paper" summary card is a standard panel; the gap lists are panels with a count pill and a plain list |
| CP-3 | The three chips under each title (shape, version, objective) and the platform line are one meta line |
| CP-4 | The 52px score is the display size; accent still marks the leader; category bars are 4px meters |
| CP-6 | Comparing creative from two different clients. The "Organisation-level comparison" note and its export block are gone: client workspaces are silos, so Compare starts from, offers and shows only the active client's creative, and a creative from another client in the address is ignored (`lib/signal/compare-select.ts`, tested). Also: ⌘K search now finds only the active client's creative |
| CP-5 | The warning icon on "can't be compared fairly" and the emoji on the empty state are gone; the empty state is a panel with one button |

**Insights** (`/signal/insights`)

| ID | What changed |
|---|---|
| IS-1 | Comparable readiness is a table (Group, Analyses, Median, Range, Newer vs earlier) instead of rows of sentences; the long explanation is behind "How groups are formed" |
| IS-2 | Recurring weaknesses, Frequently strong and Revisions are lists inside panels with a title and a quiet detail on the right |
| IS-3 | Recommendation activity chips are three numbers with labels; the activity chart is the same eight bars in the accent |
| IS-4 | The upgrade prompt (also used on the portfolio page) is a plain note with a link, not a dashed box |
| IS-5 | Eyebrow "Workspace" added; Benchmarks and Creative opportunities stay as header buttons (D13) |

**Brand profile** (`/signal/brand`)

| ID | What changed |
|---|---|
| BR-1 | Carries the Settings tab strip (it is a Settings page now); the eyebrow is the client's name |
| BR-2 | Status is one panel: "Draft · version N" or "Approved · version N", a pill ("Not in use yet" or "In use") and one sentence |
| BR-3 | Fields have visible labels, and a "From the website" or "Your team" pill beside the label |
| BR-4 | Groups open on their own when something is in them (as before); the count is a pill; the floating Save and Approve dock is now a panel-styled bar |
| BR-5 | Version history is a disclosure with a list; documents are a list with "Remove" |

**All workspaces** (`/signal/overview`). The six summary figures, attention list, workspace table, weaknesses, activity chart, revision effectiveness, feed and capacity are all kept; they are restyled, not removed.

| ID | What changed |
|---|---|
| AW-1 | Section titles are the heading size in sentence case (were small uppercase labels); panels use the standard gradient panel |
| AW-2 | Text moves to the type roles: body text is 12px (was 14px), so the table and lists are denser |
| AW-3 | The date range control's selected option is the selected-state tint, not a solid yellow block; the chart metric buttons are pills with the same selected state |
| AW-4 | Summary figures use the display size; the revision figures use the title size |

Not checked: the real pages (they read the database).

## Admin and Product analytics (`/workspace/admin`, `/workspace/admin/analytics`; fixtures `/qa/admin`, `/qa/analytics`)

Platform-operator pages. They use Signal's look (graphite `#101112`, yellow `#f2dd55`, gradient panels, the Signal sidebar skin), like every workspace page (see the next section). Every request, query, permission check and number is unchanged. Old versions: `git show 472ce4e:<path>`.

| ID | What changed |
|---|---|
| AD-1 | Admin was one scrolling page of five cards ("Customers. Invites and plans."). It is now tabs: Accounts, Invitations, Activity, Analytics lookup, and a link to Product analytics. The default tab is Accounts |
| AD-2 | Accounts is a table (account, this month, plan, analyses, workspaces, Save) instead of rows of loose controls; "Entitlement overrides" and "Plan defaults" are disclosures; the plan defaults sentence is no longer a long mono line |
| AD-3 | Invite a customer is a panel with labelled fields; the result is a note plus a copy field; Invitations is a table with Pending, Used and Expired pills and Copy link / Withdraw |
| AD-4 | Activity and Analytics lookup are panels; lookup results are a list |
| AD-5 | The two-line heading ("Customers." / "Invites and plans.") is one title; the eyebrow is "Platform admin" |
| PA-1 | The page has the same admin tab strip, and the title is "Product analytics" (was "Product" / "analytics."); "Back to Admin" is the Accounts tab |
| PA-2 | Cards, KPI tiles and detail rows are standard panels (gradient in Signal, flat in the workspace palette) with the 12px radius; section headings use the title size; KPI values the display size; the range control is a segmented control with the selected-state tint |
| PA-3 | Table headers are small uppercase labels; body text is 12px (was 14px), so tables are denser |
| PA-4 | The warning glyph on "This section couldn't load" is removed (the sentence already says it) |

Charts are unchanged (they already used the palette tokens). Not checked: the real pages (they need a platform-admin session, Supabase and PostHog).

## Workspace home (`/workspace`, also the product cards on `/workspace/products`; fixture `/qa/workspace`)

Rebuilt on the shared primitives in Signal's look; the data, links and notice rules (`lib/workspace/overview-*`) are unchanged.

| ID | What changed |
|---|---|
| WH-1 | Notices are notes with a button (an amber note for warnings), not alert boxes with emoji icons (the warning and info emoji are gone) |
| WH-2 | Product cards are standard panels: name at title size, state as a pill, plan, a 4px usage bar, stats, then the buttons (Open is the primary; the shortcut is secondary). On `/workspace/products` the card also shows its description |
| WH-3 | "Your products" and "Recent activity" headings are sentence case at title size (were small uppercase labels); Recent activity is a panel with a list, each row a product pill, the event link and when |
| WH-4 | The "couldn't be read" message on a card is an amber note |

Not changed: the greeting, which products show, the usage numbers, the empty sentences. Not checked: the real page (it needs a session and the database).

## Workspace shell, Billing, Team, Account and Integrations (`/workspace/*`; fixtures `/qa/billing`, `/qa/team`, `/qa/account`, `/qa/workspace-integrations`)

The workspace shell now wears Signal's look (decision D15, owner request): the layout is `ws ws-signal` and the shell has `data-skin="signal"` (the Signal sidebar, header, button and heading rules). Outlier's shell is unchanged until it is offered to customers. Data, requests and permission checks are unchanged everywhere. Old versions: `git show a05b4bf:<path>`.

| ID | What changed |
|---|---|
| WS-1 | Sidebar: two groups ("Organisation": Overview, Products, Team, Billing and subscriptions; "Account": Settings, Integrations, Admin) |
| WS-2 | Billing: panels instead of cards; the plan figures, a thin usage bar and "All Signal plans" behind a disclosure (was always open); the Payment method, Billing details and Invoices panels. The old "Alert"-style rows are gone |
| WS-3 | Billing: for people who are not allowed into Outlier the Outlier row says "Coming soon" with a disabled button (was hidden); operators still see Early access |
| WS-4 | Team: uses Signal's restyled panels (name and logo, members table, invite form, pending invitations); the old panels remain only if something else imports them |
| WS-5 | Settings (`/workspace/account`): four panels (Profile, Security, Email notifications, Delete account) of label, value, action rows; editing a row opens its form in place with Save and Cancel; the delete button is an outlined red button |
| WS-6 | Integrations: the shared connection cards in the new look; header "Integrations" (was "Integrations. Where results go.") |

Not checked: the real pages (they need a session and the database).

## Things true across every screen

Spelling follows the file (US: "Analyze", "organize", "analyzed") on the text the file draws; text the product wrote keeps Australian English. Text sizes and greys are the file's, including 7 to 10px labels and low-contrast greys (accepted, see the project notes). The file's light/dark toggle, "⌘N" hints, bell unread dot, Settings and Help rows, and "•••" menus are not built because the product has nothing behind them.
