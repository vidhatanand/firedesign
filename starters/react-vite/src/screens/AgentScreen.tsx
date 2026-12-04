import { useEffect, useRef, useState } from 'react';
import { overlays } from 'fire-design';
import { FireIcon, useFire, useFireEvent } from 'fire-design/react';

type AgentState = 'ready' | 'loading' | 'empty' | 'error';

interface Turn {
  id: string;
  prompt: string;
  reasoning: string;
  answer: string;
  meta: string;
  sources: Array<{ domain: string; title: string; snippet: string }>;
  rows?: Array<{ plan: string; monthly: string; credits: string }>;
}

const INITIAL_TURNS: Turn[] = [
  {
    id: 'turn-1',
    prompt: 'Every pricing tier and monthly price on ember.dev and northwind.io',
    reasoning: 'Checked pricing pages for Ember and Northwind, normalized monthly prices in USD, and verified included monthly credit pools.',
    answer: 'Both services publish four tiers. Ember bills by shared credit pool rather than seats, starting at $0 for 1,000 credits and $99 for Standard (100,000 credits).',
    meta: 'Spark 2 · 4.1s · 12 credits',
    sources: [
      { domain: 'ember.dev/pricing', title: 'Ember Pricing', snippet: 'Pay for pages, not seats. Every plan includes every format.' },
      { domain: 'northwind.io/pricing', title: 'Northwind Plans', snippet: 'Starter, Team and Business monthly tiers with API limits.' },
    ],
    rows: [
      { plan: 'Ember Free', monthly: '$0', credits: '1,000 / mo' },
      { plan: 'Ember Hobby', monthly: '$19', credits: '3,000 / mo' },
      { plan: 'Ember Standard', monthly: '$99', credits: '100,000 / mo' },
      { plan: 'Ember Scale', monthly: '$499', credits: '500,000 / mo' },
    ],
  },
];

const SUGGESTIONS = [
  'Every pricing tier and monthly price on ember.dev and northwind.io',
  'All open engineering roles at Northwind with location and team',
  'Top five stories on the Ember changelog this month with a one-line summary',
];

function parseState(raw: string | null): AgentState {
  if (raw === 'loading' || raw === 'empty' || raw === 'error') return raw;
  return 'ready';
}

interface AgentScreenProps {
  query: URLSearchParams;
  onNavigate: (to: string) => void;
}

/** Follows templates/agent.html; supports interactive composer, thread, and ?state=ready|loading|empty|error. */
export function AgentScreen({ query }: AgentScreenProps) {
  const asked = parseState(query.get('state'));
  const [state, setState] = useState<AgentState>(asked);
  const [model, setModel] = useState('Spark 2');
  const [turns, setTurns] = useState<Turn[]>(asked === 'empty' ? [] : INITIAL_TURNS);
  const rootRef = useRef<HTMLElement>(null);
  const composerRef = useRef<HTMLFormElement>(null);
  const modelChipRef = useRef<HTMLButtonElement>(null);

  useFire(rootRef);

  // Fire owns the composer textarea (spec O3): listen to `fd:submit` instead of controlling value.
  useFireEvent(composerRef, 'fd:submit', (event) => {
    const value = (event.detail as { value?: string } | undefined)?.value;
    if (value) submitPrompt(value);
  });

  // Fire owns `.fd-model-menu` radio state (spec O1): choosing an item emits `fd:change` on the chip.
  useFireEvent(modelChipRef, 'fd:change', (event) => {
    const value = (event.detail as { value?: string } | undefined)?.value;
    if (value) setModel(value);
  });

  useEffect(() => {
    setState(asked);
    setTurns(asked === 'empty' ? [] : INITIAL_TURNS);
  }, [asked]);

  const submitPrompt = (text: string) => {
    const clean = text.trim();
    if (!clean) return;
    const nextTurn: Turn = {
      id: `turn-${Date.now()}`,
      prompt: clean,
      reasoning: `Searched public pages matching "${clean}" and verified extracted fields against two sources.`,
      answer: `Found structured results for "${clean}" using ${model}. Sources are cited below.`,
      meta: `${model} · 2.4s · 6 credits`,
      sources: [
        { domain: 'ember.dev/docs', title: 'Ember Documentation', snippet: 'Scrape, crawl and extract structured web data.' },
      ],
    };
    setState('ready');
    setTurns((prev) => [...prev, nextTurn]);
  };

  const retry = () => {
    setState('loading');
    window.setTimeout(() => {
      setTurns(INITIAL_TURNS);
      setState('ready');
    }, 400);
  };

  const startNewSession = () => {
    setTurns([]);
    setState('empty');
    overlays.toast({ title: 'New session ready', tone: 'info' });
  };

  return (
    <main className="fd-page" id="main" tabIndex={-1} ref={rootRef}>
      <div className="fd-agent" data-fill="">
        <section className="fd-agent-main" aria-label="Agent">
          <header className="fd-agent-top">
            <span className="fd-small fd-muted fd-truncate">
              {turns.length > 0 ? turns[0].prompt : 'New session'}
            </span>
            <span className="fd-free-runs"><b>5</b> free daily runs</span>
            <button className="fd-btn" type="button" data-variant="ghost" data-size="sm" onClick={startNewSession}>
              <FireIcon icon="plus" />
              <span>New session</span>
            </button>
          </header>

          <div className="fd-agent-scroll">
            <h1 className="fd-sr-only">Agent</h1>

            {state === 'loading' ? (
              <div className="fd-stack" data-gap="6" role="status" aria-label="Loading agent session">
                <div className="fd-skeleton-text" data-lines="2"></div>
                <div className="fd-skeleton-list" data-rows="4"></div>
              </div>
            ) : state === 'error' ? (
              <div className="fd-empty" data-tone="danger" role="alert">
                <span className="fd-empty-icon"><FireIcon icon="triangle-alert" /></span>
                <h2 className="fd-empty-title">Couldn’t reach the agent service</h2>
                <p className="fd-empty-text">The run timed out before a source answered. No credits were charged.</p>
                <div className="fd-empty-actions">
                  <button className="fd-btn" type="button" onClick={retry}>
                    <FireIcon icon="refresh-cw" />
                    <span>Retry</span>
                  </button>
                </div>
              </div>
            ) : turns.length === 0 ? (
              <div className="fd-composer-hero">
                <h2 className="fd-h1">Ask for <span className="fd-accent-text">any data</span> on the web</h2>
                <div className="fd-suggestions">
                  {SUGGESTIONS.map((item) => (
                    <button
                      key={item}
                      type="button"
                      className="fd-suggestions-item"
                      onClick={() => submitPrompt(item)}
                    >
                      <span className="fd-suggestions-text">{item}</span>
                      <FireIcon icon="arrow-right" />
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="fd-stack" data-gap="8">
                {turns.map((turn) => (
                  <div className="fd-stack" data-gap="4" key={turn.id}>
                    <article className="fd-message" data-role="user">
                      <div className="fd-message-body">{turn.prompt}</div>
                    </article>

                    <article className="fd-message" data-role="assistant">
                      <div className="fd-message-avatar" aria-hidden="true">
                        <FireIcon icon="sparkle" />
                      </div>
                      <div className="fd-message-content">
                        <div className="fd-reasoning" data-state="done">
                          <button type="button" className="fd-reasoning-toggle" aria-expanded="false">
                            <FireIcon icon="brain" />
                            <span className="fd-reasoning-label">Reasoned over {turn.sources.length} sources</span>
                            <FireIcon icon="chevron-right" />
                          </button>
                          <div className="fd-reasoning-panel">
                            <div className="fd-reasoning-body">
                              <div className="fd-reasoning-text"><p>{turn.reasoning}</p></div>
                            </div>
                          </div>
                        </div>

                        <div className="fd-message-body"><p>{turn.answer}</p></div>

                        {turn.rows ? (
                          <section className="fd-result" data-fd-views="">
                            <header className="fd-result-head">
                              <div className="fd-result-title">
                                <span>Pricing tiers</span>
                                <span className="fd-result-count">{turn.rows.length} rows</span>
                              </div>
                            </header>
                            <div className="fd-result-body" data-view="table">
                              <table className="fd-result-table">
                                <thead>
                                  <tr><th>Plan</th><th data-num="">Monthly</th><th data-num="">Credits</th></tr>
                                </thead>
                                <tbody>
                                  {turn.rows.map((r) => (
                                    <tr key={r.plan}>
                                      <td>{r.plan}</td>
                                      <td data-num="">{r.monthly}</td>
                                      <td data-num="">{r.credits}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                            <footer className="fd-result-foot">
                              <span>pricing-tiers.csv</span>
                              <span>{turn.meta}</span>
                            </footer>
                          </section>
                        ) : null}

                        <div className="fd-sources" data-layout="row">
                          <div className="fd-sources-head">
                            <span className="fd-eyebrow">Sources</span>
                            <span className="fd-sources-count">{turn.sources.length}</span>
                          </div>
                          <div className="fd-sources-list">
                            {turn.sources.map((src, idx) => (
                              <a key={src.domain} className="fd-sources-item" href={`https://${src.domain}`} target="_blank" rel="noopener">
                                <span className="fd-sources-meta">
                                  <span className="fd-sources-tile">{src.domain[0]}</span>
                                  <span className="fd-sources-domain">{src.domain.split('/')[0]}</span>
                                  <span className="fd-sources-num">{idx + 1}</span>
                                </span>
                                <span className="fd-sources-title">{src.title}</span>
                              </a>
                            ))}
                          </div>
                        </div>

                        <div className="fd-message-foot">
                          <div className="fd-message-actions" role="toolbar" aria-label="Message actions">
                            <button
                              type="button"
                              className="fd-message-action"
                              aria-label="Copy answer"
                              onClick={() => overlays.toast({ title: 'Answer copied', tone: 'success' })}
                            >
                              <FireIcon icon="copy" />
                            </button>
                            <button
                              type="button"
                              className="fd-message-action"
                              aria-label="Good answer"
                              aria-pressed="false"
                            >
                              <FireIcon icon="thumbs-up" />
                            </button>
                          </div>
                          <span className="fd-message-meta">{turn.meta}</span>
                        </div>
                      </div>
                    </article>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="fd-agent-dock">
            <form className="fd-composer" id="ag-composer" ref={composerRef}>
              <textarea
                className="fd-composer-input"
                rows={1}
                defaultValue=""
                placeholder="Ask Ember to research or extract data…"
                aria-label="Ask Ember"
              />
              <div className="fd-composer-tools">
                <button type="button" className="fd-model-chip" popoverTarget="ag-models" ref={modelChipRef}>
                  <FireIcon icon="sparkles" />
                  <span className="fd-model-chip-label">{model}</span>
                  <span className="fd-model-chip-tag">New</span>
                </button>
                <div className="fd-model-menu" id="ag-models" popover="" role="menu" aria-label="Model">
                  <p className="fd-model-menu-label fd-eyebrow">Model</p>
                  <button
                    className="fd-model-menu-item"
                    type="button"
                    role="menuitemradio"
                    aria-checked="true"
                    data-value="Spark 2"
                    data-new=""
                  >
                    <FireIcon icon="sparkles" />
                    <span className="fd-model-menu-name">Spark 2 <span className="fd-model-chip-tag">New</span></span>
                    <FireIcon icon="check" />
                    <span className="fd-model-menu-desc">Plans multi-step research and checks its sources</span>
                  </button>
                  <button
                    className="fd-model-menu-item"
                    type="button"
                    role="menuitemradio"
                    aria-checked="false"
                    data-value="Spark 1"
                  >
                    <FireIcon icon="sparkle" />
                    <span className="fd-model-menu-name">Spark 1</span>
                    <FireIcon icon="check" />
                    <span className="fd-model-menu-desc">Fast answers from one or two pages</span>
                  </button>
                </div>
                <span className="fd-composer-sep"></span>
                <button className="fd-composer-send" type="submit" aria-label="Send">
                  <FireIcon icon="arrow-up" />
                </button>
              </div>
            </form>
            <p className="fd-agent-dock-note">Ember can be wrong. Check the sources before you rely on an answer.</p>
          </div>
        </section>
      </div>
    </main>
  );
}
