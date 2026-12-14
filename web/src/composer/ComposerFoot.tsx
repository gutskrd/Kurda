/**
 * The composer's tools, under the words as a row of plain glyphs, and its foot above the keyboard: who may reply, why
 * Post is waiting or was refused, the words used against those allowed, and Post.
 */
import { useRef, useState } from 'react';
import type { ReplyRule } from '@kurda/shared';
import { WhyBubble } from '../components/Button';
import { wholeCount } from '../components/Count';
import { CameraIcon, PhotoIcon, PollIcon, StickerIcon } from '../components/icons';
import { RULE_CHIP } from '../feed/replyRule';
import { RuleIcon } from '../feed/ReplyRuleSheet';
import { useLocale, useT } from '../i18n/I18nProvider';
import { haptic } from '../lib/haptics';
import type { ApiError } from '../lib/types';
import { useMediaQuery } from '../lib/useMediaQuery';
import { SendError } from '../reports/SendError';
import { accountLimitOf, composerErrorText } from './errors';
import type { ComposerPicture } from './PictureTiles';

/**
 * One tool. One that is off for a reason the writer can change stays pressable, and a press says why beside it
 * rather than doing nothing; one that is simply busy is disabled.
 */
function Tool({
  label,
  why,
  on,
  pressed,
  disabled,
  onPress,
  children,
}: {
  label: string;
  /** Why it is off, said when it is pressed. */
  why?: string | null;
  on?: boolean;
  pressed?: boolean;
  disabled?: boolean;
  onPress: () => void;
  children: React.ReactNode;
}): React.JSX.Element {
  const ref = useRef<HTMLButtonElement>(null);
  const [asked, setAsked] = useState(0);
  return (
    <>
      <button
        ref={ref}
        type="button"
        className={`cmp-tool${on ? ' is-on' : ''}${why ? ' is-why' : ''}`}
        aria-pressed={pressed}
        aria-disabled={why ? true : undefined}
        aria-label={label}
        title={why ?? label}
        disabled={disabled}
        onClick={() => {
          if (why) {
            haptic('wrong');
            setAsked((n) => n + 1);
            return;
          }
          onPress();
        }}
      >
        {children}
      </button>
      {why && asked > 0 && <WhyBubble key={asked} anchor={ref} text={why} onGone={() => setAsked(0)} />}
    </>
  );
}

/** Where the poll stands: none, one being written, or one an edited post keeps. */
export type PollState = 'none' | 'open' | 'kept';

/**
 * Photos, the camera where a finger is the pointer, stickers, and a poll on a new post. A post carries pictures or a
 * poll, never both, so each is off while the other is there, and says so when pressed.
 */
export function ComposerTools({
  pictures,
  maxPictures,
  busy,
  reserving,
  sheetOpen,
  onStickers,
  onFiles,
  poll,
  onPoll,
}: {
  pictures: readonly ComposerPicture[];
  maxPictures: number;
  busy: boolean;
  reserving: boolean;
  /** The paper's sticker tray is open, for a post without pictures. */
  sheetOpen: boolean;
  onStickers: () => void;
  onFiles: (files: File[]) => void;
  poll: PollState;
  /** Opens or takes away the poll; left out where a poll cannot be added, as on an edit. */
  onPoll?: () => void;
}): React.JSX.Element {
  const t = useT();
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const camera = useMediaQuery('(pointer: coarse)');
  const full = pictures.length >= maxPictures || busy || reserving;
  // Pictures are off beside a poll, whether one being written or one an edit keeps.
  const picturesWhy = poll === 'open' ? t('composer.removePollFirst') : poll === 'kept' ? t('composer.poll.locked') : null;
  const take = (files: FileList | null, input: HTMLInputElement): void => {
    const chosen = [...(files ?? [])];
    input.value = '';
    onFiles(chosen);
  };
  return (
    <div className="cmp-tools" role="toolbar" aria-label={t('composer.tools')}>
      <Tool
        label={t('composer.addPicture', { n: pictures.length, max: maxPictures })}
        why={picturesWhy}
        disabled={full && !picturesWhy}
        onPress={() => fileRef.current?.click()}
      >
        <PhotoIcon size={22} />
      </Tool>
      {camera && (
        <Tool label={t('composer.takePhoto')} why={picturesWhy} disabled={full && !picturesWhy} onPress={() => cameraRef.current?.click()}>
          <CameraIcon size={22} />
        </Tool>
      )}
      <Tool
        label={t('composer.addStickers')}
        on={sheetOpen && pictures.length === 0}
        pressed={pictures.length === 0 ? sheetOpen : undefined}
        disabled={busy || (pictures.length > 0 && !pictures.some((p) => p.previewUrl))}
        onPress={onStickers}
      >
        <StickerIcon size={22} />
      </Tool>
      {onPoll && (
        <Tool
          label={t('composer.addPoll')}
          why={pictures.length > 0 ? t('composer.removePicturesFirst') : null}
          on={poll === 'open'}
          pressed={poll === 'open'}
          disabled={busy}
          onPress={onPoll}
        >
          <PollIcon size={22} />
        </Tool>
      )}
      <input ref={fileRef} type="file" accept="image/*" multiple hidden aria-label={t('picture.file')} onChange={(e) => take(e.target.files, e.target)} />
      {camera && (
        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          hidden
          aria-label={t('composer.takePhoto')}
          onChange={(e) => take(e.target.files, e.target)}
        />
      )}
    </div>
  );
}

/** Who may reply, at the start of the foot; a press opens the choice. */
function ReplyChip({ rule, onOpen, disabled }: { rule: ReplyRule; onOpen: () => void; disabled: boolean }): React.JSX.Element {
  const t = useT();
  return (
    <button type="button" className="cmp-chip cmp-reply-chip" aria-haspopup="dialog" onClick={onOpen} disabled={disabled}>
      <RuleIcon rule={rule} size={18} />
      <span className="cmp-reply-chip-text">{t(RULE_CHIP[rule])}</span>
    </button>
  );
}

export function ComposerFoot({
  whyId,
  titleId,
  maxPictures,
  busy,
  blocker,
  error,
  count,
  post,
  reply,
}: {
  /** The id of the line saying why Post is not ready, which Post points to. */
  whyId: string;
  titleId: string;
  maxPictures: number;
  busy: boolean;
  blocker: string | null;
  error: ApiError | null;
  /** The words used and allowed. */
  count: { used: number; max: number };
  post: {
    label: string;
    ready: boolean;
    /** Why an empty box cannot be posted, said when Post is pressed. */
    emptyWhy: string | null;
    onPost: () => void;
    onEmpty: () => void;
  };
  /** Who may reply to and quote it, and the way to choose. */
  reply: { rule: ReplyRule; onOpen: () => void };
}): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const postRef = useRef<HTMLButtonElement>(null);
  const [postAsked, setPostAsked] = useState(0);
  const left = count.max - count.used;
  return (
    <footer className="cmp-foot">
      {/* One live region each, so nothing is read twice: why Post is not ready (polite) and a refusal (assertive). */}
      <div className="cmp-why-wrap">
        <p className="cmp-why" id={whyId} role="status">
          {blocker ?? ''}
        </p>
        {error &&
          (accountLimitOf(error) ? (
            <SendError error={error} className="cmp-why" />
          ) : (
            <p className="cmp-why cmp-why-error" role="alert">
              {composerErrorText(error, t, maxPictures)}
            </p>
          ))}
      </div>

      <div className="cmp-foot-row">
        <ReplyChip rule={reply.rule} onOpen={reply.onOpen} disabled={busy} />
        <span className="cmp-foot-end">
          {/* Always in sight while writing, as the server counts; read as what is left rather than as a fraction. */}
          <p className={`cmp-count${left < 0 ? ' cmp-over' : ''}`} data-testid="composer-count">
            <span aria-hidden="true">{t('composer.charCount', { n: wholeCount(count.used, locale), max: wholeCount(count.max, locale) })}</span>
            <span className="sr-only">
              {left < 0 ? t('composer.charsOver', { n: wholeCount(-left, locale) }) : t('composer.charsLeft', { n: wholeCount(left, locale) })}
            </span>
          </p>
          <button
            ref={postRef}
            type="button"
            className={`cmp-post${post.emptyWhy ? ' is-why' : ''}${busy ? ' is-busy' : ''}`}
            onClick={() => {
              if (post.emptyWhy) {
                setPostAsked((n) => n + 1);
                post.onEmpty();
                return;
              }
              post.onPost();
            }}
            disabled={!post.ready && !post.emptyWhy && !busy}
            aria-disabled={post.emptyWhy || busy ? true : undefined}
            aria-busy={busy ? true : undefined}
            aria-label={busy ? t('post.submitting') : undefined}
            aria-describedby={blocker ? whyId : post.emptyWhy ? `${titleId}-empty` : undefined}
          >
            <span className="btn-face">{post.label}</span>
            {busy && <span className="btn-spinner" aria-hidden="true" />}
          </button>
          {post.emptyWhy && (
            <span id={`${titleId}-empty`} hidden>
              {post.emptyWhy}
            </span>
          )}
          {post.emptyWhy && postAsked > 0 && <WhyBubble key={postAsked} anchor={postRef} text={post.emptyWhy} onGone={() => setPostAsked(0)} />}
        </span>
      </div>
    </footer>
  );
}
