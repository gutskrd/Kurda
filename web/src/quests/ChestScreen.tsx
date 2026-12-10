import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { BURST, CHEST_BOX, compactCount, CHEST_HOP_LAND, CHEST_HOP_MS, CHEST_OPEN_TOP, celebrationPlan, type ChestOpening, type ChestTier } from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { isKnownAdult } from '../gifts/nudges';
import { PLUS_PAGE_OPEN } from '../plus/open';
import { CloseIcon, CoinIcon, GemIcon } from '../components/icons';
import { wrapTab } from '../components/Sheet';
import { PotionArt } from '../learn/HeartArt';
import { CelebrationArt } from '../ranks/Celebration';
import { useRail } from '../social/RailProvider';
import { describeError } from '../lib/api';
import { useCelebrationMoment, useCountUp } from '../lib/motion';
import { lockPageScroll } from '../lib/scrollLock';
import { playLessonSound } from '../lib/sounds';
import { useLocale, useT } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/en';
import { Chest } from './Chest';
import './quests.css';

/** A chest waiting to be opened: its quest, and how much it holds. */
export interface ChestToOpen {
  id: string;
  chest: ChestTier;
}

const TIER: Record<ChestTier, MessageKey> = {
  common: 'quests.tier.common',
  rare: 'quests.tier.rare',
  epic: 'quests.tier.epic',
};

/** The celebration's colours for each tier (ranks.css `tone-*`): gold, pale gold and copper. */
const TONE: Record<ChestTier, string> = { common: 'zer', rare: 'sterk', epic: 'sifir' };
/**
 * The chest's drawn width, for its detail; quests.css sets its size on the screen, about two thirds of a phone's width.
 */
const CHEST_SIZE = 280;
/** The contents' tile stands this far up the chest (a share of its height), clear of the open lid. */
const TILE_AT = `calc(${((100 * (CHEST_BOX.y + CHEST_BOX.h - CHEST_OPEN_TOP)) / CHEST_BOX.h).toFixed(1)}% + 8px)`;
/**
 * The celebration starts as the chest lands from its hop (shared CHEST_HOP, played by quests.css), not at its first
 * frame; the stylesheet delays the ring and the words by the same amount.
 */
const LAND_DELAY_MS = CHEST_HOP_MS * CHEST_HOP_LAND - celebrationPlan(false).hapticAtMs;

type Phase = 'closed' | 'opening' | 'open' | 'gone';

/**
 * Opening a quest's chest over the whole screen in its tier's colour. A tap claims it (POST /me/quests/:id/claim,
 * where the server decides the reward); the lid pops, colours burst out, the gems (and a member's Zêr) land and the
 * corner balances count up. Then the next waiting chest, or onward. A failure leaves the chest shut for another tap; one opened elsewhere
 * says so. As a dialog it traps focus, Escape or ✕ leaves it shut for later, and focus returns where it was.
 */
export function ChestScreen({
  chests,
  onOpened,
  onClose,
  doneLabel,
}: {
  /** The chests to open, in order. */
  chests: ChestToOpen[];
  /** A chest was opened, with what it held, or null when it had been opened already. */
  onOpened: (questId: string, opening: ChestOpening | null) => void;
  onClose: () => void;
  /** The button's label once the last chest is open. */
  doneLabel: string;
}): React.JSX.Element | null {
  const t = useT();
  const { client } = useAuth();
  const { refresh } = useRail();
  const titleId = useId();
  // The chests as they were on opening, so those opened since stay in the count.
  const [queue] = useState(chests);
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>('closed');
  const [opening, setOpening] = useState<ChestOpening | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const tap = useRef<HTMLButtonElement>(null);
  const go = useRef<HTMLButtonElement>(null);
  const sending = useRef(false);
  const close = useRef(onClose);
  close.current = onClose;
  const busy = useRef(false);
  busy.current = phase === 'opening';
  const chest = queue[index];

  useEffect(() => {
    const restore = document.activeElement as HTMLElement | null;
    const unlock = lockPageScroll();
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        // The lesson's own Escape would leave the lesson; this one only closes the chest.
        e.preventDefault();
        if (!busy.current) close.current();
      } else if (box.current) wrapTab(e, box.current);
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      unlock();
      restore?.focus?.({ preventScroll: true });
    };
  }, []);

  // Each chest takes focus as it arrives, and the onward button once it is open.
  useEffect(() => {
    if (phase === 'closed') tap.current?.focus({ preventScroll: true });
    else if (phase === 'open' || phase === 'gone') go.current?.focus({ preventScroll: true });
  }, [phase, index]);

  if (!chest) return null;

  const open = async (): Promise<void> => {
    if (sending.current || phase !== 'closed') return;
    sending.current = true;
    setPhase('opening');
    setProblem(null);
    const res = await client.post<ChestOpening>(`/me/quests/${encodeURIComponent(chest.id)}/claim`);
    sending.current = false;
    if (res.ok) {
      setOpening(res.data);
      setPhase('open');
      onOpened(chest.id, res.data);
      playLessonSound('reward');
      // The purse in the top bar shows the new balance too.
      refresh();
      return;
    }
    if (res.error.code === 'QUEST_CLAIMED') {
      setPhase('gone');
      onOpened(chest.id, null);
      return;
    }
    setPhase('closed');
    setProblem(res.error.code === 'QUEST_NOT_DONE' ? t('quests.notDone') : `${describeError(res.error, t)} ${t('quests.stillHere')}`);
  };

  const more = index < queue.length - 1;
  const onward = (): void => {
    if (!more) {
      onClose();
      return;
    }
    setIndex(index + 1);
    setPhase('closed');
    setOpening(null);
    setProblem(null);
  };
  const tier = t(TIER[chest.chest]);

  return createPortal(
    <div className={`chest-screen tier-${chest.chest} is-${phase}`} role="dialog" aria-modal="true" aria-labelledby={titleId} ref={box}>
      <div className="chest-top">
        <button type="button" className="chest-close" aria-label={t('common.close')} onClick={onClose} disabled={phase === 'opening'}>
          <CloseIcon size={22} />
        </button>
        {opening && (
          <span className="chest-balances">
            {typeof opening.gewherBalance === 'number' && <Balance key={`g${index}`} kind="gems" balance={opening.gewherBalance} amount={opening.gewher} />}
            {opening.earnsZer && <Balance key={`z${index}`} kind="zer" balance={opening.balance} amount={opening.amount} />}
          </span>
        )}
      </div>
      <div className="chest-stage">
        <h2 className="chest-tier" id={titleId}>
          {tier}
        </h2>
        {phase === 'open' && opening ? (
          <Opened key={index} tier={chest.chest} opening={opening} onGarden={onClose} />
        ) : (
          <button
            type="button"
            ref={tap}
            className="chest-tap"
            onClick={() => void open()}
            aria-label={t('quests.openChest')}
            aria-disabled={phase !== 'closed'}
          >
            <span className="chest-float">
              <Chest tier={chest.chest} open={phase === 'gone'} shine={phase === 'closed'} size={CHEST_SIZE} />
            </span>
            <span className="chest-hint" aria-hidden="true">
              {phase === 'opening' ? t('quests.opening') : phase === 'gone' ? '' : t('quests.tapToOpen')}
            </span>
          </button>
        )}
        {problem && (
          <p className="chest-problem" role="alert">
            {problem}
          </p>
        )}
        {phase === 'gone' && (
          <p className="chest-note" role="status">
            {t('quests.alreadyOpen')}
          </p>
        )}
      </div>
      <div className="chest-foot">
        {(phase === 'open' || phase === 'gone') && (
          // Styled as a Button, but a plain button so focus can be put on it.
          <button type="button" ref={go} className="btn btn-primary btn-lg chest-go" onClick={onward}>
            {more ? t('quests.nextChest') : doneLabel}
          </button>
        )}
      </div>
    </div>,
    document.body,
  );
}

/**
 * The opened chest: it hops, light rises out of it as it lands, and what it held rises as tiles over the lid: the
 * garden's gems for everyone, a member's Zêr, and a brass or gold chest's potion (lesson hearts). The first chest
 * holds extra gems and leads to the seed shop, so a new learner plants something with them at once. A known adult who
 * does not earn Zêr is told once that Zêr is a members' perk.
 */
function Opened({ tier, opening, onGarden }: { tier: ChestTier; opening: ChestOpening; onGarden: () => void }): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const { user } = useAuth();
  const moment = useCelebrationMoment(LAND_DELAY_MS);
  const number = (n: number): string => new Intl.NumberFormat(locale).format(n);
  const gems = opening.gewher ?? 0;
  const zer = opening.earnsZer ? opening.amount : 0;
  const potion = opening.potion === true;
  const first = opening.firstGewher ?? 0;
  return (
    <div className={`celebrate chest-opened tone-${TONE[tier]} ${moment.playing ? 'is-playing' : 'is-done'}`} onClick={moment.playing ? moment.skip : undefined}>
      <CelebrationArt flecks={BURST.tier} seed={gems * 5 + zer * 7 + tier.length} reach={170} delayMs={LAND_DELAY_MS}>
        <span className="chest-open-stage">
          <span className="chest-tiles" aria-hidden="true" style={{ bottom: TILE_AT }}>
            {gems > 0 && (
              <span className="chest-tile">
                <GemIcon size={36} />
                <span dir="ltr">{`× ${number(gems)}`}</span>
              </span>
            )}
            {zer > 0 && <ZerTile number={number(zer)} />}
            {potion && (
              <span className="chest-tile">
                <PotionArt size={44} />
                <span dir="ltr">× 1</span>
              </span>
            )}
          </span>
          <Chest tier={tier} open popping size={CHEST_SIZE} />
        </span>
      </CelebrationArt>
      {gems > 0 || zer > 0 ? (
        <p className="celebrate-details chest-reward">
          {gems > 0 && (
            <span className="chest-reward-part">
              <span className="chest-coin is-gem" aria-hidden="true">
                <GemIcon size={30} />
              </span>
              <span dir="ltr">{t('quests.gems', { amount: number(gems) })}</span>
            </span>
          )}
          {zer > 0 && (
            <span className="chest-reward-part">
              <span className="chest-coin" aria-hidden="true">
                <CoinIcon size={30} weight="fill" />
              </span>
              <span dir="ltr">{t('quests.reward', { amount: number(zer) })}</span>
            </span>
          )}
        </p>
      ) : (
        !potion && (
          <p className="celebrate-details chest-members" role="status">
            {t('quests.doneOne')}
          </p>
        )
      )}
      {potion && (
        <p className="celebrate-details chest-potion-line" role="status">
          {t('quests.potion')}
        </p>
      )}
      {first > 0 && (
        <p className="celebrate-details chest-first">
          {t('quests.firstGems', { amount: number(first) })}{' '}
          <Link to="/app/garden?seeds=1" className="reach-line" onClick={onGarden}>
            {t('quests.firstGemsGo')}
          </Link>
        </p>
      )}
      {!opening.earnsZer && PLUS_PAGE_OPEN && isKnownAdult(user) && <p className="celebrate-details chest-members-note">{t('quests.membersZer')}</p>}
    </div>
  );
}

/** The Zêr the chest held, as a tile risen over its open lid. */
function ZerTile({ number, style }: { number: string; style?: React.CSSProperties }): React.JSX.Element {
  return (
    <span className="chest-tile" aria-hidden="true" style={style}>
      <CoinIcon size={36} weight="fill" />
      <span dir="ltr">{`× ${number}`}</span>
    </span>
  );
}

/** A balance in the corner, the gems or the Zêr, counting up by what the chest held. */
function Balance({ kind, balance, amount }: { kind: 'gems' | 'zer'; balance: number; amount: number }): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const number = (n: number): string => new Intl.NumberFormat(locale).format(n);
  const shown = useCountUp(balance, { from: Math.max(0, balance - amount), delayMs: 500 });
  return (
    <p className={`chest-balance is-${kind}`}>
      {kind === 'gems' ? <GemIcon size={20} /> : <CoinIcon size={20} weight="fill" />}
      {/* Short where the purse has grown long (12.3K), as in the top bar; said whole as it lands. */}
      <span aria-hidden="true">{compactCount(shown, locale)}</span>
      {/* Announced once, as it lands. */}
      <span className="sr-only" role="status">
        {t(kind === 'gems' ? 'quests.gotGems' : 'quests.got', { amount: number(amount), balance: number(balance) })}
      </span>
    </p>
  );
}
