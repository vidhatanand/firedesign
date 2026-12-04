## Interface: the Fire design system

- For any interface work, use the `fire` skill if you have it; otherwise read and follow `node_modules/fire-design/AGENT-RULES.md` and `node_modules/fire-design/spec/EXPORT.md` first.
- Fire is installed in `node_modules/fire-design` and copied into `public/fire` by `scripts/prepare.mjs`. Never edit either.
- Every screen follows a Fire reference screen (`overview`, `agent`, `settings`). Say which one before you build.
- In React JSX, follow `spec/EXPORT.md`: use `className`, `htmlFor`, `data-block=""` (never bare boolean `data-*`), `popover=""`, `popoverTarget`, `<FireIcon icon="..." />` (never `<i data-icon>`), `.fd-table-wrap > .fd-table-scroll > table`, `useFire` / `useFireEvent`, and zero `style={...}` props.
- When Fire has nothing close, build to Fire's standard with `x-` classes in `src/fire-local.css`, and file it as an issue on Fire's repository with `npx fire propose`. Nothing about this product goes in one.
