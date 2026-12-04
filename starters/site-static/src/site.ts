// Fire's styles first, transitions, then the theme generated from theme.json (spec H3).
import 'fire-design/css';
import 'fire-design/transitions.css';
import './fire-theme.css';

// Fire's behaviours (delegated listeners, icon sprite, site header/pricing/compare, docs shell, code blocks).
import { init, site } from 'fire-design';

/**
 * Shared site initialization for static multi-page HTML entries (index.html, pricing.html, docs.html).
 * The header and footer are authored statically in each page for SEO and zero layout shift; this script
 * initialises Fire behaviours, syncs the active nav link, and supports `?state=yearly` on pricing.
 */
export function initSite(root: ParentNode = document): void {
  init(root);

  const page = document.body.dataset.page;
  if (page) {
    for (const link of root.querySelectorAll<HTMLAnchorElement>('.fd-site-header-link[data-nav]')) {
      if (link.dataset.nav === page) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
  }

  // Support `?state=yearly` on pricing.html to open with yearly billing selected.
  const plans = document.getElementById('plans');
  if (plans && new URLSearchParams(window.location.search).get('state') === 'yearly') {
    for (const item of document.querySelectorAll<HTMLElement>('#period .fd-segmented-item')) {
      item.setAttribute('aria-checked', String(item.dataset.value === 'yearly'));
    }
    site.setPeriod(plans, 'yearly', { silent: true });
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => initSite(), { once: true });
} else {
  initSite();
}
