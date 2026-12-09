# Composition recipes (multi-component seams)

Most single-shot UI bugs happen at the seam between 2–3 Fire parts. Copy these exact structural pairings rather than inventing glue wrappers.

## 1. Page head + primary action (`app`)
```html
<section class="fd-band" data-pad="sm">
  <div class="fd-page-head">
    <div><h1 class="fd-h1">API keys</h1><p class="fd-muted">Create, scope and revoke credentials for your team.</p></div>
    <div class="fd-row"><button class="fd-btn" data-variant="primary" type="button">Create key</button></div>
  </div>
</section>
```

## 2. Toolbar + combined filter + stackable table + pagination
```html
<div class="fd-stack" data-gap="4">
  <div class="fd-toolbar">
    <label class="fd-search"><i data-icon="search"></i><input class="fd-search-input" type="search" placeholder="Search runs"></label>
    <div class="fd-filters" data-fd-for="#runs-table" data-fd-url>…</div>
  </div>
  <div class="fd-table-wrap">
    <div class="fd-table-scroll">
      <table class="fd-table" id="runs-table" data-stack aria-label="Runs">…</table>
    </div>
    <div class="fd-table-foot"><span class="fd-small fd-muted">24 runs</span><nav class="fd-pagination" aria-label="Pages">…</nav></div>
  </div>
</div>
```

## 3. Row menu + inline row confirmation (`fd-confirm-row`) + undo toast
Place `<tr class="fd-table-detail" hidden><td colspan="N"><div class="fd-confirm-row" id="cr-1">…</div></td></tr>` right after the item's `<tr>`. Trigger it from the row's menu item with `data-fd-confirm-row="cr-1"`. On `fd:confirm`, call `e.preventDefault()`, run the API call, call `closeConfirmRow(el, { focus: 'next' })`, remove the row, and show `overlays.toast({ title: 'Key revoked', action: 'Undo' })`.

## 4. Field + trailing action button aligned to the input
```html
<div class="fd-row" data-align="end" data-gap="2">
  <div class="fd-field fd-grow"><label class="fd-field-label" for="u">Target URL</label><input class="fd-input" id="u" placeholder="https://docs.example.com"></div>
  <button class="fd-btn" data-variant="primary" type="button">Run scrape</button>
</div>
```

## 5. Multi-section create/edit form (`fd-form-section`)
Never place `fd-form-section` inside an `fd-grid`. Keep it a direct child of `<form class="fd-form" data-size="full">`:
```html
<form class="fd-form" data-size="full">
  <section class="fd-form-section">
    <div class="fd-form-section-head"><h2 class="fd-form-section-title">Basics</h2><p class="fd-form-section-desc">Shown to members and in logs.</p></div>
    <div class="fd-form-section-body fd-stack" data-gap="4"><!-- fd-field blocks --></div>
  </section>
</form>
```

## 6. Locked / disabled control that explains why (`fd-reason`)
```html
<div class="fd-reason">
  <label class="fd-switch"><input type="checkbox" role="switch" aria-disabled="true"><span class="fd-switch-track"></span><span class="fd-switch-label">Zero data retention</span></label>
  <p class="fd-reason-text">Available on Growth and Enterprise. Ask a team owner to upgrade.</p>
</div>
```

## 7. Independent loading/empty/error states per section (`fd-states`)
```html
<div class="fd-states" data-state="ready">
  <div data-when="ready"><!-- real content --></div>
  <div data-when="loading"><div class="fd-skeleton-table"></div><p class="fd-skeleton-late">Still loading. This is taking longer than usual.</p></div>
  <div data-when="empty"><div class="fd-empty"><span class="fd-empty-icon"><i data-icon="inbox"></i></span><p class="fd-empty-title">No monitors yet</p><p class="fd-empty-text">Watch a page and get a webhook when it changes.</p><button class="fd-btn" data-variant="primary" type="button">New monitor</button></div></div>
  <div data-when="error"><div class="fd-callout" data-tone="danger"><i class="fd-callout-icon" data-icon="circle-alert"></i><div class="fd-callout-body"><p class="fd-callout-title">Couldn't load monitors</p><p class="fd-callout-text">The service timed out. Try again in a moment.</p></div><button class="fd-btn" data-size="sm" type="button">Retry</button></div></div>
</div>
```

## 8. Non-modal inspector sheet (`fd-sheet[data-modeless]`)
Always place `<dialog class="fd-sheet" data-modeless data-side="right" data-size="half">` as a **direct child of `<body>`**, outside `.fd-app`, so page transitions never trap it beneath `.fd-sidebar`. Open from any row with `data-fd-dialog-open="inspector"`.

## 9. Agent thread + streaming writer + sticky scroll (`followScroll`)
```html
<div class="fd-agent" data-fill>
  <section class="fd-agent-main">
    <div class="fd-agent-scroll" id="scroll"><div class="fd-thread" id="thread"></div></div>
    <button class="fd-jump-latest" id="jump" type="button" hidden><i data-icon="arrow-down"></i><span>Jump to latest</span></button>
    <div class="fd-agent-dock"><form class="fd-composer" id="comp">…</form></div>
  </section>
</div>
```
Wire `const scroller = agent.followScroll($('#scroll'), { button: $('#jump') })` and `const writer = agent.createStreamWriter(bodyEl)` for real SSE chunks.

## 10. Split AI workbench (`fd-workbench` + `fd-artifact`)
```html
<div class="fd-workbench" data-fill data-pane="open">
  <div class="fd-workbench-tabs" role="tablist">…</div>
  <section class="fd-workbench-thread"><!-- fd-agent-scroll + fd-agent-dock --></section>
  <div class="fd-workbench-handle" role="separator" aria-orientation="vertical" aria-valuenow="50" tabindex="0"></div>
  <aside class="fd-workbench-pane"><section class="fd-artifact" data-variant="panel">…</section></aside>
</div>
```

## 11. Pre-flight cost confirmation before metered AI work (Issue #14)
Compose `fd-decision` (brief showing estimated cost + cap in `fd-kv` + `fd-delta`), `fd-callout` (warning when near budget), and `fd-commit` (button named for the effect, e.g., `"Run 120 pages (600 credits)"`).

## 12. Eval comparison + nested trace inspector (`fd-table` + `fd-trace` in `fd-sheet`)
Use `fd-stats` for headline pass rate/latency/cost, `fd-table` with `fd-delta` for per-case regressions, and clicking a row opens `fd-sheet[data-modeless][data-size="half"]` containing `fd-trace` with expandable LLM/tool/retrieval spans.

## 13. Marketing hero with live interactive AI demo (`fd-site-hero` + `fd-site-shot`)
App parts (`fd-composer`, `fd-thread`, `fd-codeblock`, `fd-chart`, `fd-table`) are explicitly allowed inside `.fd-site-shot` on `data-fd-surface="website"` without `surface-mismatch` warnings:
```html
<section class="fd-site-section fd-site-hero" data-layout="split" data-side="end">
  <div class="fd-site-container">
    <div class="fd-site-head"><!-- eyebrow, h1.fd-site-display, lead, actions --></div>
    <div class="fd-site-hero-media"><figure class="fd-doc-frame"><div class="fd-doc-frame-media"><div class="fd-site-shot"><!-- live demo --></div></div></figure></div>
  </div>
</section>
```

## 14. Interactive tabbed capability showcase (`fd-site-showcase`)
Place `.fd-site-showcase-tabs[role="tablist"]` beside `.fd-site-showcase-stage`, with matching `data-value` on each `.fd-site-showcase-tab` and `.fd-site-showcase-panel`. Keep each panel a real `fd-site-shot` or looping `fd-site-media` video.

## 15. Sticky editorial walkthrough (`fd-site-split[data-sticky]`)
Put `data-sticky` on `.fd-site-split-media` (desktop pins the product shot or `<video>` while `fd-site-points` scrolls beside it; stacks cleanly below 900px with zero JS).

## 16. Provenance lineage chain + A/B evaluation compare (`fd-chain` + `fd-compare` + `fd-meta-bar`)
Use `fd-chain` for revision/approval graphs with explicit edge labels (`.fd-chain-edge`), `data-current="true"` on the active node, and `data-tone="warning"|"danger"` for drift or conflicts. Pair with `fd-compare` (two equal-height `.fd-compare-card` panels; add `data-highlight="true"` to the primary/augmented run) and `fd-meta-bar` for inline latency/token/scope facts:
```html
<div class="fd-compare">
  <article class="fd-compare-card" data-highlight="true">
    <div class="fd-compare-head"><h3 class="fd-title">With workspace context</h3><span class="fd-badge" data-tone="accent">Grounded</span></div>
    <p class="fd-small fd-muted">Answer body anchored to revision rev_9f4c.</p>
    <div class="fd-meta-bar"><span class="fd-meta-item"><b>42 ms</b> latency</span><span class="fd-meta-item"><b>3</b> citations</span></div>
  </article>
  <article class="fd-compare-card">
    <div class="fd-compare-head"><h3 class="fd-title">Baseline</h3><span class="fd-badge">Unassisted</span></div>
    <p class="fd-small fd-muted">Unanchored baseline response.</p>
  </article>
</div>
```

## 17. Compact metric cards (`fd-meter-card`) + card-framed upgrade banner (`fd-banner[data-layout="card"]`)
Use `fd-meter-card` inside `.fd-grid` when each quota or health ratio needs its own compact card with `fd-progress` and `fd-badge`. For in-flow upgrade or status callouts above a dashboard or billing table, use `<div class="fd-banner" data-layout="card">` with `.fd-banner-actions` (right-aligned CTA group).

## 18. Named looks & strict-CSP theming (`dune` and `ledger`, `fd-nebula`, standalone CSS)
Pick a named look before customizing individual tokens:
- **Dune (`?look=dune`):** warm pale sand (`#f0eae0`) + crisp warm ivory cards (`#fdfbf8`) + `1px` hairlines + zero drop shadows + Mineral Verdigris light / Obsidian Amber dark + tight `Geist`/`Geist Mono`:
  `<html data-palette="dune" data-type="precision" data-elevation="none" data-controls="outlined">` (with `--fd-radius-scale: 1.125; --fd-texture: 0.4;` or full standalone CSS via `themeToCss(getLook('dune').record, { standalone: true })`).
- **Ledger (`?look=ledger`):** minimal-chrome borderless stone wells + `Source Serif 4` / `DM Sans` / `JetBrains Mono` + daylight radial nebula (`data-signature-field="nebula"` or `<div class="fd-nebula" aria-hidden="true"></div>`):
  `<html data-palette="verdigris" data-type="ledger" data-surfaces="ledger" data-elevation="none" data-signature-field="nebula">`.
