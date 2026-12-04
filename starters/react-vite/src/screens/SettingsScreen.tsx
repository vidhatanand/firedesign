import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { overlays, setDensity, setTheme } from 'fire-design';
import { FireIcon, useFire, useFireEvent } from 'fire-design/react';

type SettingsTab = 'account' | 'team' | 'features';
type SettingsState = 'ready' | 'loading' | 'error';

function parseTab(raw: string | null): SettingsTab {
  if (raw === 'team' || raw === 'features') return raw;
  return 'account';
}

function parseState(raw: string | null): SettingsState {
  if (raw === 'loading' || raw === 'error') return raw;
  return 'ready';
}

interface SettingsScreenProps {
  query: URLSearchParams;
  onNavigate: (to: string) => void;
}

/** Follows templates/settings.html; supports tabs and ?state=ready|loading|error. */
export function SettingsScreen({ query, onNavigate }: SettingsScreenProps) {
  const askedTab = parseTab(query.get('tab'));
  const askedState = parseState(query.get('state'));
  const [tab, setTab] = useState<SettingsTab>(askedTab);
  const [state, setState] = useState<SettingsState>(askedState);
  const rootRef = useRef<HTMLElement>(null);
  const themeSegRef = useRef<HTMLDivElement>(null);
  const densitySegRef = useRef<HTMLDivElement>(null);

  useFire(rootRef);

  useFireEvent(themeSegRef, 'fd:change', (event) => {
    const value = (event.detail as { value?: string } | undefined)?.value;
    if (value === 'light' || value === 'dark' || value === 'system') {
      setTheme(value);
      overlays.toast({ title: `Theme set to ${value}`, tone: 'success' });
    }
  });

  useFireEvent(densitySegRef, 'fd:change', (event) => {
    const value = (event.detail as { value?: string } | undefined)?.value;
    if (value === 'comfortable' || value === 'compact') {
      setDensity(value);
      overlays.toast({ title: `Density set to ${value}`, tone: 'success' });
    }
  });

  useEffect(() => {
    setTab(askedTab);
    setState(askedState);
  }, [askedTab, askedState]);

  const switchTab = (next: SettingsTab) => (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    setTab(next);
    onNavigate(`/settings?tab=${next}`);
  };

  const retry = () => {
    setState('loading');
    window.setTimeout(() => setState('ready'), 400);
  };

  return (
    <main className="fd-page" id="main" tabIndex={-1} ref={rootRef}>
      <div className="fd-frame">
        <section className="fd-band fd-rise" data-pad="sm" aria-label="Page head">
          <div className="fd-page-head">
            <div className="fd-page-head-text">
              <h1 className="fd-page-head-title">Settings</h1>
              <p className="fd-page-head-desc">Your account, the Quarry Labs team and how it uses Ember.</p>
            </div>
            <div className="fd-page-head-actions">
              <button
                className="fd-btn"
                type="button"
                data-variant="outline"
                onClick={() => overlays.toast({ title: 'Settings exported', tone: 'success' })}
              >
                <FireIcon icon="download" />
                <span>Export config</span>
              </button>
            </div>
          </div>
        </section>

        <section className="fd-band fd-rise" data-fd-vars="--fd-i: 1" data-pad="none" data-grow="" aria-label="Settings">
          <div className="fd-split" data-side="start">
            <aside className="fd-panel" aria-label="Settings sections">
              <nav className="fd-subnav" aria-label="Settings">
                <a className="fd-subnav-item" href="/settings?tab=account" aria-current={tab === 'account' ? 'page' : undefined} onClick={switchTab('account')}>
                  <FireIcon icon="user" />
                  <span>Account</span>
                </a>
                <a className="fd-subnav-item" href="/settings?tab=team" aria-current={tab === 'team' ? 'page' : undefined} onClick={switchTab('team')}>
                  <FireIcon icon="users" />
                  <span>Team</span>
                  <span className="fd-subnav-meta">3</span>
                </a>
                <hr className="fd-subnav-sep" />
                <a className="fd-subnav-item" href="/settings?tab=features" aria-current={tab === 'features' ? 'page' : undefined} onClick={switchTab('features')}>
                  <FireIcon icon="toggle-left" />
                  <span>Features</span>
                  <span className="fd-subnav-meta">2</span>
                </a>
              </nav>
            </aside>

            <div className="fd-split-main">
              {state === 'loading' ? (
                <div className="fd-stack" data-gap="6" aria-busy="true" aria-label="Loading settings">
                  <div className="fd-skeleton-text" data-lines="2"></div>
                  <div className="fd-skeleton-list" data-rows="5"></div>
                </div>
              ) : state === 'error' ? (
                <div className="fd-empty" data-tone="danger" role="alert">
                  <span className="fd-empty-icon"><FireIcon icon="triangle-alert" /></span>
                  <h2 className="fd-empty-title">Couldn’t load settings</h2>
                  <p className="fd-empty-text">The request timed out after 10 seconds. Nothing you saved was lost.</p>
                  <div className="fd-empty-actions">
                    <button className="fd-btn" type="button" onClick={retry}>
                      <FireIcon icon="refresh-cw" />
                      <span>Try again</span>
                    </button>
                  </div>
                </div>
              ) : tab === 'account' ? (
                <section className="fd-stack" data-gap="1" aria-labelledby="h-account">
                  <header className="fd-stack" data-gap="1">
                    <h2 className="fd-h2" id="h-account" tabIndex={-1}>Account</h2>
                    <p className="fd-muted">Sign-in, appearance and privacy for <span className="fd-mono">maya@quarry.dev</span>.</p>
                  </header>
                  <div>
                    <div className="fd-setting">
                      <div className="fd-setting-text">
                        <h3 className="fd-setting-title">Appearance</h3>
                        <p className="fd-setting-desc">Switch between light, dark, or your system preference.</p>
                      </div>
                      <div className="fd-setting-control">
                        <div className="fd-segmented" data-icon-only="" role="radiogroup" aria-label="Appearance" ref={themeSegRef}>
                          <button className="fd-segmented-item" type="button" role="radio" aria-checked="false" aria-label="Light" data-value="light">
                            <FireIcon icon="sun" />
                          </button>
                          <button className="fd-segmented-item" type="button" role="radio" aria-checked="false" aria-label="Dark" data-value="dark">
                            <FireIcon icon="moon" />
                          </button>
                          <button className="fd-segmented-item" type="button" role="radio" aria-checked="true" aria-label="System" data-value="system">
                            <FireIcon icon="monitor" />
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="fd-setting">
                      <div className="fd-setting-text">
                        <h3 className="fd-setting-title">Density</h3>
                        <p className="fd-setting-desc">Compact tightens rows and controls so more fits on screen.</p>
                      </div>
                      <div className="fd-setting-control">
                        <div className="fd-segmented" role="radiogroup" aria-label="Density" ref={densitySegRef}>
                          <button className="fd-segmented-item" type="button" role="radio" aria-checked="true" data-value="comfortable">Comfortable</button>
                          <button className="fd-segmented-item" type="button" role="radio" aria-checked="false" data-value="compact">Compact</button>
                        </div>
                      </div>
                    </div>

                    <div className="fd-setting">
                      <div className="fd-setting-text">
                        <h3 className="fd-setting-title">Two-factor authentication</h3>
                        <p className="fd-setting-desc">Ask for a code from your authenticator app each time you sign in on a new device.</p>
                      </div>
                      <div className="fd-setting-control">
                        <label className="fd-switch">
                          <input type="checkbox" role="switch" defaultChecked aria-label="Two-factor authentication" />
                          <span className="fd-switch-track"></span>
                        </label>
                      </div>
                    </div>

                    <div className="fd-setting" data-tone="danger">
                      <div className="fd-setting-text">
                        <h3 className="fd-setting-title">Reset workspace keys</h3>
                        <p className="fd-setting-desc">Revoke all active API keys for Quarry Labs. Running jobs will fail until updated.</p>
                      </div>
                      <div className="fd-setting-control">
                        <button
                          className="fd-btn"
                          type="button"
                          data-variant="danger"
                          onClick={() => overlays.toast({ title: 'Key rotation queued', description: 'Check your email to confirm.', tone: 'warning' })}
                        >
                          Revoke keys
                        </button>
                      </div>
                    </div>
                  </div>
                </section>
              ) : tab === 'team' ? (
                <section className="fd-stack" data-gap="4" aria-labelledby="h-team">
                  <header className="fd-stack" data-gap="1">
                    <h2 className="fd-h2" id="h-team" tabIndex={-1}>Team</h2>
                    <p className="fd-muted">People who share Quarry Labs credits, keys and agent sessions.</p>
                  </header>
                  <div className="fd-table-wrap">
                    <div className="fd-table-scroll">
                      <table className="fd-table" aria-label="Team members">
                        <thead>
                          <tr><th>Member</th><th>Role</th><th>Status</th></tr>
                        </thead>
                        <tbody>
                          <tr><td data-mono="">maya@quarry.dev</td><td>Owner</td><td><span className="fd-status" data-tone="success">Active</span></td></tr>
                          <tr><td data-mono="">tomas@quarry.dev</td><td>Admin</td><td><span className="fd-status" data-tone="success">Active</span></td></tr>
                          <tr><td data-mono="">ines@quarry.dev</td><td>Member</td><td><span className="fd-status" data-tone="warning">Invited</span></td></tr>
                        </tbody>
                      </table>
                    </div>
                  </div>
                </section>
              ) : (
                <section className="fd-stack" data-gap="1" aria-labelledby="h-features">
                  <header className="fd-stack" data-gap="1">
                    <h2 className="fd-h2" id="h-features" tabIndex={-1}>Features</h2>
                    <p className="fd-muted">Workspace defaults for agent runs and extraction jobs.</p>
                  </header>
                  <div>
                    <div className="fd-setting">
                      <div className="fd-setting-text">
                        <h3 className="fd-setting-title">Zero data retention</h3>
                        <p className="fd-setting-desc">Skip storing scraped page bodies after a response is returned.</p>
                      </div>
                      <div className="fd-setting-control">
                        <label className="fd-switch">
                          <input type="checkbox" role="switch" defaultChecked aria-label="Zero data retention" />
                          <span className="fd-switch-track"></span>
                        </label>
                      </div>
                    </div>
                    <div className="fd-setting">
                      <div className="fd-setting-text">
                        <h3 className="fd-setting-title">Ask before paid catalog calls</h3>
                        <p className="fd-setting-desc">Show an approval step when an agent source charges extra credits.</p>
                      </div>
                      <div className="fd-setting-control">
                        <label className="fd-switch">
                          <input type="checkbox" role="switch" defaultChecked aria-label="Ask before paid catalog calls" />
                          <span className="fd-switch-track"></span>
                        </label>
                      </div>
                    </div>
                  </div>
                </section>
              )}
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
