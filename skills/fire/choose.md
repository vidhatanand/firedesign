# Pick by shape (decision tables)

Read these four tables when choosing between neighbouring Fire parts. One rule applies to all of them: pick by what the person is doing and the shape of the data, never by visual habit. (For form controls, see `GUIDE.md` section 5, "Forms".)

## 1. Navigation

| Situation | Use | Never |
|---|---|---|
| Top-level destinations of the whole app (5–12 items) | `fd-sidebar` (desktop) + `fd-tabbar` (3–5 main items on phone) | Top-bar links crowding the header |
| Switch workspace or project with status + quick-add in sidebar | `fd-workspace-switcher` | Plain `<select>` jammed into sidebar header |
| Grouped settings sections beside a form (4+ groups) | `fd-subnav` | Horizontal `fd-tabs` that wrap |
| Nested folders or hierarchical documents | `fd-tree` (inside `fd-panel` in an `fd-split`; `fd-disclosure` on phone) | Flat sidebar list with indented spaces |
| Switch views of the same object (2–5 views, same URL) | `fd-tabs` | `fd-segmented` for heavy multi-section views |
| Switch one mode, period or view inline (2–5 short labels) | `fd-segmented` | Native `<select>` for 2–3 visible modes |
| Categorized multi-row single-choice option picker (setup/presets) | `fd-option-picker` | Nested groups of plain buttons without roving keyboard nav |
| Filter a catalogue, blog or changelog by category | `fd-chip-nav` | `fd-tabs` when items can be cleared to "All" |
| Return to the single obvious parent screen | `fd-back` | `fd-breadcrumb` for a 2-level hierarchy |
| 3+ levels deep where people jump to any ancestor | `fd-breadcrumb` | A row of `fd-back` links |
| Long page on a website or docs with section headings | `fd-toc` | Hand-written bullet list of anchor links |

## 2. Overlays, feedback and confirmations

| Situation | Use | Never |
|---|---|---|
| Confirm something already done (reversible → add Undo) | `fd-toast` | A modal dialog saying "Saved" |
| Notice tied to one section or form that needs attention now | `fd-callout` | Three callouts on one screen, or standing help text |
| Account-wide notice (trial ending, outage, maintenance) | `fd-banner` (app; add `data-layout="card"` + `.fd-banner-actions` for rounded in-flow upgrade/status cards) or `fd-site-announce` (website) | A toast that vanishes |
| Pick one action from a trigger's short list | `fd-menu` | A `fd-popover` with unstyled buttons |
| Rich summary, picker or tiny form anchored to a trigger | `fd-popover` | A modal `fd-dialog` for 2 fields |
| Inspect a record from a list while blocking the list | `fd-sheet` | A narrow modal `fd-dialog` for a full record |
| Inspect a record while keeping the page/list/canvas usable | `fd-sheet[data-modeless]` | A modal sheet that forces close-and-reopen per row |
| Short blocking task that must finish before continuing | `fd-dialog` | Nesting a dialog inside a dialog |
| Remove, revoke or sign out ONE item of a list or table | `fd-confirm-row` (in the row itself) | Type-to-confirm modal for one key or session |
| Irreversible wide destruction (delete team/workspace) | `fd-confirm-inline` (own section) or `fd-confirm` (typed name) | Single-click danger button |
| Action someone may regret within seconds (send, ship) | `fd-hold` (countdown + Undo) | "Are you sure?" popup |
| Approve an agent's tool call or paid action inline | `fd-approval-bar` (in thread) or `fd-decision` + `fd-commit` (queue/case) | Bare two-button dialog without scope/cost |

## 3. Data display

| Shape of data | Use | Never |
|---|---|---|
| Many records with shared columns, sorting, bulk actions | `fd-table` inside `.fd-table-wrap > .fd-table-scroll` (add `data-stack` for phone; `tr.fd-table-ghost-row` for static empty previews; `fd-microbar` for relative-share cells) | Card grid for dense tabular records |
| Scrolling primary stage paired with a sticky inspector rail | `fd-workbench-grid` (1.62fr / 1fr, stacks below 960px) | Hand-coded 2-column CSS grid |
| Few items (mostly text + 1 action or switch per row) | `fd-list` or `fd-setting` (for preferences) | Heavy bordered cards for every row |
| Queue where people work through items one by one | `fd-list-detail` or `fd-queue` (for decisions) | Navigating away and back on every item |
| Inline confidence, relevance or match score in rows/results | `fd-score` (tabular mono + proportional fill bar) | Unaligned plain percentages or raw decimals |
| Source code with line-range highlights & inline diagnostics | `fd-codeblock` with `.fd-codeblock-lines` + `.fd-codeblock-annotation` | Custom `<pre>` with raw inline colours |
| Labelled facts about ONE object (record hub, metadata) | `fd-kv` | 2-column borderless table |
| 3–4 headline KPIs in one joined strip | `fd-stats` | 4 separate cards with inconsistent heights |
| One hero metric whose breakdown sits one click away | `fd-data-card` | Dumping 10 sub-metrics onto the card |
| Usage against a cap or multi-cap budget | `fd-meter` (group caps under one heading) or `fd-meter-card` (compact card with `fd-progress` + status badge + meta) | Plain text "62%" with no visual scale |
| Compact inline run/object metadata strip (latency, tokens, scope, model) | `fd-meta-bar` | Hand-spaced `<span>` lists with middots |
| Revision, approval or provenance lineage with explicit edge labels | `fd-chain` (`data-current="true"` for active node, `data-tone` for drift/conflict) | Nested bullet lists or hand-drawn connector CSS |
| Side-by-side equal-height A/B evaluation or augmented-vs-baseline diff | `fd-compare` (2-column equal-height grid, stacks below 768px) | Uneven side-by-side `fd-card` wrappers |
| Soft daylight radial mesh atmosphere (no dot-art / ASCII grain) | `fd-nebula` or `data-signature-field="nebula"` (on `ledger` or any hero/card surface) | Raw inline `radial-gradient` `style=` attributes |
| Reactive multi-segment composition bar with tabular legend | `fd-proportion-bar` (zero-JS declarative SVG) | Inline-styled flex `<div>` percentage bars |
| Single-row bucketed activity or error cadence strip | `fd-tick-strip` (zero-JS declarative SVG) | Full line chart for compact row cadence |
| Ranked comparison of 3–12 items with exact figures | `fd-bars` | Pie/donut chart with 8+ slices |
| Share of a whole (2–5 parts) | `fd-donut` | Stacked bar for a single snapshot |
| Trend over time or comparison between periods | `fd-chart` (`line`, `area`, `bar`, `stacked`) | Static table of daily rows |
| Daily activity or 90-day uptime strip | `fd-heatgrid` | Tiny sparklines for calendar density |
| Interactive node-edge dependency, blast-radius or overlap graph | `fd-graph` (`dag` or 1-hop `ego`, pan/zoom, dual-cone overlap) | Hand-rolled SVG canvas or static nested list |
| Nested AI agent / LLM / tool execution spans | `fd-trace` | Flat log lines hiding parent-child latency |

## 4. Public website sections and ground rhythm

| Purpose on a public site | Use | Never |
|---|---|---|
| Launch notice above the header | `fd-site-announce` | `fd-banner` inside the hero |
| First screen: claim + primary CTA + proof/live demo | `fd-site-hero` (`split` for product shot/demo, `start` for editorial, `center` for launch) | Full-bleed gradient with centered buzzwords |
| Interactive multi-capability walkthrough (3–4 tabs) | `fd-site-showcase` (with `fd-site-shot` or looping video) | 6 stacked `fd-site-split` sections in a row |
| One claim beside one proof visual (add `data-sticky` for long points) | `fd-site-split` | Third split in a row — break with `site-stats` or `site-quote` |
| 3–6 capabilities of equal or lead+supporting weight | `fd-site-features` (`grid`, `bento`, `list`, `rows`) | Unruled icon-in-tinted-box cards |
| Pricing tiers + per-call usage rate card | `fd-site-pricing` (`columns` + `table`, with `fd-plan[data-featured]` / `data-active` + `.fd-plan-control` for inline toggles) + `fd-site-compare` | Hand-built pricing grid |
| Blog, changelog, resources, integrations listing | `fd-site-posts` (with `data-filter`, `data-page-size`, `data-address`) | Custom card grid without URL-backed filters |
| Ground alternation down a page | Alternate `page → sunken → page → inverse/image → footer` (use `data-rule` when two neighbours share a ground) | Three `sunken` or `inverse` sections in a row |
