// Stable /export route slot (spec/EXPORT.md, #31).
// External export tools can overwrite this page (along with app/export.css and app/export-slot.tsx)
// to render generated Fire screens under Next's strict CSP layout without patching app/layout.tsx.
import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Export · Ember' };

export default function ExportPage() {
  return (
    <main className="fd-page" id="main" tabIndex={-1}>
      <div className="fd-frame">
        <div className="fd-page-head">
          <h1 className="fd-h1">Export slot</h1>
          <p className="fd-sub">Replace app/export/page.tsx to render a generated screen at /export.</p>
        </div>
      </div>
    </main>
  );
}
