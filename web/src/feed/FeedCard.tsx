import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { voicesOf } from '../library/makers';
import { failureText, useOptimistic, useOptimisticSend } from '../lib/optimistic';
import { showSnack } from '../lib/snack';
import { Avatar } from '../components/Avatar';
import { TickCount } from '../components/TickCount';
import { VoicePlayer } from '../components/VoicePlayer';
import { useCountForms } from '../components/Count';
import { BookmarkIcon, CommentIcon, HeartIcon, RepostedIcon, RepostIcon } from '../components/icons';
import { useProfileModal } from '../profile/ProfileModal';
import { SharePost } from './SharePost';
import { PostGiftButton, PostGiftsRow } from './PostGifts';
import { PostMenu } from './PostMenu';
import { useQuiet } from './quiet';
import { useI18n, useT } from '../i18n/I18nProvider';
import type { ApiError, FeedItem } from '../lib/types';
import { useGrowsFrom, useGrowsInto } from '../lib/viewTransition';
import { PollBlock } from './PollBlock';
import { fullDate, postAge } from './postAge';
import { QuoteCard } from './QuoteCard';
import { RepostMenu } from './RepostMenu';

import { CARD_LABEL_KEY, cardKind } from './postKinds';
import { PostPictures } from '../composer/PostPictures';
import { HeldPost } from '../pictures/PictureCheck';
import { writingFaceStyle } from '../lib/writingFaces';
import { PostOnPaper, PostStrip, decorated, madeWhole, pictureStickers } from './PostPaper';
import { madeBy, madeByAll, makersOf } from '../library/makers';
import { pageDecor, pageHolds, type FeedImage, type PostPollView, type ReplyRule } from '@kurda/shared';

type Kind = 'like' | 'bookmark' | 'repost';

/**
 * One post on the wall, separated from the next by a hairline. Every kind has the same order: the author, kind and
 * age on one line, then the words, the pictures and the action pills with their counts. Only the words link to the
 * post, so liking never navigates. On the post's own page (`onPage`) the words do not link and the comment button
 * goes to the comments below. While a picture on it waits for a person to check it, its author is told only they can
 * see it, and it cannot be passed on. A wall swaps in only the post a like or a gift changed and keeps its callbacks, so
 * only that card draws again. A post written on paper shows its words on the sheet, or over pictures on a strip of the
 * paper's colour, in its writer's face (PostPaper.tsx); any other is shown as it always was. Stickers stay where they
 * were stuck, on the paper or on a picture. A poll sits under the words, outside their link so a vote stays on the wall,
 * and a quoted post under the pictures.
 */
export const FeedCard = memo(function FeedCard({
  item,
  onChanged,
  onRemoved,
  onPage,
  onWall = false,
}: {
  item: FeedItem;
  onChanged?: (next: FeedItem) => void;
  /** Called when the author deletes this post, so the list can drop it. */
  onRemoved?: (item: FeedItem) => void;
  /** On the post's own page: `onComment` is the comment button, and `pending` holds the actions while counts load. */
  onPage?: { onComment: () => void; pending?: boolean };
  /** On the home wall, whose menu offers "Not interested" and mute (feed/quiet.ts); the wall leaves those posts out. */
  onWall?: boolean;
}): React.JSX.Element | null {
  const { client, status, user } = useAuth();
  const { openProfile } = useProfileModal();
  const navigate = useNavigate();
  const t = useT();
  const { locale } = useI18n();
  const waiting = onPage?.pending ?? false;
  // Only the author is ever sent a held post; the check here keeps anyone else from being told about one.
  const heldForMe = item.review === 'held' && user?.id === item.author.id;
  const engage = useEngagement(item, onChanged, waiting);
  // The big heart over a picture, once per double click.
  const [pop, setPop] = useState(0);
  const [gone, setGone] = useState(false);
  const quiet = useQuiet();
  const sendShown = useOptimisticSend();
  const signedIn = status === 'signedIn';
  // The post as it is now, for a vote or a rule saved after another change to it.
  const latest = useRef(item);
  latest.current = item;

  /** A double click on a picture likes the post; another never takes the like back. */
  function likeFromPicture(): void {
    if (waiting) return;
    setPop((n) => n + 1);
    if (!engage.engagement.liked) engage.toggle('like');
  }

  const badge = cardKind(item);
  // Photos laid on the paper are part of the sheet.
  const laid = pageHolds(item.decor, item.pages)?.some((page) => page.photos) ?? false;
  const pictures = laid ? [] : cardImages(item);
  const [first = item.author] = makersOf(item) ?? [];
  const decor = decorated(item.decor) ? item.decor : null;
  const stuck = pictureStickers(item.decor);
  // Words on paper need a sheet only without pictures; a drawing alone is a post with nothing else to show.
  const onSheet = decor !== null && pictures.length === 0;
  const words = Boolean(item.title || item.excerpt) || onSheet;
  // On a wall the card carries over to the post's own page when opened; on that page it is the arriving end.
  const fromWall = useGrowsFrom(onPage ? null : `post:${item.key}`, { shape: 'card' });
  const intoPage = useGrowsInto(onPage ? `post:${item.key}` : null, { shape: 'card' });

  /** Gone at once once confirmed; the list drops it when the server agrees, and a refusal brings it back in its place. */
  async function remove(): Promise<void> {
    const path = item.targetType === 'image' ? `/images/${item.id}` : `/library/posts/${item.id}`;
    setGone(true);
    const res = await sendShown(() => client.delete(path), { undo: () => setGone(false) }, { goneIsDone: true });
    if (res.ok || res.error.status === 404) onRemoved?.(item);
  }

  /** The author was blocked from the card's menu: off the wall at once, or off their post's page back to where the reader was. */
  function blocked(): void {
    if (onPage) navigate(-1);
    else setGone(true);
  }

  if (gone) return null;

  // dir=auto: a post is in the language it was written in, not the interface's.
  const title = item.title && (
    <h2 className={`fcard-title${decor ? ' is-written' : ''}`} dir="auto" style={decor ? writingFaceStyle(decor.paper.font, item.title) : undefined}>
      {item.title}
    </h2>
  );
  const body = onSheet ? (
    <>
      {title}
      <PostOnPaper body={item.excerpt ?? ''} decor={pageDecor(decor, 0)} card whole={madeWhole(item, decor)} pictures={cardImages(item)} />
    </>
  ) : decor ? (
    <PostStrip decor={decor} text={item.excerpt ?? item.title ?? ''}>
      {title}
      {item.excerpt && (
        <p className="fcard-text" dir="auto">
          {item.excerpt}
        </p>
      )}
    </PostStrip>
  ) : (
    <>
      {title}
      {item.excerpt && (
        <p className="fcard-text" dir="auto">
          {item.excerpt}
        </p>
      )}
    </>
  );

  return (
    <article ref={onPage ? intoPage : fromWall} className={`fcard fcard-${item.kind}${pictures.length > 0 ? ' has-pics' : ''}${onPage ? ' is-page' : ''}`}>
      {/* One line: the author (linking to their profile), the kind and age, and the ⋯ menu. */}
      <header className="fcard-head">
        {first.unavailable ? (
          // Kept content of a suspended or banned account: no face, no name, nothing to open.
          <span className="fcard-who is-unavailable">
            <Avatar url={null} glyphSize={18} />
            <span className="fcard-name">{t('account.unavailableByline')}</span>
          </span>
        ) : (
          <button
            type="button"
            className="fcard-who"
            title={madeByAll(item, t)}
            onClick={() => openProfile({ kind: 'user', userId: first.id, username: first.username })}
          >
            <Avatar url={first.avatarUrl} glyphSize={18} />
            <span className="fcard-name">{item.makers?.length ? madeBy(item, t) : item.author.username}</span>
          </button>
        )}
        <span className="fcard-meta">
          {/* The post's kind, quietly beside the name, since the wall mixes kinds. */}
          <span className="fcard-kind">{CARD_LABEL_KEY[badge] ? t(CARD_LABEL_KEY[badge]!) : badge}</span>
          <span aria-hidden="true"> · </span>
          <time className="fcard-when" dateTime={item.at} title={fullDate(item.at, locale)}>
            {postAge(item.at, t, locale)}
          </time>
        </span>
        <PostMenu
          item={item}
          onDelete={remove}
          onOpenProfile={item.author.unavailable ? undefined : () => openProfile({ kind: 'user', userId: item.author.id, username: item.author.username })}
          onBlocked={blocked}
          onBlockRefused={() => setGone(false)}
          onReplyRule={(replyRule: ReplyRule) => onChanged?.({ ...latest.current, replyRule })}
          quiet={onWall ? { notInterested: () => quiet.notInterested(item), mute: () => quiet.mute(item) } : undefined}
        />
      </header>

      {heldForMe && <HeldPost className="fcard-held" />}

      {/* The words come first on every post, pictures included. */}
      {words &&
        (onPage ? (
          <div className="fcard-body">{body}</div>
        ) : (
          <Link to={item.href} className="fcard-body">
            {body}
          </Link>
        ))}

      {voicesOf(item, t).map(
        ({ name, voice, label }) =>
          voice.url && (
            <div key={voice.url} className="fcard-voice">
              {name && (
                <span className="fcard-voice-by" dir="auto" aria-hidden="true">
                  {name}
                </span>
              )}
              <VoicePlayer src={voice.url} ms={voice.ms} label={label} />
            </div>
          ),
      )}

      {item.poll && <PollBlock postId={item.id} poll={item.poll} onChange={(poll: PostPollView) => onChanged?.({ ...latest.current, poll })} />}

      {pictures.length > 0 && (
        <div className="fcard-media">
          {/* A slideshow when there are several; each opens full size, so they sit outside any link (composer/PostPictures). */}
          <PostPictures className="fcard-pics" images={pictures} stickers={stuck} onDoubleActivate={signedIn ? likeFromPicture : undefined} />
          {pop > 0 && (
            <span key={pop} className="fcard-heart-pop" aria-hidden="true">
              <HeartIcon size={92} weight="fill" />
            </span>
          )}
        </div>
      )}

      {item.quoted && <QuoteCard quote={item.quoted} />}

      <PostActions item={item} engage={engage} waiting={waiting} onComment={onPage?.onComment} />
    </article>
  );
});

export interface Engage {
  /** The post's likes, reposts and saves as the reader sees them, including unanswered presses. */
  engagement: FeedItem['engagement'];
  /** Turned on by a press here; only then does its icon pop. */
  justOn: { kind: Kind; n: number } | null;
  /** Why the last press was undone, shown under the row for a few seconds; null otherwise. */
  refused: string | null;
  toggle: (kind: Kind) => void;
}

/** How long the refusal message stays under the row. */
const REFUSED_MS = 4000;

const STATE: Record<Kind, 'liked' | 'reposted' | 'bookmarked'> = { like: 'liked', repost: 'reposted', bookmark: 'bookmarked' };
const COUNT: Record<Kind, 'likes' | 'reposts' | 'bookmarks'> = { like: 'likes', repost: 'reposts', bookmark: 'bookmarks' };
const KINDS: Kind[] = ['like', 'repost', 'bookmark'];

/** The server's numbers with the reader's presses laid over them. */
function withPresses(e: FeedItem['engagement'], shown: Record<Kind, boolean>): FeedItem['engagement'] {
  const next = { ...e };
  for (const kind of KINDS) {
    const on = shown[kind];
    if (on === e[STATE[kind]]) continue;
    next[STATE[kind]] = on;
    next[COUNT[kind]] = Math.max(0, (e[COUNT[kind]] ?? 0) + (on ? 1 : -1));
  }
  return next;
}

/**
 * Liking, reposting and saving a post as optimistic toggles (lib/optimistic.ts), each independent of the others. Each
 * request sets a state rather than flipping it, quick presses end in the last one, and the server's totals replace the
 * guess; a refused or lost press is undone with a message.
 */
export function useEngagement(item: FeedItem, onChanged: ((next: FeedItem) => void) | undefined, waiting = false): Engage {
  const { client, status } = useAuth();
  const t = useT();
  const navigate = useNavigate();
  // Never for a post that was already liked when the page drew it.
  const [justOn, setJustOn] = useState<{ kind: Kind; n: number } | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  // The post as it is now, for an answer that arrives after another has changed it.
  const latest = useRef(item);
  latest.current = item;

  useEffect(() => {
    if (!refused) return;
    const id = window.setTimeout(() => setRefused(null), REFUSED_MS);
    return () => window.clearTimeout(id);
  }, [refused]);

  const line = (kind: Kind) => ({
    send: (on: boolean) => client.post<{ on: boolean; engagement: FeedItem['engagement'] }>(`/posts/${item.targetType}/${item.id}/${kind}`, { on }),
    options: {
      fromAnswer: (data: { on: boolean }) => data.on,
      // The server's fresh totals keep the count right even if someone else liked it meanwhile.
      onSaved: (data: { on: boolean; engagement: FeedItem['engagement'] }) => {
        onChanged?.({ ...latest.current, engagement: data.engagement });
        // A save is said once it is kept, with the way to the list it joined; letting one go is said quietly.
        if (kind !== 'bookmark') return;
        showSnack(
          data.on
            ? { icon: 'saved', text: t('feed.savedSnack'), action: { label: t('feed.seeAllSaved'), onPress: () => navigate('/app/saved') } }
            : { icon: 'unsaved', text: t('feed.unsavedSnack') },
        );
      },
      // Undone, with the reason shown, so nothing looks done that was not.
      onFailed: (error: ApiError) => {
        setJustOn((j) => (j?.kind === kind ? null : j));
        setRefused(failureText(error, t));
      },
    },
  });
  const like = line('like');
  const repost = line('repost');
  const bookmark = line('bookmark');
  const lines = {
    like: useOptimistic(item.engagement.liked, like.send, like.options),
    repost: useOptimistic(item.engagement.reposted, repost.send, repost.options),
    bookmark: useOptimistic(item.engagement.bookmarked, bookmark.send, bookmark.options),
  };
  const engagement = withPresses(item.engagement, { like: lines.like[0], repost: lines.repost[0], bookmark: lines.bookmark[0] });

  function toggle(kind: Kind): void {
    if (status !== 'signedIn' || waiting) return;
    const on = !lines[kind][0];
    setRefused(null);
    lines[kind][1](on);
    if (on) setJustOn((j) => ({ kind, n: (j?.n ?? 0) + 1 }));
  }

  return { engagement, justOn, refused, toggle };
}

/**
 * The row under a post: like, comment and repost as pills with counts, then share and gift, at the start; save alone at
 * the end. The heart turns red once liked, its count with it, a repost turns green and a saved bookmark turns yellow.
 */
export function PostActions({
  item,
  engage,
  waiting = false,
  onComment,
}: {
  item: FeedItem;
  engage: Engage;
  /** The counts are still loading, so the row is shown but inactive. */
  waiting?: boolean;
  /** On the post's own page, the comment button goes to the comments below. */
  onComment?: () => void;
}): React.JSX.Element {
  const { status } = useAuth();
  const t = useT();
  const { locale } = useI18n();
  const { short, whole } = useCountForms();
  const signedIn = status === 'signedIn';
  const { engagement: e, justOn, refused, toggle } = engage;
  // Only a row that cannot act is held; a press in flight does not hold the other two.
  const held = !signedIn || waiting;
  // Nobody else can open a post whose picture is still being checked, so it is not reposted or shared yet.
  const unshared = item.review === 'held';
  const footer = useRef<HTMLElement>(null);
  useRowFit(footer, [locale, status, e.likes, item.commentCount, e.reposts, unshared].join('|'));

  /** Labels a button by what it does and the whole count, since the pill may show it shortened ("3.4K"). */
  const actionLabel = (invite: string, undo: string, n?: number): string => {
    // A signed-out reader is invited to do the thing, never to undo it, in a whole sentence: a verb slotted into one frame reads wrong in many languages.
    const does = signedIn ? undo : invite;
    return n ? `${does} (${whole(n)})` : does;
  };
  const commentsLabel = t('feed.comments', { count: whole(item.commentCount) });

  const commentInner = (
    <>
      <CommentIcon size={20} />
      {item.commentCount > 0 && <TickCount value={item.commentCount} format={short} className="fcard-count" />}
    </>
  );

  const row = (
    <footer ref={footer} className="fcard-actions" aria-busy={waiting || undefined}>
      <button
        type="button"
        className={`fcard-act fcard-like${e.liked ? ' is-on' : ''}${justOn?.kind === 'like' ? ' just-on' : ''}`}
        disabled={held}
        aria-pressed={e.liked}
        aria-label={actionLabel(t('feed.signInToLike'), e.liked ? t('feed.unlike') : t('feed.like'), e.likes)}
        title={signedIn ? (e.liked ? t('feed.unlike') : t('feed.like')) : t('feed.signInToLike')}
        onClick={() => toggle('like')}
      >
        <HeartIcon size={20} weight={e.liked ? 'fill' : 'regular'} />
        {e.likes > 0 && <TickCount value={e.likes} format={short} className="fcard-count" />}
      </button>

      {onComment ? (
        <button type="button" className="fcard-act" aria-label={commentsLabel} onClick={onComment}>
          {commentInner}
        </button>
      ) : (
        <Link to={item.href} className="fcard-act" aria-label={commentsLabel}>
          {commentInner}
        </Link>
      )}

      {/*
        Repost to your profile: a toggle like the heart. Your own posts can be reposted, to bring old ones back up. A
        signed-in reader of a written post is offered quoting it beside the repost.
      */}
      {!unshared && signedIn && item.targetType === 'library' && <RepostMenu item={item} engage={engage} held={held} />}
      {!unshared && !(signedIn && item.targetType === 'library') && (
        <button
          type="button"
          className={`fcard-act fcard-repost${e.reposted ? ' is-on' : ''}${justOn?.kind === 'repost' ? ' just-on' : ''}`}
          disabled={held}
          aria-pressed={e.reposted}
          aria-label={actionLabel(t('repost.signIn'), e.reposted ? t('repost.undo') : t('repost.do'), e.reposts)}
          title={signedIn ? (e.reposted ? t('repost.undo') : t('repost.do')) : t('repost.signIn')}
          onClick={() => toggle('repost')}
        >
          {e.reposted ? <RepostedIcon size={20} /> : <RepostIcon size={20} />}
          {e.reposts > 0 && <TickCount value={e.reposts} format={short} className="fcard-count" />}
        </button>
      )}

      {!unshared && <SharePost item={item} />}

      {signedIn && !unshared && <PostGiftButton item={item} />}

      {/* Save stands alone at the far end: it keeps the post for the reader, where the rest act on it for others. */}
      <span className="fcard-actions-end">
        <button
          type="button"
          className={`fcard-act fcard-save${e.bookmarked ? ' is-on' : ''}${justOn?.kind === 'bookmark' ? ' just-on' : ''}`}
          disabled={held}
          aria-pressed={e.bookmarked}
          aria-label={actionLabel(t('feed.signInToSave'), e.bookmarked ? t('feed.removeFromSaved') : t('feed.save'))}
          title={signedIn ? (e.bookmarked ? t('feed.removeFromSaved') : t('feed.save')) : t('feed.signInToSave')}
          onClick={() => toggle('bookmark')}
        >
          <BookmarkIcon size={20} weight={e.bookmarked ? 'fill' : 'regular'} className={e.bookmarked ? 'saved-mark' : undefined} />
        </button>
      </span>
    </footer>
  );

  return (
    <>
      <PostGiftsRow item={item} />
      {row}
      {/* An undone press and why, shown beside it and cleared by itself. */}
      {refused && (
        <p className="fcard-refused" role="status">
          {refused}
        </p>
      )}
    </>
  );
}

/**
 * A card's pictures: every one the API sent, or the single `image` of an older answer. The caption is never used as
 * alt text, since it would read the words twice and the picture not at all.
 */
function cardImages(item: FeedItem): FeedImage[] {
  if (item.images && item.images.length > 0) return item.images;
  return item.imageUrl ? [{ url: item.imageUrl, alt: item.imageAlt ?? null, width: null, height: null }] : [];
}

/** The least the counts in a row may shrink to keep it on one line; past it the row wraps onto a second line. */
const COUNT_FIT_MIN = 0.75;

/**
 * Keeps the row of actions inside its width in every language at any count: the counts shrink together as far as
 * COUNT_FIT_MIN (feed.css `--count-fit`), and where that is not enough the buttons past them wrap under the counts,
 * which then shrink only as far as their own line needs. `key` changes whenever what the row holds does.
 */
function useRowFit(row: React.RefObject<HTMLElement | null>, key: string): void {
  useLayoutEffect(() => {
    const el = row.current;
    if (!el) return;
    // How far the counts must shrink for the row to fit, read with the counts at full size.
    const needed = (): number => {
      const over = el.scrollWidth - el.clientWidth;
      if (over <= 0) return 1;
      const counts = [...el.querySelectorAll<HTMLElement>('.fcard-count')].reduce((sum, c) => sum + c.offsetWidth, 0);
      return counts > 0 ? Math.max(0, (counts - over) / counts) : 0;
    };
    let seen = -1;
    const measure = (): void => {
      const width = el.clientWidth;
      if (width === 0 || width === seen) return;
      seen = width;
      el.style.removeProperty('--count-fit');
      delete el.dataset.crowded;
      let fit = needed();
      if (fit < COUNT_FIT_MIN) {
        el.dataset.crowded = '';
        fit = needed();
      }
      if (fit < 1) el.style.setProperty('--count-fit', String(Math.max(COUNT_FIT_MIN, Math.floor(fit * 100) / 100)));
    };
    measure();
    void document.fonts?.ready.then(() => {
      seen = -1;
      measure();
    });
    const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    watch?.observe(el);
    return () => watch?.disconnect();
  }, [row, key]);
}
