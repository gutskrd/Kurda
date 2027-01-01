import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { preloadCatalogue } from './i18n/catalogues';
import { startTheme, watchSystemTheme } from './theme/theme';
import { startArtOverrides } from './art/overrides';
import { installPressFeedback } from './lib/press';
import { listenForPresses } from './lib/haptics';
import { watchOpeners } from './lib/opener';
import { unlockOnFirstTap } from './lib/sound';
import { preloadParts, whenPageSettles } from './lib/lazyPart';
import { warmLinksOnIntent, warmPlaces, warmRoute } from './lib/routeWarmup';
import { firstPageAt } from './pages/firstPages';
import { createTokenStorage } from './lib/tokenStorage';
import { startEarlyAnswers } from './lib/earlyAnswers';
import { isRegionClosed } from './region/closed';
/*
 * The sheets every page and the shared chrome draw with. A page's own sheet comes with its code: the letters and words
 * (words/sheets.ts), the stories and games together, the keyboard and the picture editor.
 */
import './styles/tokens.css';
import './styles/base.css';
import './styles/ui.css';
import './styles/layout.css';
import './styles/pages.css';
import './styles/feed.css';
import './styles/filter.css';
import './styles/rail.css';
import './styles/product.css';
import './styles/profile.css';
import './styles/learn.css';
import './styles/marketing.css';
// A ticket: the shape every invitation takes (ui/Ticket.tsx).
import './styles/ticket.css';
// Playing with friends: invites, the banner, game cards, playing again.
import './styles/play.css';
// Gifts in chat, reporting, account standing.
import './styles/social.css';
import './styles/settings.css';
import './styles/feedback.css';
import './styles/ranks.css';
// How things move: presses, answers, bars, lists arriving, sheets, celebrations.
import './styles/motion.css';
// The shell's newer parts: the top bar and its menu, the bell, the five places' pages.
import './styles/shell.css';
// Glass on the floating chrome, after the shell's own fills.
import './styles/glass.css';
// Each control's touch reach, after every control's own rules (lib/reach.ts).
import './styles/reach.css';
// The screens in place of the app: Hevalo offline, or not offered where the visitor is.
import './styles/maintenance.css';

const root = document.getElementById('root');
if (!root) throw new Error('root element missing');
/*
 * The front page arrives already drawn (scripts/prerender.ts), for readers that never run this; the app draws every page
 * afresh over it. Anywhere else the edge empties it first; should it ever not, it is never shown under another address.
 */
if (root.hasAttribute('data-prerendered') && root.getAttribute('data-prerendered') !== window.location.pathname) {
  root.replaceChildren();
  root.removeAttribute('data-prerendered');
}

/* The colour scheme is set before anything is drawn, so someone who chose light never sees a dark first frame. */
startTheme();
watchSystemTheme();

/*
 * The admin's replacements for built-in art (badges, emblems, frames, default avatars), fetched now so they are usually
 * in hand by the first render; until then the last cached list or the built-in art is drawn.
 */
startArtOverrides();
// A button shows pressed only for a real press, never for a scrolling finger (lib/press.ts).
installPressFeedback();
listenForPresses();
// The last press's position, so a dialog can grow out of its opener (lib/opener.ts).
watchOpeners();
// So a lesson's line can play on its turn without its own tap, Safari included (lib/sound.ts).
unlockOnFirstTap();
// In development, `?show-reach` tints each control's touch area (styles/reach.css).
if (import.meta.env.DEV && new URLSearchParams(window.location.search).has('show-reach')) document.documentElement.classList.add('show-reach');

/*
 * The page's own code is fetched alongside the session check and the catalogue rather than after them; a link's page as
 * it is reached for; and once the page has settled, for an account, the parts behind its buttons and the other places.
 */
const session = (() => {
  try {
    return createTokenStorage().get();
  } catch {
    // Storage the browser has blocked holds no session to start with.
    return null;
  }
})();
// Where Hevalo is not offered the notice is all that is drawn, so nothing is fetched ahead for the page (region/).
const closed = isRegionClosed();
// A signed-in page's first questions are asked now, with the session check, instead of after it (lib/earlyAnswers.ts).
if (!closed) {
  startEarlyAnswers(window.location.pathname, session?.accessToken);
  warmRoute(window.location.pathname);
}
warmLinksOnIntent();
// The composer, chats and the like are for an account, so a visitor fetches one only on opening it.
if (session && !closed) {
  whenPageSettles(() => {
    preloadParts();
    warmPlaces();
  });
}

/*
 * No catalogue ships in the entry chunk, so the reader's is fetched before the first render; rendering first would show
 * each message's key. A visitor opening the front page fetches only its slice of the language, and the rest follows.
 * `preloadCatalogue` falls back to English rather than rejecting. The front page and the wall are waited for too, so
 * they never flash a placeholder over the page drawn ahead; one that fails to arrive is left for the router to meet.
 */
const firstPage = closed ? undefined : firstPageAt(window.location.pathname)?.load().catch(() => undefined);
void Promise.all([preloadCatalogue({ front: window.location.pathname === '/' && !session && !closed }), firstPage]).then(() => {
  // From here the page is the app's own: public/language.js puts nothing more into it, and it waits for no words.
  root.removeAttribute('data-prerendered');
  document.documentElement.classList.remove('fp-waits');
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
});
