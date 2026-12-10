import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { HONEY_PER_FLOWER, TREE_CROP_DROPS, gardenNextStep, gardenUse, gardenPictureOf, isTree, type GardenAnswer, type GardenKey, type GardenStep, type GardenThingView } from '@kurda/shared';
import { Button } from '../components/Button';
import { CoinIcon, GemIcon, WaterIcon } from '../components/icons';
import { wholeCount } from '../components/Count';
import { Sheet } from '../components/Sheet';
import { Skeleton } from '../components/Skeleton';
import { ErrorState } from '../components/states';
import { useLocale, useT } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/en';
import { requestId } from '../lib/api';
import { prefersReducedMotion } from '../lib/motion';
import { playLessonSound } from '../lib/sounds';
import { GardenScene, pictureUrl, type SceneThing } from './GardenScene';
import { SeedShop } from './SeedShop';
import { dailyWords, kindAbout, kindLabel, kindNamed, stageWords, towardWords } from './names';
import { useGarden, type GardenAction } from './useGarden';
import './garden.css';

/** How long a thing that has just grown keeps springing before it rests. */
const SPRING_MS = 600;

/** The line under the garden for the one thing most worth doing next. */
const STEP_WORDS: Record<GardenStep, MessageKey> = {
  pick: 'garden.step.pick',
  pour: 'garden.step.pour',
  land: 'garden.step.land',
  plant: 'garden.step.plant',
  learn: 'garden.step.learn',
};

/**
 * The learner's garden on its hill above the clouds. Lessons bring water; "Water everything" pours it over all that
 * still grows, and each thing can be watered on its own. Harvest kinds, once grown, gather a few gems on each day the
 * learner comes, to be picked; decorations make the hill beautiful, and trees bear a crop now and then. Tapping a thing
 * opens what it is and how far it has come, with picking, moving and putting it in the shed. The seed shop sells kinds and
 * potions for gems, the rare trees for Zêr to adults, and the next ring of land opens for gems once enough lessons are done.
 */
export function GardenPage(): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const number = useCallback((n: number) => wholeCount(n, locale), [locale]);
  const { answer, loading, error, reload, act, setGems } = useGarden();
  const [selected, setSelected] = useState<string | null>(null);
  const [moving, setMoving] = useState<string | null>(null);
  // The Shop's garden card opens the seed shop straight away (?seeds=1).
  const [params] = useSearchParams();
  const [shop, setShop] = useState(() => params.has('seeds'));
  const [shed, setShed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [grew, setGrew] = useState<ReadonlySet<string>>(new Set());
  const spring = useRef<number | null>(null);
  const greeted = useRef(false);

  useEffect(() => () => void (spring.current !== null && window.clearTimeout(spring.current)), []);

  // Keepsakes that arrived when the garden was opened are said once.
  useEffect(() => {
    if (!answer || greeted.current) return;
    greeted.current = true;
    const came = answer.garden.things.filter((x) => answer.arrived.includes(x.id));
    if (came.length > 0) setNote(t('garden.keepsake.arrived', { name: came.map((x) => kindNamed(t, x.kind).name).join(', ') }));
  }, [answer, t]);

  const springUp = useCallback((ids: string[]) => {
    if (ids.length === 0 || prefersReducedMotion()) return;
    setGrew(new Set(ids));
    if (spring.current !== null) window.clearTimeout(spring.current);
    spring.current = window.setTimeout(() => setGrew(new Set()), SPRING_MS);
  }, []);

  const garden = answer?.garden ?? null;
  const things = useMemo(() => garden?.things ?? [], [garden]);
  const standing = useMemo(() => things.filter((x): x is GardenThingView & { u: number; v: number } => x.u !== null && x.v !== null), [things]);
  const stored = useMemo(() => things.filter((x) => x.u === null), [things]);
  const thing = selected ? (things.find((x) => x.id === selected) ?? null) : null;
  const drinks = standing.some((x) => x.toward !== null);

  /** Says what an answer did: what grew, what came ready, what was picked. */
  const tell = useCallback(
    (res: GardenAnswer, extra: string[] = []) => {
      const byId = new Map(res.garden.things.map((x) => [x.id, x]));
      const lines = [...extra];
      for (const g of res.grew) {
        const x = byId.get(g.id);
        if (x) lines.push(t('garden.grew', { name: kindNamed(t, x.kind).name }));
      }
      for (const id of res.ready) {
        const x = byId.get(id);
        if (x) lines.push(t('garden.readyNow', { name: kindNamed(t, x.kind).name }));
      }
      setNote(lines.length > 0 ? lines.join(' ') : null);
      springUp([...res.grew.map((g) => g.id), ...res.ready]);
      if (res.grew.length > 0) playLessonSound('tree-grow');
    },
    [springUp, t],
  );

  const run = useCallback(
    async (key: string, action: GardenAction, body?: Record<string, unknown>): Promise<GardenAnswer | null> => {
      setBusy(key);
      setFailed(null);
      const res = await act(action, body);
      setBusy(null);
      if (!res.ok) {
        setFailed(res.error);
        return null;
      }
      return res.answer;
    },
    [act],
  );

  const pour = async (id?: string) => {
    if (!garden) return;
    playLessonSound('tree-water');
    const res = await run(id ? `water:${id}` : 'water', 'water', id ? { id, count: garden.water } : { count: garden.water });
    if (res) tell(res, res.poured > 0 ? [t('garden.poured', { count: number(res.poured) })] : []);
  };

  const pick = async (id: string) => {
    const res = await run(`harvest:${id}`, 'harvest', { id });
    if (!res) return;
    playLessonSound('reward');
    const paid = res.gewher > 0 ? [t('garden.harvested', { count: number(res.gewher) })] : [];
    if (res.zer > 0) paid.push(t('garden.harvested.zer', { count: number(res.zer) }));
    if (res.bagGift) paid.push(t('garden.harvested.gift', { name: res.bagGift.name }));
    tell(res, paid.length > 0 ? paid : [t('garden.picked')]);
    if (!res.garden.things.some((x) => x.id === id)) setSelected(null);
  };

  const buy = async (kind: GardenKey) => {
    const res = await run(`buy:${kind}`, 'buy', { kind, requestId: requestId() });
    if (!res) return;
    playLessonSound('tree-plant');
    setShop(false);
    setNote(res.placed && res.garden.things.find((x) => x.id === res.placed)?.u === null ? t('garden.shop.toShed', { name: kindNamed(t, kind).name }) : t('garden.shop.bought', { name: kindNamed(t, kind).name }));
    if (res.placed) springUp([res.placed]);
  };

  const moveTo = async (u: number | null, v: number | null) => {
    if (!moving) return;
    const id = moving;
    const res = await run(`move:${id}`, 'move', { id, u, v });
    setMoving(null);
    if (res) {
      setNote(null);
      springUp([id]);
    }
  };

  const toShed = async (x: GardenThingView) => {
    const res = await run(`move:${x.id}`, 'move', { id: x.id, u: null, v: null });
    if (!res) return;
    setSelected(null);
    setNote(t('garden.shed.put', { name: kindNamed(t, x.kind).name }));
  };

  const openLand = async () => {
    const res = await run('open', 'open');
    if (res) {
      playLessonSound('tree-plant');
      setNote(t('garden.land.opened'));
    }
  };

  // The garden is called by its Kurdish name in every language, with what it means above it where that is another.
  const name = t('garden.title');
  const meaning = t('garden.meaning');
  const header = (
    <div className="page-header">
      <span className="eyebrow">{meaning !== name ? meaning : t('garden.eyebrow')}</span>
      <h1 className="page-title">{name}</h1>
      <p className="page-sub">{t('garden.sub')}</p>
    </div>
  );

  if (error && !garden)
    return (
      <div className="container garden-page">
        {header}
        <ErrorState message={error} onRetry={reload} />
      </div>
    );
  if (!garden)
    return (
      <div className="container garden-page" aria-busy={loading}>
        {header}
        <Skeleton w="100%" h={420} radius="var(--r-xl)" />
      </div>
    );

  const label = (x: SceneThing): string => {
    const view = things.find((y) => y.id === x.id);
    const state = view ? stageWords(t, view) : null;
    return [kindLabel(t, x.kind), state].filter(Boolean).join(', ');
  };
  const movingThing = moving ? things.find((x) => x.id === moving) : null;
  const step = gardenNextStep(garden);

  return (
    <div className="container garden-page">
      {header}

      <div className="garden-purse" role="group" aria-label={t('garden.purse')}>
        <span className="garden-chip is-water">
          <WaterIcon size={18} />
          {t('garden.water', { count: number(garden.water) })}
        </span>
        <span className="garden-chip">
          <GemIcon size={18} />
          {t('garden.gems', { count: number(garden.gewher) })}
        </span>
        {garden.zerBuys && (
          <span className="garden-chip">
            <CoinIcon size={18} />
            {t('garden.zer', { count: number(garden.zer) })}
          </span>
        )}
      </div>

      <GardenScene
        level={garden.level}
        things={standing}
        label={t('garden.scene')}
        selected={selected}
        grew={grew}
        onThing={(id) => {
          playLessonSound('tree-touch');
          setSelected(id);
        }}
        onSquare={moving ? (u, v) => void moveTo(u, v) : undefined}
        thingLabel={label}
        squareLabel={(u, v) => {
          const there = standing.find((x) => x.u === u && x.v === v);
          return there ? t('garden.move.swap', { name: kindNamed(t, there.kind).name }) : t('garden.move.here');
        }}
      />

      {moving && movingThing && (
        <div className="garden-moving" role="status">
          <span>{t('garden.move.hint', { name: kindNamed(t, movingThing.kind).name })}</span>
          <Button variant="ghost" size="sm" onClick={() => setMoving(null)}>
            {t('common.cancel')}
          </Button>
        </div>
      )}

      {note && (
        <p className="garden-note" role="status">
          {note}
        </p>
      )}
      {failed && (
        <p className="garden-failed" role="alert">
          {failed}
        </p>
      )}

      {!moving && !note && !failed && (
        <p className="garden-step">
          {t(STEP_WORDS[step])}
          {step === 'learn' && (
            <>
              {' '}
              <Link to="/app/learn" className="reach-line">
                {t('garden.step.learnGo')}
              </Link>
            </>
          )}
        </p>
      )}

      {!moving && (
        <div className="garden-actions">
          <Button
            block
            busy={busy === 'water'}
            disabled={garden.water === 0 || !drinks}
            whyDisabled={garden.water === 0 ? t('garden.pour.none') : t('garden.pour.nothing')}
            onClick={() => void pour()}
          >
            {t('garden.pour')}
          </Button>
          <div className="garden-actions-row">
            <Button variant="secondary" onClick={() => setShop(true)}>
              {t('garden.shop')}
            </Button>
            {stored.length > 0 && (
              <Button variant="secondary" onClick={() => setShed(true)}>
                {t('garden.shed', { count: number(stored.length) })}
              </Button>
            )}
          </div>
        </div>
      )}

      {garden.next ? (
        <section className="garden-land" aria-labelledby="garden-land-title">
          <div>
            <h2 id="garden-land-title" className="garden-land-title">
              {t('garden.land.title')}
            </h2>
            <p className="garden-land-sub">
              {garden.next.lessonsLeft > 0 ? t('garden.land.lessons', { count: number(garden.next.lessonsLeft) }) : t('garden.land.sub')}
            </p>
          </div>
          <Button
            variant="secondary"
            busy={busy === 'open'}
            disabled={garden.next.lessonsLeft > 0 || garden.gewher < garden.next.price}
            whyDisabled={garden.next.lessonsLeft > 0 ? t('garden.land.lessons', { count: number(garden.next.lessonsLeft) }) : t('garden.shop.short', { count: number(garden.next.price - garden.gewher) })}
            onClick={() => void openLand()}
          >
            <GemIcon size={18} />
            {t('garden.land.price', { count: number(garden.next.price) })}
          </Button>
        </section>
      ) : (
        <p className="garden-land-all">{t('garden.land.all')}</p>
      )}

      <Sheet open={thing !== null && !moving} onClose={() => setSelected(null)} label={thing ? kindLabel(t, thing.kind) : ''}>
        {thing && (
          <ThingDetail
            thing={thing}
            water={garden.water}
            busy={busy}
            number={number}
            onWater={() => void pour(thing.id)}
            onPick={() => void pick(thing.id)}
            onMove={() => {
              setMoving(thing.id);
              setSelected(null);
            }}
            onShed={() => void toShed(thing)}
          />
        )}
      </Sheet>

      <Sheet open={shed} onClose={() => setShed(false)} label={t('garden.shed.title')}>
        <div className="garden-sheet">
          <h2 className="garden-sheet-title">{t('garden.shed.title')}</h2>
          <p className="garden-sheet-sub">{t('garden.shed.sub')}</p>
          <ul className="garden-shed">
            {stored.map((x) => (
              <li key={x.id}>
                <img src={pictureUrl(gardenPictureOf(x.kind, x.stage, x.ready))} alt="" className="garden-shed-picture" />
                <span className="garden-shed-name">{kindLabel(t, x.kind)}</span>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setShed(false);
                    setMoving(x.id);
                  }}
                >
                  {t('garden.place')}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      </Sheet>

      <Sheet open={shop} onClose={() => setShop(false)} label={t('garden.shop.title')}>
        <SeedShop garden={garden} busy={busy} number={number} onBuy={(kind) => void buy(kind)} onGems={setGems} />
      </Sheet>
    </div>
  );
}

/** What a thing is, how far it has come, and what can be done with it now. */
function ThingDetail({
  thing,
  water,
  busy,
  number,
  onWater,
  onPick,
  onMove,
  onShed,
}: {
  thing: GardenThingView;
  water: number;
  busy: string | null;
  number: (n: number) => string;
  onWater: () => void;
  onPick: () => void;
  onMove: () => void;
  onShed: () => void;
}): React.JSX.Element {
  const t = useT();
  const named = kindNamed(t, thing.kind);
  const toward = towardWords(t, thing, number);
  const share = thing.toward && thing.toward.of > 0 ? Math.min(1, thing.toward.done / thing.toward.of) : 0;
  const state = stageWords(t, thing);
  const placed = thing.u !== null;
  // A grown tree with gems to pick still drinks toward its next crop; one whose crop waits does not.
  const canWater = placed && thing.toward !== null;
  const harvest = gardenUse(thing.kind) === 'harvest';
  return (
    <div className="garden-sheet garden-detail">
      <img src={pictureUrl(gardenPictureOf(thing.kind, thing.stage, thing.ready))} alt="" className="garden-detail-picture" />
      <h2 className="garden-sheet-title">{named.name}</h2>
      <p className="garden-detail-meta">{[named.meaning, state].filter(Boolean).join(' · ')}</p>
      <p className={`garden-use garden-use--${harvest ? 'harvest' : 'decoration'}`}>
        {harvest && <GemIcon size={14} />}
        {harvest ? t('garden.use.harvest') : t('garden.use.decoration')}
      </p>
      <p className="garden-sheet-sub">{kindAbout(t, thing.kind)}</p>
      {toward && thing.toward && (
        <div className="garden-progress">
          <div className="garden-bar" role="progressbar" aria-valuemin={0} aria-valuemax={thing.toward.of} aria-valuenow={thing.toward.done} aria-label={toward}>
            <span style={{ width: `${share * 100}%` }} />
          </div>
          <span className="garden-progress-words">{toward}</span>
        </div>
      )}
      {thing.watered && <p className="garden-hint">{t('garden.byWell')}</p>}
      {harvest && <p className="garden-hint">{dailyWords(t, thing, number)}</p>}
      {thing.kind === 'beehive' && <p className="garden-hint">{t('garden.hive.flowers', { count: number(HONEY_PER_FLOWER) })}</p>}
      {isTree(thing.kind) && !thing.ready && <p className="garden-hint">{t('garden.tree.bears', { count: number(TREE_CROP_DROPS) })}</p>}
      <div className="garden-detail-actions">
        {thing.ready && (
          <Button block busy={busy === `harvest:${thing.id}`} onClick={onPick}>
            {thing.pays > 0 && <GemIcon size={18} />}
            {thing.pays > 0 ? t('garden.harvest', { count: number(thing.pays) }) : t('garden.pickCrop')}
          </Button>
        )}
        {canWater && (
          <Button block busy={busy === `water:${thing.id}`} disabled={water === 0} whyDisabled={t('garden.pour.none')} onClick={onWater}>
            {t('garden.waterThis')}
          </Button>
        )}
        <div className="garden-actions-row">
          <Button variant="secondary" onClick={onMove}>
            {placed ? t('garden.move') : t('garden.place')}
          </Button>
          {placed && (
            <Button variant="ghost" busy={busy === `move:${thing.id}`} onClick={onShed}>
              {t('garden.toShed')}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
