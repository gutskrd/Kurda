import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { DEFAULT_REPLY_RULE, inOneRun, mixedPages, splitPages, type ReplyRule } from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { remember } from '../lib/apiMemory';
import { useApiGet, useMemoryOwner } from '../lib/useApi';
import { ErrorState } from '../components/states';
import { PostSkeleton } from '../components/skeletons';
import { CountWords, useCountForms } from '../components/Count';
import { PostAuthor } from '../library/PostAuthor';
import { Comments } from '../library/Comments';
import { ArrowIcon } from '../components/icons';
import { Composer } from '../composer/Composer';
import { PostPictures, type SlideImage } from '../composer/PostPictures';
import type { ComposedPost } from '../composer/types';
import { CARD_LABEL_KEY } from '../feed/postKinds';
import { PostActions, useEngagement } from '../feed/FeedCard';
import { MixedPages } from '../feed/MixedPages';
import { PostSheets, PostStrip, decorated, pictureStickers } from '../feed/PostPaper';
import { writingFaceStyle } from '../lib/writingFaces';
import { useT } from '../i18n/I18nProvider';
import type { FeedItem, PostEngagement } from '../lib/types';
import { useGrowsInto } from '../lib/viewTransition';
import { ReportAction } from '../reports/ReportAction';
import { PostMenu } from '../feed/PostMenu';
import { PollBlock } from '../feed/PollBlock';
import { QuoteCard } from '../feed/QuoteCard';
import { useProfileModal } from '../profile/ProfileModal';
import { HeldPost } from '../pictures/PictureCheck';
import { PostGiftOpen } from '../gifts/GiftMoment';

/** A gift's id as the notice names it. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const NO_ENGAGEMENT: PostEngagement = { likes: 0, bookmarks: 0, reposts: 0, liked: false, bookmarked: false, reposted: false };

/**
 * One written post in full (a gotin, çîrok or helbest): its pictures, laid out as on the wall and opening full size, its
 * author, source and comments, and editing for the author. Under it, the wall's action row with counts fetched for the
 * reader, since the post itself is public and cached for everyone. A post held while its picture is checked tells its
 * author that only they can see it, and the author's slideshow marks a picture still being checked or taken down. Arriving from a gift's notice (`?gift=<id>`), its author sees that gift open.
 * A post written on paper is read on its sheet, or over pictures on a strip of its colour, in its face (feed/PostPaper.tsx).
 * Its stickers are counted along the pictures this reader is sent: every one for its author, those shown for anyone else.
 * A poll sits under its words and a quoted post under its pictures; where its author keeps replies to fewer people, the
 * reply box says so instead, and the author sets who from the post's ⋯. A post whose pages are of several kinds has them
 * one under another, and is edited in the phone app alone.
 */
export function LibraryPostPage(): React.JSX.Element {
  const t = useT();
  const counted = useCountForms();
  const { user, client, status } = useAuth();
  const navigate = useNavigate();
  const { openProfile } = useProfileModal();
  const { id } = useParams<{ id: string }>();
  const [search, setSearch] = useSearchParams();
  const giftId = search.get('gift');
  const { data: post, error, loading, reload } = useApiGet<ComposedPost>(`/library/posts/${id}`);
  const who = useMemoryOwner();
  const [editing, setEditing] = useState(false);
  // The author's new choice of who may reply, kept with its post until the page is fetched again.
  const [ruleNow, setRuleNow] = useState<{ id: string; rule: ReplyRule } | null>(null);
  // Kept with its post, so another post's numbers never show here for a moment.
  const [counts, setCounts] = useState<{ id: string; engagement: PostEngagement } | null>(null);
  const commentsRef = useRef<HTMLDivElement>(null);
  // Where the post's card lands from a wall, and what goes back to it (the wall names it the same way).
  const whole = useGrowsInto(`post:library:${id}`, { shape: 'card' });

  useEffect(() => {
    // Fetched once the reader is known, so "liked" is yours and not a guest's.
    if (status === 'restoring' || !id) return;
    let cancelled = false;
    void (async () => {
      const res = await client.get<{ engagement?: PostEngagement }>(`/posts/library/${id}/engagement`);
      if (cancelled) return;
      // A failed count must not take the post down with it.
      setCounts({ id, engagement: res.ok && res.data.engagement ? res.data.engagement : NO_ENGAGEMENT });
    })();
    return () => {
      cancelled = true;
    };
  }, [client, id, status]);

  if (loading) return <div className="container container-narrow"><PostSkeleton /></div>;
  if (error || !post) {
    return (
      <div className="container container-narrow">
        <ErrorState message={error ?? t('library.notFound')} onRetry={reload} />
      </div>
    );
  }

  const back =
    post.type === 'poem'
      ? { to: '/app/civak?section=gotin&kind=helbest', label: t('library.allPoems') }
      : post.type === 'story'
        ? { to: '/app/civak?section=gotin&kind=cirok', label: t('library.allStories') }
        : { to: '/app/civak', label: t('civak.title') };
  // A meme is badged as one, not as the saying it is stored as (feed/postKinds).
  const kindKey = CARD_LABEL_KEY[post.meme ? 'meme' : post.type];
  const mine = user?.id === post.authorId;
  // What everyone sees, and the author's own slideshow: every picture, marked where one waits or was taken down.
  const pictures = post.media
    .filter((m) => m.url && m.state !== 'removed' && m.state !== 'held')
    .map((m) => ({ url: m.url!, alt: m.altText, width: m.width, height: m.height }));
  const ownSlides: SlideImage[] = post.media.map((m) => ({ url: m.url, alt: m.altText, width: m.width, height: m.height, state: m.state }));
  const decor = decorated(post.decor) ? post.decor : null;
  const mixed = mixedPages(post.body, post.decor);
  const words = inOneRun(post.body);
  // On a sheet only with no pictures shown to this reader, as on the wall; a drawing alone is the whole post.
  const onSheet = decor !== null && (mine ? ownSlides : pictures).length === 0;
  const replyRule = ruleNow?.id === post.id ? ruleNow.rule : (post.replyRule ?? DEFAULT_REPLY_RULE);

  /** Keeps the saved rule on screen and in this tab's memory of the post, so coming back shows it too. */
  function ruleSaved(rule: ReplyRule): void {
    if (!post) return;
    setRuleNow({ id: post.id, rule });
    if (who) remember(who, `/library/posts/${post.id}`, { ...post, replyRule: rule });
  }

  return (
    <div className="container container-narrow">
      {status === 'signedIn' && giftId && UUID.test(giftId) && (
        <PostGiftOpen
          giftId={giftId}
          onDone={() =>
            setSearch(
              (now) => {
                const next = new URLSearchParams(now);
                next.delete('gift');
                return next;
              },
              { replace: true },
            )
          }
        />
      )}
      <Link to={back.to} className="back-link">
        <ArrowIcon size={16} />
        {back.label}
      </Link>

      <article ref={whole} className={`post-full post-full-${post.type}`}>
        <div className="post-meta">
          {kindKey && <span className="badge">{t(kindKey)}</span>}
          {post.audioUrl && <span className="badge badge-gold">{t('library.audio')}</span>}
          <span className="post-reads">
            <CountWords
              shown={post.viewCount === 1 ? t('library.readsOne') : t('library.reads', { count: counted.short(post.viewCount) })}
              said={post.viewCount === 1 ? t('library.readsOne') : t('library.reads', { count: counted.whole(post.viewCount) })}
            />
          </span>
          {mine && !mixed && !post.makers?.length && (
            <button type="button" className="post-edit" onClick={() => setEditing(true)} aria-haspopup="dialog">
              {t('post.edit')}
            </button>
          )}
        </div>

        {post.title && (
          <h1 className={`page-title${decor ? ' is-written' : ''}`} dir="auto" style={decor ? writingFaceStyle(decor.paper.font, post.title) : undefined}>
            {post.title}
          </h1>
        )}
        {mine && post.review === 'held' && <HeldPost />}
        <PostAuthor
          author={post.author}
          makers={post.makers}
          at={post.publishedAt ?? post.createdAt}
          trailing={
            // A member's post has the wall's ⋯, its author's too; the Hevalo team's own posts can only be reported.
            post.author ? (
              <PostMenu
                item={{
                  targetType: 'library',
                  id: post.id,
                  href: `/app/library/${post.id}`,
                  review: post.status === 'published' ? post.review : 'held',
                  title: post.title,
                  author: post.author,
                  replyRule,
                }}
                onReplyRule={mine ? ruleSaved : undefined}
                onOpenProfile={() => post.author && openProfile({ kind: 'user', userId: post.author.id, username: post.author.username })}
                // Their post leaves with them, so the page goes back to the list it belongs to.
                onBlocked={() => navigate(back.to, { replace: true })}
              />
            ) : (
              <ReportAction target={{ targetType: 'library_post', targetId: post.id }} label={t('report.aboutPost')} block={null} />
            )
          }
        />

        {post.audioUrl && (
          <audio className="post-audio" controls src={post.audioUrl}>
            {t('post.audioUnsupported')}
          </audio>
        )}

        {/* Pre-wrap keeps a poem's line breaks; dir=auto lets the post's language set its direction. */}
        {mixed ? (
          <MixedPages pages={mixed} decor={post.decor!} pictures={mine ? ownSlides : pictures} makers={post.makers} poll={post.poll && <PollBlock postId={post.id} poll={post.poll} />} />
        ) : onSheet ? (
          <PostSheets body={post.body} decor={decor} whole={Boolean(post.makers?.length)} />
        ) : (
          post.body &&
          (decor ? (
            <PostStrip decor={decor} text={words} className={`post-body${post.title ? '' : ' post-body-saying'}`} dir="auto">
              {words}
            </PostStrip>
          ) : (
            <div className={`post-body${post.title ? '' : ' post-body-saying'}`} dir="auto">
              {words}
            </div>
          ))
        )}

        {post.poll && !mixed && <PollBlock postId={post.id} poll={post.poll} />}

        {!mixed && <PostPictures className="post-pictures" images={mine ? ownSlides : pictures} stickers={pictureStickers(post.decor)} />}

        {post.quoted && <QuoteCard quote={post.quoted} />}

        {post.sourceCredit && (
          <p className="post-source">
            {/* Isolated (FSI…PDI), so a Latin credit under a Soranî label keeps its order. */}
            {t('post.source', { source: `\u2068${post.sourceCredit}\u2069` })}
          </p>
        )}

        <PostActionRow
          item={{
            key: `library:${post.id}`,
            targetType: 'library',
            id: post.id,
            kind: post.meme ? 'meme' : post.type,
            author: post.author ?? { id: post.authorId, username: '', avatarUrl: null },
            title: post.title,
            excerpt: splitPages(post.body)[0] || null,
            imageUrl: pictures[0]?.url ?? null,
            images: pictures,
            meme: post.meme,
            href: `/app/library/${post.id}`,
            viewCount: post.viewCount,
            commentCount: post.commentCount,
            engagement: (counts?.id === post.id ? counts.engagement : null) ?? NO_ENGAGEMENT,
            at: post.publishedAt ?? post.createdAt,
            replyRule,
            ...(post.canReply !== undefined ? { canReply: post.canReply } : {}),
            ...(post.review ? { review: post.review } : {}),
          }}
          pending={counts?.id !== post.id}
          onChanged={(next) => setCounts({ id: post.id, engagement: next.engagement })}
          onComment={() => {
            const box = commentsRef.current;
            box?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            box?.querySelector<HTMLTextAreaElement>('textarea')?.focus({ preventScroll: true });
          }}
        />
      </article>

      <div ref={commentsRef} className="post-page-comments">
        <Comments postId={post.id} commentCount={post.commentCount} replyRule={replyRule} closed={post.canReply === false} />
      </div>

      {editing && (
        <Composer
          editing={post}
          onClose={() => setEditing(false)}
          onPosted={() => {
            setEditing(false);
            reload();
          }}
        />
      )}
    </div>
  );
}

/** The wall's row of actions, under the post on its own page. */
function PostActionRow({
  item,
  pending,
  onChanged,
  onComment,
}: {
  item: FeedItem;
  pending: boolean;
  onChanged: (next: FeedItem) => void;
  onComment: () => void;
}): React.JSX.Element {
  const engage = useEngagement(item, onChanged, pending);
  return <PostActions item={item} engage={engage} waiting={pending} onComment={onComment} />;
}
