// Fire's stylesheet first, then the look generated from theme.json (spec H3), then our minimal focus rule.
import 'fire-design/css';
import './fire-theme.css';
import './app.css';

// Register Fire's custom elements (fd-icon, fd-chart, fd-code, fd-texture) before React renders (spec C1).
import 'fire-design/elements';

// Fire's delegated behaviours and initial document enhancement.
import 'fire-design';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';

const rootEl = document.getElementById('root');
if (!rootEl) throw new Error('Missing #root mount element');

// The first screen replaces index.html's first-load skeleton in one frame; keep its own skeletons immediate.
rootEl.style.setProperty('--fd-skeleton-delay', '0s');

createRoot(rootEl).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
