/* Fire graph — interactive node-edge dependency, blast-radius and overlap canvas (#36).
 *
 * Markup contract:
 *  .fd-graph[data-layout="dag|ego"][data-size="sm|lg"][data-label="…"]
 *    > script[type="application/json"]   { nodes: [{ id, label, meta?, kind?, hop?, state?, set?, tag?, x?, y? }],
 *                                          edges: [{ from, to, label?, weight?, dashed?, set? }],
 *                                          selected?: string, capped?: string }
 *
 * Interaction:
 *  - Pan by dragging the stage; zoom with +, -, Fit, Reset buttons, Ctrl/Cmd + wheel, or keyboard +, -, 0.
 *  - Click or press Enter/Space on a node to select it (dims unrelated paths and fires fd:select { id, node }).
 *  - ArrowRight / ArrowDown follows outgoing edges; ArrowLeft / ArrowUp follows incoming edges.
 *  - Escape clears active selection/dimming.
 *
 * API: init(root), renderGraph(el, data), selectNode(el, id, opts?), fitGraph(el), zoomGraph(el, delta, opts?)
 * Events (bubbling): fd:select { id, node } on .fd-graph when a node is selected (id: null when cleared).
 */
import { $$, once, emit, ensureId } from './core.js';
import { icon } from './icons.js';

const STATE = new WeakMap();
const NODE_W = 204;
const NODE_H = 68;
const COL_GAP = 104;
const ROW_GAP = 26;
const PAD = 48;

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function readConfig(el) {
  const script = el.querySelector(':scope > script[type="application/json"]');
  if (!script) return null;
  try { return JSON.parse(script.textContent); } catch { return null; }
}

/** Deterministic layered layout: `ego` puts callers left, focus center, callees right; `dag` layers topologically. */
function computeLayout(nodes, edges, layout = 'dag') {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const pos = new Map();
  if (nodes.every((n) => Number.isFinite(n.x) && Number.isFinite(n.y))) {
    for (const n of nodes) pos.set(n.id, { x: n.x, y: n.y });
    return boundsOf(pos);
  }

  const columns = new Map();
  if (layout === 'ego') {
    const center = nodes.find((n) => n.state === 'focus' || n.hop === 0) || nodes[0];
    const incoming = new Set(edges.filter((e) => e.to === center?.id).map((e) => e.from));
    for (const n of nodes) {
      let col = 1;
      if (n.id === center?.id) col = 1;
      else if (Number.isFinite(n.hop)) col = n.hop < 0 ? 0 : n.hop === 0 ? 1 : 2;
      else if (incoming.has(n.id)) col = 0;
      else col = 2;
      if (!columns.has(col)) columns.set(col, []);
      columns.get(col).push(n);
    }
  } else {
    const inDeg = new Map(nodes.map((n) => [n.id, 0]));
    const out = new Map(nodes.map((n) => [n.id, []]));
    for (const e of edges) {
      if (!byId.has(e.from) || !byId.has(e.to) || e.from === e.to) continue;
      out.get(e.from).push(e.to);
      inDeg.set(e.to, (inDeg.get(e.to) || 0) + 1);
    }
    const rank = new Map();
    const queue = nodes.filter((n) => (inDeg.get(n.id) || 0) === 0).map((n) => n.id);
    if (!queue.length && nodes[0]) queue.push(nodes[0].id);
    for (const id of queue) rank.set(id, 0);
    let head = 0;
    while (head < queue.length) {
      const u = queue[head++];
      const ru = rank.get(u) ?? 0;
      for (const v of out.get(u) || []) {
        const nextR = Math.min(ru + 1, nodes.length);
        if (!rank.has(v)) {
          rank.set(v, nextR);
          queue.push(v);
        } else if (nextR > rank.get(v) && nextR < 8) {
          rank.set(v, nextR);
        }
      }
    }
    for (const n of nodes) {
      const col = Number.isFinite(n.hop) ? Math.max(0, n.hop) : (rank.get(n.id) ?? 0);
      if (!columns.has(col)) columns.set(col, []);
      columns.get(col).push(n);
    }
  }

  const sortedCols = [...columns.keys()].sort((a, b) => a - b);
  const maxRows = Math.max(1, ...sortedCols.map((c) => columns.get(c).length));
  const totalH = maxRows * NODE_H + (maxRows - 1) * ROW_GAP;

  sortedCols.forEach((col, ci) => {
    const list = columns.get(col);
    const colH = list.length * NODE_H + (list.length - 1) * ROW_GAP;
    const startY = PAD + (totalH - colH) / 2;
    list.forEach((n, ri) => {
      pos.set(n.id, { x: PAD + ci * (NODE_W + COL_GAP), y: startY + ri * (NODE_H + ROW_GAP) });
    });
  });

  return boundsOf(pos);
}

function boundsOf(pos) {
  let maxX = PAD + NODE_W;
  let maxY = PAD + NODE_H;
  for (const { x, y } of pos.values()) {
    maxX = Math.max(maxX, x + NODE_W + PAD);
    maxY = Math.max(maxY, y + NODE_H + PAD);
  }
  return { pos, width: maxX, height: maxY };
}

function applyTransform(st) {
  if (!st.viewport) return;
  st.viewport.style.setProperty('--_g-tx', `${Math.round(st.tx)}px`);
  st.viewport.style.setProperty('--_g-ty', `${Math.round(st.ty)}px`);
  st.viewport.style.setProperty('--_g-scale', String(Number(st.scale.toFixed(3))));
}

/** Fit the graph cleanly inside its stage viewport. */
export function fitGraph(el) {
  const st = STATE.get(el);
  if (!st || !st.stage) return;
  const sw = st.stage.clientWidth || 640;
  const sh = st.stage.clientHeight || 360;
  const scale = Math.min(1, Math.max(0.45, Math.min((sw - 24) / st.width, (sh - 24) / st.height)));
  st.scale = scale;
  st.tx = Math.max(12, (sw - st.width * scale) / 2);
  st.ty = Math.max(12, (sh - st.height * scale) / 2);
  applyTransform(st);
}

/** Zoom the graph by a multiplicative factor, or reset to 1:1 / fit. */
export function zoomGraph(el, factor = 1.2, { reset = false } = {}) {
  const st = STATE.get(el);
  if (!st || !st.stage) return;
  if (reset) { fitGraph(el); return; }
  const sw = st.stage.clientWidth || 640;
  const sh = st.stage.clientHeight || 360;
  const prev = st.scale;
  const next = Math.min(2, Math.max(0.4, prev * factor));
  const cx = sw / 2;
  const cy = sh / 2;
  st.tx = cx - ((cx - st.tx) / prev) * next;
  st.ty = cy - ((cy - st.ty) / prev) * next;
  st.scale = next;
  applyTransform(st);
}

function updateHighlight(st, activeId) {
  const { edges, nodeEls, edgeEls, labelEls } = st;
  if (!activeId) {
    for (const el of nodeEls.values()) { delete el.dataset.muted; }
    for (const el of edgeEls) { delete el.dataset.active; delete el.dataset.muted; }
    for (const el of labelEls) { delete el.dataset.active; delete el.dataset.muted; }
    return;
  }
  const connected = new Set([activeId]);
  edges.forEach((e, idx) => {
    const hit = e.from === activeId || e.to === activeId;
    if (hit) { connected.add(e.from); connected.add(e.to); }
    const path = edgeEls[idx];
    const lbl = labelEls[idx];
    if (path) {
      if (hit) { path.dataset.active = 'true'; delete path.dataset.muted; }
      else { delete path.dataset.active; path.dataset.muted = 'true'; }
    }
    if (lbl) {
      if (hit) { lbl.dataset.active = 'true'; delete lbl.dataset.muted; }
      else { delete lbl.dataset.active; lbl.dataset.muted = 'true'; }
    }
  });
  for (const [id, el] of nodeEls.entries()) {
    if (connected.has(id)) delete el.dataset.muted;
    else el.dataset.muted = 'true';
  }
}

/** Select a node by id (or null to clear) and highlight its connected edges. */
export function selectNode(el, id, { silent = false } = {}) {
  const st = STATE.get(el);
  if (!st) return false;
  const node = id ? st.nodes.find((n) => n.id === id) || null : null;
  st.selected = node ? node.id : null;
  for (const [nid, btn] of st.nodeEls.entries()) {
    btn.setAttribute('aria-selected', String(nid === st.selected));
  }
  updateHighlight(st, st.selected);
  if (!silent) emit(el, 'fd:select', { id: st.selected, node });
  return Boolean(node || id === null);
}

function buildLegend(nodes) {
  const hasCompare = nodes.some((n) => n.set === 'a' || n.set === 'b' || n.set === 'both');
  if (hasCompare) {
    return [
      ['info', 'Only A'],
      ['warning', 'Shared overlap'],
      ['violet', 'Only B'],
    ];
  }
  const items = [];
  if (nodes.some((n) => n.state === 'changed')) items.push(['danger', 'Changed']);
  if (nodes.some((n) => n.state === 'focus')) items.push(['accent', 'Focus']);
  if (nodes.some((n) => n.state === 'affected')) items.push(['info', 'Impacted']);
  if (nodes.some((n) => n.state === 'overlap')) items.push(['warning', 'Overlap']);
  if (!items.length) items.push(['accent', 'Selected'], ['info', 'Connected']);
  return items;
}

/** Render a dependency graph into `.fd-graph` from `{ nodes, edges, layout?, selected?, capped? }`. */
export function renderGraph(el, data) {
  if (!el) return;
  const nodes = Array.isArray(data?.nodes) ? data.nodes : [];
  const edges = Array.isArray(data?.edges) ? data.edges : [];
  const layout = data?.layout || el.dataset.layout || 'dag';
  const label = el.dataset.label || data?.label || 'Dependency graph';
  const markerId = `${ensureId(el, 'fd-graph')}-arrow`;
  const activeMarkerId = `${markerId}-active`;

  const hasCompare = nodes.some((n) => n.set === 'a' || n.set === 'b' || n.set === 'both');
  const countA = nodes.filter((n) => n.set === 'a').length;
  const countBoth = nodes.filter((n) => n.set === 'both').length;
  const countB = nodes.filter((n) => n.set === 'b').length;

  const summaryHtml = hasCompare
    ? `<div class="fd-graph-summary" role="status">
         <span class="fd-graph-bucket" data-set="a">Only A <strong>${countA}</strong></span>
         <span class="fd-graph-bucket" data-set="both">Shared overlap <strong>${countBoth}</strong></span>
         <span class="fd-graph-bucket" data-set="b">Only B <strong>${countB}</strong></span>
       </div>`
    : '';

  const bannerHtml = data?.capped
    ? `<div class="fd-graph-banner" role="status">${icon('triangle-alert')}<span class="fd-graph-banner-text">${esc(data.capped)}</span></div>`
    : '';

  if (el.dataset.state === 'loading') {
    el.innerHTML = `${summaryHtml}<div class="fd-graph-stage"><div class="fd-graph-empty"><div class="fd-stack" data-gap="3" data-align="center"><span class="fd-spinner" aria-hidden="true"></span><span class="fd-caption fd-muted">Building dependency graph…</span></div></div></div>`;
    return;
  }

  if (!nodes.length || el.dataset.state === 'empty') {
    el.innerHTML = `${summaryHtml}<div class="fd-graph-stage"><div class="fd-graph-empty"><div class="fd-empty"><span class="fd-empty-icon">${icon('network')}</span><h3 class="fd-empty-title">No nodes to display</h3><p class="fd-empty-text">Pick a symbol or relax the hop and confidence filters to draw the graph.</p></div></div></div>`;
    return;
  }

  const { pos, width, height } = computeLayout(nodes, edges, layout);

  const edgeSvg = edges.map((e, idx) => {
    const a = pos.get(e.from);
    const b = pos.get(e.to);
    if (!a || !b) return '';
    const forward = b.x >= a.x;
    const x1 = forward ? a.x + NODE_W : a.x;
    const y1 = a.y + NODE_H / 2;
    const x2 = forward ? b.x - 4 : b.x + NODE_W + 4;
    const y2 = b.y + NODE_H / 2;
    const dx = Math.max(44, Math.abs(x2 - x1) * 0.45);
    const c1x = forward ? x1 + dx : x1 - dx;
    const c2x = forward ? x2 - dx : x2 + dx;
    const d = `M ${x1} ${y1} C ${c1x} ${y1}, ${c2x} ${y2}, ${x2} ${y2}`;
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2 - 7;
    const weightTxt = e.weight == null || e.weight === ''
      ? ''
      : (typeof e.weight === 'number' && Number.isFinite(e.weight) ? String(Number(e.weight.toFixed(2))) : String(e.weight));
    const txt = [e.label, weightTxt].filter(Boolean).join(' · ');
    const setAttr = e.set ? ` data-set="${esc(e.set)}"` : '';
    const dashAttr = e.dashed ? ' data-dashed="true"' : '';
    return `<path class="fd-graph-edge" data-edge="${idx}" d="${d}"${setAttr}${dashAttr} marker-end="url(#${markerId})" />`
      + (txt ? `<text class="fd-graph-edge-label" data-edge-label="${idx}" x="${mx}" y="${my}" text-anchor="middle">${esc(txt)}</text>` : '');
  }).join('');

  const nodesHtml = nodes.map((n) => {
    const p = pos.get(n.id);
    const stateAttr = n.state ? ` data-state="${esc(n.state)}"` : '';
    const setAttr = n.set ? ` data-set="${esc(n.set)}"` : '';
    const tag = n.tag || (n.set === 'both' ? 'BOTH' : n.set === 'a' ? 'A' : n.set === 'b' ? 'B' : n.state === 'changed' ? 'CHANGED' : '');
    const selected = data?.selected ? n.id === data.selected : n.state === 'focus';
    return `<button class="fd-graph-node" type="button" data-node="${esc(n.id)}"${stateAttr}${setAttr} aria-selected="${selected ? 'true' : 'false'}">`
      + `<span class="fd-graph-node-head"><span class="fd-graph-node-kind">${esc(n.kind || 'node')}</span>${tag ? `<span class="fd-graph-node-tag">${esc(tag)}</span>` : ''}</span>`
      + `<span class="fd-graph-node-title">${esc(n.label)}</span>`
      + (n.meta ? `<span class="fd-graph-node-meta">${esc(n.meta)}</span>` : '')
      + `</button>`;
  }).join('');

  const legendHtml = buildLegend(nodes).map(([tone, text]) => `<span class="fd-graph-legend-item"><span class="fd-graph-legend-swatch" data-tone="${tone}" aria-hidden="true"></span><span>${esc(text)}</span></span>`).join('');

  el.innerHTML = `${summaryHtml}${bannerHtml}
    <div class="fd-graph-stage" role="region" aria-label="${esc(label)}" tabindex="0">
      <div class="fd-graph-controls" role="toolbar" aria-label="Graph zoom controls">
        <button class="fd-graph-ctrl" type="button" data-graph-action="zoom-in" aria-label="Zoom in">${icon('plus')}</button>
        <button class="fd-graph-ctrl" type="button" data-graph-action="zoom-out" aria-label="Zoom out">${icon('minus')}</button>
        <button class="fd-graph-ctrl" type="button" data-graph-action="fit">Fit</button>
        <button class="fd-graph-ctrl" type="button" data-graph-action="reset">Reset</button>
      </div>
      <div class="fd-graph-viewport">
        <svg class="fd-graph-edges" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" aria-hidden="true">
          <defs>
            <marker id="${markerId}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="currentColor" /></marker>
            <marker id="${activeMarkerId}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="currentColor" /></marker>
          </defs>
          ${edgeSvg}
        </svg>
        <div class="fd-graph-nodes">${nodesHtml}</div>
      </div>
    </div>
    <div class="fd-graph-foot">
      <div class="fd-graph-legend">${legendHtml}</div>
      <span>Arrows move across edges · + / − zoom · 0 fit</span>
    </div>`;

  const stage = el.querySelector('.fd-graph-stage');
  const viewport = el.querySelector('.fd-graph-viewport');
  const nodeEls = new Map($$('.fd-graph-node', el).map((btn) => [btn.dataset.node, btn]));
  for (const [id, btn] of nodeEls.entries()) {
    const p = pos.get(id);
    if (p) {
      btn.style.setProperty('--_g-x', `${p.x}px`);
      btn.style.setProperty('--_g-y', `${p.y}px`);
    }
  }
  const edgeEls = $$('.fd-graph-edge', el);
  const labelEls = $$('.fd-graph-edge-label', el);

  const st = { nodes, edges, width, height, stage, viewport, nodeEls, edgeEls, labelEls, tx: 0, ty: 0, scale: 1, selected: data?.selected || null };
  STATE.set(el, st);
  fitGraph(el);
  if (st.selected) updateHighlight(st, st.selected);

  // Controls
  el.querySelector('.fd-graph-controls')?.addEventListener('click', (event) => {
    const btn = event.target instanceof Element ? event.target.closest('[data-graph-action]') : null;
    if (!btn) return;
    const act = btn.dataset.graphAction;
    if (act === 'zoom-in') zoomGraph(el, 1.2);
    else if (act === 'zoom-out') zoomGraph(el, 1 / 1.2);
    else if (act === 'fit' || act === 'reset') fitGraph(el);
  });

  // Node hover & click & arrow traversal
  const nodesWrap = el.querySelector('.fd-graph-nodes');
  nodesWrap?.addEventListener('click', (event) => {
    const btn = event.target instanceof Element ? event.target.closest('.fd-graph-node') : null;
    if (!btn) return;
    selectNode(el, btn.dataset.node);
  });
  nodesWrap?.addEventListener('pointerover', (event) => {
    const btn = event.target instanceof Element ? event.target.closest('.fd-graph-node') : null;
    if (btn && !st.selected) updateHighlight(st, btn.dataset.node);
  });
  nodesWrap?.addEventListener('pointerout', (event) => {
    const btn = event.target instanceof Element ? event.target.closest('.fd-graph-node') : null;
    if (btn && !st.selected) updateHighlight(st, null);
  });
  nodesWrap?.addEventListener('keydown', (event) => {
    const btn = event.target instanceof Element ? event.target.closest('.fd-graph-node') : null;
    if (!btn) return;
    const id = btn.dataset.node;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      const next = edges.find((e) => e.from === id)?.to;
      if (next && nodeEls.has(next)) { event.preventDefault(); nodeEls.get(next).focus(); }
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      const prev = edges.find((e) => e.to === id)?.from;
      if (prev && nodeEls.has(prev)) { event.preventDefault(); nodeEls.get(prev).focus(); }
    } else if (event.key === 'Escape') {
      event.preventDefault();
      selectNode(el, null);
    }
  });

  // Pan & keyboard zoom on stage
  let drag = null;
  stage.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || (event.target instanceof Element && event.target.closest('.fd-graph-node, .fd-graph-controls'))) return;
    drag = { x: event.clientX, y: event.clientY, tx: st.tx, ty: st.ty, id: event.pointerId };
    stage.dataset.panning = '';
    stage.setPointerCapture?.(event.pointerId);
  });
  stage.addEventListener('pointermove', (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    st.tx = drag.tx + (event.clientX - drag.x);
    st.ty = drag.ty + (event.clientY - drag.y);
    applyTransform(st);
  });
  const endPan = (event) => {
    if (!drag || (event && event.pointerId !== drag.id)) return;
    drag = null;
    delete stage.dataset.panning;
  };
  stage.addEventListener('pointerup', endPan);
  stage.addEventListener('pointercancel', endPan);
  stage.addEventListener('wheel', (event) => {
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    zoomGraph(el, event.deltaY < 0 ? 1.12 : 1 / 1.12);
  }, { passive: false });
  stage.addEventListener('keydown', (event) => {
    if (event.key === '+' || event.key === '=') { event.preventDefault(); zoomGraph(el, 1.2); }
    else if (event.key === '-' || event.key === '_') { event.preventDefault(); zoomGraph(el, 1 / 1.2); }
    else if (event.key === '0') { event.preventDefault(); fitGraph(el); }
    else if (event.key === 'Escape') { selectNode(el, null); }
  });
}

function setupGraph(el) {
  if (!once(el, 'graph')) return;
  const data = readConfig(el);
  if (data) renderGraph(el, data);
}

export function init(root = document) {
  $$('.fd-graph', root).forEach(setupGraph);
  if (root instanceof Element && root.matches('.fd-graph')) setupGraph(root);
}
