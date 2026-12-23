/** The setup before an evening of Impostor on one phone: who is playing, the way to play, the cards, and the rules. */
import { useState } from 'react';
import {
  COUCH_CLUE_SECONDS,
  COUCH_DEFAULTS,
  COUCH_MAX_PLAYERS,
  COUCH_MIN_PLAYERS,
  COUCH_NAME_MAX,
  COUCH_ROUNDS,
  COUCH_TALK_SECONDS,
  COUCH_TWO_IMPOSTORS_FROM,
  COUCH_VOTES,
  COUCH_WAYS,
  couchNames,
  dialectDirection,
  impostorCategoriesInOrder,
  impostorCategoryTone,
  impostorWayTone,
  meaningShown,
  type CouchOffer,
  type CouchSettings,
  type GameDialect,
  type GameDifficulty,
} from '@kurda/shared';
import { Button } from '../components/Button';
import { CaretDownIcon, ChatsIcon, CloseIcon, PlusIcon, RedoIcon, SlidersIcon, TimerIcon } from '../components/icons';
import { DealRefused, type DealRefusal } from '../games/DealRefused';
import { RoundNote, RoundPlayed, type DailyRound } from '../games/dailyRound';
import { useGameDialect } from '../games/soloRounds';
import { useDigits, useT } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/en';
import { dialectName } from '../learn/map';
import { firstInitial } from '../lib/initials';
import { ChipRadio } from '../play/ChipRadio';
import { CategoryArt, WayArt } from './art';
import { leftFits, readKept, type CardsLeft } from './couchEvening';
import { PictureRadio } from './PictureRadio';
import { WAY_KEY, WAY_NOTE } from './ways';
import { useReader } from '../games/reader';

const VOTE_KEY: Record<CouchSettings['vote'], MessageKey> = { secret: 'games.couch.vote.secret', open: 'games.couch.vote.open' };
const LEVEL_KEY: Record<GameDifficulty, MessageKey> = {
  beginner: 'games.solo.difficulty.beginner',
  intermediate: 'games.solo.difficulty.intermediate',
  advanced: 'games.solo.difficulty.advanced',
};

export function CouchSetup({
  offers,
  busy,
  failed,
  daily,
  left,
  askedWay,
  askedCategory,
  onStart,
}: {
  offers: readonly CouchOffer[];
  busy: boolean;
  failed: DealRefusal | null;
  /** the day's round of the game */
  daily: DailyRound;
  /** cards of an evening under way, which the setup opens on and a start goes on with */
  left: CardsLeft | null;
  /** a way to play chosen before the setup opened: it wins over the one this phone remembers */
  askedWay: CouchSettings['way'] | null;
  /** a category chosen before the setup opened, by its slug */
  askedCategory: string | null;
  onStart: (names: string[], settings: CouchSettings, dialect: GameDialect, difficulty: GameDifficulty, category: string | null) => void;
}): React.JSX.Element {
  const t = useT();
  const digits = useDigits();
  const reader = useReader();
  // the learner's own Kurdish first, where the game is offered in it
  const preferred = useGameDialect();
  const [kept] = useState(readKept);
  const [names, setNames] = useState<string[]>(() => (kept && kept.names.length >= COUCH_MIN_PLAYERS ? kept.names : Array.from({ length: COUCH_MIN_PLAYERS + 1 }, () => '')));
  const [settings, setSettings] = useState<CouchSettings>(() => ({ ...(kept?.settings ?? COUCH_DEFAULTS), ...(askedWay ? { way: askedWay } : {}) }));
  const [dialect, setDialect] = useState<GameDialect>(() => left?.dialect ?? (offers.some((o) => o.dialect === preferred) ? preferred : offers[0]!.dialect));
  const [difficulty, setDifficulty] = useState<GameDifficulty | null>(left?.difficulty ?? null);
  const [category, setCategory] = useState((left ? left.category : askedCategory) ?? '');
  const [slip, setSlip] = useState<MessageKey | null>(null);

  const offer = offers.find((o) => o.dialect === dialect) ?? offers[0]!;
  const level = offer.difficulties.find((d) => d.difficulty === difficulty) ?? offer.difficulties[0]!;
  const chosenCategory = level.categories.some((c) => c.slug === category) ? category : '';
  const goesOn = leftFits(left, offer.dialect, level.difficulty, chosenCategory || null);
  const script = dialectDirection(offer.dialect);
  const set = <K extends keyof CouchSettings>(key: K, value: CouchSettings[K]): void => setSettings((s) => ({ ...s, [key]: value }));
  const canRemove = names.length > COUCH_MIN_PLAYERS, canAdd = names.length < COUCH_MAX_PLAYERS, roomForTwo = names.length >= COUCH_TWO_IMPOSTORS_FROM;
  // an empty box takes the name on its placeholder: "Player 3"
  const named = names.map((n, i) => (n.trim() === '' ? t('games.couch.playerName', { n: i + 1 }) : n));

  function start(): void {
    const checked = couchNames(named);
    if (!checked.ok) return setSlip(checked.reason === 'same' ? 'games.couch.names.same' : 'games.couch.names.empty');
    setSlip(null);
    onStart(checked.names, { ...settings, impostors: checked.names.length >= COUCH_TWO_IMPOSTORS_FROM ? settings.impostors : 1 }, offer.dialect, level.difficulty, chosenCategory || null);
  }

  const clueNow = settings.clueSeconds === 0 ? t('games.couch.noClock') : t('games.party.seconds', { count: settings.clueSeconds });
  const talkNow = settings.talkSeconds === 0 ? t('games.couch.noClock') : t('games.couch.minutes', { count: settings.talkSeconds / 60 });

  return (
    <form
      className="couch-setup"
      onSubmit={(e) => {
        e.preventDefault();
        start();
      }}
    >
      <p className="page-sub couch-lead">{t('games.couch.blurb')}</p>

      <div className="couch-step">
        <fieldset className="couch-players">
          <legend className="couch-step-title">
            <span className="couch-step-n" aria-hidden="true">
              1
            </span>
            {t('games.couch.players')}
          </legend>
          <ol className="couch-names">
            {names.map((name, i) => (
              <li key={i} className="couch-name">
                <span className="couch-name-n" aria-hidden="true">
                  {name.trim() === '' ? digits(i + 1) : firstInitial(name)}
                </span>
                <input
                  className="input"
                  value={name}
                  maxLength={COUCH_NAME_MAX}
                  placeholder={t('games.couch.playerName', { n: i + 1 })}
                  aria-label={t('games.couch.playerName', { n: i + 1 })}
                  autoComplete="off"
                  enterKeyHint="next"
                  onChange={(e) => setNames(names.map((n, j) => (j === i ? e.target.value : n)))}
                />
                {canRemove && (
                  <button type="button" className="couch-name-remove" aria-label={t('games.couch.removePlayer', { name: named[i]! })} onClick={() => setNames(names.filter((_, j) => j !== i))}>
                    <CloseIcon size={18} />
                  </button>
                )}
              </li>
            ))}
          </ol>
          {canAdd && (
            <Button type="button" variant="secondary" size="sm" className="couch-add" onClick={() => setNames([...names, ''])}>
              <PlusIcon size={16} />
              {t('games.couch.addPlayer')}
            </Button>
          )}
          {slip && (
            <p className="party-hint" role="alert">
              {t(slip)}
            </p>
          )}
        </fieldset>
      </div>

      <div className="couch-step">
        <PictureRadio
          step={2}
          label={t('games.couch.way')}
          layout="cards"
          value={settings.way}
          onChange={(v) => set('way', v)}
          options={COUCH_WAYS.map((w) => ({ value: w, label: t(WAY_KEY[w]), hint: t(WAY_NOTE[w]), art: <WayArt way={w} size={60} />, tone: impostorWayTone(w) }))}
        />
        {roomForTwo && (
          <ChipRadio label={t('games.couch.impostors')} value={settings.impostors} onChange={(v) => set('impostors', v)} options={([1, 2] as const).map((n) => ({ value: n, label: digits(n) }))} />
        )}
      </div>

      <div className="couch-step">
        {level.categories.length > 0 && (
          <PictureRadio
            step={3}
            label={t('games.impostor.category')}
            layout="tiles"
            value={chosenCategory}
            onChange={setCategory}
            first={12}
            moreLabel={(count) => t('common.showMoreCount', { count })}
            options={[
              { value: '', label: t('games.couch.anyCategory'), art: <CategoryArt category={null} size={48} />, tone: impostorCategoryTone(null) },
              ...impostorCategoriesInOrder(level.categories).map((c) => ({
                value: c.slug,
                label: c.ku,
                hint: meaningShown(c.meanings, reader) ?? undefined,
                lang: script.lang,
                art: <CategoryArt category={c.slug} size={48} />,
                tone: impostorCategoryTone(c.slug),
              })),
            ]}
          />
        )}
        {offers.length > 1 && (
          <ChipRadio label={t('games.dialect')} value={offer.dialect} onChange={setDialect} options={offers.map((o) => ({ value: o.dialect, label: dialectName(t, o.dialect) }))} />
        )}
        {offer.difficulties.length > 1 && (
          <ChipRadio
            label={t('games.party.level')}
            value={level.difficulty}
            onChange={setDifficulty}
            options={offer.difficulties.map((d) => ({ value: d.difficulty, label: t(LEVEL_KEY[d.difficulty]) }))}
          />
        )}
      </div>

      {/* the rules have sensible answers already: they wait folded, saying what they are set to */}
      <details className="couch-rules">
        <summary className="couch-rules-head">
          <span className="couch-rules-title">
            <SlidersIcon size={18} />
            {t('games.couch.rules')}
          </span>
          <span className="couch-rules-now" aria-hidden="true">
            <span>
              <RedoIcon size={14} />
              {digits(settings.rounds)}
            </span>
            <span>
              <TimerIcon size={14} />
              {clueNow}
            </span>
            <span>
              <ChatsIcon size={14} />
              {talkNow}
            </span>
          </span>
          <span className="couch-rules-caret" aria-hidden="true">
            <CaretDownIcon size={16} />
          </span>
        </summary>
        <div className="couch-rules-body">
          <ChipRadio label={t('games.couch.rounds')} value={settings.rounds} onChange={(v) => set('rounds', v)} options={COUCH_ROUNDS.map((n) => ({ value: n, label: digits(n) }))} />
          <ChipRadio
            label={t('games.impostor.clueTime')}
            value={settings.clueSeconds}
            onChange={(v) => set('clueSeconds', v)}
            options={COUCH_CLUE_SECONDS.map((sec) => ({ value: sec, label: sec === 0 ? t('games.couch.noClock') : t('games.party.seconds', { count: sec }) }))}
          />
          <ChipRadio
            label={t('games.couch.talkTime')}
            value={settings.talkSeconds}
            onChange={(v) => set('talkSeconds', v)}
            options={COUCH_TALK_SECONDS.map((sec) => ({ value: sec, label: sec === 0 ? t('games.couch.noClock') : t('games.couch.minutes', { count: sec / 60 }) }))}
          />
          <ChipRadio label={t('games.impostor.vote.phase')} value={settings.vote} onChange={(v) => set('vote', v)} options={COUCH_VOTES.map((v) => ({ value: v, label: t(VOTE_KEY[v]) }))} />
        </div>
      </details>

      <div className="couch-go">
        {daily.spent && !goesOn ? (
          <RoundPlayed round={daily} />
        ) : (
          <>
            {failed && <DealRefused refusal={failed} />}
            <Button type="submit" size="lg" block disabled={busy} className="couch-deal-btn">
              {busy ? t('games.couch.dealing') : t('games.couch.start')}
            </Button>
            <RoundNote round={daily} />
          </>
        )}
        <p className="couch-note muted">{t('games.couch.noPay')}</p>
      </div>
    </form>
  );
}
