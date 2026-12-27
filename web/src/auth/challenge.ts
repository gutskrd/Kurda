/**
 * The check that keeps automated sign-ups out: a widget run by the network company that serves the site, which proves
 * a person is at the browser and hands the form a one-use token for the server to confirm (api/src/auth/captcha.ts).
 * Its script is fetched only by a form that needs it; the phone app shows the same check from public/challenge.html.
 */

/** The public half of the key pair, the server holding the private half as TURNSTILE_SECRET. Public by design. */
export const SITE_KEY = '0x4AAAAAAGySnWPUvmes97Ur';

/** The widget's script; the content policy (public/_headers, src/worker.ts) allows this host and nothing else new. */
export const CHALLENGE_SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

/** How long the script may take to arrive before the form goes on without it and the server decides. */
const LOAD_MS = 12_000;

/** What a form tells the server the token was for, shown beside it in the check's own reports. */
export type ChallengeAction = 'signup' | 'claim' | 'reset' | 'login' | 'notice' | 'lesson';

/** The part of the widget's interface this site uses. */
export interface ChallengeWidget {
  render(host: HTMLElement, options: Record<string, unknown>): string | undefined;
  reset(id: string): void;
  remove(id: string): void;
}

declare global {
  interface Window {
    turnstile?: ChallengeWidget;
  }
}

/**
 * The site key this build shows the check with: a configured one, else the site's own in a production build. Builds for
 * development and tests have none, so their forms send no token, which a server without the secret takes.
 */
export function challengeSiteKey(env: { VITE_TURNSTILE_SITE_KEY?: string; PROD?: boolean } = import.meta.env): string | null {
  const key = env.VITE_TURNSTILE_SITE_KEY?.trim();
  if (key) return key;
  return env.PROD ? SITE_KEY : null;
}

/** The widget's languages that this site also speaks; for Kurdish it follows the browser, which it may know. */
const WIDGET_LANGUAGES = new Set(['en', 'ar', 'fa', 'tr', 'de', 'fr', 'es', 'nl', 'sv']);

export function widgetLanguage(locale: string): string {
  return WIDGET_LANGUAGES.has(locale) ? locale : 'auto';
}

let loading: Promise<ChallengeWidget | null> | null = null;

/** The widget, its script fetched once per page; null when it cannot be had, and the next form asks again. */
export function loadChallenge(): Promise<ChallengeWidget | null> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  loading ??= new Promise<ChallengeWidget | null>((resolve) => {
    const script = document.createElement('script');
    const done = (widget: ChallengeWidget | null): void => {
      window.clearTimeout(timer);
      if (!widget) {
        script.remove();
        loading = null;
      }
      resolve(widget);
    };
    const timer = window.setTimeout(() => done(null), LOAD_MS);
    script.src = CHALLENGE_SCRIPT;
    script.async = true;
    script.onload = () => done(window.turnstile ?? null);
    script.onerror = () => done(null);
    document.head.appendChild(script);
  });
  return loading;
}
