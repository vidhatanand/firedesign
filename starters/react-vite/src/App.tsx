import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react';
import { focusQuiet, overlays, transition, type IconName } from 'fire-design';
import { FireIcon, useFire, useFireEvent } from 'fire-design/react';
import { OverviewScreen } from './screens/OverviewScreen';
import { AgentScreen } from './screens/AgentScreen';
import { SettingsScreen } from './screens/SettingsScreen';

export type RoutePath = '/overview' | '/agent' | '/settings';

interface RouteDef {
  path: RoutePath;
  label: string;
  shortLabel: string;
  icon: IconName;
  keys: string;
  keywords: string;
  group?: string;
}

const ROUTES: RouteDef[] = [
  { path: '/overview', label: 'Overview', shortLabel: 'Overview', icon: 'home', keys: 'g o', keywords: 'dashboard home credits activity' },
  { path: '/agent', label: 'Agent', shortLabel: 'Agent', icon: 'wand-sparkles', keys: 'g a', keywords: 'chat research prompt thread', group: 'Workspace' },
  { path: '/settings', label: 'Settings', shortLabel: 'Settings', icon: 'settings', keys: 'g s', keywords: 'account theme density preferences', group: 'Account' },
];

const ACCOUNT = { email: 'maya@quarry.dev', initials: 'MR' };

function normalizePath(pathname: string): RoutePath {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/agent') return '/agent';
  if (clean === '/settings') return '/settings';
  return '/overview';
}

function readLocation(): { path: RoutePath; search: string } {
  if (typeof window === 'undefined') return { path: '/overview', search: '' };
  return { path: normalizePath(window.location.pathname), search: window.location.search };
}

function BrandMark() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <rect x="4.5" y="7.5" width="12" height="12" rx="3.25" transform="rotate(45 10.5 13.5)" />
      <circle cx="19" cy="5" r="2.5" />
      <circle cx="14.25" cy="2.25" r="1.25" opacity=".55" />
    </svg>
  );
}

export function App() {
  const [loc, setLoc] = useState(readLocation);
  const [announcement, setAnnouncement] = useState('');
  const shellRef = useRef<HTMLDivElement>(null);
  const firstRender = useRef(true);

  useFire(shellRef);

  useFireEvent(shellRef, 'fd:select', (event) => {
    const detail = event.detail as { value?: string; action?: string } | undefined;
    if (detail?.value === 'clear-cache') {
      overlays.toast({ title: 'Cache cleared', tone: 'success' });
    }
  });

  const navigate = useCallback((to: string, replace = false) => {
    const url = new URL(to, window.location.origin);
    const next = { path: normalizePath(url.pathname), search: url.search };
    const method = replace ? 'replaceState' : 'pushState';
    window.history[method](null, '', `${next.path}${next.search}${url.hash}`);

    // Clear the first-load skeleton delay override once the user navigates to a new screen.
    document.getElementById('root')?.style.removeProperty('--fd-skeleton-delay');

    const apply = () => {
      setLoc(next);
    };

    if (next.path === loc.path) {
      apply();
      return;
    }

    void transition(apply);
  }, [loc.path]);

  useEffect(() => {
    if (window.location.pathname === '/' || window.location.pathname === '') {
      window.history.replaceState(null, '', `/overview${window.location.search}`);
    }
    const onPop = () => setLoc(readLocation());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    const active = ROUTES.find((r) => r.path === loc.path) ?? ROUTES[0];
    document.title = `${active.label} · Ember`;
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    setAnnouncement(active.label);
    const target = document.querySelector<HTMLElement>('#main h1, #main');
    if (target) focusQuiet(target);
    window.scrollTo({ top: 0 });
  }, [loc.path]);

  const onLink = useCallback((to: string) => (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    navigate(to);
  }, [navigate]);

  const query = new URLSearchParams(loc.search);

  let lastGroup: string | undefined;
  const sidebarNav = ROUTES.map((route) => {
    const showGroup = route.group && route.group !== lastGroup;
    lastGroup = route.group;
    return (
      <div key={route.path}>
        {showGroup ? <p className="fd-nav-label">{route.group}</p> : null}
        <a
          className="fd-nav-item"
          data-fd-keys={route.keys}
          href={route.path}
          aria-current={loc.path === route.path ? 'page' : undefined}
          onClick={onLink(route.path)}
        >
          <FireIcon icon={route.icon} />
          <span className="fd-nav-text">{route.label}</span>
        </a>
      </div>
    );
  });

  let mobileGroup: string | undefined;
  const mobileNav = ROUTES.map((route) => {
    const showGroup = route.group && route.group !== mobileGroup;
    mobileGroup = route.group;
    return (
      <div key={route.path}>
        {showGroup ? <p className="fd-mobile-nav-label">{route.group}</p> : null}
        <a
          className="fd-mobile-nav-item"
          href={route.path}
          aria-current={loc.path === route.path ? 'page' : undefined}
          onClick={onLink(route.path)}
        >
          <span>{route.label}</span>
          <FireIcon icon={route.icon} />
        </a>
      </div>
    );
  });

  return (
    <div className="fd-app" data-sidebar="expanded" ref={shellRef}>
      <aside className="fd-sidebar" aria-label="Ember">
        <div className="fd-sidebar-head">
          <a className="fd-brand" href="/overview" onClick={onLink('/overview')}>
            <span className="fd-brand-mark"><BrandMark /></span>
            <span className="fd-brand-name">Ember</span>
          </a>
          <button
            className="fd-btn fd-sidebar-toggle"
            type="button"
            data-variant="ghost"
            data-size="lg"
            data-icon-only=""
            data-fd-sidebar-toggle=""
            aria-label="Collapse sidebar"
          >
            <FireIcon icon="panel-left" />
          </button>
        </div>
        <div className="fd-sidebar-body">
          <nav className="fd-nav" aria-label="Main">{sidebarNav}</nav>
        </div>
        <div className="fd-sidebar-foot">
          <a
            className="fd-account"
            href="/settings"
            aria-label={`Account, ${ACCOUNT.email}`}
            onClick={onLink('/settings')}
          >
            <span className="fd-account-avatar" aria-hidden="true">{ACCOUNT.initials}</span>
            <span className="fd-account-email">{ACCOUNT.email}</span>
          </a>
        </div>
      </aside>

      <div className="fd-main">
        <header className="fd-topbar">
          <a
            className="fd-topbar-brand"
            data-only="mobile"
            href="/overview"
            aria-label="Ember overview"
            onClick={onLink('/overview')}
          >
            <BrandMark />
          </a>
          <span className="fd-topbar-title">Quarry Labs</span>
          <div className="fd-topbar-actions">
            <button
              className="fd-running"
              type="button"
              data-fd-running="ember-running"
              data-fd-popover="ember-running"
              data-placement="bottom-end"
              aria-label="2 running"
            >
              <span className="fd-running-dot" aria-hidden="true"></span>
              <span className="fd-running-count">2</span>
              <span className="fd-running-label">running</span>
            </button>
            <button
              className="fd-btn"
              type="button"
              data-only="desktop"
              data-fd-command-open="ember-command"
              data-fd-keys="/"
              data-fd-keys-label="Search"
            >
              <FireIcon icon="search" />
              <span className="fd-grow fd-muted">Search…</span>
              <kbd className="fd-kbd">⌘K</kbd>
            </button>
            <button
              className="fd-btn"
              type="button"
              data-icon-only=""
              data-only="desktop"
              data-fd-dialog-open="ember-shortcuts"
              data-fd-keys="?"
              data-fd-keys-label="Keyboard shortcuts"
              data-fd-tooltip="Keyboard shortcuts"
              aria-label="Keyboard shortcuts"
            >
              <FireIcon icon="keyboard" />
            </button>
            <button
              className="fd-btn"
              type="button"
              data-icon-only=""
              data-fd-tweaks-open=""
              data-fd-tooltip="Tweaks"
              aria-label="Tweaks"
              aria-expanded="false"
            >
              <FireIcon icon="sliders-horizontal" />
            </button>
            <a
              className="fd-btn"
              data-only="desktop"
              href="/settings"
              onClick={onLink('/settings')}
            >
              <FireIcon icon="user" />
              <span>Your account</span>
            </a>
            <button
              className="fd-btn"
              type="button"
              data-icon-only=""
              data-only="mobile"
              data-fd-mobile-nav=""
              aria-controls="ember-mobile-nav"
              aria-expanded="false"
              aria-label="Open menu"
            >
              <FireIcon icon="menu" />
            </button>
          </div>
        </header>

        {loc.path === '/overview' ? (
          <OverviewScreen query={query} onNavigate={navigate} />
        ) : loc.path === '/agent' ? (
          <AgentScreen query={query} onNavigate={navigate} />
        ) : (
          <SettingsScreen query={query} onNavigate={navigate} />
        )}

        <p className="fd-sr-only" id="ember-route-status" aria-live="polite">{announcement}</p>
      </div>

      <div className="fd-mobile-nav" id="ember-mobile-nav" role="dialog" aria-modal="true" aria-label="Menu" data-state="closed" hidden>
        <a className="fd-mobile-nav-account" href="/settings" onClick={onLink('/settings')}>
          <span>{ACCOUNT.email}</span>
          <span className="fd-account-avatar" aria-hidden="true">{ACCOUNT.initials}</span>
        </a>
        <div className="fd-mobile-nav-section">{mobileNav}</div>
      </div>

      <nav className="fd-tabbar" aria-label="Primary">
        {ROUTES.map((route) => (
          <a
            key={route.path}
            className="fd-tabbar-item"
            href={route.path}
            aria-current={loc.path === route.path ? 'page' : undefined}
            onClick={onLink(route.path)}
          >
            <FireIcon icon={route.icon} />
            <span className="fd-tabbar-label">{route.shortLabel}</span>
          </a>
        ))}
        <button
          className="fd-tabbar-item"
          type="button"
          data-fd-mobile-nav=""
          aria-controls="ember-mobile-nav"
          aria-expanded="false"
        >
          <FireIcon icon="ellipsis" />
          <span className="fd-tabbar-label">More</span>
        </button>
      </nav>

      <div className="fd-popover" id="ember-running" popover="" data-size="lg" aria-label="Running now">
        <div className="fd-popover-head"><p className="fd-popover-title">Running now</p></div>
        <div className="fd-popover-body">
          <div className="fd-running-list">
            <a className="fd-running-item" href="/agent" data-kind="crawl" onClick={onLink('/agent')}>
              <span className="fd-tile" data-size="28" data-tone="accent"><FireIcon icon="network" /></span>
              <span className="fd-running-title">Crawl docs.quarry.dev</span>
              <span className="fd-running-time">2m 08s</span>
              <span className="fd-running-meta">412 of 1,200 pages</span>
              <span className="fd-running-bar" data-fd-vars="--value: 0.34" aria-hidden="true"></span>
            </a>
            <a className="fd-running-item" href="/agent" data-kind="monitor" onClick={onLink('/agent')}>
              <span className="fd-tile" data-size="28" data-tone="neutral"><FireIcon icon="radar" /></span>
              <span className="fd-running-title">Monitor: northwind.dev/pricing</span>
              <span className="fd-running-time">12s</span>
              <span className="fd-running-meta">Checking now · 6 pages</span>
              <span className="fd-running-bar" data-fd-vars="--value: 0.8" aria-hidden="true"></span>
            </a>
          </div>
        </div>
        <div className="fd-popover-foot" data-align="center">
          <a className="fd-btn-text" href="/agent" onClick={onLink('/agent')}>
            <span>Open Agent</span>
            <FireIcon icon="arrow-right" data-nudge="" />
          </a>
        </div>
      </div>

      <dialog className="fd-dialog" id="ember-shortcuts" data-size="md" data-fd-shortcuts="">
        <div className="fd-dialog-head">
          <h2 className="fd-h3 fd-dialog-title">Keyboard shortcuts</h2>
          <p className="fd-dialog-desc">They work anywhere except in a field.</p>
          <button
            className="fd-btn fd-dialog-close"
            type="button"
            data-variant="ghost"
            data-size="sm"
            data-icon-only=""
            data-fd-dialog-close=""
            aria-label="Close"
          >
            <FireIcon icon="x" />
          </button>
        </div>
        <div className="fd-dialog-body"><div data-fd-shortcuts-list=""></div></div>
      </dialog>

      <dialog className="fd-command" id="ember-command" aria-label="Command palette">
        <div className="fd-command-search">
          <FireIcon icon="search" />
          <input
            className="fd-command-input"
            type="text"
            placeholder="Search pages and runs…"
            aria-label="Search commands"
            autoComplete="off"
            spellCheck={false}
          />
          <kbd className="fd-kbd">esc</kbd>
        </div>
        <div className="fd-command-list">
          <div className="fd-command-group">
            <p className="fd-command-group-label">Navigation</p>
            {ROUTES.map((route) => (
              <a
                key={route.path}
                className="fd-command-item"
                href={route.path}
                data-keywords={route.keywords}
                onClick={onLink(route.path)}
              >
                <FireIcon icon={route.icon} />
                <span className="fd-command-item-label">{route.label}</span>
              </a>
            ))}
          </div>
        </div>
        <div className="fd-command-empty" hidden>
          <FireIcon icon="search" />
          <p className="fd-command-empty-title">No results for “<span data-fd-command-query=""></span>”</p>
          <p className="fd-command-empty-text">Try a screen name like Overview, Agent or Settings.</p>
        </div>
        <div className="fd-command-foot">
          <span><kbd className="fd-kbd">↑</kbd><kbd className="fd-kbd">↓</kbd>navigate</span>
          <span><kbd className="fd-kbd">↵</kbd>select</span>
          <span><kbd className="fd-kbd">esc</kbd>close</span>
        </div>
      </dialog>
    </div>
  );
}
