# Fire

A design system for developer, agent and AI products: consoles, playgrounds, catalogs, logs, billing, documentation and chat-style agent screens in an app, the public website beside it, the same app on a phone, and the emails it sends. Every part says which of those surfaces it belongs to. Plain CSS and small ES modules, with no framework and no build step.

Every value is a variable, so the whole system can be retuned: seventeen palettes, tone controls, fourteen type sets, density, corners and motion, live from a Tweaks panel.

## Start

```bash
npm run dev
```

Then open http://127.0.0.1:4747/docs/index.html.

- **Docs** (`/docs/index.html`): every component, live, with a "Markup" view to copy from.
- **Templates** (`/templates/index.html`): 51 full screens for a fictional product, Ember, built only from Fire components and grouped by surface: the app (including split AI workbench, evals/traces, dependency graph explorer and code search/symbol inspector), signed-out and system pages, public pages, a thirteen-page website (seven product/trust pages and six for publishing) and a documentation site.
- **Catalogue** (`/docs/catalogue.html`): every part, pattern and template, filtered by surface, with a picture of each.
- **Tweaks**: the button in the top bar of any page. Pick a whole look (ten named looks, including `nocturne` and `frost`) or a palette, toggle frosted `Glass` surfaces, bend its tone, switch the typeface, change density, corners, contrast, motion, texture and how pictures are treated. Choices are saved and follow you across pages.

## Read next

| If you are | Read |
|---|---|
| Building a product with Fire | [GUIDE.md](GUIDE.md): adding Fire to a project, building a screen, layout, theming, and what to do when Fire does not have what you need |
| Writing the words on a screen | [WRITING.md](WRITING.md): how to write labels, buttons, help text, empty states and errors so the interface stays clean and useful |
| Setting up an AI agent to build with Fire | The skill in [skills/fire](skills/fire/SKILL.md): link or copy the folder into the agent's skills folder. [AGENT-RULES.md](AGENT-RULES.md) holds the rules and the pointer for a project's `AGENTS.md` |
| Adding to or changing Fire itself | [DESIGN.md](DESIGN.md): the contract every contribution follows |
| Looking up a class or attribute | [docs/_ref/CLASSES.md](docs/_ref/CLASSES.md), every class, generated from the catalogue; [docs/_ref/VOCABULARY.md](docs/_ref/VOCABULARY.md) explains the common ones |
| Updating a product to a newer Fire | [CHANGELOG.md](CHANGELOG.md): what changed in each release and what to check |
| Asking for a component or an extension | GUIDE.md section 7, then `npx fire propose`, or the "Component or extension request" issue template |

## For AI agents: the skill

An agent that is only told to read this repository builds screens from valid parts in arrangements of its own. The skill in [skills/fire](skills/fire/SKILL.md) fixes the order of work:

1. **Choose the reference screen first.** The agent reads [screens-index.md](skills/fire/screens-index.md) (~10 KB, never truncated, with domain-neutral archetypes and cross-domain analogies on every line) and inspects the nearest candidates with `npx fire screen <id>` (which prints the card, archetype, analogies, components used, adaptation invariants and a stripped structural outline), plus [choose.md](skills/fire/choose.md) and [recipes.md](skills/fire/recipes.md) for decision tables and multi-part seams.
2. **Choose the parts.** `npx fire find "<what you need>"` searches by job, variants and cross-domain analogies; `npx fire snippet <id> --framework html|react|vue|lit` returns ready-to-use framework-adapted markup directly.
3. **Build by the rules, then check.** [AGENT-RULES.md](AGENT-RULES.md), `npx fire lint --copy`, `npx fire lint-css`, and `npx fire review` (with keyboard, `>= 44px` touch targets, agent-readiness a11y checks, and side-by-side `"follows"` reference comparison). Editors and agents can also connect via `npx fire mcp`.
4. **Propose what Fire lacks.** [contributing.md](skills/fire/contributing.md): build it with `x-` classes, then file it as an issue here with `npx fire propose`.

Install it once and it works in every project that uses Fire. For Claude Code, from a checkout of this repository:

```bash
ln -s "$(pwd)/skills/fire" ~/.claude/skills/fire
```

For one project that has installed Fire, from the project's root:

```bash
mkdir -p .claude/skills && ln -s ../../node_modules/fire-design/skills/fire .claude/skills/fire
```

Any agent that reads the open Agent Skills format can use the folder; an agent without skills follows [AGENT-RULES.md](AGENT-RULES.md), which opens with the same step. `node skills/fire/where.mjs` prints the Fire a project has installed and the folder to read from. The reference screens, the docs pages and the pictures are in the package, so an agent in a product can open them.

### Proposals are issues

A part Fire lacks, a missing variant or token, a bug or an accessibility fault is filed as an issue on this repository, complete enough to adopt without a conversation:

```bash
npx fire propose new run-duration-bar --kind component
```

```bash
npx fire propose check docs/fire/proposals/run-duration-bar.md
```

```bash
npx fire propose send docs/fire/proposals/run-duration-bar.md --dry-run
```

`new` writes the file with every section to fill: what was being built, what was searched and why each near part does not fit, and the component itself (a card, the markup, the CSS). `check` reports what is missing and what is private. `send` files it with the `gh` command and writes the link into the file; without `--dry-run` it posts. An issue is public, so it describes a component and never a product: no product or person's name, no file paths, no private addresses, no keys, and example data from Ember. A project lists its private words in `package.json` (`"fire": { "private": ["Acme"] }`) and `check` refuses a file that holds one. Every issue gets an answer: adopted in a release, or declined with a reason. `GUIDE.md` section 7 has the steps.

## What Fire ships

Fire's HTML and CSS are the contract. Everything else is built on them, generated from one source, and checked in CI (`npm run check`).

| Part | Where | What it is for |
|---|---|---|
| Styles and behaviour | `fire/` | Copy it, or depend on `fire-design`. Plain CSS and ES modules, no build needed to use them. |
| Package entries | `package.json` `exports`, `bin` | `fire-design` (`fire.js`), `/css`, `/boot`, `/transitions.css`, `/slim`, `/slim-map`, `/structure`, `/elements`, `/theme`, `/looks`, `/initial`, `/skeleton`, `/email`, `/fonts`, `/react`, `/vue`, `/app-shell` (`/css`, `/router`, `/screen`, `/chrome`, `/api`, `/testing`), `/contract`, `/catalog`, `/index`, `/fire/*` for any file, and the `fire` command (`find`, `screen`, `snippet`, `theme`, `init`, `lint`, `lint-css`, `lint-copy`, `render-equal`, `slim`, `review`, `propose`, `og`, `mcp`). The package also holds what an agent reads: the reference screens (`templates/`), the docs pages (`docs/`), a picture of every part (`contract/pictures/`) and the skill (`skills/fire/`). |
| App Shell companion kit | `packages/fire-app-shell/` | Official zero-build, strict-CSP companion kit (`fire-design/app-shell`) for Fire + Lit console apps: SPA router with wildcards and opt-in post-navigation hooks, host-embeddable light-DOM `Screen`/`Section` contract, chrome/view helpers, auth-agnostic API client, and Node CI route-parity/hygiene helpers (`fire-design/app-shell/testing`). Keeps `fire/` self-contained. |
| Theme record | `fire/js/theme.js`, `contract/theme.schema.json`, `contract/looks/` | A product's whole look as one JSON object: palette, tone, type, dials and signature; `paletteFrom()` makes a palette from an accent or brand colours that passes every contrast rule. `npx fire theme create\|css\|validate\|looks` wraps it from the CLI. |
| Named looks | `contract/looks/named/`, `fire/js/looks.js`, `docs/looks.html` | Ten complete looks to start from (including `nocturne` for AI launches and `frost` for frosted glass), far apart in palette, type and structure; `?look=<name>` previews one; `scripts/looks-check.mjs` proves every look and 40 random themes keep contrast on real screens. |
| Looks: fonts and dials | `contract/fonts.json`, `fire/typefaces.css`, `scripts/fonts.mjs`, `fire/tokens.css` | A catalogue of 53 open-licensed font families and fourteen type sets; `fonts.mjs add "<family>"` puts a family in a product. Four structural dials (surfaces, elevation, controls, headings), the signature dials (texture field, mark, cell, ramp, frame marks, intensity) and an imagery dial for a site's pictures restyle every component. |
| Combined filter | `fire/js/filters.js`, `fire/components/data.css`, `docs/data.html#combined` | One Filter button for a table or list with many fields: a menu that searches fields and values, chips for what is set, and the rows it hides itself. For up to three fields use the filter chips. |
| Email | `fire/email/email.js`, `docs/email.html` | `renderEmail()` writes a transactional email or a newsletter issue, HTML and text, in the product's look. |
| Contract | `contract/fire-contract.json` | Every global token with its type, tier (input, scale, derived) and default, the named breakpoints, and the default look (`defaultLook`). Fire writes no tool's own format: a tool that adapts Fire reads this, the catalogue, the theme record and the export rules. |
| Catalogue and cards | `contract/catalog.json`, `contract/cards/` | 204 components, patterns, layouts and website sections, and 4 modules, with their classes, allowed values, events and a card each: job, when to use, when not, other names, and the surfaces it belongs to; a card per template (51, each with a domain-neutral `archetype` and cross-domain `analogies`) in `contract/cards/templates/`. |
| Website | `fire/components/site.css`, `fire/js/site.js`, `docs/site.html`, `docs/site-sections.html`, `templates/site-*.html` | A layout foundation (named breakpoints, fluid type, section rhythm, seven grounds, the last a picture) and 17 section types (including `fd-site-announce`, `fd-site-showcase`, `<video>` media and pure-CSS `data-sticky`), among them a reading page and a filtered, paged listing, with pictures treated by the look and 13 website templates. Fire ships no block library: a site is told apart by its look and its composition. |
| Page transitions | `fire/transitions.css`, `fire/components/transitions.css`, `fire/js/transitions.js`, `docs/transitions.html` | Opt in per site: the chrome holds still and the page changes. `transition()` does the same in a single-page app. Chromium only so far. |
| Find | `scripts/find.mjs`, `contract/index.json`, `contract/pictures/` | `npx fire find "<what you need>"` ranks the parts by what they are for, variants, cross-domain analogies and `--surface`: 259 entries, no network, each with a picture except the modules. |
| Skill | `skills/fire/`, `scripts/build-skill.mjs` | The agent skill: `SKILL.md` (the order of work + Pre-Flight Architecture Block), `screens-index.md`, `screens.md` and `parts.md` (generated lists with archetypes and analogies), `choose.md` (decision tables), `recipes.md` (composition seams), `contributing.md`, and `where.mjs` (finds the project's Fire). |
| Proposals | `scripts/propose.mjs`, `.github/ISSUE_TEMPLATE/` | `npx fire propose new`, `check` and `send`: a proposal written as a file, checked for what is missing and what is private, and filed as an issue on this repository. |
| Gate | `scripts/gate.mjs`, `contract/fingerprints.json` | Compares every component, pattern and template with its peers and fails a near-duplicate unless a card declares a `relation`. `--probe <page>` checks a candidate. |
| Custom elements | `fire/elements.js` (Lit), `fire/elements.d.ts` | `fd-icon`, `fd-chart`, `fd-code`, `fd-texture` for frameworks; each is its component's root. |
| Types | `fire/fire.d.ts` | Every export of `fire.js`, the `fd:*` events, the theme record. |
| Framework packages | `wrappers/react`, `wrappers/vue` | `fire-design/react` and `fire-design/vue`. |
| Starters | `starters/lit-vite`, `starters/next`, `starters/vue-vite`, `starters/react-vite`, `starters/site-static` | Five wired starters (apps + marketing/docs site), each with `fire slim` in its production build and `fire review` as a gate. `lit-vite`, `next` and `vue-vite` are proven to render like Fire's templates in three engines; `react-vite` provides a React 19 SPA starter and `site-static` provides a multi-page marketing + static docs starter sharing one `theme.json`. |
| Slim build | `scripts/slim.mjs`, `contract/slim-map.json`, `docs/frameworks.html#slim` | `npx fire slim <sources> --out <dir> --theme theme.json` reads a product's source and writes a Fire holding only the components, behaviour modules, palette and fonts it uses. `--report` lists what it could not read, `--check` fails when the output is stale, `--verify <build>` fails when a build still carries what was dropped. |
| Review | `scripts/review.mjs`, `docs/frameworks.html#review` | `npx fire review` opens every screen of a product at 1440 and 375, light and dark, writes a gallery (with side-by-side `"follows"` reference comparison), runs structural rules on the rendered page and checks composition, keyboard focus-clipping, heading hierarchy, `>= 44px` phone touch targets, and agent-readiness accessibility (`unlabeled-control`, `generic-action-name`, `hover-only-action`, `state-not-in-dom`). The starters run it as a gate. |
| Export rules | `spec/EXPORT.md`, `spec/export-map.json` | How Fire markup is written in each framework; what an exporter implements. |
| Checks & Agent DX | `scripts/lint-markup.mjs`, `scripts/lint-copy.mjs`, `scripts/lib/structure.mjs`, `scripts/lint-css.mjs`, `scripts/render-equal.mjs`, `scripts/mcp.mjs` | Run in any project: lint markup against the catalogue, structure and `EXPORT.md` framework traps (with `--copy` for `WRITING.md` / anti-slop checks); lint CSS and tokens against the contract; prove a screen renders like its reference; expose all tools over stdio via `npx fire mcp`. |

`spec/ARCHITECTURE.md` explains how the parts fit; [CHANGELOG.md](CHANGELOG.md) says what changed.

## Use it

```html
<link rel="stylesheet" href="fire/fire.css">
<script src="fire/boot.js"></script>
<script type="module" src="fire/fire.js"></script>

<div class="fd-stack fd-column" data-gap="4">
  <div class="fd-field">
    <label class="fd-field-label" for="name">Key name</label>
    <input class="fd-input" id="name" value="production-crawler">
  </div>
  <div class="fd-row" data-justify="end">
    <button class="fd-btn" type="button">Cancel</button>
    <button class="fd-btn" data-variant="primary" type="button">
      <i data-icon="plus"></i><span>Create key</span>
    </button>
  </div>
</div>
```

Serve the folder over HTTP; ES modules do not load from `file://`.

**Look**

- Theme: `data-theme="light|dark"` on `<html>` or any subtree; omit it to follow the system.
- Palette: `data-palette="volt"` recolours neutrals and accent together. Fifteen are included; `ember` is the default and needs no attribute. `data-accent` swaps only the accent.
- Typeface: `data-type="editorial"` changes the heading, interface and mono faces together. Twelve sets are included, all open source; `geist` is the default.
- Structure: `data-surfaces="flat|outlined|glass"`, `data-elevation="none|lifted"`, `data-controls="outlined|filled"`, `data-headings="upper|mono"`. The signature (the generated textures and frame marks) has its own `data-signature-*` dials. Pictures: `data-imagery="mono|duotone|wash"` treats a site's pictures (natural is the default).
- Density, contrast, text size: `data-density="compact|spacious"`, `data-contrast="high"`, `data-text-size="sm|lg"`.
- Character: `--fd-radius-scale`, `--fd-space-scale`, `--fd-motion`, `--fd-texture`, `--fd-hairline` and `--fd-font-display` each retune the whole system from one value.

**Layout**

Structure decides width. Place things with `fd-stack`, `fd-row`, `fd-grid` and `fd-column`, tuned by `data-gap`, `data-min`, `data-cols` and `data-span`. Forms, settings rows, tables and dialogs bring their own widths. Markup never sets a width, a height, a pixel value or a `style` attribute.

**Behaviour**

```js
import { init, setTheme, setDensity, overlays, tweaks } from './fire/fire.js';

init(container);                          // after inserting markup; safe to call again
setTheme('dark');
overlays.toast({ title: 'Key created' });
tweaks.set({ palette: 'midnight', corners: 1.5 });
```

`fire.js` also exports the helpers of `core.js` (`$`, `on`, `emit`, `label`, `position` and the rest), `icon`, `setIcon`, `ICONS`, `transition`, and each family's module as a namespace (`shell`, `nav`, `forms`, `overlays`, `data`, `filters`, `content`, `code`, `agent`, `chat`, `charts`, `graph`, `texture`, `docsite`, `tweaks`, `site`, `transitions`); `fire/fire.d.ts` types them. Components report changes with bubbling events: `fd:change`, `fd:select`, `fd:open`, `fd:close`, `fd:submit`, `fd:copy`, for decisions `fd:commit`, `fd:hold` and `fd:undo`, and for the combined filter `fd:filter`. `contract/catalog.json` lists every event with its `detail`.

A page declares where it is used with `data-fd-surface="app|website|phone|email"` on `<html>`. A multi-page site opts in to page transitions with `fire/transitions.css`, `data-fd-transition="fade"` on `<html>` and `blocking="render"` on its module scripts; a single-page app calls `transition()`.

**Pages a server renders**

- `templates/shell-static.html` is the whole app shell as plain markup, with no shell script. Per page the server changes the title, the current nav item and the content.
- `templates/auth-centered.html` is the centred screen (`fd-screen`) for one task on a page of its own: sign in, a second step, consent, a result.
- A one-time-code field works in a plain form: put one named input inside `fd-otp`. Without script it is an ordinary field; with it, the boxes appear and a hidden input carries the code.
- Under a strict Content Security Policy the stylesheets need `style-src 'self'`, `font-src 'self'` and `img-src 'self' data:`. No Fire script or page writes a `style` attribute, so `'unsafe-inline'` is not needed. A custom property is passed as `data-fd-vars="--value: 0.4"`, and `fire/boot.js` applies it before the first paint. Module-only or zero-JS CSP frames that cannot run classic `fire/boot.js` can set `<html data-fd-preload>` (cleared by `fire/js/core.js` after the first styled paint) or `<html data-fd-preload="css">` to prevent Chromium link-blue transition flashes.

## What is here

| Path | What |
|---|---|
| `GUIDE.md`, `WRITING.md`, `AGENT-RULES.md` | How to build a product with Fire, how to write its interface text, and the rules an AI agent follows. |
| `fire/` | The system itself; the only folder a product ships. |
| `fire/tokens.css` | Global values: the ink ladder, surfaces, accent, status tones, type, space, sizes, radius, shadows, motion. Light and dark through `light-dark()`. |
| `fire/palettes.css` | Fifteen palettes, generated from `fire/js/palettes.js`. |
| `fire/typefaces.css`, `fire/fonts/` | Twelve type sets and their font files (Geist and Geist Mono, and 17 more families, SIL Open Font License; licences in `fire/fonts/licenses/`). |
| `fire/base.css` | Reset, type roles, links, focus, icons, layout and motion primitives. |
| `fire/components/*.css` | One file per family. Each declares its own `--fd-<component>-*` values at the top; rules contain no raw sizes or timings. |
| `fire/layout.css` | Layout attributes: `data-gap`, `data-min`, `data-cols`, `data-span`. |
| `fire/js/*.js` | Behaviour per family as ES modules, plus `core.js` (shared helpers), `icons.js` (274 Lucide icons), `initial.js` (the first-letter mark, no DOM), `site.js` (the website family), `transitions.js` (page transitions), `palettes.js` (palette data and the tone engine), `palette-rules.js` (the contrast rules every palette meets), `theme.js` (the theme record) and `tweaks.js` (the Tweaks panel). |
| `fire/email/` | `email.js`: transactional email as HTML and text. |
| `fire/transitions.css` | The opt-in stylesheet for page transitions between pages; it is not part of `fire.css`. |
| `fire/boot.js` | A small plain script for `<head>`, after the stylesheets, that restores the saved theme and tweaks before the first paint and keeps the page from being styled without its CSS. |
| `fire/fire.css`, `fire/fire.js` | Everything in one import each. |
| `packages/fire-app-shell/` | Official zero-build App Shell companion kit (`fire-design/app-shell`): SPA router, light-DOM Lit `Screen`/`Section` contract, chrome/view helpers, pluggable API client, TypeScript declarations, and Node CI testing helpers (`fire-design/app-shell/testing`). |
| `docs/` | The documentation site: 27 pages. Start at `docs/index.html`. `docs/_ref/` holds the class reference (`CLASSES.md`, generated) and the vocabulary. |
| `skills/fire/` | The agent skill: start here when an agent builds with Fire. |
| `templates/` | 51 screens for Ember: the app (including split AI workbench, evals/traces, dependency graph explorer and code search/symbol inspector), a long create form, decisions, settings, an audit log, status pages, a record hub, sign-in (split and centred), onboarding, a support page, 13 website pages (`site-*.html`, with `site-shell.js`: home, product launch, pricing, security/trust, legal/privacy, customers, changelog, blog, post, resources, report, research, newsletter), a documentation site, and the shell as plain markup. 48 have states that open with `?state=` or the control their card names. `templates/media/` holds ten generated placeholder pictures. Start at `templates/index.html`. |
| `scripts/` | `serve.py` (dev server), `fire.mjs` (the `fire` command: `find`, `screen`, `snippet`, `theme`, `init`, `lint`, `lint-css`, `lint-copy`, `render-equal`, `slim`, `review`, `propose`, `og`, `mcp`), `screen.mjs` (reference screen inspector + outline), `snippet.mjs` (framework-adapted component snippets), `theme.mjs` (create/validate/compile `theme.json`), `init.mjs` (project scaffolding), `og.mjs` (on-brand 1200×630 OG cards), `mcp.mjs` (zero-dependency MCP stdio server), `propose.mjs` (a proposal as an issue: scaffold, check, send), `build-skill.mjs` (the skill's three generated lists), `slim.mjs` (a production Fire trimmed to what a product uses), `review.mjs` (every screen in a browser: gallery, composition, keyboard, touch targets and agent-readiness checks), `lib/structure.mjs` (structural rules shared by lint and review), `find.mjs` (search parts by job, variants and analogies), `lint-markup.mjs`, `lint-copy.mjs`, `lint-css.mjs`, `gate.mjs` (near-duplicate gate), `fonts.mjs`, `audit.mjs`, `build.mjs` (every generator, and `--check`), `build-palettes.mjs`, `build-typefaces.mjs`, `build-index.mjs`, `build-pictures.mjs`, `build-icons.mjs`, `looks-check.mjs`, `build-contract.mjs`, `build-catalog.mjs`, `build-classes.mjs`, `build-elements.mjs`, `build-wrappers.mjs`, `build-wrappers-vue.mjs`, `style-diff.html`, and `test/` (`node --test scripts/test/*.test.mjs`). |

## Families

Buttons · Forms · Navigation · App shell · Overlays · Tables and data · Cards and feedback · Decisions · Charts · Code and logs · Agent and AI · Chat · Documentation · Texture and frame · Skeletons and loading · Email · Website · Theming and tweaks. Each has a page in `docs/` showing every variant, size and state.

## Checks

```bash
npm run audit
```

It reports unknown icons, classes and tokens, broken links and duplicate ids. It also reports raw values in component styles (`literals`) and pixel values, widths or `style` attributes in markup (`inline`); both must be zero.

```bash
npx fire lint docs/*.html templates/*.html
npx fire lint-css src --prefix acme
```

The first checks markup against the catalogue, and warns when a part does not suit the page's `data-fd-surface`. The second checks a product's own CSS and tokens against the contract. Both run in any project that installs Fire.

```bash
node scripts/build-palettes.mjs --check
```

It verifies every palette and tone against the contrast rules.

To confirm that a refactor changed nothing visible, keep a copy of the previous commit beside the working tree and compare computed styles page by page:

```bash
mkdir -p .baseline && git archive HEAD | tar -x -C .baseline
```

Then open `/scripts/style-diff.html?base=/.baseline&pages=templates/logs.html,docs/forms.html`.

## Upgrading from an earlier Fire

Read the **Upgrading** section of each entry in [CHANGELOG.md](CHANGELOG.md) newer than the tag your project currently pins.

To upgrade from `0.18.x` or `0.19.x` (or earlier) to `0.19.3`:

1. **Update Fire:** change `"fire-design"` in `package.json` to `"github:vidhatanand/firedesign#v0.19.3"` and run `npm install` (or replace your vendored `fire/` and optional `packages/fire-app-shell/` folders together).
2. **Rebuild slim bundles:** run `npx fire slim` so updated CSS/JS (including `fd-graph` edge visibility, stacked-table `[data-stack-only]` flex preservation, `data-surfaces="glass"`, and `data-fd-preload`) are picked up.
3. **Adopt optional `0.19.x` platform features as needed:** `themeToCss(record, { standalone: true })` / `--standalone` for attribute-free CSS, `<html data-fd-preload>` (or `data-fd-preload="css"`) in module-only/zero-JS CSP frames, and `fire-design/app-shell` + `fire-design/app-shell/testing` for Fire + Lit consoles.
4. **Run the upgraded checks:** run `npx fire lint <files> --copy`, `npx fire lint-css`, and `npx fire review`. Fix any new JSX/Vue `EXPORT.md` lint errors and any `unlabeled-control` errors in `fire review`.
5. **Refresh your agent skill:** if you copied `skills/fire/` into your project instead of symlinking it, copy it again to pick up `screens-index.md` (with domain-neutral archetypes and analogies for all 51 screens), `choose.md`, `recipes.md`, `fire screen`, `fire snippet` and `fire mcp`.

## Browser support

Fire uses `light-dark()`, `color-mix()`, `@property`, container queries, the Popover API and `<dialog>`. That means current Chrome, Edge, Safari and Firefox. It has been reviewed in Chromium only; Safari and Firefox are untested. Page transitions are verified in Chromium; Firefox has no cross-document transitions and loads pages as usual, and Safari is not verified.

## Licence

MIT: see [LICENSE](LICENSE). The icons, Lit and the fonts keep their own licences, listed in [NOTICE](NOTICE), which ship beside them (`fire/LICENSE-lucide.txt`, `fire/LICENSE-lit.txt`, `fire/fonts/licenses/`).

## Credits

The default interface face is Geist and the mono face is Geist Mono; the other type sets use Space Grotesk, Space Mono, Fraunces, Instrument Sans, Newsreader, Bricolage Grotesque, Big Shoulders Display, Archivo, JetBrains Mono, Pixelify Sans, Doto, Oxanium, Unbounded, Manrope, Syne, DM Sans and DM Mono. All are under the SIL Open Font License 1.1 (licences in `fire/fonts/`). `fire/fonts/README.md` explains the choice and how to swap in a licensed face. Icons are a subset of Lucide, ISC License (`fire/LICENSE-lucide.txt`). The interaction patterns were studied from well-made developer consoles; no third-party brand assets, names or artwork are included.
