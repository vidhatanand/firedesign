## Interface: the Fire design system

- For any interface work, use the `fire` skill if you have it; otherwise read and follow `node_modules/fire-design/AGENT-RULES.md` first. It names the other files to read.
- Fire is installed in `node_modules/fire-design` and copied into `public/fire` by `scripts/prepare.mjs`. Never edit either.
- Every page follows a Fire reference screen (`site-home`, `site-pricing`, `docs-guide` + `docs-shell-static`). Say which one before you build.
- Declare `data-fd-surface="website"` on `<html>`, never write raw `style` attributes or raw `px` values, and give every `<img>` `alt`, `width` and `height`.
- When Fire has nothing close, build to Fire's standard with `x-` classes in `src/fire-local.css`, and file it as an issue on Fire's repository with `npx fire propose`. Nothing about this product goes in one.
