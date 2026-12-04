import { useEffect, useRef, useState, type MouseEvent } from 'react';
import type { ChartConfig } from 'fire-design';
import { FireChart, FireIcon, useFire } from 'fire-design/react';

type OverviewState = 'ready' | 'loading' | 'empty' | 'error';

const CREDITS_CHART: ChartConfig = {
  labels: ['Nov 08', 'Nov 09', 'Nov 10', 'Nov 11', 'Nov 12', 'Nov 13', 'Nov 14'],
  titles: ['Nov 08, 2026', 'Nov 09, 2026', 'Nov 10, 2026', 'Nov 11, 2026', 'Nov 12, 2026', 'Nov 13, 2026', 'Nov 14, 2026'],
  yFormat: 'number',
  series: [{ name: 'Credits used', values: [118, 164, 142, 201, 187, 66, 108] }],
};

const REQUEST_ROWS = [
  { id: 'req_8f3a21', time: 'Nov 14, 4:29 PM', endpoint: '/scrape', target: 'docs.quarry.dev/changelog', tone: 'success', status: '200 OK', credits: 1 },
  { id: 'req_7c19be', time: 'Nov 14, 4:12 PM', endpoint: '/crawl', target: 'quarry.dev/docs', tone: 'info', status: 'Running', live: true, credits: 48 },
  { id: 'req_5d02e4', time: 'Nov 14, 3:57 PM', endpoint: '/search', target: '“vector database pricing 2026”', tone: 'success', status: '200 OK', credits: 5 },
  { id: 'req_41b9a0', time: 'Nov 14, 3:41 PM', endpoint: '/scrape', target: 'status.quarry.dev', tone: 'warning', status: '429 Rate limited', credits: 0 },
  { id: 'req_3a77f1', time: 'Nov 14, 3:20 PM', endpoint: '/agent', target: 'Compare GPU cloud prices', tone: 'success', status: '200 OK', credits: 38 },
  { id: 'req_2e5c88', time: 'Nov 14, 2:58 PM', endpoint: '/extract', target: 'shop.northwind.dev/p/8812', tone: 'danger', status: '403 Blocked', credits: 0 },
] as const;

function parseState(raw: string | null): OverviewState {
  if (raw === 'loading' || raw === 'empty' || raw === 'error') return raw;
  return 'ready';
}

interface OverviewScreenProps {
  query: URLSearchParams;
  onNavigate: (to: string) => void;
}

/** Follows templates/overview.html; supports ?state=ready|loading|empty|error. */
export function OverviewScreen({ query, onNavigate }: OverviewScreenProps) {
  const asked = parseState(query.get('state'));
  const [state, setState] = useState<OverviewState>(asked);
  const rootRef = useRef<HTMLElement>(null);

  useFire(rootRef);

  useEffect(() => {
    setState(asked);
  }, [asked]);

  const onLink = (to: string) => (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    onNavigate(to);
  };

  const retry = () => {
    setState('loading');
    window.setTimeout(() => setState('ready'), 400);
  };

  const isLoading = state === 'loading';
  const isEmpty = state === 'empty';
  const isError = state === 'error';

  return (
    <main className="fd-page" id="main" tabIndex={-1} ref={rootRef}>
      <div className="fd-frame">
        {/* 1 · Announcement */}
        <section className="fd-band fd-rise" data-pad="sm" aria-label="Announcement" data-fd-vars="--fd-i: 0">
          <h1 className="fd-sr-only">Overview</h1>
          <div className="fd-announce">
            <div className="fd-announce-art" data-side="start">
              <div className="fd-ascii" data-fd-ascii="flame" data-tone="contrast" data-fade="right" data-origin="0.42,1" aria-hidden="true"></div>
            </div>
            <div className="fd-announce-art" data-side="end">
              <div className="fd-ascii" data-fd-ascii="flame" data-tone="contrast" data-fade="left" data-origin="0.58,1" data-seed="ember-east" aria-hidden="true"></div>
            </div>
            <div className="fd-noise" aria-hidden="true"></div>
            <div className="fd-announce-body">
              <span className="fd-announce-tag"><FireIcon icon="radar" />Monitors are live</span>
              <h2 className="fd-h1">Pages change. Your agent should know first.</h2>
              <p className="fd-body-lg">Point a monitor at any URL, decide what counts as a change, and get a webhook with the diff.</p>
              <div className="fd-announce-actions">
                <a className="fd-btn" data-variant="outline" href="/agent" onClick={onLink('/agent')}>
                  <span>Ask the agent</span>
                  <FireIcon icon="arrow-right" data-nudge="" />
                </a>
                <a className="fd-btn" data-variant="ghost" href="/settings" onClick={onLink('/settings')}>
                  <span>Workspace settings</span>
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* 2 · Credits chart + API key and agent setup */}
        <section className="fd-band fd-rise" data-pad="none" aria-label="Credits and setup" data-fd-vars="--fd-i: 1">
          <div className="fd-split" data-fd-vars="--fd-panel-w: var(--fd-size-xl)">
            <div className="fd-split-main">
              {isLoading ? (
                <div className="fd-skeleton-chart" role="status" aria-label="Loading credits chart"></div>
              ) : isEmpty ? (
                <div className="fd-empty" aria-label="Credits used">
                  <span className="fd-empty-icon"><FireIcon icon="chart-column" /></span>
                  <h3 className="fd-empty-title">No credits used yet</h3>
                  <p className="fd-empty-text">Credits used per day appear here after your first request. Start a run in Agent to test your key.</p>
                  <div className="fd-empty-actions">
                    <a className="fd-btn" data-variant="outline" href="/agent" onClick={onLink('/agent')}>
                      <FireIcon icon="wand-sparkles" />
                      <span>Open Agent</span>
                    </a>
                  </div>
                </div>
              ) : (
                <div className="fd-stack" data-gap="4">
                  <div className="fd-row" data-justify="between" data-align="start">
                    <div>
                      <h2 className="fd-title">Credits used · Last 7 days</h2>
                      <p className="fd-small fd-muted">Across every key in Quarry Labs</p>
                    </div>
                    <span className="fd-stat">986</span>
                  </div>
                  <FireChart
                    type="area"
                    height={264}
                    label="Credits used per day, Nov 8 to Nov 14"
                    data={CREDITS_CHART}
                  />
                </div>
              )}
            </div>

            <div className="fd-panel">
              <div className="fd-stack" data-gap="3">
                <div>
                  <h2 className="fd-title">API key</h2>
                  <p className="fd-small fd-muted">Start scraping right away. Keep it out of client-side code.</p>
                </div>
                <div className="fd-secret" data-value="em-227cd9a41c3b8e07f52d6a9144b0f16" data-noun="API key" role="group" aria-label="Default API key">
                  <code className="fd-secret-value" data-tone="accent"></code>
                  <div className="fd-secret-actions">
                    <button type="button" className="fd-btn" data-variant="ghost" data-size="sm" data-icon-only="" data-fd-field-action="reveal" aria-label="Show API key">
                      <FireIcon icon="eye" />
                    </button>
                    <button type="button" className="fd-btn" data-variant="ghost" data-size="sm" data-icon-only="" data-fd-field-action="copy" aria-label="Copy API key">
                      <FireIcon icon="copy" />
                    </button>
                  </div>
                </div>
              </div>
              <hr className="fd-divider" />
              <div className="fd-stack" data-gap="4">
                <div className="fd-row" data-justify="between" data-align="start">
                  <div className="fd-grow">
                    <h2 className="fd-title">Agent integrations</h2>
                    <p className="fd-small fd-muted">Give your AI agents web data.</p>
                  </div>
                  <a className="fd-btn" data-variant="accent-soft" href="/agent" onClick={onLink('/agent')}>
                    <FireIcon icon="bot" />
                    <span>Open agent</span>
                  </a>
                </div>
                <div className="fd-stack" data-gap="1-5">
                  <span className="fd-eyebrow">CLI</span>
                  <div className="fd-snippet">
                    <span className="fd-snippet-prompt" aria-hidden="true">$</span>
                    <code className="fd-snippet-text">npx -y ember-cli@latest init</code>
                    <button className="fd-snippet-copy" type="button" aria-label="Copy command">
                      <FireIcon icon="copy" />
                    </button>
                  </div>
                </div>
                <div className="fd-copy-field" data-value="https://mcp.ember.dev/v2/mcp-oauth" data-noun="MCP URL">
                  <span className="fd-copy-field-label">MCP URL</span>
                  <div className="fd-copy-field-actions">
                    <button type="button" className="fd-btn" data-variant="ghost" data-size="sm" data-icon-only="" data-fd-field-action="copy" aria-label="Copy MCP URL">
                      <FireIcon icon="copy" />
                    </button>
                  </div>
                  <code className="fd-copy-field-value"></code>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3 · Stats strip */}
        <section className="fd-band fd-rise" data-pad="sm" aria-label="Last 24 hours" data-fd-vars="--fd-i: 2">
          {isLoading ? (
            <div className="fd-skeleton-stat" data-count="4" role="status" aria-label="Loading stats"></div>
          ) : isEmpty ? (
            <div className="fd-empty" data-size="sm" aria-label="Last 24 hours">
              <span className="fd-empty-icon"><FireIcon icon="activity" /></span>
              <h3 className="fd-empty-title">Nothing in the last 24 hours</h3>
              <p className="fd-empty-text">Requests, success rate, latency and active monitors show here once Quarry Labs sends traffic.</p>
            </div>
          ) : (
            <div className="fd-stats">
              <div className="fd-stat-tile">
                <span className="fd-stat-label">Requests · 24h</span>
                <div className="fd-stat-row">
                  <span className="fd-stat">4,812</span>
                  <span className="fd-stat-delta" data-tone="success" data-dir="up">12.4%</span>
                </div>
                <span className="fd-stat-sub">vs 4,281 yesterday</span>
                <div className="fd-stat-slot">
                  <FireChart
                    type="sparkline"
                    fluid
                    area
                    height={28}
                    values="212,240,228,264,251,298,284,310,296,342,331,356"
                    label="Requests per two hours, last 24 hours"
                  />
                </div>
              </div>
              <div className="fd-stat-tile">
                <span className="fd-stat-label">Success rate</span>
                <div className="fd-stat-row">
                  <span className="fd-stat">99.2%</span>
                  <span className="fd-stat-delta" data-tone="success" data-dir="up">0.3%</span>
                </div>
                <span className="fd-stat-sub">38 failed of 4,812</span>
              </div>
              <div className="fd-stat-tile">
                <span className="fd-stat-label">p95 latency</span>
                <div className="fd-stat-row">
                  <span className="fd-stat">1.84 s</span>
                  <span className="fd-stat-delta" data-tone="success" data-dir="down">8.1%</span>
                </div>
                <span className="fd-stat-sub">faster than last week</span>
              </div>
              <div className="fd-stat-tile">
                <span className="fd-stat-label">Active monitors</span>
                <div className="fd-stat-row">
                  <span className="fd-stat">12</span>
                  <span className="fd-stat-delta" data-tone="success" data-dir="up">2</span>
                </div>
                <span className="fd-stat-sub">9 checked in the last hour</span>
              </div>
            </div>
          )}
        </section>

        {/* 4 · Get started */}
        <section className="fd-band" aria-label="Get started">
          <div className="fd-stack" data-gap="4">
            <div>
              <h2 className="fd-title">Get started</h2>
              <p className="fd-small fd-muted">Three ways to see your first result in under a minute.</p>
            </div>
            <div className="fd-grid">
              <a className="fd-card" data-interactive="" href="/agent" onClick={onLink('/agent')}>
                <FireIcon className="fd-card-arrow" icon="arrow-up-right" />
                <div className="fd-card-head">
                  <span className="fd-tile" data-size="36" data-tone="accent"><FireIcon icon="wand-sparkles" /></span>
                  <div className="fd-card-heading">
                    <span className="fd-card-name">Ask the agent</span>
                    <span className="fd-card-meta fd-mono">/agent · about 40 credits</span>
                  </div>
                </div>
                <p className="fd-card-text">Describe the data you need and let Ember browse, click and extract it.</p>
              </a>
              <a className="fd-card" data-interactive="" href="/agent" onClick={onLink('/agent')}>
                <FireIcon className="fd-card-arrow" icon="arrow-up-right" />
                <div className="fd-card-head">
                  <span className="fd-tile" data-size="36"><FireIcon icon="file-text" /></span>
                  <div className="fd-card-heading">
                    <span className="fd-card-name">Scrape a page</span>
                    <span className="fd-card-meta fd-mono">/scrape · 1 credit</span>
                  </div>
                </div>
                <p className="fd-card-text">Turn any URL into clean markdown, HTML or a screenshot.</p>
              </a>
              <a className="fd-card" data-interactive="" href="/settings" onClick={onLink('/settings')}>
                <FireIcon className="fd-card-arrow" icon="arrow-up-right" />
                <div className="fd-card-head">
                  <span className="fd-tile" data-size="36"><FireIcon icon="settings" /></span>
                  <div className="fd-card-heading">
                    <span className="fd-card-name">Configure limits</span>
                    <span className="fd-card-meta fd-mono">Settings · caps &amp; alerts</span>
                  </div>
                </div>
                <p className="fd-card-text">Set monthly spend caps, appearance, and team defaults.</p>
              </a>
            </div>
          </div>
        </section>

        {/* 5 · Recent activity */}
        <section className="fd-band" data-pad="sm" aria-label="Recent activity heading">
          <div className="fd-page-head">
            <div className="fd-page-head-text">
              <h2 className="fd-page-head-title">Recent activity</h2>
              <p className="fd-page-head-desc">Your last six requests across every key.</p>
            </div>
            <div className="fd-page-head-actions">
              <a className="fd-btn-text" href="/agent" onClick={onLink('/agent')}>
                <span>Run a new search</span>
                <FireIcon icon="arrow-right" data-nudge="" />
              </a>
            </div>
          </div>
        </section>

        <section className="fd-band" data-pad="none" data-surface="surface" data-grow="" aria-label="Recent requests">
          {isLoading ? (
            <div className="fd-skeleton-table" data-rows="6" data-cols="5" role="status" aria-label="Loading recent requests"></div>
          ) : isEmpty ? (
            <div className="fd-empty" aria-label="Recent requests">
              <span className="fd-empty-icon"><FireIcon icon="list" /></span>
              <h3 className="fd-empty-title">No requests yet</h3>
              <p className="fd-empty-text">Your last six requests appear here a few seconds after they finish. Start a run in Agent or call the API.</p>
              <div className="fd-empty-actions">
                <a className="fd-btn" data-variant="outline" href="/agent" onClick={onLink('/agent')}>
                  <FireIcon icon="play" />
                  <span>Open Agent</span>
                </a>
              </div>
            </div>
          ) : isError ? (
            <div className="fd-empty" data-tone="danger" role="alert" aria-label="Recent requests">
              <span className="fd-empty-icon"><FireIcon icon="triangle-alert" /></span>
              <h3 className="fd-empty-title">Couldn’t load recent requests</h3>
              <p className="fd-empty-text">The activity service did not answer within 10 seconds. Credits, key and monitors above are up to date.</p>
              <div className="fd-empty-actions">
                <button className="fd-btn" type="button" onClick={retry}>
                  <FireIcon icon="refresh-cw" />
                  <span>Retry</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="fd-table-wrap">
              <div className="fd-table-scroll">
                <table className="fd-table" data-stack="" aria-label="Recent requests">
                  <thead>
                    <tr>
                      <th>Time</th>
                      <th>Endpoint</th>
                      <th>Target</th>
                      <th>Status</th>
                      <th data-num="">Credits</th>
                    </tr>
                  </thead>
                  <tbody>
                    {REQUEST_ROWS.map((row) => (
                      <tr key={row.id} data-value={row.id}>
                        <td>{row.time}</td>
                        <td data-mono="" data-stack-title="">{row.endpoint}</td>
                        <td data-mono="" data-muted=""><span className="fd-table-trunc">{row.target}</span></td>
                        <td>
                          <span className="fd-status" data-tone={row.tone} data-live={'live' in row && row.live ? '' : undefined}>
                            {row.status}
                          </span>
                        </td>
                        <td data-num="">{row.credits}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
