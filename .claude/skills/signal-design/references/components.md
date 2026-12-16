# Signal components

How to choose: find the row that matches the need. Use, in order: **Signal primitives** (`src/components/signal/`), **shared primitives that match the file**, then the **approved patterns that exist only inside one screen** (copy their look through tokens; promote to `src/components/signal/` the second time one is needed). Dimensions are the file's unless marked "derived".

## 1. Signal primitives (`src/components/signal/`, tokens only)

```tsx
import { Panel, PanelHead, Field, TextInput, SelectInput, Table, TableHead, TableRow, Cell, Pill } from "@/components/signal/signal-ui";
import { Tabs } from "@/components/signal/signal-tabs";
```

Live example of all of them together: `src/app/qa/signal-settings/` (Settings, Team), viewable at `/qa/signal-settings` in development.

| Component | Anatomy and dimensions | States | Mirrors |
|---|---|---|---|
| `Panel` | Flat `--ws-card-bg`, 1px `--ws-hairline`, radius 12, padding 18. `flush` removes padding (for tables). | none (a panel is not interactive) | Overview panel; New analysis panel |
| `PanelHead` | Optional overline (9/13.5 bold, UPPER, `--sg-ink-label`), title (`heading` 16/22, **capitals, -0.035em**), sub (`caption` 10/15, `--ws-ink-60`), action on the right; 1px `--ws-rule-soft` divider below, 14px gaps. One title per panel. | none | New analysis "Analysis settings" head |
| `Tabs` (client) | `role=tablist`; tab 40px high, 12/18 medium `--sg-ink-label`; gap 16; rule `--sg-line-tab`; selected: bold `--sg-ink-strong` with 2px `--ws-accent` underline. Arrow keys, Home, End move and select. | default, hover (text brightens), selected, focus-visible (2px ring) | Report tabs `2:3171` |
| `Field` + `TextInput` / `SelectInput` | Label (`label` 11/15 medium `--sg-ink-label`) 6px above a 38px control, `--sg-surface-control` fill, 1px `--sg-line-control`, radius 7, text `body` 12/18, padding 0 14; select has the file's chevron (`/brand/signal/icons/chevron-down.svg`) at right 16px; optional hint (`caption`, `--sg-ink-muted`) or error (`caption`, `--ws-error`, `role=alert`). | default, focus-visible (2px accent ring), invalid (`aria-invalid` red border + message), disabled (use native `disabled`) | New analysis dropdown `1:3468` (file text is 9px; new fields use 12px, D3) |
| `Table`, `TableHead`, `TableRow`, `Cell` | Grid table inside a flush `Panel`. `columns` is the grid template. Header: 38px, 8/12 bold UPPER, 0.6 tracking, `--ws-ink-60`, hairline below. Rows: min 56px (`rowHeight` to change), padding 8 17, 18px gap, `--ws-rule` dividers, `--sg-hover-wash` on hover. `Cell main` stacks a name over a `caption` line. Link rows (`href`) are anchors. Under 760px rows stack and the header hides. | default, hover, focus-visible on link rows | Overview Recent analyses `1:2353` |
| `ActionButton` | Signal's own button for screens **outside the shell** (the shell restyles the shared `Button`). **Pill (999).** `primary` yellow, no glow; `secondary` raised surface with hairline; `scale="lg"` is 13px bold with 12/15 padding, `full` is 100% wide; `href` renders an anchor. One primary per view. | default, hover, focus-visible, disabled (60%) | New analysis "Run analysis"; setup "next" |
| `Checkbox` | Native 16px checkbox, accent colour, dark colour scheme, clickable label that may contain links. | default, checked, focus-visible | none in the file (E); minimal |
| `Field` / `TextInput` / `SelectInput` with `scale="lg"` | The focused-form scale: label 12/18 medium `--sg-ink-strong`, 7px gap, field 14/21 with 12px padding on `--sg-surface-field` with `--sg-line-strong` border. Use on sign-in, setup, invitations. | as above | Onboarding `5:585` |
| `AuthShell`, `AuthIntro`, `AuthForm`, `AuthFields`, `AuthLink(s)`, `AuthError`, `AuthStatus`, `AuthNote` (`src/components/signal/auth.tsx`) | Page frame for public screens: 72px bar with the Creos Labs lockup and hairline, one 400px column on the Signal ground with the page glow; intro = optional accent kicker, `title-lg`, one `lede`; form column gap 16 (fields 14); links 12px underlined; errors `role=alert` in `--ws-error`; results `role=status` in lede size. Screens: `src/components/auth/*`, fixture `/qa/auth?view=...`. | | Onboarding form column |
| `LinkTabs` | The tab strip where each tab is a link to a page (`nav` with `aria-current="page"`). Same look as `Tabs`. Use when sections are addressable (`?tab=`) or live on other routes: Settings. | default, hover, current, focus-visible | Report tabs |
| `OptionCard` | One radio choice drawn as the platform card: min 50 high, radius 7, `--sg-surface-control` fill; selected = `--sg-surface-selected` fill, `--sg-line-selected` border, filled accent radio; native radio inside for keyboard and screen readers. Wrap in `role="radiogroup"`. | default, hover, selected, disabled (60%), focus-visible | New analysis platform cards `1:3438` |
| `PlatformTabs` + `PlacementSelector` (client, `placement-selector.tsx`) | **Platform tiles over one platform's placements** (2026-12-14, the owner's layout). Tiles: `role=tablist`, 44x40 (44x44 under 760px), control fill, 1px control line, 7px radius, the brand mark at 1.25x (TikTok's drawn inline so its white stroke takes `--ws-ink` and shows on light); the platform being looked at carries the tab strip's 2px `--ws-accent` underline; a platform with any placement chosen is tinted (`--ws-accent-tint`, `--sg-line-selected`) with a 16px accent count at its corner, and its name says "Meta, 2 placements chosen". Arrows, Home, End move between tiles. Under them a label "Meta placements" and the checklist (`role=tabpanel`): rows min 36 (44 under 760px), tinted when ticked, native 16px checkbox (name = platform and placement), status `Pill` (good / amber), the reason in `caption` once a "may need adapting" row is ticked. **A placement the files cannot run gets no row**; one `caption` line says why (`platformNote`). The note under the list names everything chosen on every platform (`chosenSummary`), since only one platform shows at a time. `suggestedPlacements` pre-selects what every file suits on the platforms used last time. | tile: default, hover, looking, chosen, disabled, focus-visible; row: default, ticked, disabled, focus-visible | New analysis (not drawn; see discrepancies) |
| `PlacementPreview` (client, `placement-preview.tsx`) | One assessed placement at a time (pill select when there are several): the placement's frame on a 220px dark stage, the creative drawn whole at its own shape inside it (`fitInPlacement`), the top and bottom margins shaded and the safe area dashed, a two-column facts row (Creative shape · size, Placement shape · treatment) and a caption saying whether the treatment is the platform's own statement or not published. | per placement; size unknown draws the picture whole in a 9:16 frame | Report Technical tab (replaces the illustrative phone) |
| `Cell wide` | A table cell spanning every column (an inline edit row). | | |
| `Meter` | A labelled 4px bar with a value: label column 150px, `--sg-surface-hover` track, value right-aligned in tabular figures; `value` null draws an empty bar and a dash. `fill` takes the band colour (`BAND_COLOUR`) for a score; without it the bar is the accent (a progress meter). | static | Compare category bars, report score bars |
| `Callout` | A message inside a page: 11/14 padding, radius 7, hairline, `--sg-surface-raised` (tones `amber`, `bad` use the status tint and a 40% border). Not for errors that stop work. | static | New analysis "Platform intelligence" note |
| `ItemList` | Rows inside a panel: a label and a quiet detail on the right, `--ws-rule-soft` dividers; empty gives one muted sentence. | static | |
| `TextArea` | `TextInput` styles, multi-line, vertical resize. | as `TextInput` | |
| `PanelHead flat` | A panel head with no divider and no space under it, for a panel that is only a head. | | |
| `AccentTitle` (`src/components/signal/accent-title.tsx`) | Puts a page title's last word in `--ws-accent-text`. The capitals and tracking come from the heading's own class. One-word titles stay plain. Use in a screen's `h1`; in `PageHeader` use `line2`. | static | "SCORE YOUR NEXT <CREATIVE>" |
| `SlideViewer` (`src/components/signal/slide-viewer.tsx`, client) | A carousel's slides, one at a time: a 316px panel (`--sg-surface-panel`, hairline, radius 12, padding 15) with an overline "Slide 02 of 03" and a ratio pill, a 286px dark stage (`--sg-surface-inverse`, radius 9) that shows the slide at its own shape, uncropped, previous / next round buttons with "Slide 02 / 03", and a thumbnail per slide (number below; the current one has an accent border). Controlled by the report so the findings and slide cards follow it. Arrow keys move; the ends are disabled, never wrapped. Full width under 760px. | default, hover, current thumb (`aria-current`), disabled arrows, focus-visible (2px ring) | Analysis overview, carousel `2018:941` / `2024:6684` |
| `SlideSafeZone` (`src/components/signal/slide-safe-zone.tsx`) | One slide with the placement's guideline margins over it: shaded bands top and bottom (`--sg-scrim` at 55%), a dashed `--sg-success-soft` box where key content should stay. The margins are `SAFE_ZONE_THRESHOLDS`, not a measurement of this slide. | static | "Slide 02 safe zone", same frame |
| `Pill` | Height 20, padding 0 8, round, `caption`. `good`, `amber`, `bad` are **one quiet status pill**: `--ws-success-tint` fill, 1px `--sg-success-line`, `--sg-success-soft` text, and a 5px dot that carries the state (`--sg-status-good` / `-average` / `-poor`). `neutral` and `accent` are plain. Always a word. | static | "Ready", "Review", "Strong", "Improve" pills |

Shared helpers: `BAND_COLOUR` (`src/app/signal/band-colour.ts`) maps a score band to `--sg-status-*`; `ThemeToggle` (`src/components/app/theme-toggle.tsx`) is the header sun/moon control; `Glyph` style masks (a one-colour SVG drawn in `currentColor`) are how an icon takes the theme or a tile colour (see the drop zone and setup preview).

Rules: Signal primitives hold no literals; add a token first. Do not add props that restyle them (colour, radius, size); if a variant is needed, it is a new documented variant.

The client-facing report: `FigmaReport` takes a `shared` prop (`SharedBranding`) that switches it to read-only with a masthead, the workspace's accent and footer, and no app controls. Use it, do not fork the report.

## 2. Shared primitives that fit Signal (`src/components/app/`)

| Component | Use | Notes |
|---|---|---|
| `Button` (`variant="primary"` / `"ghost"` / `"danger"` / `"link"`, `size`, `icon`, `href`) | All buttons | Signal theme (`.shell[data-skin="signal"]`): 36px high, **pill (999)**, `control` 11px (500; 700 on primary), padding 0 13px (0 15px primary), gap 7. Primary = `--ws-accent` yellow, no glow; ghost = secondary (`--ws-btn-secondary-bg`, `--ws-btn-secondary-border`, `--ws-btn-secondary-ink`). On a feature card the button is the black pill (`--sg-surface-inverse`, `--sg-ink-on-inverse`). Disabled = 50% opacity. **One primary per view.** `paper`/`ink` variants are not Signal. |
| `PageHeader` (`eyebrow`, `line1`, `line2`, `sub`, `actions`) | Top of every screen | Themed: eyebrow 9/14 bold UPPER `--sg-ink-label`; **h1 30px bold, capitals, -0.035em**; sub 12/20 `--ws-ink-60`, max 470px; actions bottom-aligned right. **`line2` is the accent word in Signal** ("ALL <WORKSPACES>", "COMPARE <CREATIVES>"); outside Signal it stays the grey second line. |
| `AppMain` | Page frame wrapper | Applies page padding (36 left, 33 top, 47 bottom). Add `data-appbar="inset"` on the screen root where the file's header padding is 36 on the right. |
| `Avatar` | People | Circle with initials; sizes 24 to 34. The workspace tile avatar is 34px with a gradient tile (see scope switcher). |
| `Switch`, `Disclosure` | Boolean setting; show/hide detail | `Disclosure` is the one show/hide pattern (native `<details>`). |
| `Modal` | Dialogs | In Signal it draws `SignalDialog` (panel surface, `--sg-scrim`, `--ws-shadow-pop`); Escape closes, `aria-modal`, `aria-labelledby`, focus moves in, is trapped and returns to the opener (D11 done). Put `ActionButton`s in `footer`: secondary first, one primary. |
| `SignalDialog` | Used by `Modal` and the confirm | `src/components/signal/dialog.tsx`. Use `Modal`, not this, in screens. |
| `RouteNotice` / `SignalRouteError` / `SignalNotFound` | Route error and not-found pages | `src/components/signal/states.tsx`. A panel in the section's layout: overline, one title, one sentence, a retry and a way back. |
| `SignalLoading` | `loading.tsx` | Six shapes (`cards`, `table`, `detail`, `form`, `overview`, `compare`) at the final block sizes. |
| `FilterMenu`, `anchored-menu` | Filter dropdown menus | Check visuals before use in a new screen (not in the file). |
| `Skeleton`, `RowListSkeleton`, `LoadingPage` | Loading | Match the final layout's blocks; no spinners over content. |
| `UsageMeter` | Monthly allowance | Sidebar variant is the file's plan block. |
| `useToast` | Transient confirmation | Not drawn in the file; keep to one line, 4s, no icon colour alone. |
| `useConfirm` | Confirm destructive actions | Name the thing and say it cannot be undone. |

## 3. Shared primitives that do **not** match the file (do not use on new Signal screens)

These render in Signal's palette but have legacy shape. They are shared with Outlier and `/workspace`, so they are not changed from Signal's side (D4).

| Component | What differs | Use instead |
|---|---|---|
| `Chip` (`soft`, `outline`, `accent`, `paper`...) | Monospace-style uppercase tracked pills; the file's tags are sentence case, 4px radius (`tag`) or round pills with a word | `Pill`; for a tag copy Overview's `.tag` (10/15, 1px `--ws-hairline-strong`, radius 4) |
| `StatusBadge` | Fine for good/amber/bad/neutral with an icon, but a different height and type than the file's pills | `Pill` unless the icon is needed |
| `Card` / `CardHead` | Padding 24, gap 16, mono uppercase label | `Panel` + `PanelHead` |
| `StatsRow` | Large 32px+ numerals in a bordered strip; nothing in the file looks like this | The Overview tile (see section 4) |
| `Alert` | Emoji icon, orange tint | An inline message in a `Panel` (icon from `icons.tsx`, `--ws-warn-tint`, a sentence, a button), as New analysis shows over-allowance |
| `Segmented` | White "paper" selected pill; the file has none | `Tabs` for sections, platform chips (section 4) for filters |
| `EmptyState` (`size="large"`) | 22px title, 64px padding | `EmptyState` compact inside a `Panel`; title `heading`, one sentence, one button |
| `Tag` | 12px pill with inline styles | Overview `.tag` |
| `SettingsSection` / `SettingsRow` | Two-column mono-label layout, 13/14px legacy type | `Panel` + `PanelHead` + `Field` rows (see `/qa/signal-settings`) |

## 4. Approved patterns that exist inside one screen (copy through tokens; promote on second use)

### The cream feature card (the signature of v2)

One light card per screen holds the screen's main object, on a dark or light page alike. `--sg-surface-feature` (`#f2f0ea` in dark, `#ece9e0` in light), 1px `--sg-line-feature-border`, radius 12 (9 to 11 for small ones), ink `--sg-ink-on-feature`. Library and integration cards are the **repeated** variant, `--sg-surface-feature-card` (cream in dark, **white** in light); the workspace selector is `--sg-surface-selector`; inset rows use `--sg-surface-feature-inset` (`#e6e1d5`) and `--sg-surface-feature-row` (`#ede9de`). Inside it, re-point the tokens once on the card's own class so every rule below adapts:

```css
.card {
  --ws-ink: var(--sg-ink-on-feature);
  --ws-ink-60: var(--sg-ink-on-feature-soft);
  --sg-ink-label: var(--sg-ink-on-feature-soft);
  --ws-hairline: var(--sg-line-feature);
  --sg-track: var(--sg-surface-feature-chip);
  background: var(--sg-surface-feature);
  border: 1px solid var(--sg-line-feature-border);
}
```

Inside it: chips and inset rows `--sg-surface-feature-chip`; icon tiles `--sg-surface-feature-accent` with a mask glyph in `--sg-ink-accent-on-feature`; the button is the black pill (`--sg-surface-inverse`); bars take band colour on a `--sg-surface-feature-chip` track; dividers `--sg-line-feature`; status pills are `--sg-surface-feature` with ink text and a dot.

Where the file uses it (build with this recipe, do not restyle): Overview "Latest analysis"; the workspace selector; the New analysis drop zone; Creative library cards; the report score card, the Creative review panel, the Technical review panel and the Platform readiness card; Integrations cards; setup preview panel; Compare creative cards; All workspaces stat cards; Brand profile status card; the shared report. **A screen has one or two; panels around them stay `--sg-surface-panel`.** Do not put a feature card inside a feature card.

### Screen patterns

| Pattern | Dimensions | Where (file) |
|---|---|---|
| Sidebar | 248 wide, `--sg-surface-sidebar`, 1px right rule; padding 24/14/18; logo lockup (mark 29 + "SIGNAL" 18px bold capitals over the Creos Labs wordmark, both left-aligned; the mark's drawn height equals the stacked words); **workspace selector is the cream feature card** (min 56 high, radius 12, 34px gradient avatar, name 12/18 medium, kind 10); groups "Workspace" and "Account" (overline 9/13.5, 0.81px); row 40 high, radius 8, icon 18; **current row: accent text (`--ws-accent-text`), bold, `--sg-surface-active` fill, 1px `--ws-accent-tint-border`**; kbd hint 9px in a 4px-radius 1px box; plan block radius 10, **flat `--sg-surface-panel`**, "PRO PLAN" eyebrow in accent, 4px bar, "Manage plan"; profile with avatar and "..." | `AppSidebar.tsx`, `signal-chrome.tsx`; `1:2352` |
| Header | 68 high, blurred `--sg-header-bg`, search 310x36 (radius 7, kbd), **sun/moon theme control** (two 28px segments, 7px radius), bell 18 with a 5px `--sg-error-dot`, primary **pill** "New analysis" 36 high | `1:2352`; `ThemeToggle` |
| Page header | eyebrow (overline, `--sg-ink-label`; accent on Library variants), **capitals title with the last word in the accent**, one sentence, actions bottom-right as pills | every frame |
| Page header, centred (wizard) | eyebrow 8/12 accent 1.3 tracking; display 30/38 capitals; sub 12/15; 590 column | New analysis `1:3223` |
| Stepper | 20px circles (active filled accent with dark number; inactive 1px `--sg-line-control`), labels 10/15, 1px connectors, 470 wide | `1:3223` |
| Drop zone | the cream feature card, radius 9, min 520 high, 53px icon tile (`--sg-surface-feature-accent`, radius 13, mask glyph in dark gold), "DROP YOUR CREATIVE HERE" 16 capitals, 11px helper, black "Choose file" pill, 9px fine print | `1:3223` |
| Platform option card | min 50 high, radius 7, padding 8/10; 25px icon tile; name 9/13.5, sub 7/10.5; radio 12px; selected = `--sg-surface-selected` fill + 1px `--sg-line-selected` + filled accent radio. New analysis no longer uses it (replaced by platform tiles, 2026-12-14); kept for other choices | `1:3223` |
| Info callout | radius 7, padding 11, `--ws-accent-tint` fill, icon 15; new callouts use `caption` text | `1:3223` |
| Overview stat / side cards | panels with an overline title, one figure, one line; "Analyse a new creative" is a dashed-hairline card with an accent-tint icon tile | `1:2352` |
| Score arc | half-ring 112 (Overview) or 128 (report), stroke `--sg-track` + band colour, number 24 to 40 bold, "/ 100" 8px | Overview, report |
| Library card (grid) | cream feature card, radius 11; head row (ratio pill left, "Video" or "Static image" right); **dark stage (`--sg-surface-inverse`, radius 9, 190 high) showing the creative at its own ratio, uncropped**; name 12 bold, meta 9, score 17 (ink), 3px band-coloured bar, footer date and band word | Library `1:3735`, mixed `2018:2` |
| Recent-analyses row | 65 high, thumbnail 40x52, name 10/15 medium, meta 8/12, score + 3px band bar, status pill, chevron | Overview |
| Report hero | preview + cream score card (tier in capitals, arc, benchmark bar `--sg-status-good`, four sub-scores with band bars). **The preview takes the asset's ratio**: tall (under 0.66) keeps 250x405; wider is `min(405px x ratio, 58%)` wide at that ratio. Inside the box the creative is drawn whole at its own (measured) shape on the dark stage (`--sg-surface-inverse`), never cropped or stretched (SIG-021); a finding's recorded region is placed on the picture, not the box | Analysis `2:3171`, variants `2018:*` |
| Finding card | **A disclosure** (native `<details>`): collapsed it shows the 27px neutral number badge (`--sg-surface-raised`, ink), the impact label in ink (not accent), the title (14 bold) and a chevron; opening reveals the one-sentence detail aligned under the title. Closed by default. A "Passed" variant has a green check, "PASSED" in `--sg-status-good` and the same chevron | Report tabs |
| Review panel | cream feature card with a capitals title (23 / 24), an optional green score box, a timeline (3-6px track, yellow range, green mark) and cream chip rows with dot pills | Creative / Technical / Platform |
| Placement table | inset `--sg-surface-feature-chip` table inside the cream card; header 10 bold UPPER; rows 62 high; status pill `--sg-surface-feature` with a dot | Platform `2:5799` |
| Integration card | cream, radius 11; 42px black logo tile; category tag (4px radius, 1px line); name 16 bold; one sentence; status dot + word; black "Connect" pill | Integrations `5:186` |
| Section title | capitals 18/24 -0.035em with a caption on the right | Overview, report |
| Compare card | cream, a pill picker (`--sg-surface-feature-chip`), a **330px dark stage** per creative (equal height, native ratio), title 20, big score in band colour, category meters | Compare `2010:2` |
| All workspaces stat card | cream, overline label, one figure (30 to 34 bold), one line; one card per figure | `2010:520` |
| Status card (Brand) | cream, overline "STATUS", title in capitals, one sentence | `2010:714` |
| Setup preview panel | cream feature card, 14 radius, a capitals title (22), a darker inset card of rows, a "Start with one creative" chip at the foot | Onboarding `5:585` |
| Progress bar | 3 to 4px, radius 9, `--sg-track`, fill accent (usage) or band colour (score) | plan block, scores |

Report, carousel (in `figma-report`, not shared): the **slide verdict pill** (`.verdict` in `figma-report.module.css`: caption 10/15, raised fill, 1px `--sg-line-control`, a 5px dot for the state, the word Strong / Opportunity / Weak / Not assessed). It is the one quiet pill at caption size (the approved `.state` pill is the file's 7px). A finding about the slide on screen takes an accent border (`data-selected`). Promote to `Pill` on second use.

## 5. Interaction states

The Figma file draws **default state only**. States below are implementation, kept consistent (D7).

| State | Rule |
|---|---|
| Hover | Surfaces step one rung up the surface ladder (`--sg-surface-hover`); text brightens to `--sg-ink-strong`; primary yellow goes to `--ws-accent-hover`; a feature card's border goes to `--ws-accent`; secondary button border to `--sg-line-hover`. No movement, no shadow. |
| Focus-visible | 2px `--ws-accent-text` outline, 2px offset (`-2px` inside clipped rows). Never removed. In light it is the dark gold. |
| Active/pressed | `transform: scale(.97)` on buttons only, 100ms. |
| Disabled | 50% opacity, `cursor: not-allowed`, `disabled` or `aria-disabled`. Say why in nearby text when the reason is not obvious. |
| Selected | Accent underline (tabs), tinted fill plus accent border (option cards), accent text with an accent hairline (current nav row), `--ws-accent-tint` (current filter chip). |
| Loading | Skeleton blocks in the final layout; buttons show the verb in progress ("Saving...") and stay the same width. |
| Error | Message beside the thing that failed, a plain sentence, the fix as a button. Fields: red border plus `role=alert` text. |
| Empty | One sentence of what will be here and a button that makes something appear. |

## 6. Examples

A list screen (rows with status), from the closest approved pattern:

```tsx
<Panel flush>
  <PanelHead overline="Members" title="4 people" sub="Owners and admins can change roles." />
  <Table label="Team members" columns="minmax(0,3fr) minmax(0,1fr) minmax(0,1fr) 30px">
    <TableHead><Cell header>Name</Cell><Cell header>Role</Cell><Cell header>Last active</Cell><Cell header /></TableHead>
    {members.map((m) => (
      <TableRow key={m.email}>
        <Cell main>{m.name}<small>{m.email}</small></Cell>
        <Cell><Pill tone="accent">{m.role}</Pill></Cell>
        <Cell>{m.active}</Cell>
        <Cell>...</Cell>
      </TableRow>
    ))}
  </Table>
</Panel>
```

A form in a panel:

```tsx
<Panel>
  <PanelHead overline="Invite" title="Add a teammate" />
  <Field label="Email address" htmlFor="e"><TextInput id="e" type="email" /></Field>
  <Button variant="primary">Send invite</Button>
</Panel>
```

Screen CSS modules hold layout only:

```css
.form { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 1fr) auto; gap: 16px; align-items: end; }
```
