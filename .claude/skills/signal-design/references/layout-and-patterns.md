# Layout, hierarchy and screen patterns

## Page frame (every Signal screen except first-time setup)

Measured on the built screens at 1280 wide (`/qa/overview`, `/qa/library`, `/qa/analyze`, `/qa/integrations`); identical to the file.

```
+--------+--------------------------------------------------------------+
|        | header 68px: search 310x36 ....... [sun|moon] bell [New analysis] |
| side   +--------------------------------------------------------------+
| bar    |  36px  |  content (left edge x = 284 at 1280)                 |
| 248px  |        |  top padding 33px, bottom 47px, right 15px           |
+--------+--------------------------------------------------------------+
```

- The content's left edge is the same on every screen (sidebar 248 + 36). Headings, panels and tables start on that edge.
- Content fills the width to the right padding (981px wide at 1280). Wizard screens centre a 590px header column and a form panel up to 930px. The report uses its own 8px right padding (`data-appbar="report"`) so its right rail reaches the edge; setup is a full page without the shell.
- Screen roots: wrap in `AppMain`; put layout in the screen's CSS module (grid, gap, flex, widths only). Screens whose header sits 36px from the right edge add `data-appbar="inset"` on the root.
- Heading position: eyebrow, then the `display` title (capitals, last word in the accent), then one `body` sentence; page actions sit bottom-right as pills. The first panel starts about 24px below.
- The main object of the screen is the **cream feature card** (see `components.md`, section 4); it is the first thing the eye lands on in both themes.
- First-time setup: no sidebar or header; a 72px bar with the logo, a hairline, then a 707px step layout (two columns: copy and form left, preview right).

## Grids

- Two-column supporting layouts use fractions of the file's grids: Overview top row `560fr / 280fr` with a 16px gap; report body main column plus a right rail; New analysis panel `423 / 313` with a `1px` divider. Use `minmax(0, Nfr)` so content cannot overflow.
- Card grids (library, integrations): auto-fill columns, 16px gaps, equal-height cards; image ratio and card padding fixed per grid.
- Vertical rhythm between panels: 16px inside one group, 24 to 32px between groups. Do not stack panels with different gaps.

## Hierarchy rules

1. **Purpose.** Write one sentence: "This screen lets a person ___." If it needs "and", split or demote.
2. **Focal point.** Exactly one element is largest, brightest or accented: the score, the upload zone, the table, the form. On v2 screens it is the cream feature card. Yellow is the primary action, the current row, and a title's last word; nothing else.
3. **Reading order.** Title, one sentence, the focal element, supporting panels, secondary actions. The tab order matches.
4. **Weight by size and brightness, not by colour and boxes.** Three levels of text are enough on any panel: `ink`, `ink-60`, `ink-muted`.
5. **Group, then separate.** Related items share a panel; unrelated ones get 24px or more between them. Do not wrap a group of two items in a panel.

## Density limits (per screen)

| Item | Limit |
|---|---|
| Page headers | 1 |
| Primary buttons | 1 per view (a dialog has its own) |
| Tab strips | 1 (and not together with a filter row) |
| Panels visible without scrolling | 2 to 4 |
| Panel header | 1 overline (optional), 1 title, 1 supporting line, 1 action |
| Table columns | 5 to 6 (name, 3 facts, status, chevron) |
| Chips or pills per row | 1 (status); a second only if it changes what a person does |
| Colours in one view besides neutrals | accent plus at most the status tones that are actually present |
| Words in a button | 1 to 3, verb first |
| Words in a supporting line | one sentence |

Do not show a number, badge, count, delta or tag unless it changes a decision. Do not restate the page title in a panel. Do not use two ways to do the same thing on one screen.

## Screen archetypes

Each new screen starts from one of these; name it in the work.

| Archetype | Use for | Structure | Closest approved screen |
|---|---|---|---|
| Summary and list | Overview-type pages, workspace health, portfolio | Page header, 2-column top (cream focal item + rail of 2 to 3 tiles), section title (capitals), table; All workspaces uses a row of cream stat cards | Overview `1:2352`, All workspaces `2010:520` |
| Browse | Library, benchmarks, opportunities | Header with primary action, one filter row (platform chips + search), grid of cream cards with creatives at their own ratio on dark stages, "Show more" | Creative library `1:3735`, mixed `2018:2` |
| Focused task | Upload, compare setup, any wizard | Centred header column, stepper, one panel with the task and a settings column, one primary button | New analysis `1:3223`, setup `5:585` |
| Detail with sections | Report, a client's page, an asset | Back link and title block, tab strip (max 4), body with main column and rail, one "present"/share action | Report `2:3171` |
| Catalogue | Integrations, brand assets | Intro, tab/filter, grid of equal cards each with one action | Integrations `5:186` |
| Settings and forms | Team, branding, billing, account | Header, tab strip of sections, one panel per task, field grids, one primary button per panel | Derived; demo `/qa/signal-settings` (D8) |
| Comparison | Compare, revisions | Two equal cream creative cards on equal dark stages, category meters in band colour, one summary panel below; title "ORIGINAL VS. REVISION" for a revision | Compare `2010:2`, `2010:364`, `2018:158` |
| Focused form (public) | Sign-in, forgot/reset password, invitations. No sidebar: 72px bar with logo, one 400px column at about 12vh from the bar, intro (kicker optional, title, one sentence), labelled fields, one full-width primary button, quiet links below | `AuthShell` family; first-time setup form column `5:585` |
| Shared client page | What a client opens from a link: masthead (workspace logo or name, "Prepared by"), the report in read-only mode, footer and contact line; no sidebar, no actions. Dark by default (the viewer's cookie decides) | `FigmaReport` `shared` mode, `/qa/share`; frame `2010:676` (layout not built, see decisions) |
| Dialog | Share, rename, confirm | Modal panel 440 to 560px, title (`heading`), one sentence, fields, secondary then primary buttons right-aligned | No frame (D7) |
| Document | Report PDF | Three A4 pages: masthead, summary, findings, technical; a light page with a dark masthead. **Not themed**: the v2 file left the PDF on the earlier palette (`#171a1e` masthead, `#f2dd55`), which the generator uses | PDF `9:2` |

## States every screen must have

| State | Pattern |
|---|---|
| Loading | `loading.tsx` with skeletons shaped like the final blocks (same panel sizes) |
| Empty | In the panel where the content would be: title (`heading`), one sentence, one button |
| Error | Inline in the affected panel: what happened, what is safe, a retry button. Route-level errors use `route-error.tsx` |
| Partial / no data | "Not scored", "Not available for this placement": a word, never 0 or a blank |
| Long text | Names truncate with an ellipsis and a `title`; descriptions wrap; nothing breaks the grid |
| Many items | Table or grid with "Show more" at 60; no infinite scroll |
| No permission | The page renders read-only with a one-line reason; actions are hidden, not disabled, unless the reason matters |

## Copy

- Sentence case. Buttons are verbs ("Run analysis", "Send invite", "Add to action list"). Titles are nouns.
- Spelling: text the file draws keeps the file's US spelling ("Analyze", "organize", "analyzed"); text the product writes is Australian English ("organisation", "analyse").
- One sentence under a title; no marketing language, no exclamation marks, no emoji.
- Numbers: readiness is "78", with "/100" only where the scale is not obvious. Percentages are real ("Top 12%") or absent.
- Error text states the problem, then the fix. Never blame the person.

## Charts and data

Use `dataviz` guidance for any chart. In Signal: one series colour (the accent) plus neutrals; status colours only for status; axis text `micro` in `--sg-ink-muted`; no gridlines heavier than `--ws-rule`; no legends when one series; no chart without a title that says what it shows.
