import { Suspense, lazy, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { howManyComments } from '../comments/howMany';
import { canGiveGifts } from '../gifts/access';
import { formatNumber } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import { shownName } from '../social/format';
import type { IconName } from '../theme/Icon';
import { SheetSlot } from '../theme/SheetSlot';
import { usePostGifts } from './PostGifts';
import { ReactedPeople } from './ReactedPeople';
import { PostSheet } from './PostSheet';
import type { FeedItem } from './types';
import type { Mine, PostEngagementState } from './usePostEngagement';
import { useRepost } from './useRepost';
import { useSavePost } from './useSavePost';

/** One thing that can be done with a post: a pill under it on a card, a button beside it on its page. */
export interface PostDeed {
  key: 'react' | 'comment' | 'repost' | 'save' | 'share' | 'gift';
  icon: IconName;
  label: string;
  /** The reaction already given, drawn in the glyph's place. */
  mine?: Mine | null;
  count?: number;
  onPress: () => void;
}

/** The deeds of one post, with the sheets they open, for its host to draw. */
export interface PostDeeds {
  deeds: PostDeed[];
  sheets: React.JSX.Element;
  gifts: ReturnType<typeof usePostGifts>;
  showReacted: () => void;
}

/** Read when the first face is taken, so a page of posts opens without the camera. */
const FaceCameraOver = lazy(() => import('../roj/FaceCameraOver').then((m) => ({ default: m.FaceCameraOver })));

/**
 * What can be done with a post, in one order everywhere: react, comment, repost, save, share and gift, with what they open.
 * Reacting brings in the row of faces, which its host draws (roj/FaceRow.tsx); repost passes the post on to one's friends
 * with that one tap, never one's own; share opens a sheet that passes the post on,
 * out of the app or to somebody in chat (PostSheet); gift opens the gift sheet for this post, which says in one line when
 * the rules do not let a gift go yet. A post still being checked cannot be passed on or given to yet; nor is there a gift
 * for one's own post, or for a child's profile. The rest is in the post's own sheet (composer/PostExtras.tsx).
 */
export function usePostDeeds(item: FeedItem, engage: PostEngagementState, onComment: () => void): PostDeeds {
  const { t, locale } = useI18n();
  const { user } = useAuth();
  const [sharing, setSharing] = useState(false);
  /** Everybody else's reactions: up, or null while nobody has asked to see them. */
  const [reacted, setReacted] = useState<boolean | null>(null);
  const gifts = usePostGifts(item);
  const { mine, answering, open, shown } = engage;
  const { saved, toggle } = useSavePost(item, shown.bookmarked);
  const { reposted, count: reposts, toggle: repost } = useRepost(item, shown);
  const held = item.review === 'held';
  const own = user?.id === item.author.id;
  const giftable = !held && canGiveGifts(user) && !own && !item.author.unavailable;
  const deeds: PostDeed[] = [
    { key: 'react', icon: 'smiley', mine, label: mine ? `${t('roj.face.yours')} ${mine.mark}` : t('chat.reactions.pick'), onPress: open },
    {
      key: 'comment',
      icon: 'chat',
      label: howManyComments(item.commentCount, formatNumber(item.commentCount, locale), t),
      count: item.commentCount > 0 ? item.commentCount : undefined,
      onPress: onComment,
    },
  ];
  if (!held && !own && !item.author.unavailable) {
    const label = t(reposted ? 'repost.undo' : 'repost.do');
    deeds.push({
      key: 'repost',
      icon: reposted ? 'repost-done' : 'repost',
      label: reposts > 0 ? `${label} (${formatNumber(reposts, locale)})` : label,
      count: reposts > 0 ? reposts : undefined,
      onPress: repost,
    });
  }
  deeds.push({ key: 'save', icon: saved ? 'bookmark-fill' : 'bookmark', label: t(saved ? 'feed.removeFromSaved' : 'feed.save'), onPress: toggle });
  // The paper plane, as on Messages: one picture for passing something on.
  if (!held) deeds.push({ key: 'share', icon: 'share', label: t('share.post'), onPress: () => setSharing(true) });
  if (giftable) deeds.push({ key: 'gift', icon: 'gift', label: t('post.gift'), onPress: gifts.give });
  const { taking } = answering;
  const sheets = (
    <>
      <SheetSlot>{sharing && !held ? <PostSheet post={item} onClose={() => setSharing(false)} /> : null}</SheetSlot>
      {reacted === null ? null : <ReactedPeople item={item} open={reacted} onClose={() => setReacted(false)} />}
      {giftable ? gifts.sheet : null}
      {taking ? (
        <Suspense fallback={null}>
          <FaceCameraOver
            mark={taking.mark}
            who={own || item.author.unavailable ? t('post.face.friends') : t('post.face.who', { name: shownName(item.author) })}
            onGive={(how) => answering.give(taking.to, taking.mark, how)}
            onLeave={answering.leave}
          />
        </Suspense>
      ) : null}
    </>
  );
  return { deeds, sheets, gifts, showReacted: () => setReacted(true) };
}
