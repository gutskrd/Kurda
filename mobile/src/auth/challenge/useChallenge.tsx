import { useCallback, useEffect, useRef, useState } from 'react';
import { useI18n } from '../../i18n/I18nContext';
import { CHALLENGE_RUNS, ChallengeView } from './ChallengeView';
import type { ChallengeAction, ChallengeMessage } from './page';

/** How long a step waits for a token the check has not handed over yet, and longer while it waits for a tap. */
const WAIT_MS = 15_000;
const ASK_MS = 120_000;

export interface Challenge {
  /** The check's place in the step, above its foot. It takes no room unless the check wants a tap. */
  view: React.JSX.Element | null;
  /** A token for one request, waited for if needed; null with no check here, or none to be had, and the server decides. */
  token(): Promise<string | null>;
  /** After each request: a token works once, so the next try gets a fresh check. */
  spend(): void;
  /** The check could not run on this phone, which is what a refusal then most likely comes from. */
  failed: boolean;
  /** This step runs the check at all: the phone build, and the step wants it now. */
  present: boolean;
}

/**
 * The human check for one step (page.ts), solved in the background from the moment `active` is set, so the token is
 * usually ready by the time the step is sent. `dark` follows the sheet it sits on, so a tick box matches it.
 */
export function useChallenge(action: ChallengeAction, { active = true, dark = true }: { active?: boolean; dark?: boolean } = {}): Challenge {
  const on = active && CHALLENGE_RUNS;
  const { locale } = useI18n();
  const current = useRef<string | null>(null);
  const waiting = useRef(new Set<(token: string | null) => void>());
  const asking = useRef(false);
  const broken = useRef(false);
  const [shown, setShown] = useState(false);
  const [failed, setFailed] = useState(false);
  // A fresh page after each request, as its token is spent.
  const [round, setRound] = useState(0);

  const settle = useCallback((token: string | null) => {
    for (const resolve of waiting.current) resolve(token);
    waiting.current.clear();
  }, []);

  const hear = useCallback(
    (message: ChallengeMessage) => {
      switch (message.kind) {
        case 'token':
          current.current = message.token;
          broken.current = false;
          setFailed(false);
          settle(message.token);
          return;
        case 'expired':
          current.current = null;
          return;
        case 'error':
          current.current = null;
          broken.current = true;
          setFailed(true);
          settle(null);
          return;
        case 'ask':
          asking.current = true;
          setShown(true);
          return;
        case 'asked':
          asking.current = false;
          setShown(false);
          return;
      }
    },
    [settle],
  );

  // Each page starts afresh; whatever waited on the last one has its answer.
  useEffect(() => {
    if (!on) return;
    broken.current = false;
    return () => {
      current.current = null;
      asking.current = false;
      setShown(false);
      settle(null);
    };
  }, [on, round, action, locale, dark, settle]);

  const token = useCallback((): Promise<string | null> => {
    if (!on) return Promise.resolve(null);
    if (current.current) return Promise.resolve(current.current);
    if (broken.current) return Promise.resolve(null);
    return new Promise((resolve) => {
      let extended = false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const done = (value: string | null): void => {
        clearTimeout(timer);
        waiting.current.delete(done);
        resolve(value);
      };
      // A check that is waiting for a tap gets the time a person needs; one that is merely slow does not.
      const expire = (): void => {
        if (!asking.current || extended) return done(null);
        extended = true;
        timer = setTimeout(expire, ASK_MS);
      };
      timer = setTimeout(expire, WAIT_MS);
      waiting.current.add(done);
    });
  }, [on]);

  const spend = useCallback(() => {
    current.current = null;
    setFailed(false);
    setRound((r) => r + 1);
  }, []);

  const view = on ? <ChallengeView key={round} action={action} locale={locale} dark={dark} shown={shown} onMessage={hear} /> : null;
  return { view, token, spend, failed, present: on };
}
