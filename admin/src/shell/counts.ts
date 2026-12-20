/**
 * The work waiting, by nav link: open cases beside the queue and pictures waiting beside their checks, so both are seen
 * from every page. Asked every minute and again when the console comes back to the front; a failure only means no
 * number. The total also goes on the installed icon where the system allows a web app a badge.
 */
import { useEffect, useState } from 'react';
import type { ModerationSummary } from '@kurda/shared';
import { api } from '../api';

export interface NavCount {
  count: number;
  urgent: boolean;
  /** What the number counts, for a screen reader: "open", "waiting". */
  what: string;
}

export type NavCounts = Partial<Record<'moderation' | 'picture-checks', NavCount>>;

const EVERY_MS = 60_000;

type BadgingNavigator = Navigator & { setAppBadge?: (count?: number) => Promise<void>; clearAppBadge?: () => Promise<void> };

function setBadge(count: number): void {
  const nav = navigator as BadgingNavigator;
  const done = count > 0 ? nav.setAppBadge?.(count) : nav.clearAppBadge?.();
  // A browser tab rather than an installed app may refuse; the counts in the console stay either way.
  done?.catch(() => undefined);
}

export function useNavCounts(moderator: boolean): NavCounts {
  const [counts, setCounts] = useState<NavCounts>({});
  useEffect(() => {
    if (!moderator) return;
    let alive = true;
    const load = (): void => {
      if (document.hidden) return;
      // A count kept fresh on its own is not someone using the console, so it never holds off the idle lock.
      void api<ModerationSummary>('/admin/moderation/summary', { background: true })
        .then((s) => {
          if (!alive) return;
          const pictures = s.picturesWaiting ?? 0;
          setCounts({
            moderation: { count: s.open, urgent: s.slaBreaches > 0 || s.byPriority[0] > 0, what: 'open' },
            // A child-safety hit among them makes the number urgent, as an urgent case does the queue's. An API from
            // before pictures were counted sends neither.
            'picture-checks': { count: pictures, urgent: (s.picturesUrgent ?? 0) > 0, what: 'waiting' },
          });
          setBadge(s.open + pictures);
        })
        .catch(() => undefined);
    };
    load();
    const timer = window.setInterval(load, EVERY_MS);
    document.addEventListener('visibilitychange', load);
    return () => {
      alive = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', load);
      setBadge(0);
    };
  }, [moderator]);
  return counts;
}
