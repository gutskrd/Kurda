/**
 * The moment a gift is opened (shared gift-moment.ts): the screen dims, the gift springs in large in the middle on a
 * round glow of its own colour, a ring of light rays turns slowly behind it and light sparkles drift, under "Gift from
 * Rojda", with its Kurmancî name and meaning below and Say thanks, Send one back (a known adult's only) and Close (a
 * gift on a post, with no chat to thank in, has Close alone). Its
 * tier sets how strong the light is, and a grand gift keeps its night sky. While the server opens it the wrapped box
 * unwraps in the same light for the tier's unwrap time (shared gift-box-motion.ts): it shakes, the lid and bow pop off,
 * the light bursts out and the rays come up with it, and the open box gives way as the gift springs out. A tap or Skip
 * goes straight to the gift, with "×3" at its corner and "3 × Gul" below when several were given. Everything moves by
 * transform, so nothing is drawn again frame by frame; under Reduce Motion the box and the light stand still and the
 * gift fades in.
 *
 * The sender's own (`GiftSentMoment`) is the same light, smaller and brief, as the gift is boxed and sent on its way.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  GIFT_BOX_EXIT_MS,
  GIFT_BOX_UNWRAPS,
  GIFT_MOMENT_LOOK,
  GIFT_MOMENT_MS,
  GIFT_SENT_FADE_MS,
  GIFT_SENT_LOOK,
  GIFT_SENT_MS,
  GIFT_SEND_CAPTION,
  GIFT_SEND_FADE_MS,
  GIFT_SEND_ITEM,
  GIFT_SEND_MS,
  GIFT_SEND_REDUCED_FADE_MS,
  GIFT_SEND_REDUCED_HOLD_MS,
  PLUS_UNWRAP_GLOW,
  giftGlow,
  giftMeaning,
  giftQuantity,
  giftSenderName,
  giftRaysPath,
  giftSeed,
  giftSendTrail,
  giftSparkles,
  type GiftCard,
  type GiftMomentLook,
  type GiftSendFleck,
  type GiftTier,
  type PlusGiftId,
  type PlusMembershipView,
} from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { Button } from '../components/Button';
import { wrapTab } from '../components/Sheet';
import { CheckIcon } from '../components/icons';
import { useI18n, useT } from '../i18n/I18nProvider';
import type { ApiError } from '../lib/types';
import { lockPageScroll } from '../lib/scrollLock';
import { prefersReducedMotion } from '../lib/motion';
import { useOptimisticSend } from '../lib/optimistic';
import { SendError } from '../reports/SendError';
import { CelebrationArt } from '../ranks/Celebration';
import { giftsWereOpened } from '../shop/useUnseenGifts';
import { GiftBox, GiftCount, GiftItemArt, GiftName, NightSky, useGiftName, useSvgId } from './GiftArt';
import { PlusUnwrap } from './PlusUnwrap';
import { boxKeyframe } from './GiftBox';
import { unwrapMs } from './motion';

/** What a thread lets a gift do: open it, say thanks in the chat, or wear it. */
export interface GiftActions {
  /** Opens the gift on the server, returning the opened card or null on failure. */
  open(giftId: string): Promise<GiftCard | null>;
  /** Sends a one-tap thanks for this gift into this chat; null when sent, else the refusal, such as a chat mute. */
  thank(card: GiftCard): Promise<ApiError | null>;
  /** Wears the gift (a background or icon); null when done. */
  wear(card: GiftCard): Promise<ApiError | null>;
  /** Opens the gift sheet for the sender, the bag first; absent where nothing can be sent back. */
  sendBack?(card: GiftCard): void;
}

/** How large the gift stands in its light, by tier: a grand gift the largest. */
const ART: Readonly<Record<GiftTier, number>> = { common: 140, rare: 156, legendary: 156, grand: 172 };

/**
 * The light behind a gift: its glow, the rays turning slowly and the sparkles drifting, all in the gift's colour. `lit`
 * brings the rays up to their full strength (the gift is out); `still` keeps everything where it is.
 */
export function GiftLight({
  sku,
  look,
  art,
  lit,
  still,
  glow: colour,
  children,
}: {
  sku: string;
  look: GiftMomentLook;
  /** the picture's size in the middle, in pixels */
  art: number;
  lit: boolean;
  still: boolean;
  /** the light's colour, where it is not the gift's own (a bundle's) */
  glow?: string;
  children: ReactNode;
}): React.JSX.Element {
  const gradient = useSvgId('rays');
  const rays = useMemo(() => giftRaysPath(look.rays, look.reach), [look.rays, look.reach]);
  const sparkles = useMemo(() => giftSparkles(look.sparkles, giftSeed(sku)), [look.sparkles, sku]);
  const glow = colour ?? giftGlow(sku);
  const style = {
    '--glow': glow,
    // the celebration's flecks and ring take the gift's colour too
    '--t-hi': glow,
    '--t-mid': glow,
    '--light': `${Math.round(art * look.halo)}px`,
    '--glow-strength': `${Math.round(look.glow * 100)}%`,
    '--turn': `${look.turnMs}ms`,
    '--rays-in': `${GIFT_MOMENT_MS.raysIn}ms`,
    '--sparkle-ms': `${GIFT_MOMENT_MS.sparkle}ms`,
  } as CSSProperties;
  return (
    <div className={`gift-light${lit ? ' is-lit' : ''}${still ? ' is-still' : ''}`} style={style}>
      <span className="gift-light-glow" aria-hidden="true" />
      <svg className="gift-light-rays" viewBox="-100 -100 200 200" aria-hidden="true" focusable="false">
        <defs>
          <radialGradient id={gradient} gradientUnits="userSpaceOnUse" cx="0" cy="0" r="100">
            <stop offset="0.1" style={{ stopColor: glow, stopOpacity: look.rayStrength }} />
            <stop offset="1" style={{ stopColor: glow, stopOpacity: 0 }} />
          </radialGradient>
        </defs>
        <path d={rays} fill={`url(#${gradient})`} />
      </svg>
      {sparkles.map((s, i) => (
        <span
          key={i}
          className="gift-light-sparkle"
          aria-hidden="true"
          style={
            {
              left: `${50 + s.x * 50}%`,
              top: `${50 + s.y * 50}%`,
              width: s.size,
              height: s.size,
              '--rise': `${Math.round(s.rise * art * look.halo * -0.5)}px`,
              animationDelay: `${Math.round(-s.offset * GIFT_MOMENT_MS.sparkle)}ms`,
            } as CSSProperties
          }
        />
      ))}
      <div className="gift-light-art">{children}</div>
    </div>
  );
}

/**
 * The opened gift's moment, over the whole screen. While `revealed` is false the wrapped box waits in the light and a
 * tap, Skip or Escape goes on; once true the gift is out, with its words and buttons, and Escape closes.
 */
export function GiftMoment({
  card,
  from,
  revealed,
  actions,
  onSkip,
  onClose,
}: {
  card: GiftCard;
  /** who sent it as the server names them to this reader; empty when it may not */
  from: string;
  revealed: boolean;
  /** what the gift's chat lets it do; absent for a gift on a post */
  actions?: GiftActions;
  onSkip: () => void;
  onClose: () => void;
}): React.JSX.Element {
  const t = useT();
  const { locale } = useI18n();
  const look = GIFT_MOMENT_LOOK[card.tier];
  const still = prefersReducedMotion();
  const meaning = giftMeaning(card.sku, locale);
  const art = ART[card.tier];
  const count = giftQuantity(card);
  const giftName = useGiftName();
  const title = from ? t('gift.from', { name: from }) : t('gift.fromMember');
  // Hevalo+ given as a gift opens in its own gold, to the person's own name, saying how long it is and when it starts
  const plus = card.plus ?? null;
  const { client, user } = useAuth();
  const plusWhen = usePlusWhen(plus ? card.myGiftId : null, client, t, locale);
  const restore = useRef<HTMLElement | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const skipRef = useRef<HTMLButtonElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const sendShown = useOptimisticSend();
  const [worn, setWorn] = useState(false);
  // a gift thanked for already offers no second thanks
  const [thanked, setThanked] = useState(card.myThanked === true);
  const [failed, setFailed] = useState<ApiError | null>(null);
  // Escape skips while the box waits and closes once the gift is out, read through a ref so the listener is set up once.
  const escape = useRef(onSkip);
  escape.current = revealed ? onClose : onSkip;
  // The rays come up as the light bursts out of the box, and the open box stays a moment as the gift springs out of it.
  const [burst, setBurst] = useState(false);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    if (revealed || still) return;
    const id = window.setTimeout(() => setBurst(true), GIFT_BOX_UNWRAPS[card.tier].burstMs);
    return () => window.clearTimeout(id);
  }, [revealed, still, card.tier]);
  const [wasRevealed, setWasRevealed] = useState(revealed);
  if (wasRevealed !== revealed) {
    setWasRevealed(revealed);
    setLeaving(revealed && !still);
  }
  useEffect(() => {
    if (!leaving) return;
    const id = window.setTimeout(() => setLeaving(false), GIFT_BOX_EXIT_MS);
    return () => window.clearTimeout(id);
  }, [leaving]);

  useEffect(() => {
    restore.current = document.activeElement as HTMLElement | null;
    const unlock = lockPageScroll();
    const onKey = (e: KeyboardEvent): void => {
      // Focus stays on the moment while it is up, as in any dialog.
      if (stageRef.current) wrapTab(e, stageRef.current);
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      escape.current();
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      unlock();
      restore.current?.focus?.({ preventScroll: true });
    };
  }, []);

  // Skip first, so Enter or Space goes straight to the gift; then the title, which says who it is from.
  useEffect(() => {
    (revealed ? titleRef.current : skipRef.current)?.focus({ preventScroll: true });
  }, [revealed]);

  /** Worn or thanked at once; a refusal takes it back and says why under the buttons. */
  async function run(kind: 'wear' | 'thank'): Promise<void> {
    if (!actions) return;
    const shown = kind === 'wear' ? setWorn : setThanked;
    setFailed(null);
    shown(true);
    await sendShown(
      async () => {
        const refused = kind === 'wear' ? await actions.wear(card) : await actions.thank(card);
        return refused ? { ok: false as const, error: refused } : { ok: true as const, data: null };
      },
      { undo: () => shown(false) },
      { onFailed: setFailed },
    );
  }

  return createPortal(
    <div
      ref={stageRef}
      className={`gift-moment scheme-night gift-moment-${card.tier}${plus ? ' gift-moment-plus' : ''}${revealed ? ' is-revealed' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={from ? t('gift.fromLabel', { name: from }) : t('gift.fromMember')}
      onClick={revealed ? undefined : onSkip}
    >
      {look.sky && <NightSky className={revealed || still ? 'is-settled' : undefined} />}
      <div className="gift-moment-panel">
        <h2 className="gift-moment-title" ref={titleRef} tabIndex={-1}>
          {title}
        </h2>
        {plus ? (
          <PlusUnwrap term={plus} name={user?.displayName?.trim() || user?.username || ''} when={plusWhen} revealed={revealed} still={still} />
        ) : (
        <GiftLight sku={card.sku} look={look} art={art} lit={revealed || burst} still={still}>
          {revealed ? (
            <div className="celebrate is-playing gift-moment-art">
              <CelebrationArt flecks={look.burst} seed={giftSeed(card.sku)} reach={art} still={still}>
                <GiftCount count={count}>
                  <GiftItemArt assetUrl={card.assetUrl} category={card.category} size={art} loop />
                </GiftCount>
              </CelebrationArt>
            </div>
          ) : null}
          {!revealed || leaving ? (
            <GiftBox tier={card.tier} size={Math.round(art * 1.05)} motion={still ? 'still' : revealed ? 'exit' : 'unwrap'} className="gift-moment-box" />
          ) : null}
        </GiftLight>
        )}
        {revealed ? (
          <div className="gift-moment-words">
            {!plus && (
              <p className="gift-moment-name">
                <GiftName as="b" name={card.name} count={count} />
                {meaning ? ` · ${meaning}` : ''}
              </p>
            )}
            <p className="sr-only" role="status">
              {t('gift.revealed', {
                item: plus ? t(plus === 'year' ? 'giftWall.plus.year' : 'giftWall.plus.month') : giftName(card.name, count),
                name: from || t('gift.someone'),
              })}
            </p>
            <div className="gift-moment-actions">
              {!actions ? null : thanked ? (
                <span className="gift-done" role="status">
                  <CheckIcon size={15} /> {t('gift.thanked')}
                </span>
              ) : (
                <Button size="lg" onClick={() => void run('thank')}>
                  {t('gift.sayThanks')}
                </Button>
              )}
              {actions && card.equippable &&
                (worn ? (
                  <span className="gift-done" role="status">
                    <CheckIcon size={15} /> {t('gift.wearing')}
                  </span>
                ) : (
                  <Button variant="secondary" onClick={() => void run('wear')}>
                    {t('gift.wear')}
                  </Button>
                ))}
              {actions?.sendBack && card.from && !plus && (
                <Button
                  variant="secondary"
                  onClick={() => {
                    onClose();
                    actions.sendBack!(card);
                  }}
                >
                  {t('gift.sendBack')}
                </Button>
              )}
              <Button variant={actions ? 'ghost' : 'primary'} size={actions ? 'md' : 'lg'} onClick={onClose}>
                {t('gift.close')}
              </Button>
            </div>
            {/* An account limit says what and until when; anything else is a plain "try again". */}
            <SendError error={failed} describe={() => t('gift.actionFailed')} className="gift-moment-error" />
          </div>
        ) : (
          <div className="gift-moment-wait">
            <p className="gift-moment-name" role="status">
              {t('gift.unwrapping')}
            </p>
            <button
              ref={skipRef}
              type="button"
              className="gift-skip"
              onClick={(e) => {
                e.stopPropagation();
                onSkip();
              }}
            >
              {t('gift.skip')}
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

/**
 * When a Hevalo+ gift's time starts, from the recipient's own Hevalo+ (GET /me/plus): running now until a date, waiting
 * for what covers them now to end, or kept while their own plan renews. Null until known, or for a gift with no time
 * left to say anything about.
 */
function usePlusWhen(giftId: string | null, client: ReturnType<typeof useAuth>['client'], t: ReturnType<typeof useT>, locale: string): string | null {
  const [when, setWhen] = useState<string | null>(null);
  useEffect(() => {
    if (!giftId) return;
    let live = true;
    void client.get<PlusMembershipView>('/me/plus').then((res) => {
      const gift = res.ok ? res.data.gifts?.gifts.find((g) => g.giftId === giftId) : undefined;
      if (!live || !gift) return;
      const day = (iso: string | null): string => (iso ? new Date(iso).toLocaleDateString(locale, { dateStyle: 'medium' }) : '');
      setWhen(
        gift.state === 'running'
          ? t('gift.plus.running', { date: day(gift.endsAt) })
          : gift.state === 'waiting'
            ? t('gift.plus.waiting', { date: day(gift.startsAt) })
            : t('gift.plus.banked'),
      );
    });
    return () => {
      live = false;
    };
  }, [giftId, client, t, locale]);
  return when;
}

/** The send's box and the gift it drops over, in pixels: the box a little larger than the gift. */
const SENT_BOX = 140;
const SENT_ART = 96;

/**
 * The sender's moment as a gift goes (shared gift-send.ts): the gift shows in its light, its tier's box drops over it
 * and is tied, then flies up and away leaving a short trail of gold, under "On its way to Rojda", gone in about a second
 * or at a tap. Hevalo+ goes in the grand box, in its own gold. Under Reduce Motion the box is shown tied and still with
 * its line, and fades. A chat announces its sends itself, so there this says nothing to a screen reader; elsewhere
 * (`announce`) its line is said once.
 */
export function GiftSentMoment({
  item,
  line,
  announce = false,
  onDone,
}: {
  item: { sku: string; assetUrl: string | null; category: string; tier?: GiftTier; plus?: PlusGiftId | null };
  /** "On its way to Rojda" */
  line: string;
  announce?: boolean;
  onDone: () => void;
}): React.JSX.Element {
  const still = prefersReducedMotion();
  const done = useRef(onDone);
  done.current = onDone;
  const [leaving, setLeaving] = useState(false);
  const tier: GiftTier | undefined = item.plus ? 'grand' : item.tier;
  // an older card without its tier has no box to go in: the gift shows on its own, as it did
  const wrapped = tier !== undefined;
  const moving = wrapped && !still;
  const id = useSvgId('send');
  const trail = useMemo(() => (moving ? giftSendTrail({ idPrefix: id }) : []), [moving, id]);
  const art = useRef<HTMLSpanElement>(null);
  const caption = useRef<HTMLParagraphElement>(null);
  const flecks = useRef<Array<HTMLSpanElement | null>>([]);

  // The gift, the trail and the line move on the box's own clock, started before the first paint.
  useLayoutEffect(() => {
    if (!moving) return;
    const timing: KeyframeAnimationOptions = { duration: GIFT_SEND_MS, fill: 'both' };
    const runs: Animation[] = [];
    const run = (el: HTMLElement | null, frames: Keyframe[]): void => {
      if (el && typeof el.animate === 'function') runs.push(el.animate(frames, timing));
    };
    run(
      art.current,
      GIFT_SEND_ITEM.map((k) => ({ offset: k.at, opacity: k.o, transform: `scale(${k.sx}, ${k.sy})` })),
    );
    trail.forEach((fleck, i) => run(flecks.current[i] ?? null, fleck.keys.map((k) => boxKeyframe(k, SENT_BOX / 120))));
    const { inMs, riseMs, rise } = GIFT_SEND_CAPTION;
    run(caption.current, [
      { offset: 0, opacity: 0, transform: `translateY(${rise}px)` },
      { offset: inMs / GIFT_SEND_MS, opacity: 0, transform: `translateY(${rise}px)`, easing: 'ease-out' },
      { offset: Math.min(1, (inMs + riseMs) / GIFT_SEND_MS), opacity: 1, transform: 'translateY(0)' },
      { offset: 1, opacity: 1, transform: 'translateY(0)' },
    ]);
    return () => runs.forEach((r) => r.cancel());
  }, [moving, trail]);

  const fade = moving ? GIFT_SEND_FADE_MS : still ? GIFT_SEND_REDUCED_FADE_MS : GIFT_SENT_FADE_MS;
  useEffect(() => {
    // Gone once the box has flown; held still a moment under Reduce Motion, so the line can be read.
    const stay = moving ? GIFT_SEND_MS : wrapped ? GIFT_SEND_REDUCED_HOLD_MS : GIFT_SENT_MS;
    const leave = window.setTimeout(() => setLeaving(true), stay);
    const gone = window.setTimeout(() => done.current(), stay + fade);
    return () => {
      window.clearTimeout(leave);
      window.clearTimeout(gone);
    };
  }, [moving, wrapped, fade]);

  const gift = <GiftItemArt assetUrl={item.assetUrl} category={item.category} size={SENT_ART} loop={!still} plus={item.plus} />;
  return createPortal(
    <div
      className={`gift-sent scheme-night${leaving ? ' is-leaving' : ''}`}
      style={{ '--sent-fade': `${fade}ms` } as CSSProperties}
      onClick={() => done.current()}
      aria-hidden={announce ? undefined : true}
    >
      <GiftLight sku={item.sku} look={GIFT_SENT_LOOK} art={SENT_ART} lit still={still} glow={item.plus ? PLUS_UNWRAP_GLOW : undefined}>
        {moving ? (
          <span className="gift-sent-item" ref={art}>
            {gift}
          </span>
        ) : !wrapped ? (
          <span className="gift-sent-art">{gift}</span>
        ) : null}
        {wrapped && tier ? <GiftBox tier={tier} size={SENT_BOX} motion={moving ? 'send' : 'still'} /> : null}
        {moving && (
          <span className="gift-send-trail" style={{ width: SENT_BOX, height: SENT_BOX }} aria-hidden="true">
            {trail.map((fleck, i) => (
              <span
                key={i}
                ref={(el) => void (flecks.current[i] = el)}
                className="gift-send-fleck"
                style={{
                  left: `${(fleck.box.x / 120) * 100}%`,
                  top: `${(fleck.box.y / 120) * 100}%`,
                  width: `${(fleck.box.w / 120) * 100}%`,
                  height: `${(fleck.box.h / 120) * 100}%`,
                }}
                dangerouslySetInnerHTML={{ __html: fleckSvg(fleck) }}
              />
            ))}
          </span>
        )}
      </GiftLight>
      <p ref={caption} className="gift-sent-line" role={announce ? 'status' : undefined}>
        {line}
      </p>
    </div>,
    document.body,
  );
}

/** A fleck of the trail as its own picture, filling its box. */
function fleckSvg(fleck: GiftSendFleck): string {
  const { x, y, w, h } = fleck.box;
  return `<svg viewBox="${x} ${y} ${w} ${h}" width="100%" height="100%" focusable="false">${fleck.markup}</svg>`;
}

/**
 * A gift given onto your own post, opened from its notice: it is opened on the server (`POST /gifts/:id/open`), then
 * its moment plays over the post as in a chat, with Close alone, since a post has no chat to thank in. Nothing shows
 * if it cannot be opened (not yours, or gone).
 */
export function PostGiftOpen({ giftId, onDone }: { giftId: string; onDone: () => void }): React.JSX.Element | null {
  const { client } = useAuth();
  const [card, setCard] = useState<GiftCard | null>(null);
  const [revealed, setRevealed] = useState(false);
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    let live = true;
    void client.post<{ card: GiftCard }>(`/gifts/${encodeURIComponent(giftId)}/open`).then((res) => {
      if (!live) return;
      if (res.ok) {
        giftsWereOpened();
        setCard(res.data.card);
      } else done.current();
    });
    return () => {
      live = false;
    };
  }, [client, giftId]);

  // the box waits its tier's time, as in a chat; a tap goes on at once
  useEffect(() => {
    if (!card) return;
    const wait = window.setTimeout(() => setRevealed(true), unwrapMs(card.tier));
    return () => window.clearTimeout(wait);
  }, [card]);

  if (!card) return null;
  return <GiftMoment card={card} from={giftSenderName(card.from) ?? ''} revealed={revealed} onSkip={() => setRevealed(true)} onClose={() => done.current()} />;
}
