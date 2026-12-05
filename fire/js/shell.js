/* Fire shell — sidebar, rail tooltips, nav groups, mobile nav, theme toggle.
 *
 * Markup contract
 *  .fd-app[data-sidebar="expanded|collapsed"]      root; non-contained apps remember the state
 *                                                  in localStorage ("fd-sidebar"). Opt out with
 *                                                  data-persist="false"; contained apps opt in with data-persist.
 *  [data-fd-sidebar-toggle]                        toggles the closest .fd-app (or the one its value selects).
 *  .fd-nav-group > .fd-nav-item[aria-expanded][aria-controls] + .fd-nav-sub
 *                                                  expandable group; opens itself when a child is current.
 *  [data-fd-mobile-nav][aria-controls]             opens / closes a .fd-mobile-nav (defaults to the one in the
 *                                                  same .fd-app). Scrim, focus trap, Escape, scroll lock included.
 *  .fd-tabbar-item[data-fd-mobile-nav][aria-controls]  the phone tab bar's "More" item (0.8): opens the same sheet, with the tab bar
 *                                                  left in view under it. It keeps its own label and icon and carries aria-expanded
 *                                                  while the sheet is open; the sheet closes if the shell grows to 640px.
 *  [data-fd-theme-toggle]                          cycles light → dark → system; icon and aria-label follow.
 *  Rail tooltips: in the collapsed sidebar, hovering or focusing an item shows its label (or its
 *  data-fd-tooltip) in a shared .fd-rail-tip, with the item's mono hint.
 *
 *
 * Go-to keys (0.7)
 *  [data-fd-keys="g l"]                            pressing "g" and then "l" activates this control (a link is followed,
 *                                                  a button pressed, a field focused). A single key works too:
 *                                                  data-fd-keys="/" on the search trigger, data-fd-keys="?" on the button
 *                                                  that opens the shortcut sheet. Letters are case-insensitive; the first
 *                                                  key of a sequence can be any key. After the first key the second has
 *                                                  1.6 seconds; Escape or any other key drops it.
 *                                                  Keys are ignored while a field has focus, while a modal is open, and with
 *                                                  Ctrl, Cmd or Alt held. A control that is hidden or disabled is skipped.
 *                                                  A search on the page that carries data-fd-search-hotkey (forms.js) has "/".
 *  data-fd-keys-label="Activity logs"              the name the sheet gives it (default: aria-label, the nav text, its text)
 *  data-fd-keys-group="Go to"                      the sheet's group for it (default: "Go to" for "g x", else "General")
 *  .fd-nav-item[data-fd-keys]                      gets a <kbd class="fd-kbd fd-nav-key"> with its last key, shown while
 *                                                  the first key is waiting (html[data-fd-keys-pending="g"]), and a
 *                                                  .fd-keys-hint status line in the corner says a key is expected.
 *  .fd-dialog[data-fd-shortcuts]                   the shortcut sheet: its [data-fd-shortcuts-list] is filled from the
 *                                                  page's controls each time the dialog opens (groups in .fd-shortcuts).
 *
 * Running now (0.7)
 *  .fd-running[data-fd-running="popover-id"]       the top bar's pill. Its count is the number of .fd-running-item inside
 *                                                  that popover, kept in step as items come and go (a MutationObserver); it
 *                                                  is named "3 running" for assistive technology, and hidden when none are.
 * Service status (0.7)
 *  .fd-service-status[data-status]                 operational | degraded | outage | maintenance. setServiceStatus() changes
 *                                                  it, names it (aria-label, tooltip) and swaps its icon.
 * Initial mark (0.7)
 *  [data-fd-initial="Quarry Labs"]                 on a .fd-tile, .fd-avatar, .fd-account-avatar or .fd-brand-mark: draws
 *                                                  the name's first letter as a dot-matrix mark (fire/js/initial.js), and on
 *                                                  a tile or avatar without data-tone sets the tone the name maps to. The
 *                                                  host is named after the name (role="img") unless it is aria-hidden or a
 *                                                  brand mark. Empty value: the host's own text is the name.
 *
 * Brand (0.8)
 *  <script type="application/json" data-fd-brand>{ "name": "Quarry Labs", "mark": "/brand/mark.svg", "logo": "/brand/logo.svg",
 *    "logoDark": "/brand/logo-dark.svg", "href": "/" }</script>   or   setBrand({ name, mark, logo, logoDark, href })
 *                                                  The same JSON as the attribute of any element, <div data-fd-brand='{…}'>, brands only
 *                                                  the .fd-brand inside it (a docs specimen, a preview of a customer's brand).
 *                                                  Every .fd-brand on the page is filled from it, in the sidebar head, the top
 *                                                  bar, a centred screen and the docs top bar; no inline style anywhere.
 *                                                  name   the wordmark text (.fd-brand-name) and the alt text of a logo
 *                                                  mark   a picture for .fd-brand-mark (an <img>, 24px); without it the mark is
 *                                                         the dot-matrix initial of the name (setInitial)
 *                                                  logo   a wide picture that stands in for the mark and the name (an <img
 *                                                         class="fd-brand-logo"> with width and height attributes). A string, or
 *                                                         { src, width, height }; without a size the attributes are set from
 *                                                         the picture once it has loaded
 *                                                  logoDark  the logo for the dark scheme, swapped when the scheme changes
 *                                                         (fd:theme, the system setting, data-theme on <html>)
 *                                                  href   the link of a .fd-brand that is an <a>
 *                                                  hosts  hosts besides the page's own that may serve a picture (safeImageUrl)
 *                                                  A picture whose address fails safeImageUrl is not used. A .fd-brand with
 *                                                  data-fd-brand-keep is left as written (a wordmark, a partner's mark). Markup
 *                                                  inserted later: call init(root), or setBrand() again.
 *
 * Workspace switcher (#38)
 *  .fd-workspace-switcher > .fd-workspace-trigger[aria-controls="id"] + .fd-popover.fd-workspace-popover#id[popover="auto"]
 *                                                  Sidebar project/workspace switcher with live status dot, mono
 *                                                  metadata, searchable listbox (.fd-workspace-list > .fd-workspace-item
 *                                                  [role="option"][data-value]), and footer add action ([data-workspace-add]).
 *                                                  Events: fd:open / fd:close on the switcher, fd:change { value, item, name, sub, tone }
 *                                                  when a workspace is chosen, fd:select { action: "add", value: "add" } on Add.
 *                                                  API: selectWorkspace(switcher, value, { silent? }).
 *
 * Events (bubbling): fd:change { value: "expanded"|"collapsed" } on .fd-app;
 *  fd:open / fd:close on .fd-nav-group, .fd-mobile-nav and .fd-workspace-switcher;
 *  fd:keys { keys } on a control a key sequence activated; fd:change { value: count } on a .fd-running pill,
 *  fd:change { value: status } on a .fd-service-status and fd:change { value, item, name, sub, tone } on .fd-workspace-switcher;
 *  fd:select { action: "add", value: "add" } on .fd-workspace-switcher.
 * API: init(root), setSidebar(app, state), toggleSidebar(app), setNavGroup(button, open),
 *  openMobileNav(sheet, trigger), closeMobileNav(), cycleTheme(),
 *  syncRunning(root), setServiceStatus(el, status, text?), setInitial(host, name), setBrand(brand, root?),
 *  selectWorkspace(switcher, value, opts?),
 *  initialMark / initialRows / initialTone (from initial.js, which has no DOM and also runs on a server)
 */
import { $$, once, emit, ensureId, focusables, position, autoUpdate, getTheme, setTheme, label } from './core.js';
import { icon, setIcon } from './icons.js';
import { initialMark, initialRows, initialTone } from './initial.js';
import { safeImageUrl } from './content.js';

export { initialMark, initialRows, initialTone };

const STORE_KEY = 'fd-sidebar';
const store = {
  get() { try { return localStorage.getItem(STORE_KEY); } catch { return null; } },
  set(value) { try { localStorage.setItem(STORE_KEY, value); } catch { /* private mode */ } },
};

/* ---------- Helpers ---------- */
function token(el, name, fallback) {
  const value = getComputedStyle(el).getPropertyValue(name).trim();
  return value || fallback;
}
function duration(el, name = '--fd-dur-3') {
  const value = token(el, name, '0ms');
  const n = parseFloat(value);
  if (Number.isNaN(n)) return 0;
  return value.endsWith('ms') ? n : n * 1000;
}
function swapIcon(host, name) {
  const current = host.querySelector(':scope > .fd-icon, :scope > i[data-icon]');
  if (current) { setIcon(current, name); return; }
  const t = document.createElement('template');
  t.innerHTML = icon(name);
  host.prepend(t.content.firstElementChild);
}
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/* ---------- Sidebar ---------- */
const persists = (app) => (app.hasAttribute('data-contained') ? app.hasAttribute('data-persist') && app.dataset.persist !== 'false' : app.dataset.persist !== 'false');

function syncToggles(app) {
  const collapsed = app.dataset.sidebar === 'collapsed';
  const sidebar = app.querySelector(':scope > .fd-sidebar');
  if (sidebar) ensureId(sidebar, 'fd-sidebar');
  $$('[data-fd-sidebar-toggle]', app).forEach((btn) => {
    if (btn.closest('.fd-app') !== app) return;
    btn.setAttribute('aria-label', collapsed ? label(btn, 'nav.expand', 'Expand sidebar') : label(btn, 'nav.collapse', 'Collapse sidebar'));
    if (sidebar) btn.setAttribute('aria-controls', sidebar.id);
  });
}

/** Set the sidebar to "expanded" or "collapsed". */
export function setSidebar(app, state, { persist = true, silent = false } = {}) {
  if (!app) return;
  const next = state === 'collapsed' ? 'collapsed' : 'expanded';
  const changed = (app.dataset.sidebar || 'expanded') !== next;
  app.dataset.sidebar = next;
  syncToggles(app);
  hideTip();
  if (persist && persists(app)) store.set(next);
  if (changed && !silent) emit(app, 'fd:change', { value: next });
}
export function toggleSidebar(app) {
  setSidebar(app, app?.dataset.sidebar === 'collapsed' ? 'expanded' : 'collapsed');
}

function setupApp(app) {
  if (!once(app, 'shell-app')) return;
  app.setAttribute('data-fd-rail-tips', '');
  if (!app.dataset.sidebar) app.dataset.sidebar = 'expanded';
  const saved = persists(app) ? store.get() : null;
  if (saved && saved !== app.dataset.sidebar) {
    app.setAttribute('data-fd-instant', '');
    setSidebar(app, saved, { persist: false, silent: true });
    requestAnimationFrame(() => requestAnimationFrame(() => app.removeAttribute('data-fd-instant')));
  }
  syncToggles(app);
  // Close the phone menu if the shell grows past the breakpoint.
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(() => {
      if (openNav && openNav.app === app && (app.clientWidth >= 900 || (app.clientWidth >= 640 && openNav.trigger?.classList.contains('fd-tabbar-item')))) closeMobileNav({ restoreFocus: false });
    }).observe(app);
  }
}

/* ---------- Nav groups ---------- */
const groupAnimations = new WeakMap();
const subOf = (button) => {
  const id = button.getAttribute('aria-controls');
  return (id && document.getElementById(id)) || button.parentElement?.querySelector(':scope > .fd-nav-sub');
};

/** Open or close a nav group from its trigger button. */
export function setNavGroup(button, open, { animate = true } = {}) {
  const sub = subOf(button);
  if (!sub) return;
  const group = button.closest('.fd-nav-group');
  const isOpen = button.getAttribute('aria-expanded') === 'true' && !sub.hidden;
  button.setAttribute('aria-expanded', String(open));
  group?.setAttribute('data-state', open ? 'open' : 'closed');
  if (isOpen === open) return;
  groupAnimations.get(sub)?.cancel();
  const ms = animate ? duration(sub, '--fd-dur-3') : 0;
  const easing = token(sub, '--fd-ease-out', 'ease-out');
  if (open) {
    sub.hidden = false;
    if (ms && sub.animate) {
      const h = sub.scrollHeight;
      groupAnimations.set(sub, sub.animate([{ height: '0px', opacity: 0 }, { height: `${h}px`, opacity: 1 }], { duration: ms, easing }));
    }
  } else if (ms && sub.animate) {
    const h = sub.offsetHeight;
    const anim = sub.animate([{ height: `${h}px`, opacity: 1 }, { height: '0px', opacity: 0 }], { duration: ms * 0.8, easing });
    groupAnimations.set(sub, anim);
    anim.onfinish = () => { if (button.getAttribute('aria-expanded') === 'false') sub.hidden = true; };
  } else {
    sub.hidden = true;
  }
  emit(group || button, open ? 'fd:open' : 'fd:close');
}

function setupGroup(button) {
  if (!once(button, 'shell-group')) return;
  const sub = subOf(button);
  if (!sub) return;
  ensureId(sub, 'fd-nav-sub');
  button.setAttribute('aria-controls', sub.id);
  if (button.tagName === 'BUTTON' && !button.hasAttribute('type')) button.type = 'button';
  const open = button.getAttribute('aria-expanded') === 'true' || !!sub.querySelector('[aria-current="page"]');
  button.setAttribute('aria-expanded', String(open));
  button.closest('.fd-nav-group')?.setAttribute('data-state', open ? 'open' : 'closed');
  sub.hidden = !open;
}

/* ---------- Rail tooltip ---------- */
let tip = null;
let tipOwner = null;
const supportsPopover = typeof HTMLElement !== 'undefined' && 'showPopover' in HTMLElement.prototype;

function ensureTip() {
  if (tip?.isConnected) return tip;
  tip = document.createElement('div');
  tip.className = 'fd-rail-tip';
  tip.setAttribute('role', 'tooltip');
  ensureId(tip, 'fd-rail-tip');
  if (supportsPopover) tip.setAttribute('popover', 'manual');
  else tip.hidden = true;
  document.body.append(tip);
  return tip;
}
function tipText(item) {
  if (item.dataset.fdTooltip) return [item.dataset.fdTooltip, ''];
  const label = item.querySelector('.fd-nav-text, .fd-account-email, .fd-workspace-name')?.textContent.trim() || item.getAttribute('aria-label') || '';
  const hint = item.querySelector('.fd-nav-hint')?.textContent.trim() || '';
  return [label, hint];
}
function showTip(item) {
  const app = item.closest('.fd-app');
  if (!app || app.dataset.sidebar !== 'collapsed' || !item.closest('.fd-sidebar')) return;
  const [label, hint] = tipText(item);
  if (!label) return;
  const el = ensureTip();
  el.innerHTML = `${esc(label)}${hint ? `<span class="fd-rail-tip-hint">${esc(hint)}</span>` : ''}`;
  if (supportsPopover) { if (!el.matches(':popover-open')) el.showPopover(); }
  else el.hidden = false;
  position(item, el, { placement: 'right', offset: 10 });
  tipOwner = item;
}
function hideTip() {
  if (!tip || !tipOwner) return;
  tipOwner = null;
  if (supportsPopover) { if (tip.matches(':popover-open')) tip.hidePopover(); }
  else tip.hidden = true;
}
const RAIL_ITEMS = '.fd-sidebar .fd-nav-item, .fd-sidebar .fd-account, .fd-sidebar .fd-workspace-trigger, .fd-sidebar [data-fd-sidebar-toggle]';

/* ---------- Mobile nav ---------- */
let openNav = null;

function sheetFor(trigger) {
  const id = trigger.getAttribute('aria-controls');
  return (id && document.getElementById(id)) || trigger.closest('.fd-app')?.querySelector('.fd-mobile-nav') || null;
}
function scrimFor(sheet) {
  const prev = sheet.previousElementSibling;
  if (prev?.classList.contains('fd-mobile-nav-scrim')) return prev;
  const scrim = document.createElement('div');
  scrim.className = 'fd-mobile-nav-scrim';
  scrim.hidden = true;
  scrim.setAttribute('aria-hidden', 'true');
  sheet.before(scrim);
  return scrim;
}
function setTrigger(trigger, open) {
  if (!trigger) return;
  trigger.setAttribute('aria-expanded', String(open));
  if (trigger.classList.contains('fd-tabbar-item')) return; // the tab bar's "More" keeps its own label and icon
  trigger.setAttribute('aria-label', open ? label(trigger, 'menu.close', 'Close menu') : label(trigger, 'menu.open', 'Open menu'));
  swapIcon(trigger, open ? 'x' : 'menu');
}

function trapKeys(event) {
  if (!openNav) return;
  if (event.key === 'Escape') { event.preventDefault(); closeMobileNav(); return; }
  if (event.key !== 'Tab') return;
  const items = [openNav.trigger, ...focusables(openNav.sheet)].filter(Boolean);
  if (!items.length) return;
  const index = items.indexOf(document.activeElement);
  const next = event.shiftKey ? (index <= 0 ? items.length - 1 : index - 1) : (index === -1 || index === items.length - 1 ? 0 : index + 1);
  event.preventDefault();
  items[next].focus();
}

/** Open a .fd-mobile-nav sheet. `trigger` is the menu button that controls it. */
export function openMobileNav(sheet, trigger) {
  if (!sheet) return;
  if (openNav?.sheet === sheet) return;
  if (openNav) closeMobileNav({ restoreFocus: false });
  const app = sheet.closest('.fd-app');
  const scrim = scrimFor(sheet);
  ensureId(sheet, 'fd-mobile-nav');
  if (!sheet.hasAttribute('role')) sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-modal', 'true');
  if (!sheet.hasAttribute('aria-label') && !sheet.hasAttribute('aria-labelledby')) sheet.setAttribute('aria-label', label(sheet, 'menu.title', 'Menu'));
  const triggers = trigger ? [trigger] : $$(`[data-fd-mobile-nav][aria-controls="${sheet.id}"]`);
  trigger = triggers[0] || app?.querySelector('[data-fd-mobile-nav]') || null;
  if (trigger) trigger.setAttribute('aria-controls', sheet.id);

  sheet.hidden = false;
  scrim.hidden = false;
  void sheet.offsetHeight; // commit the closed styles so the transition runs
  sheet.dataset.state = 'open';
  scrim.dataset.state = 'open';
  setTrigger(trigger, true);
  if (app && !app.hasAttribute('data-contained')) document.documentElement.setAttribute('data-fd-scroll-lock', '');
  openNav = { sheet, scrim, trigger, app, returnTo: document.activeElement };
  document.addEventListener('keydown', trapKeys, true);
  const first = focusables(sheet)[0];
  first?.focus({ preventScroll: true });
  emit(sheet, 'fd:open');
}

/** Close the open mobile nav, if any. */
export function closeMobileNav({ restoreFocus = true } = {}) {
  if (!openNav) return;
  const { sheet, scrim, trigger, returnTo } = openNav;
  openNav = null;
  document.removeEventListener('keydown', trapKeys, true);
  sheet.dataset.state = 'closed';
  scrim.dataset.state = 'closed';
  setTrigger(trigger, false);
  document.documentElement.removeAttribute('data-fd-scroll-lock');
  const ms = duration(sheet, '--fd-dur-4');
  const finish = () => {
    if (sheet.dataset.state !== 'closed') return;
    sheet.hidden = true;
    scrim.hidden = true;
  };
  if (ms) setTimeout(finish, ms); else finish();
  if (restoreFocus) (trigger || returnTo)?.focus?.({ preventScroll: true });
  emit(sheet, 'fd:close');
}

function setupMobileNav(sheet) {
  if (!once(sheet, 'shell-mobile')) return;
  if (!sheet.hasAttribute('data-state')) {
    sheet.dataset.state = 'closed';
    sheet.hidden = true;
  }
}

/* ---------- Theme toggle ---------- */
const THEMES = { light: ['sun', 'Light'], dark: ['moon', 'Dark'], system: ['monitor', 'System'] };
const NEXT_THEME = { light: 'dark', dark: 'system', system: 'light' };

function syncThemeToggles(root = document) {
  const theme = THEMES[getTheme()] ? getTheme() : 'system';
  const next = NEXT_THEME[theme];
  $$('[data-fd-theme-toggle]', root).forEach((btn) => {
    swapIcon(btn, THEMES[theme][0]);
    const name = (key) => label(btn, `theme.${key}`, THEMES[key][1]);   // English reads "Switch to dark"; a translation is used as written
    btn.setAttribute('aria-label', label(btn, 'theme.switch', 'Theme: {theme}. Switch to {next}', { theme: name(theme), next: name(next) === THEMES[next][1] ? name(next).toLowerCase() : name(next) }));
    btn.dataset.themeState = theme;
  });
}
/** Move to the next theme: light → dark → system. */
export function cycleTheme() {
  const current = THEMES[getTheme()] ? getTheme() : 'system';
  setTheme(NEXT_THEME[current]);
}

/* ---------- Delegation ---------- */
function onClick(event) {
  const target = event.target instanceof Element ? event.target : null;
  if (!target) return;

  const toggle = target.closest('[data-fd-sidebar-toggle]');
  if (toggle) {
    const sel = toggle.getAttribute('data-fd-sidebar-toggle');
    const app = (sel && document.querySelector(sel)) || toggle.closest('.fd-app');
    if (app) { setupApp(app); toggleSidebar(app); }
    return;
  }

  const groupButton = target.closest('.fd-nav-group > .fd-nav-item[aria-expanded]');
  if (groupButton) {
    event.preventDefault();
    setupGroup(groupButton);
    const app = groupButton.closest('.fd-app');
    if (app?.dataset.sidebar === 'collapsed' && groupButton.closest('.fd-sidebar')) {
      setSidebar(app, 'expanded');
      setNavGroup(groupButton, true, { animate: false });
    } else {
      setNavGroup(groupButton, groupButton.getAttribute('aria-expanded') !== 'true');
    }
    return;
  }

  const menu = target.closest('[data-fd-mobile-nav]');
  if (menu) {
    const sheet = sheetFor(menu);
    if (!sheet) return;
    setupMobileNav(sheet);
    if (sheet.dataset.state === 'open') {
      // Also handles a sheet that was rendered open in markup.
      if (openNav?.sheet !== sheet) openNav = { sheet, scrim: scrimFor(sheet), trigger: menu, app: sheet.closest('.fd-app'), returnTo: null };
      closeMobileNav();
    } else {
      openMobileNav(sheet, menu);
    }
    return;
  }

  if (openNav) {
    if (target === openNav.scrim) { closeMobileNav(); return; }
    if (target.closest('a[href]') && openNav.sheet.contains(target)) { closeMobileNav({ restoreFocus: false }); return; }
  }

  if (target.closest('[data-fd-theme-toggle]')) cycleTheme();
}

function onOver(event) {
  const item = event.target instanceof Element ? event.target.closest(RAIL_ITEMS) : null;
  if (item) { if (item !== tipOwner) showTip(item); }
  else if (tipOwner && !(event.target instanceof Element && event.target.closest('.fd-rail-tip'))) hideTip();
}
function onFocusIn(event) {
  const item = event.target instanceof Element ? event.target.closest(RAIL_ITEMS) : null;
  if (item && item.matches(':focus-visible')) showTip(item);
  else hideTip();
}

/* ---------- Initial mark ---------- */
/** Draw `name`'s mark into a host (a tile, an avatar, a brand mark). */
export function setInitial(host, name) {
  if (!host) return;
  const text = String(name ?? '').trim();
  host.dataset.fdInitial = text;
  host.innerHTML = initialMark(text);
  const decorative = host.getAttribute('aria-hidden') === 'true' || host.matches('.fd-brand-mark');
  if (decorative) {
    host.removeAttribute('role');
  } else {
    host.setAttribute('role', 'img');
    if (!host.hasAttribute('aria-label') || host.dataset.fdInitialLabel === 'auto') { host.setAttribute('aria-label', text); host.dataset.fdInitialLabel = 'auto'; }
  }
  if (host.matches('.fd-tile, .fd-avatar') && (!host.dataset.tone || host.dataset.fdInitialTone === 'auto')) {
    host.dataset.tone = initialTone(text);
    host.dataset.fdInitialTone = 'auto';
  }
}
function setupInitial(host) {
  if (!once(host, 'shell-initial')) return;
  setInitial(host, host.dataset.fdInitial || host.textContent);
}

/* ---------- Brand ---------- */
let brand = null;           // the page's brand, from setBrand() or the data-fd-brand script
const brandKey = (b) => JSON.stringify(b);
const asPicture = (v) => (v && typeof v === 'object' ? { src: v.src, width: v.width, height: v.height } : { src: v });
const darkScheme = () => {   // the same rule the tokens use: data-theme on <html>, else the system setting
  const forced = document.documentElement.getAttribute('data-theme');
  return forced ? forced === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
};
function syncBrandLogos(root = document) {
  const dark = darkScheme();
  $$('img.fd-brand-logo[data-fd-src-dark]', root).forEach((img) => {
    const want = (dark ? img.dataset.fdSrcDark : img.dataset.fdSrcLight) || img.dataset.fdSrcLight;
    if (img.getAttribute('src') !== want) img.setAttribute('src', want);
  });
}
function fillBrand(el, b) {
  if (el.hasAttribute('data-fd-brand-keep') || el.fdBrandKey === brandKey(b)) return;
  el.fdBrandKey = brandKey(b);
  const name = b.name ?? el.querySelector('.fd-brand-name')?.textContent.trim() ?? '';
  const pick = (v) => { const p = asPicture(v); const src = safeImageUrl(p.src, { hosts: b.hosts, data: true }); return src ? { ...p, src } : null; };
  if (b.href && el.matches('a')) el.setAttribute('href', b.href);
  const logo = pick(b.logo);
  if (logo) {
    const dark = pick(b.logoDark);
    const img = document.createElement('img');
    img.className = 'fd-brand-logo';
    img.alt = name;
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';
    img.dataset.fdSrcLight = logo.src;
    if (dark) img.dataset.fdSrcDark = dark.src;
    if (logo.width && logo.height) { img.setAttribute('width', String(logo.width)); img.setAttribute('height', String(logo.height)); }
    else img.addEventListener('load', () => { if (!img.hasAttribute('width') && img.naturalWidth) { img.setAttribute('width', String(img.naturalWidth)); img.setAttribute('height', String(img.naturalHeight)); } }, { once: true });
    img.src = dark && darkScheme() ? dark.src : logo.src;
    el.replaceChildren(img);
    return;
  }
  const mark = document.createElement('span');
  mark.className = 'fd-brand-mark';
  const picture = pick(b.mark);
  if (picture) {
    const img = document.createElement('img');
    img.alt = '';
    img.src = picture.src;
    mark.append(img);
  } else setInitial(mark, name);
  const text = document.createElement('span');
  text.className = 'fd-brand-name';
  text.textContent = name;
  el.replaceChildren(mark, text);
}
/** Set the page's brand and fill every .fd-brand on it. With a `root` element, only the brands inside it are filled and the page's brand is unchanged. */
export function setBrand(next, root = document) {
  const value = next && typeof next === 'object' ? { ...next } : null;
  if (root === document) brand = value;
  if (value) $$('.fd-brand', root).forEach((el) => fillBrand(el, value));
}
const parseBrand = (text) => { try { const v = JSON.parse(text || 'null'); return v && typeof v === 'object' ? v : null; } catch { return null; } };
function initBrand(root) {
  if (!brand) brand = parseBrand(document.querySelector('script[type="application/json"][data-fd-brand]')?.textContent);
  const scoped = (el) => el.closest('[data-fd-brand]:not(script)');
  if (brand) {
    $$('.fd-brand', root).forEach((el) => { if (!scoped(el)) fillBrand(el, brand); });
    if (root instanceof Element && root.matches('.fd-brand') && !scoped(root)) fillBrand(root, brand);
  }
  const hosts = $$('[data-fd-brand]:not(script)', root);
  if (root instanceof Element && root.matches('[data-fd-brand]:not(script)')) hosts.unshift(root);
  hosts.forEach((host) => {
    const own = parseBrand(host.getAttribute('data-fd-brand'));
    if (own) $$('.fd-brand', host).forEach((el) => fillBrand(el, own));
  });
}

/* ---------- Go-to keys ---------- */
const KEY_WAIT = 1600;
let keyWait = null;   // { first, timer } while a first key waits for its second
let keyHint = null;

const typing = (el) => el instanceof Element && !!el.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]');
const modalOpen = () => { try { return !!document.querySelector('dialog:modal'); } catch { return !!document.querySelector('dialog[open]'); } };
// A control inside a closed menu or popover is not drawn, yet its key still works (a menu item is a control too).
const usable = (el) => !el.matches(':disabled, [aria-disabled="true"]') && !el.closest('[hidden], [inert]') && (el.getClientRects().length > 0 || !!el.closest('[popover]'));
const keysOf = (el) => (el.dataset.fdKeys || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
const bindings = (root = document) => $$('[data-fd-keys]', root).map((el) => ({ el, keys: keysOf(el) })).filter((b) => b.keys.length && b.keys.length <= 2 && usable(b.el));

function showKeyHint(first) {
  if (!keyHint?.isConnected) {
    keyHint = document.createElement('div');
    keyHint.className = 'fd-keys-hint';
    keyHint.setAttribute('role', 'status');
    keyHint.hidden = true;
    document.body.append(keyHint);
  }
  keyHint.innerHTML = `<kbd class="fd-kbd">${esc(first.toUpperCase())}</kbd><span>${esc(label(null, 'keys.then', 'then a key'))}</span>`;
  keyHint.hidden = false;
  void keyHint.offsetWidth;
  keyHint.dataset.state = 'open';
}
function clearKeyWait() {
  if (!keyWait) return;
  clearTimeout(keyWait.timer);
  keyWait = null;
  document.documentElement.removeAttribute('data-fd-keys-pending');
  if (keyHint) { keyHint.dataset.state = 'closed'; keyHint.hidden = true; }
}
function activateKeys(el, keys) {
  if (el.matches('input, textarea, select')) { el.focus(); if (el.select) el.select(); } else el.click();
  emit(el, 'fd:keys', { keys: keys.join(' ') });
}
function onKeys(event) {
  if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.key === 'Escape') { clearKeyWait(); return; }
  if (event.key.length !== 1 || typing(event.target) || modalOpen()) return;
  const key = event.key.toLowerCase();
  // A search on the page itself (forms.js, data-fd-search-hotkey) has "/" first: it is what the person is looking at.
  if (key === '/' && !keyWait && $$('[data-fd-search-hotkey]').some((el) => !el.disabled && el.getClientRects().length)) return;
  const list = bindings();
  if (keyWait) {
    const first = keyWait.first;
    clearKeyWait();
    const hit = list.find((b) => b.keys.length === 2 && b.keys[0] === first && b.keys[1] === key);
    if (hit) { event.preventDefault(); activateKeys(hit.el, hit.keys); }
    return;
  }
  const single = list.find((b) => b.keys.length === 1 && b.keys[0] === key);
  if (single) { event.preventDefault(); activateKeys(single.el, single.keys); return; }
  if (list.some((b) => b.keys.length === 2 && b.keys[0] === key)) {
    event.preventDefault();
    keyWait = { first: key, timer: setTimeout(clearKeyWait, KEY_WAIT) };
    document.documentElement.setAttribute('data-fd-keys-pending', key);
    showKeyHint(key);
  }
}
function setupNavKey(item) {
  if (!once(item, 'shell-navkey')) return;
  const keys = keysOf(item);
  if (keys.length !== 2 || item.querySelector(':scope > .fd-nav-key')) return;
  const kbd = document.createElement('kbd');
  kbd.className = 'fd-kbd fd-nav-key';
  kbd.setAttribute('aria-hidden', 'true');
  kbd.textContent = keys[1].toUpperCase();
  (item.querySelector(':scope > .fd-nav-text') || item.lastElementChild)?.after(kbd);
}

/* The shortcut sheet: filled from the page each time it opens, so it never lists a key that does nothing. */
const keyName = (el) => (el.dataset.fdKeysLabel || el.getAttribute('aria-label') || el.querySelector('.fd-nav-text')?.textContent || el.textContent || '').replace(/\s+/g, ' ').trim();
function renderShortcuts(dialog) {
  const host = dialog.querySelector('[data-fd-shortcuts-list]');
  if (!host) return;
  const groups = new Map();
  for (const { el, keys } of bindings()) {
    const group = el.dataset.fdKeysGroup || (keys.length === 2 && keys[0] === 'g' ? label(dialog, 'keys.go', 'Go to') : label(dialog, 'keys.general', 'General'));
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push({ name: keyName(el), keys });
  }
  const general = label(dialog, 'keys.general', 'General');
  const ordered = [...groups].sort(([a], [b]) => (a === general ? -1 : 0) - (b === general ? -1 : 0));
  host.classList.add('fd-shortcuts');
  host.replaceChildren(...ordered.map(([name, rows]) => {
    const group = document.createElement('section');
    group.className = 'fd-shortcuts-group';
    const head = document.createElement('h3');
    head.className = 'fd-shortcuts-label';
    head.textContent = name;
    group.append(head);
    for (const row of rows) {
      const line = document.createElement('div');
      line.className = 'fd-shortcuts-row';
      const text = document.createElement('span');
      text.className = 'fd-shortcuts-name';
      text.textContent = row.name;
      const keys = document.createElement('span');
      keys.className = 'fd-shortcuts-keys';
      row.keys.forEach((k, i) => {
        if (i) { const then = document.createElement('span'); then.textContent = label(dialog, 'keys.then-short', 'then'); keys.append(then); }
        const kbd = document.createElement('kbd');
        kbd.className = 'fd-kbd';
        kbd.textContent = k.length === 1 ? k.toUpperCase() : k;
        keys.append(kbd);
      });
      line.append(text, keys);
      group.append(line);
    }
    return group;
  }));
}

/* ---------- Running now ---------- */
const runningWatch = new WeakMap();
function runningList(pill) {
  const id = pill.getAttribute('data-fd-running') || pill.getAttribute('aria-controls');
  return id ? document.getElementById(id) : null;
}
function updateRunning(pill) {
  const list = runningList(pill);
  const n = list ? $$('.fd-running-item', list).length : Number(pill.dataset.count) || 0;
  const changed = pill.dataset.count !== String(n);
  pill.dataset.count = String(n);
  pill.hidden = n === 0;
  const count = pill.querySelector('.fd-running-count');
  if (count) count.textContent = String(n);
  pill.setAttribute('aria-label', label(pill, 'running.count', '{n} running', { n }));
  if (changed) emit(pill, 'fd:change', { value: n });
}
/** Recount every running pill in `root` (call it after changing the items; a popover's own changes are seen without it). */
export function syncRunning(root = document) {
  const pills = root instanceof Element && root.matches('[data-fd-running]') ? [root] : $$('[data-fd-running]', root);
  for (const pill of pills) {
    updateRunning(pill);
    const list = runningList(pill);
    if (list && typeof MutationObserver !== 'undefined' && !runningWatch.has(pill)) {
      const watcher = new MutationObserver(() => updateRunning(pill));
      watcher.observe(list, { childList: true, subtree: true });
      runningWatch.set(pill, watcher);
    }
  }
}

/* ---------- Service status ---------- */
const SERVICE = {
  operational: ['activity', 'All systems operational'],
  degraded: ['triangle-alert', 'Degraded performance'],
  outage: ['circle-alert', 'Service outage'],
  maintenance: ['clock', 'Scheduled maintenance'],
};
/** Set a .fd-service-status to operational, degraded, outage or maintenance, with an optional text of its own. */
export function setServiceStatus(el, status, text) {
  if (!el || !SERVICE[status]) return;
  const [iconName, fallback] = SERVICE[status];
  const name = text || label(el, `status.${status}`, fallback);
  const changed = el.dataset.status !== status;
  el.dataset.status = status;
  let span = el.querySelector('.fd-service-status-label');
  if (!span) { span = document.createElement('span'); span.className = 'fd-service-status-label'; el.append(span); }
  span.textContent = name;
  el.setAttribute('aria-label', name);
  el.dataset.fdTooltip = name;
  swapIcon(el, iconName);
  if (changed) emit(el, 'fd:change', { value: status });
}

/* ---------- Workspace switcher (#38) ---------- */
const wsCleanup = new WeakMap();

function wsPopover(switcher) {
  const trigger = switcher?.querySelector('.fd-workspace-trigger');
  const id = trigger?.getAttribute('aria-controls');
  return (id && document.getElementById(id)) || switcher?.querySelector('.fd-workspace-popover') || null;
}
function wsIsOpen(pop) {
  if (!pop) return false;
  return supportsPopover && pop.hasAttribute('popover') ? pop.matches(':popover-open') : !pop.hidden;
}
function wsFilter(switcher, query) {
  const pop = wsPopover(switcher);
  if (!pop) return;
  const q = String(query || '').trim().toLowerCase();
  const items = $$('.fd-workspace-item', pop);
  let shown = 0;
  for (const item of items) {
    const hay = `${item.dataset.value || ''} ${item.textContent || ''}`.toLowerCase();
    const match = !q || hay.includes(q);
    item.hidden = !match;
    if (match) shown += 1;
  }
  const empty = pop.querySelector('.fd-workspace-empty');
  if (empty) empty.hidden = shown > 0;
}
function wsClose(switcher, { restoreFocus = false } = {}) {
  const pop = wsPopover(switcher);
  const trigger = switcher?.querySelector('.fd-workspace-trigger');
  if (!pop || !wsIsOpen(pop)) return;
  if (supportsPopover && pop.hasAttribute('popover')) pop.hidePopover();
  else {
    pop.hidden = true;
    wsOnClosed(switcher, trigger, pop);
  }
  if (restoreFocus && trigger) trigger.focus();
}
function wsOnClosed(switcher, trigger, pop) {
  wsCleanup.get(pop)?.();
  wsCleanup.delete(pop);
  if (trigger) trigger.setAttribute('aria-expanded', 'false');
  emit(switcher, 'fd:close', {});
}
function wsOpen(switcher) {
  const pop = wsPopover(switcher);
  const trigger = switcher?.querySelector('.fd-workspace-trigger');
  if (!pop || !trigger || wsIsOpen(pop)) return;
  hideTip();
  if (supportsPopover && pop.hasAttribute('popover')) pop.showPopover();
  else pop.hidden = false;
  trigger.setAttribute('aria-expanded', 'true');
  const place = () => {
    const collapsed = switcher.closest('.fd-app')?.dataset.sidebar === 'collapsed' && Boolean(switcher.closest('.fd-sidebar'));
    position(trigger, pop, { placement: collapsed ? 'right-start' : 'bottom-start', offset: 6 });
  };
  place();
  wsCleanup.get(pop)?.();
  wsCleanup.set(pop, autoUpdate(place));
  const input = pop.querySelector('.fd-workspace-search input');
  if (input) {
    input.value = '';
    wsFilter(switcher, '');
    requestAnimationFrame(() => input.focus());
  } else {
    const selected = pop.querySelector('.fd-workspace-item[aria-selected="true"]:not([hidden])') || pop.querySelector('.fd-workspace-item:not([hidden])');
    if (selected) requestAnimationFrame(() => selected.focus());
  }
  emit(switcher, 'fd:open', {});
}

/** Select a workspace option inside `.fd-workspace-switcher` by `data-value`. */
export function selectWorkspace(switcher, value, { silent = false } = {}) {
  if (!switcher) return false;
  const pop = wsPopover(switcher);
  const trigger = switcher.querySelector('.fd-workspace-trigger');
  const items = pop ? $$('.fd-workspace-item', pop) : [];
  const item = items.find((el) => (el.dataset.value ?? el.querySelector('.fd-workspace-item-name')?.textContent.trim()) === value);
  if (!item) return false;
  for (const el of items) el.setAttribute('aria-selected', String(el === item));
  const name = item.querySelector('.fd-workspace-item-name')?.textContent.trim() || value;
  const sub = item.dataset.sub ?? item.querySelector('.fd-workspace-item-sub')?.textContent.trim() ?? '';
  const tone = item.dataset.tone || item.querySelector('.fd-workspace-dot')?.dataset.tone || '';
  if (trigger) {
    const nameEl = trigger.querySelector('.fd-workspace-name');
    if (nameEl) nameEl.textContent = name;
    const subWrap = trigger.querySelector('.fd-workspace-sub');
    if (subWrap && sub) {
      const textSpan = subWrap.querySelector('span:last-child');
      if (textSpan && !textSpan.classList.contains('fd-workspace-dot')) textSpan.textContent = sub;
    }
    const dot = trigger.querySelector('.fd-workspace-dot');
    if (dot) {
      if (tone) dot.dataset.tone = tone;
      else delete dot.dataset.tone;
    }
    const trigTile = trigger.querySelector('.fd-tile');
    const itemTile = item.querySelector('.fd-tile');
    if (trigTile && itemTile) {
      if (itemTile.hasAttribute('data-fd-initial')) {
        if (itemTile.dataset.tone) trigTile.dataset.tone = itemTile.dataset.tone;
        else delete trigTile.dataset.tone;
        setInitial(trigTile, itemTile.dataset.fdInitial || name);
      } else {
        trigTile.textContent = itemTile.textContent;
      }
    }
  }
  if (!silent) emit(switcher, 'fd:change', { value, item, name, sub, tone });
  return true;
}

function setupWorkspace(switcher) {
  if (!once(switcher, 'fd-workspace')) return;
  const trigger = switcher.querySelector('.fd-workspace-trigger');
  const pop = wsPopover(switcher);
  if (!trigger || !pop) return;
  const id = ensureId(pop, 'fd-ws');
  trigger.setAttribute('aria-controls', id);
  if (!trigger.hasAttribute('aria-expanded')) trigger.setAttribute('aria-expanded', 'false');
  if (supportsPopover && pop.hasAttribute('popover')) {
    pop.addEventListener('toggle', (event) => {
      if (event.newState === 'closed') wsOnClosed(switcher, trigger, pop);
    });
  }
  trigger.addEventListener('click', (event) => {
    event.preventDefault();
    if (wsIsOpen(pop)) wsClose(switcher, { restoreFocus: true });
    else wsOpen(switcher);
  });
  trigger.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      wsOpen(switcher);
    }
  });
  const input = pop.querySelector('.fd-workspace-search input');
  if (input) {
    pop.querySelector('.fd-workspace-search')?.addEventListener('fd:change', (event) => event.stopPropagation());
    input.addEventListener('input', () => wsFilter(switcher, input.value));
    input.addEventListener('keydown', (event) => {
      const visible = $$('.fd-workspace-item:not([hidden])', pop);
      if (event.key === 'ArrowDown' && visible.length) {
        event.preventDefault();
        visible[0].focus();
      } else if (event.key === 'ArrowUp' && visible.length) {
        event.preventDefault();
        visible[visible.length - 1].focus();
      } else if (event.key === 'Enter' && visible.length) {
        event.preventDefault();
        const first = visible[0];
        const val = first.dataset.value ?? first.querySelector('.fd-workspace-item-name')?.textContent.trim() ?? '';
        selectWorkspace(switcher, val);
        wsClose(switcher, { restoreFocus: true });
      } else if (event.key === 'Escape') {
        event.preventDefault();
        wsClose(switcher, { restoreFocus: true });
      }
    });
  }
  pop.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    const item = target.closest('.fd-workspace-item');
    if (item) {
      const val = item.dataset.value ?? item.querySelector('.fd-workspace-item-name')?.textContent.trim() ?? '';
      selectWorkspace(switcher, val);
      wsClose(switcher, { restoreFocus: true });
      return;
    }
    if (target.closest('[data-workspace-add]')) {
      wsClose(switcher, { restoreFocus: true });
      emit(switcher, 'fd:select', { action: 'add', value: 'add' });
    }
  });
  pop.addEventListener('keydown', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (event.key === 'Escape') {
      event.preventDefault();
      wsClose(switcher, { restoreFocus: true });
      return;
    }
    const item = target?.closest('.fd-workspace-item');
    if (!item) return;
    const visible = $$('.fd-workspace-item:not([hidden])', pop);
    const i = visible.indexOf(item);
    if (i < 0) return;
    if (event.key === 'ArrowDown') { event.preventDefault(); (visible[i + 1] || visible[0]).focus(); }
    else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (i === 0 && input) input.focus();
      else (visible[i - 1] || visible[visible.length - 1]).focus();
    } else if (event.key === 'Home') { event.preventDefault(); visible[0]?.focus(); }
    else if (event.key === 'End') { event.preventDefault(); visible[visible.length - 1]?.focus(); }
    else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      const val = item.dataset.value ?? item.querySelector('.fd-workspace-item-name')?.textContent.trim() ?? '';
      selectWorkspace(switcher, val);
      wsClose(switcher, { restoreFocus: true });
    }
  });
}

/* ---------- Init ---------- */
export function init(root = document) {
  if (once(document, 'fd-shell')) {
    document.addEventListener('click', onClick);
    document.addEventListener('pointerover', onOver, { passive: true });
    document.documentElement.addEventListener('pointerleave', hideTip);
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', (event) => { if (event.target === tipOwner) hideTip(); });
    addEventListener('scroll', hideTip, { capture: true, passive: true });
    addEventListener('blur', hideTip);
    document.documentElement.addEventListener('fd:theme', () => { syncThemeToggles(); syncBrandLogos(); });
    matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => syncBrandLogos());
    new MutationObserver(() => syncBrandLogos()).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    document.addEventListener('keydown', onKeys);
    document.addEventListener('fd:open', (event) => { if (event.target instanceof Element && event.target.matches('[data-fd-shortcuts]')) renderShortcuts(event.target); });
  }
  $$('.fd-app', root).forEach(setupApp);
  if (root instanceof Element && root.matches('.fd-app')) setupApp(root);
  $$('.fd-nav-group > .fd-nav-item[aria-expanded], .fd-nav-group > .fd-nav-item[aria-controls]', root).forEach(setupGroup);
  $$('.fd-mobile-nav', root).forEach(setupMobileNav);
  initBrand(root);
  $$('[data-fd-initial]', root).forEach(setupInitial);
  if (root instanceof Element && root.matches('[data-fd-initial]')) setupInitial(root);
  $$('.fd-nav-item[data-fd-keys]', root).forEach(setupNavKey);
  $$('.fd-workspace-switcher', root).forEach(setupWorkspace);
  if (root instanceof Element && root.matches('.fd-workspace-switcher')) setupWorkspace(root);
  syncRunning(root);
  syncThemeToggles(root);
}
