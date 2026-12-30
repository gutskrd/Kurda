import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { preloadCatalogue } from './i18n/catalogues';
import { installPressFeedback } from './lib/press';
import { forgetOldSession } from './lib/oldSession';
import { Landing } from './pages/firstPages';
import { isRegionClosed } from './region/closed';
import './styles/tokens.css';
import './styles/base.css';
import './styles/ui.css';
import './styles/layout.css';
import './styles/pages.css';
import './styles/documents.css';
// Each control's touch reach, after every control's own rules (lib/reach.ts).
import './styles/reach.css';

const root = document.getElementById('root');
if (!root) throw new Error('root element missing');
/*
 * The front page arrives already drawn (scripts/prerender.ts), for readers that never run this; the site draws every page
 * afresh over it. Anywhere else the edge empties it first; should it ever not, it is never shown under another address.
 */
if (root.hasAttribute('data-prerendered')) {
  if (root.getAttribute('data-prerendered') !== window.location.pathname) root.replaceChildren();
  root.removeAttribute('data-prerendered');
}

// A button shows pressed only for a real press, never for a scrolling finger (lib/press.ts).
installPressFeedback();
forgetOldSession();
// In development, `?show-reach` tints each control's touch area (styles/reach.css).
if (import.meta.env.DEV && new URLSearchParams(window.location.search).has('show-reach')) document.documentElement.classList.add('show-reach');

/*
 * No catalogue ships in the entry chunk, so the reader's is fetched before the first render; rendering first would show
 * each message's key. A visitor opening the front page fetches only its slice of the language, and the rest follows.
 * `preloadCatalogue` falls back to English rather than rejecting. The front page itself is waited for too, so it never
 * flashes a placeholder over the page drawn ahead; one that fails to arrive is left for the router to meet. Where Hevalo
 * is not offered the notice is all that is drawn (region/).
 */
const front = window.location.pathname === '/' && !isRegionClosed();
void Promise.all([preloadCatalogue({ front }), front ? Landing.load().catch(() => undefined) : undefined]).then(() => {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
});
