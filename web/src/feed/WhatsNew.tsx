import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { Avatar } from '../components/Avatar';
import { useT } from '../i18n/I18nProvider';
import { playsMotion } from '../lib/motion';
import { useParentalOff } from '../parental/ParentalNote';
import { useAccountHeld } from '../reports/HeldNotice';
import { useCompose } from './compose';

/** The grey prompts the row rolls through, starting with the plain question. */
export const PROMPTS = ['whatsNew.p1', 'whatsNew.p2', 'whatsNew.p3', 'whatsNew.p4', 'whatsNew.p5', 'whatsNew.p6'] as const;

/** How long each prompt stays before the next rolls in. */
export const PROMPT_MS = 4200;

/**
 * The top of the wall: your picture and name over a grey "What’s new?" that rolls on to a few livelier asks while it
 * is in sight. Pressing it opens the composer with the prompt then showing as its placeholder. It rolls only while
 * seen and the tab is in front, never with reduced motion, and is left out for anyone who cannot post.
 */
export function WhatsNew(): React.JSX.Element | null {
  const { status, user } = useAuth();
  const held = useAccountHeld();
  const postsOff = useParentalOff('posts');
  if (status !== 'signedIn' || !user || held || postsOff) return null;
  return <Row username={user.username} avatarUrl={user.avatarUrl ?? null} />;
}

function Row({ username, avatarUrl }: { username: string; avatarUrl: string | null }): React.JSX.Element {
  const t = useT();
  const compose = useCompose();
  const [at, setAt] = useState(0);
  const [leaving, setLeaving] = useState<number | null>(null);
  const ref = useRef<HTMLButtonElement>(null);
  const showing = useRef(at);
  showing.current = at;
  useRolling(ref, () => {
    const from = showing.current;
    setLeaving(from);
    setAt((from + 1) % PROMPTS.length);
  });
  const prompt = t(PROMPTS[at]!);
  return (
    <button
      ref={ref}
      type="button"
      className="whatsnew"
      aria-haspopup="dialog"
      aria-label={t('whatsNew.p1')}
      onPointerEnter={compose.preload}
      onFocus={compose.preload}
      onClick={() => compose.open({ prompt })}
    >
      <Avatar url={avatarUrl} glyphSize={22} />
      <span className="whatsnew-text" aria-hidden="true">
        <span className="whatsnew-name" dir="auto">
          {username}
        </span>
        <span className="whatsnew-roll">
          {leaving !== null && (
            <span key={`out-${leaving}`} className="whatsnew-line is-leaving" onAnimationEnd={() => setLeaving(null)}>
              {t(PROMPTS[leaving]!)}
            </span>
          )}
          <span key={`in-${at}`} className={`whatsnew-line${leaving !== null ? ' is-coming' : ''}`} dir="auto">
            {prompt}
          </span>
        </span>
      </span>
    </button>
  );
}

/** Calls `next` every `PROMPT_MS` while `ref` is on screen and the tab is in front, if this browser plays motion. */
function useRolling(ref: React.RefObject<HTMLElement | null>, next: () => void): void {
  const step = useRef(next);
  step.current = next;
  useEffect(() => {
    const el = ref.current;
    if (!el || !playsMotion()) return;
    let seen = typeof IntersectionObserver === 'undefined';
    let timer = 0;
    const plan = (): void => {
      window.clearInterval(timer);
      timer = 0;
      if (seen && document.visibilityState === 'visible') timer = window.setInterval(() => step.current(), PROMPT_MS);
    };
    const watch = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(([entry]) => {
      seen = Boolean(entry?.isIntersecting);
      plan();
    });
    watch?.observe(el);
    document.addEventListener('visibilitychange', plan);
    plan();
    return () => {
      window.clearInterval(timer);
      watch?.disconnect();
      document.removeEventListener('visibilitychange', plan);
    };
  }, [ref]);
}
