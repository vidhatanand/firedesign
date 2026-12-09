---
name: fire
description: Build or change any interface in a product that uses the Fire design system (fd- classes, --fd- tokens, the fire-design package, a fire/ folder). Use it before writing or editing a screen, a page, a component, a public site or docs page, or interface text; when choosing which reference screen or part to use; when checking a screen before calling it done; and when Fire lacks something and it must be proposed. Finds the nearest reference screen by use case, searches the parts, runs Fire's checks, and files proposals as issues on Fire's repository.
---

# Fire

Fire is a design system: HTML with `fd-` classes, `data-` variants and `--fd-` tokens. It ships whole reference
screens, a searchable catalogue of parts, and checks. Screens built without the reference screens come out as valid
parts in the wrong arrangement, so this skill starts with them.

Work in this order. Do not skip a step because the task looks small.

## 1. Find Fire

```bash
node <this skill's folder>/where.mjs
```

It prints the project's Fire, this skill's Fire, and the folder to read from. Call that folder `$FIRE` below. Read
any note it prints: when the project builds with an older Fire, a newer part is not available to it.

Everything below is inside `$FIRE`:

| What | Where |
|---|---|
| Compact index of every reference screen (~10 KB, with archetypes & analogies) | `skills/fire/screens-index.md` |
| Full reference screen entries, with when to use each | `skills/fire/screens.md` |
| Every part, one line each | `skills/fire/parts.md` |
| Pick-by-shape decision tables (nav, overlays, data, website) | `skills/fire/choose.md` |
| Top 18 multi-component composition recipes | `skills/fire/recipes.md` |
| The reference screens themselves | `templates/<id>.html` |
| A picture of every screen and part | `contract/pictures/<kind>/<id>.png` |
| Docs pages with live specimens and their markup | `docs/<page>.html` |
| The rules | `AGENT-RULES.md`, then `GUIDE.md` and `WRITING.md` |
| Every class and attribute value | `docs/_ref/CLASSES.md` |
| Zero-build Fire + Lit App Shell kit (router, `Screen`/`Section`, chrome, API, CI testing) | `packages/fire-app-shell/README.md` (`fire-design/app-shell`) |
| CLI & MCP tools (`find`, `screen`, `snippet`, `theme`, `init`, `lint`, `lint-copy`, `review`, `propose`, `mcp`) | `scripts/fire.mjs` (`npx fire …` in a project that has installed Fire) |

In a new project, run `npx fire init` to scaffold `theme.json`, `AGENTS.md` and `fire-local.css`, and `npx fire theme create` / `npx fire theme css` (pick from 12 named looks including `ledger` and `dune`, 17 palettes, and 14 type sets; add `--standalone` when `<html>` attributes cannot be set) to generate strict-CSP theme CSS. Editors and agents can also connect directly over stdio via `npx fire mcp`.

## 2. Choose the reference screen, before any markup

Every screen follows a reference screen. Choosing it is your job, by meaning, and no search does it for you.

1. For the screen you are building, write down the person's task in one sentence, the shape of the data (one record,
   a list, a series, a form, text) and where it is used (app, website, phone, email).
2. Read `$FIRE/skills/fire/screens-index.md` whole (about 10 KB, never truncated): one line for each of the 51 reference
   screens, grouped by surface with its domain-neutral archetype and cross-domain analogies. Read every line — do not
   search it for a word instead, because the right screen is often one whose name you would not have guessed. (You can
   also run `npx fire screen --list`.)
3. Pick the two or three nearest by task and shape, and run `npx fire screen <id>` on each (or read their full entries
   in `$FIRE/skills/fire/screens.md`): it prints `useWhen`, `avoidWhen`, `states`, `sections`, the picture path, and a
   stripped structural HTML outline without loading thousands of lines of demo data.
4. Open its picture with your file reader (`$FIRE/contract/pictures/template/<id>.png`) and look at it. Check the
   regions in order (page head, toolbar, table or sections, foot) and every state you need (`?state=<name>`).
5. Before writing markup, emit a 6-line **Pre-Flight Architecture Block** so layout, states and adaptations are locked upfront:
   - **Surface & look:** `app|website|phone|email` · `theme.json` or look name
   - **Follows:** `<template-id>` (why it fits; runner-up rejected)
   - **Regions:** ordered region stack (e.g., `page-head → toolbar → table[data-stack] → detail sheet`)
   - **Key components:** exact `fd-*` parts from `fire find` / `choose.md` / `recipes.md`
   - **States:** `ready`, `loading`, `empty`, `error`, plus any screen-specific states
   - **Adaptations:** what changes from the reference and why (keep invariants fixed; never invent an unreferenced layout)

Then build the screen fresh in the reference's structure, each part written from Fire's own markup. A reference
screen is read, never copied and edited: its data, names and text are a demo product's.

For an app with several screens, map every screen to its reference first (a table: screen, reference, why) and put
the table where everyone building the app reads it. One page head, one form pattern and one way to show a list for
the whole app.

A public page is composed from website sections: `npx fire screen <id>` and `screens.md` list their sections in order.

## 3. Choose the parts

1. Search by what the part does, in two or three different phrasings:
   `npx fire find "<what it does>" --surface app` (`--kind`, `--data` and `--json` narrow it; `--json` gives each
   result's picture). A "drawer" is a `sheet`, a "pill" is a `badge`, a "wizard" is `steps`.
2. When the search gives nothing close, read the part's family in `$FIRE/skills/fire/parts.md`.
3. Run `npx fire snippet <id> --framework <html|react|vue|lit>` (optionally `--variant <v>`) to get clean,
   framework-ready markup transformed via `spec/export-map.json` along with `useWhen`, `avoidWhen`, `states` and
   `events`, instead of reading a 60 KB docs page. Look at the part's picture too. Never write a part from memory,
   and never use a class that `docs/_ref/CLASSES.md` does not list.

## 4. Build by the rules

Read `$FIRE/AGENT-RULES.md` before the first line and follow it. It is short, and it names the sections of
`GUIDE.md` and `WRITING.md` to read for forms, loading, decisions, a public site and interface text. The rules that
are broken most often:

- No custom CSS, `style` attributes, pixel values or widths in markup. Lay out with Fire's layout parts. In strict module-only or zero-JS CSP frames that drop `fire/boot.js`, add `<html data-fd-preload>` (or `data-fd-preload="css"`) to avoid Chromium link-blue transition flashes.
- Every state is built: empty, loading, error, disabled, and each state the reference screen has that applies to
  yours. Loading keeps the shell and shows a skeleton shaped like the content.
- One primary button per view. A dangerous action is confirmed in place; a reversible one offers Undo.
- Text follows `WRITING.md`: sentence case, a verb on every button, no filler, clichés or fake placeholder data.

## 5. Check before you say it is done

1. `npx fire lint <files> --copy` (or `npx fire lint-copy <files>`) and, if you wrote CSS, `npx fire lint-css <files> --prefix <yours>`. In Fire + Lit consoles using `fire-design/app-shell`, also run `checkScreenContracts`, `checkApiOperationParity` / `checkRestPathParity`, and `runFireLint` from `fire-design/app-shell/testing`. Fix every finding.
2. `npx fire review` opens every screen at 1440 and 375, light and dark, and writes a gallery. Set `"follows": "<template-id>"` on each route in `fire.review.routes` to place the reference screen side by side in the gallery and verify core states with `--states`. Fix every error.
3. Open your screen's picture from the gallery beside the reference screen's picture and compare them region by
   region: the page head, the spacing between regions, where the primary action sits, how the list or form is held.
   A difference you cannot give a reason for is a fault. Then use the keyboard.
4. Report, for each screen, in these words, so nothing is left unsaid:
   - Follows: the reference screen, and what you changed from its structure and why.
   - States built: each one. States the reference has that you left out: each one, and why.
   - Compared with the reference's picture: yes or no. Keyboard: yes or no. Phone width and dark: looked at, or only
     checked by the tools.

## 6. When Fire does not have it

Follow `contributing.md` beside this file. In short: search again, compose from existing parts, and only then build
it to Fire's standard with `x-` classes and file it as an issue on Fire's repository with `fire propose`. The issue
is public, so it carries the component and nothing about the product. Never build a one-off silently, and never
style or override an `fd-` class.

## Working on Fire itself

In Fire's own repository, also read `DESIGN.md` (the contract every part follows) and `HANDOFF.md` (setup and the
release steps). A new part needs its card, a docs specimen, a picture and tests, and must pass `npm run check`.
