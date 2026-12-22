import { useCallback, useEffect, useRef, useState } from 'react';
import { scriptUrl } from './trusted-types';

/**
 * The human check the server asks a sign-in for after a few misses (api/src/auth/service.ts), and always for a reset
 * link: the same widget and public key as the website's (web/src/auth/challenge.ts), run here in the background while
 * the password is typed, so its one-use token is ready when the form is sent. Out of sight unless it wants a tick.
 */

/** The public half of the key pair, the server holding the private half as TURNSTILE_SECRET. Public by design. */
export const SITE_KEY = '0x4AAAAAAGySnWPUvmes97Ur';

/** The widget's script; the content policy (public/_headers) allows this host for scripts and frames. */
export const CHALLENGE_SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

/** How long the script may take to arrive, how long a form waits for a token, and longer while a tick is wanted. */
const LOAD_MS = 12_000;
const WAIT_MS = 15_000;
const ASK_MS = 120_000;

/** The part of the widget's interface the console uses. */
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

/** The key this build shows the check with: a configured one, else the site's own in a production build; none in tests. */
export function challengeSiteKey(env: { VITE_TURNSTILE_SITE_KEY?: string; PROD?: boolean } = import.meta.env): string | null {
  const key = env.VITE_TURNSTILE_SITE_KEY?.trim();
  if (key) return key;
  return env.PROD ? SITE_KEY : null;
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
    script.src = scriptUrl(CHALLENGE_SCRIPT);
    script.async = true;
    script.onload = () => done(window.turnstile ?? null);
    script.onerror = () => done(null);
    document.head.appendChild(script);
  });
  return loading;
}

export interface Challenge {
  /** The widget's place in the form, above its button; it takes no room unless the check wants a tick. */
  box: React.JSX.Element | null;
  /** A token for one request, waited for if needed; null with no check in this build or none to be had. */
  token(): Promise<string | null>;
  /** After each request: a token works once, so the next try gets a fresh one. */
  spend(): void;
  /** This build shows the check, so a missing token means it could not run in this browser. */
  present: boolean;
}

/** The check for one form, solved from the moment it is on screen. Without a site key in this build it does nothing. */
export function useChallenge(action: string): Challenge {
  const key = challengeSiteKey();
  const host = useRef<HTMLDivElement | null>(null);
  const widget = useRef<{ api: ChallengeWidget; id: string } | null>(null);
  const current = useRef<string | null>(null);
  const waiting = useRef(new Set<(token: string | null) => void>());
  const asking = useRef(false);
  const broken = useRef(false);
  const [shown, setShown] = useState(false);

  const settle = useCallback((token: string | null) => {
    for (const resolve of waiting.current) resolve(token);
    waiting.current.clear();
  }, []);

  const fail = useCallback(() => {
    current.current = null;
    broken.current = true;
    settle(null);
  }, [settle]);

  useEffect(() => {
    if (!key) return;
    let gone = false;
    broken.current = false;
    void loadChallenge().then((api) => {
      if (gone) return;
      if (!api || !host.current) return fail();
      try {
        const id = api.render(host.current, {
          sitekey: key,
          action,
          appearance: 'interaction-only',
          theme: 'dark',
          language: 'en',
          size: 'flexible',
          callback: (token: string) => {
            current.current = token;
            broken.current = false;
            settle(token);
          },
          'expired-callback': () => {
            current.current = null;
          },
          'error-callback': () => {
            fail();
            // Handled here, so the widget retries by itself rather than throwing.
            return true;
          },
          'before-interactive-callback': () => {
            asking.current = true;
            setShown(true);
          },
          'after-interactive-callback': () => {
            asking.current = false;
            setShown(false);
          },
        });
        if (id) widget.current = { api, id };
        else fail();
      } catch {
        fail();
      }
    });
    return () => {
      gone = true;
      const placed = widget.current;
      widget.current = null;
      current.current = null;
      asking.current = false;
      setShown(false);
      settle(null);
      if (placed) placed.api.remove(placed.id);
    };
  }, [key, action, settle, fail]);

  const token = useCallback((): Promise<string | null> => {
    if (!key) return Promise.resolve(null);
    if (current.current) return Promise.resolve(current.current);
    if (broken.current) return Promise.resolve(null);
    return new Promise((resolve) => {
      let extended = false;
      const done = (value: string | null): void => {
        window.clearTimeout(timer);
        waiting.current.delete(done);
        resolve(value);
      };
      // A check waiting for a tick gets the time a person needs; one that is merely slow does not.
      const expire = (): void => {
        if (!asking.current || extended) return done(null);
        extended = true;
        timer = window.setTimeout(expire, ASK_MS);
      };
      let timer = window.setTimeout(expire, WAIT_MS);
      waiting.current.add(done);
    });
  }, [key]);

  const spend = useCallback(() => {
    current.current = null;
    const placed = widget.current;
    if (placed) placed.api.reset(placed.id);
  }, []);

  const box = key ? <div ref={host} className={shown ? 'challenge challenge--asking' : 'challenge'} data-testid="challenge" /> : null;
  return { box, token, spend, present: key !== null };
}
