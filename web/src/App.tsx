import { lazy } from 'react';
import { BrowserRouter, Route, Routes, type Location } from 'react-router-dom';
import { MarketingLayout } from './layouts/MarketingLayout';
import { AuthLayout } from './layouts/AuthLayout';
import { Landing } from './pages/firstPages';
// The front page's sheets ship with the site's own, since its copy drawn ahead (scripts/prerender.ts) shows before any code runs.
import './landing/soon.css';
import './landing/landing.css';
import { NotFound } from './pages/NotFound';
import { RegionGate } from './region/RegionGate';
import { I18nProvider } from './i18n/I18nProvider';
import { useHeldLocation } from './i18n/heldLocation';

/*
 * hevalo.app: what Hevalo is, the legal pages, and the few pages an email or a shared link opens. Hevalo itself is the
 * phone app. Every page but the small not-found one loads when first visited; the front page is drawn in the first frame
 * (pages/firstPages.ts). The `then(m => ({ default: m.X }))` is what `lazy` needs for named exports, written out because
 * the import specifier must stay a literal for the bundler.
 */
const About = lazy(() => import('./pages/About').then((m) => ({ default: m.About })));
const CopyrightPage = lazy(() => import('./copyright/CopyrightPage').then((m) => ({ default: m.CopyrightPage })));
const FamilyChildLink = lazy(() => import('./pages/FamilyChildLink').then((m) => ({ default: m.FamilyChildLink })));
const Faq = lazy(() => import('./pages/Faq').then((m) => ({ default: m.Faq })));
const ForgotPassword = lazy(() => import('./pages/ForgotPassword').then((m) => ({ default: m.ForgotPassword })));
const HowHevaloTeaches = lazy(() => import('./pages/HowHevaloTeaches').then((m) => ({ default: m.HowHevaloTeaches })));
const InTheApp = lazy(() => import('./pages/InTheApp').then((m) => ({ default: m.InTheApp })));
const InvitePage = lazy(() => import('./play/InvitePage').then((m) => ({ default: m.InvitePage })));
const Privacy = lazy(() => import('./pages/Privacy').then((m) => ({ default: m.Privacy })));
const ResetPassword = lazy(() => import('./pages/ResetPassword').then((m) => ({ default: m.ResetPassword })));
const Terms = lazy(() => import('./pages/Terms').then((m) => ({ default: m.Terms })));
const WinPage = lazy(() => import('./share/WinPage').then((m) => ({ default: m.WinPage })));

/**
 * Addresses of places inside the app: what the phone shares (a post, a profile, a riddle, a friend code), and everything
 * Hevalo had while it was used in the browser. Each opens the same place in the app (pages/InTheApp.tsx).
 */
export const APP_PATHS = [
  '/app/*',
  '/add/:id',
  '/login',
  '/register',
  '/start',
  '/try/*',
  '/verify-email',
  '/games',
  '/lesson/:id',
  '/poems',
  '/search',
  '/stories',
] as const;

/** The routes, holding the front page while the rest of its language is on the way (i18n/heldLocation.ts). */
function DrawnRoutes(): React.JSX.Element {
  return <SiteRoutes location={useHeldLocation()} />;
}

/** Every address the site answers and what it draws. Given a `location`, it draws that address instead of the router's. */
export function SiteRoutes({ location }: { location?: Location } = {}): React.JSX.Element {
  return (
    <Routes location={location}>
      <Route element={<MarketingLayout />}>
        <Route path="/" element={<Landing />} />
        <Route path="/about" element={<About />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/terms" element={<Terms />} />
        {/* Copyright notices from anyone. */}
        <Route path="/copyright" element={<CopyrightPage />} />
        <Route path="/faq" element={<Faq />} />
        {/* What the lessons are built on, with the studies; see teaching/principles.ts. */}
        <Route path="/how-hevalo-teaches" element={<HowHevaloTeaches />} />
        {/* A game's invite link: what it is and the way in (shared join-link.ts). */}
        <Route path="/join/:game/:code" element={<InvitePage />} />
        {/* A shared win: the postcard its link was drawn with (shared win-link.ts). */}
        <Route path="/win/:kind" element={<WinPage />} />
        <Route path="/win/:kind/:detail" element={<WinPage />} />
        {APP_PATHS.map((path) => (
          <Route key={path} path={path} element={<InTheApp />} />
        ))}
        <Route path="*" element={<NotFound />} />
      </Route>

      {/* Where the links in Hevalo's emails land, each with its token in the query. */}
      <Route element={<AuthLayout />}>
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        {/* A parent's emails about a child's profile: delete it, or keep an unused one. */}
        <Route path="/family/child" element={<FamilyChildLink />} />
      </Route>
    </Routes>
  );
}

export function App(): React.JSX.Element {
  return <Site Router={BrowserRouter} />;
}

/** The site inside the router it is given: the browser's own, or a fixed address when a page is rendered ahead (prerender/). */
export function Site({ Router }: { Router: (props: { children: React.ReactNode }) => React.JSX.Element }): React.JSX.Element {
  return (
    <I18nProvider>
      <Router>
        {/* Where Hevalo is not offered, only the legal pages open (region/). */}
        <RegionGate>
          <DrawnRoutes />
        </RegionGate>
      </Router>
    </I18nProvider>
  );
}
