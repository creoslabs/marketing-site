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
| `Panel` | Gradient `--ws-card-bg`, 1px `--ws-hairline`, radius 12, padding 18. `flush` removes padding (for tables). | none (a panel is not interactive) | Overview panel; New analysis panel |
| `PanelHead` | Optional overline (9/13.5 bold, UPPER, `--sg-ink-label`), title (`heading` 16/22), sub (`caption` 10/15, `--ws-ink-60`), action on the right; 1px `--ws-rule-soft` divider below, 14px gaps. One title per panel. | none | New analysis "Analysis settings" head |
| `Tabs` (client) | `role=tablist`; tab 40px high, 12/18 medium `--sg-ink-label`; gap 16; rule `--sg-line-tab`; selected: bold `--sg-ink-strong` with 2px `--ws-accent` underline. Arrow keys, Home, End move and select. | default, hover (text brightens), selected, focus-visible (2px ring) | Report tabs `2:3171` |
| `Field` + `TextInput` / `SelectInput` | Label (`label` 11/15 medium `--sg-ink-label`) 6px above a 38px control, `--sg-surface-control` fill, 1px `--sg-line-control`, radius 7, text `body` 12/18, padding 0 14; select has the file's chevron (`/brand/signal/icons/chevron-down.svg`) at right 16px; optional hint (`caption`, `--sg-ink-muted`) or error (`caption`, `--ws-error`, `role=alert`). | default, focus-visible (2px accent ring), invalid (`aria-invalid` red border + message), disabled (use native `disabled`) | New analysis dropdown `1:3468` (file text is 9px; new fields use 12px, D3) |
| `Table`, `TableHead`, `TableRow`, `Cell` | Grid table inside a flush `Panel`. `columns` is the grid template. Header: 38px, 8/12 bold UPPER, 0.6 tracking, `--ws-ink-60`, hairline below. Rows: min 56px (`rowHeight` to change), padding 8 17, 18px gap, `--ws-rule` dividers, `--sg-hover-wash` on hover. `Cell main` stacks a name over a `caption` line. Link rows (`href`) are anchors. Under 760px rows stack and the header hides. | default, hover, focus-visible on link rows | Overview Recent analyses `1:2353` |
| `ActionButton` | Signal's own button for screens **outside the shell** (the shell restyles the shared `Button`). `primary` yellow with glow, `secondary` dark with hairline; `scale="lg"` is 13px bold with 12/15 padding, `full` is 100% wide; `href` renders an anchor. One primary per view. | default, hover, focus-visible, disabled (60%) | New analysis "Run analysis"; setup "next" |
| `Checkbox` | Native 16px checkbox, accent colour, dark colour scheme, clickable label that may contain links. | default, checked, focus-visible | none in the file (E); minimal |
| `Field` / `TextInput` / `SelectInput` with `scale="lg"` | The focused-form scale: label 12/18 medium `--sg-ink-strong`, 7px gap, field 14/21 with 12px padding on `--sg-surface-field` with `--sg-line-strong` border. Use on sign-in, setup, invitations. | as above | Onboarding `5:585` |
| `AuthShell`, `AuthIntro`, `AuthForm`, `AuthFields`, `AuthLink(s)`, `AuthError`, `AuthStatus`, `AuthNote` (`src/components/signal/auth.tsx`) | Page frame for public screens: 72px bar with the Creos Labs lockup and hairline, one 400px column on the Signal ground with the page glow; intro = optional accent kicker, `title-lg`, one `lede`; form column gap 16 (fields 14); links 12px underlined; errors `role=alert` in `--ws-error`; results `role=status` in lede size. Screens: `src/components/auth/*`, fixture `/qa/auth?view=...`. | | Onboarding form column |
| `LinkTabs` | The tab strip where each tab is a link to a page (`nav` with `aria-current="page"`). Same look as `Tabs`. Use when sections are addressable (`?tab=`) or live on other routes: Settings. | default, hover, current, focus-visible | Report tabs |
| `OptionCard` | One radio choice drawn as the platform card: min 50 high, radius 7, `--sg-surface-control` fill; selected = `--sg-surface-selected` fill, `--sg-line-selected` border, filled accent radio; native radio inside for keyboard and screen readers. Wrap in `role="radiogroup"`. | default, hover, selected, disabled (60%), focus-visible | New analysis platform cards `1:3438` |
| `Cell wide` | A table cell spanning every column (an inline edit row). | | |
| `Meter` | A labelled 4px bar with a value: label column 150px, `--sg-surface-hover` track, accent fill, value right-aligned in tabular figures; `value` null draws an empty bar and a dash. | static | Report score bars |
| `Callout` | A message inside a page: 11/14 padding, radius 7, hairline, `--sg-surface-raised` (tones `amber`, `bad` use the status tint and a 40% border). Not for errors that stop work. | static | New analysis "Platform intelligence" note |
| `ItemList` | Rows inside a panel: a label and a quiet detail on the right, `--ws-rule-soft` dividers; empty gives one muted sentence. | static | |
| `TextArea` | `TextInput` styles, multi-line, vertical resize. | as `TextInput` | |
| `PanelHead flat` | A panel head with no divider and no space under it, for a panel that is only a head. | | |
| `Pill` | Height 20, padding 0 8, round, `caption`; tones `good`, `amber`, `bad`, `neutral`, `accent` use the status tint and ink pairs. Always a word. | static | Overview status chips (21.5px, 9px text in the file) |

Rules: Signal primitives hold no literals; add a token first. Do not add props that restyle them (colour, radius, size); if a variant is needed, it is a new documented variant.

The client-facing report: `FigmaReport` takes a `shared` prop (`SharedBranding`) that switches it to read-only with a masthead, the workspace's accent and footer, and no app controls. Use it, do not fork the report.

## 2. Shared primitives that fit Signal (`src/components/app/`)

| Component | Use | Notes |
|---|---|---|
| `Button` (`variant="primary"` / `"ghost"` / `"danger"` / `"link"`, `size`, `icon`, `href`) | All buttons | Signal theme (`.shell[data-product="signal"]`): 36px high, radius 7, `control` 11px (500; 700 on primary), padding 0 13px (0 15px primary), gap 7. Primary = yellow with `--ws-btn-glow`; ghost = secondary (`#181a1f`, hairline `#32353d`, text `#c9cdd3`). Disabled = 50% opacity. **One primary per view.** `paper`/`ink` variants are not Signal. |
| `PageHeader` (`eyebrow`, `line1`, `line2`, `sub`, `actions`) | Top of every screen | Themed: eyebrow 9/14 bold UPPER `--sg-ink-label`; h1 30px bold; sub 12/20 `--ws-ink-60`, max 470px; actions bottom-aligned right. `line2` (grey second line) is legacy: do not use in Signal. |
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

| Pattern | Dimensions | Where (file) |
|---|---|---|
| Sidebar | 248 wide, `--sg-surface-sidebar`, 1px right rule; padding 24/14/18; logo mark 29 + wordmark; workspace tile (padding 10, radius 10, 34px gradient avatar, name 12/18 medium, kind 10 `--ws-ink-45`); nav groups "Workspace" and "Account" (overline 9/13.5, 0.7 tracking); row 40 high radius 8, icon 18, active `--sg-surface-active` with bold white text; kbd hint 9px in a 4px-radius 1px box; plan block radius 10 with gradient, "PRO PLAN" eyebrow in accent, 4px bar, "Manage plan →"; profile with 34px avatar and "•••" | `src/components/app/AppSidebar.tsx`, `signal-chrome.tsx`; `1:3227` |
| Header | 68 high, blurred `--sg-header-bg`, search 310x36 (radius 7, kbd `⌘ K`), light/dark control (not built), bell 18 with 5px dot, primary "New analysis" 36 high | `1:3351` |
| Page header, centred (wizard) | eyebrow 8/12 accent 1.3 tracking; display 30/38; sub 12/15 `--ws-ink-60`; 590 column | New analysis `1:3381` |
| Stepper | 20px circles (active filled accent with `#171710` number; inactive 1px `#393c40`), labels 10/15, 1px `#313338` connectors, 470 wide | `1:3391` |
| Drop zone | dashed 1px `--sg-line-hover`, radius 9, fill `#141618`, 53px icon tile radius 13, heading 16, 11px helper, secondary button, 9px fine print | `1:3411` |
| Platform option card | min 50 high, radius 7, padding 8/10; 25px icon tile; name 9/13.5, sub 7/10.5; radio 12px; selected = tinted fill `#252419` + 1px `#77703d` border + filled accent radio | `1:3438` |
| Info callout | radius 7, padding 11, fill `#222117`, icon 15, 8px title / 7px body (file); new callouts use `caption` text | `1:3474` |
| Tile (Overview) | panel with overline title, one number, one delta | Overview `1:2353` |
| Score gauge | 112px ring, number 30 to 40 bold, "/100", band label | Overview, report |
| Progress bar | 4px, radius 9, track `#30342f`, fill accent | plan block, scores |
| Recent-analyses row | 65 high, thumbnail 40x52, name 10/15 medium, meta 8/12, score + bar, status pill, chevron | `1:2353` |
| Library card | image 4:5 with score ring, name, "Platform · Placement · ratio", footer band label | `1:3735` |
| Report finding card | impact label, title, one sentence, "Add to action list" button | `2:3171` |
| Section title | 18/24 bold -0.4 with a 10px sub on the right | Overview |

## 5. Interaction states

The Figma file draws **default state only**. States below are implementation, kept consistent; they are open decision D4's cousin, D7, until the owner approves them.

| State | Rule |
|---|---|
| Hover | Surfaces step one rung up the surface ladder (`--sg-surface-hover`); text brightens to `--sg-ink-strong`; primary yellow goes to `--ws-accent-hover`; secondary button border to `--ws-ink-60`. No movement, no shadow. |
| Focus-visible | 2px `--ws-accent-text` outline, 2px offset (`-2px` inside clipped rows). Never removed. |
| Active/pressed | `transform: scale(.97)` on buttons only, 100ms. |
| Disabled | 50% opacity, `cursor: not-allowed`, `disabled` or `aria-disabled`. Say why in nearby text when the reason is not obvious. |
| Selected | Accent underline (tabs), tinted fill plus accent border (option cards), `--sg-surface-active` (nav). |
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
