// Stable layout slot for mounted export screens (spec/EXPORT.md, #31).
// External tools can replace this file (for example, to render `{children}` bare without AppShell)
// without patching app/layout.tsx or proxy.ts.
export { AppShell as ExportSlot } from './app-shell';
