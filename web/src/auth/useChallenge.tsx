import { useCallback, useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n/I18nProvider';
import { challengeSiteKey, loadChallenge, widgetLanguage, type ChallengeAction, type ChallengeWidget } from './challenge';

/** How long a form waits for a token the check has not handed over yet, and longer while it waits for a tick. */
const WAIT_MS = 15_000;
const ASK_MS = 120_000;

export interface Challenge {
  /** The widget's place in the form, above its button. It takes no room unless the check wants a tick. */
  box: React.JSX.Element | null;
  /** A token for one request, waited for if needed; null with no check here, or none to be had, and the server decides. */
  token(): Promise<string | null>;
  /** After each request: a token works once, so the next try gets a fresh one. */
  spend(): void;
  /** The check could not run in this browser, which is what a refusal then most likely comes from. */
  failed: boolean;
  /** This form shows the check at all: a site key, and the form wants it now. */
  present: boolean;
}

/**
 * The check for one form (auth/challenge.ts), solved in the background from the moment `active` is set, so the token
 * is usually ready by the time the form is sent. Without a site key in this build it does nothing at all.
 */
export function useChallenge(action: ChallengeAction, active = true): Challenge {
  const key = challengeSiteKey();
  const on = active && key !== null;
  const { locale } = useI18n();
  const host = useRef<HTMLDivElement | null>(null);
  const widget = useRef<{ api: ChallengeWidget; id: string } | null>(null);
  const current = useRef<string | null>(null);
  const waiting = useRef(new Set<(token: string | null) => void>());
  const asking = useRef(false);
  const broken = useRef(false);
  const [shown, setShown] = useState(false);
  const [failed, setFailed] = useState(false);

  const settle = useCallback((token: string | null) => {
    for (const resolve of waiting.current) resolve(token);
    waiting.current.clear();
  }, []);

  const fail = useCallback(() => {
    current.current = null;
    broken.current = true;
    setFailed(true);
    settle(null);
  }, [settle]);

  useEffect(() => {
    if (!on || !key) return;
    let gone = false;
    broken.current = false;
    setFailed(false);
    void loadChallenge().then((api) => {
      if (gone) return;
      if (!api || !host.current) return fail();
      try {
        const id = api.render(host.current, {
          sitekey: key,
          action,
          // Out of sight unless it wants a tick, and then in the site's own scheme and the reader's language.
          appearance: 'interaction-only',
          theme: document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark',
          language: widgetLanguage(locale),
          size: 'flexible',
          callback: (token: string) => {
            current.current = token;
            broken.current = false;
            setFailed(false);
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
  }, [on, key, action, locale, settle, fail]);

  const token = useCallback((): Promise<string | null> => {
    if (!on) return Promise.resolve(null);
    if (current.current) return Promise.resolve(current.current);
    if (broken.current) return Promise.resolve(null);
    return new Promise((resolve) => {
      let extended = false;
      const done = (value: string | null): void => {
        window.clearTimeout(timer);
        waiting.current.delete(done);
        resolve(value);
      };
      // A check that is waiting for a tick gets the time a person needs; one that is merely slow does not.
      const expire = (): void => {
        if (!asking.current || extended) return done(null);
        extended = true;
        timer = window.setTimeout(expire, ASK_MS);
      };
      let timer = window.setTimeout(expire, WAIT_MS);
      waiting.current.add(done);
    });
  }, [on]);

  const spend = useCallback(() => {
    current.current = null;
    const placed = widget.current;
    if (placed) placed.api.reset(placed.id);
  }, []);

  const box = on ? <div ref={host} className={shown ? 'challenge challenge--asking' : 'challenge'} data-testid="challenge" /> : null;
  return { box, token, spend, failed, present: on };
}
