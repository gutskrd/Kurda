import type { TogetherView } from '@kurda/shared';
import { lastSeen } from '../api/lastSeen';

type Circle = TogetherView['circles'][number];

/** What learning together's card on Learn has to say. */
export interface TogetherNews {
  /** The ask to answer: by whom, null where their name is not known. */
  asked: { by: string | null } | null;
  /** What is being built, or stands finished. */
  work: NonNullable<Circle['work']> | null;
  /** Whether a friend's milestone waits for a cheer. */
  uncheered: boolean;
}

/** What the card says of this, or null when there is nothing to see. */
export function newsOf(view: TogetherView): TogetherNews | null {
  const asked = view.circles.find((c) => c.asked);
  const mine = view.circles.filter((c) => !c.asked);
  const uncheered = view.milestones.some((m) => m.mine === null);
  if (!asked && mine.length === 0 && !uncheered) return null;
  // What waits for the learner comes first: a finished work, then a pick to make, then whatever is being built.
  const first = mine.find((c) => c.work?.built) ?? mine.find((c) => c.work && !c.work.kind) ?? mine.find((c) => c.work);
  return { asked: asked ? { by: asked.askedBy ?? null } : null, work: first?.work ?? null, uncheered };
}

/** The card as it last stood on this phone, or that there was none, so that the road under it need not wait for it. */
export const lastNews = lastSeen<{ news: TogetherNews | null }>('hevalo_together_last_v1', (kept) => {
  const { news } = kept as { news?: TogetherNews | null };
  if (news === null) return { news };
  return typeof news === 'object' && typeof news.uncheered === 'boolean' ? { news } : null;
});
