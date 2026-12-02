import { useEffect, useMemo, useState } from 'react';
import { questRows, waitingRows, withOpened, type QuestRow } from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { Button } from '../components/Button';
import { Sheet } from '../components/Sheet';
import { HomeTile, HomeTileSkeleton } from '../home/HomeTile';
import { readSeen, useMoment, writeSeen } from '../home/moments';
import { useLocale, useT } from '../i18n/I18nProvider';
import { Chest } from './Chest';
import { ChestScreen } from './ChestScreen';
import { QuestList } from './QuestList';
import { useQuestDay } from './useQuestDay';
import './quests.css';

/** The chest's width before the tile scales it into the ring. */
const TILE_CHEST = 30;

/**
 * Today's quests as Home's middle tile: the next chest inside a ring of one arc per quest, each filling with its
 * progress, and how many are done ("1/3"). While a chest waits, today's or an earlier day's, a soft gold glow sits
 * behind it and the tile is rimmed in gold; it swells once when a new one is ready. A press opens a sheet with the
 * quests in full, this month's count, the past week's unopened chests ("Earlier", so none is lost at midnight) and
 * "Open chest". A failed read keeps the tile, and a press reads again.
 */
export function QuestsTile(): React.JSX.Element {
  const { user } = useAuth();
  const t = useT();
  const locale = useLocale();
  const { day, error, loading, reload } = useQuestDay();
  const [opened, setOpened] = useState<ReadonlySet<string>>(() => new Set());
  const [view, setView] = useState<'tile' | 'sheet' | 'chest'>('tile');
  const number = (n: number): string => new Intl.NumberFormat(locale).format(n);
  const who = user?.id ?? null;

  const rows = useMemo(() => withOpened(questRows(day), opened), [day, opened]);
  const earlier = useMemo(() => withOpened(waitingRows(day), opened), [day, opened]);
  // Today's chests first, then those still waiting from earlier days, newest first.
  const chests = useMemo(() => [...rows, ...earlier].filter((r) => r.claimable), [rows, earlier]);
  // A chest this browser has not glowed for yet, settled once per answer so marking it does not take it back.
  const fresh = useMemo(() => {
    if (!day || !who) return undefined;
    const seen = new Set(readSeen(who).chests ?? []);
    return [...questRows(day), ...waitingRows(day)].some((r) => r.claimable && !seen.has(r.id));
  }, [day, who]);
  const moment = useMoment('quests', day ? !!fresh : loading ? undefined : false);
  useEffect(() => {
    if (moment && who) writeSeen(who, { chests: chests.map((r) => r.id) });
  }, [moment, who, chests]);

  if (!day) {
    if (loading) return <HomeTileSkeleton kind="quests" />;
    return (
      <HomeTile
        kind="quests"
        failed
        art={<Chest tier="common" size={TILE_CHEST} />}
        number="–"
        label={t('home.tile.quests')}
        name={`${error ?? t('quests.loadFailed')} ${t('common.retry')}`}
        onClick={reload}
      />
    );
  }

  const done = rows.filter((r) => r.to >= r.target).length;
  const allOpen = rows.length > 0 && rows.every((r) => r.claimed);
  const shown = chests[0] ?? rows[rows.length - 1] ?? earlier[0] ?? null;
  const doneWords = rows.length > 0 ? t('quests.card.done', { done: number(done), total: number(rows.length) }) : t('quests.none');
  const chestWords = chests.length > 1 ? t('quests.card.chests', { count: number(chests.length) }) : chests.length === 1 ? t('quests.card.chest') : null;
  return (
    <>
      <HomeTile
        kind="quests"
        art={
          <>
            {chests.length > 0 && <span className="home-tile-glow" />}
            <QuestRing rows={rows} />
            <span className="home-tile-chest">
              <Chest tier={shown?.chest ?? 'common'} open={allOpen} size={TILE_CHEST} />
            </span>
          </>
        }
        reward={chests.length > 0}
        moment={moment}
        number={rows.length > 0 ? `${number(done)}/${number(rows.length)}` : '–'}
        label={t('home.tile.quests')}
        name={[t('quests.title'), doneWords, chestWords].filter(Boolean).join(', ')}
        dialog
        onClick={() => setView('sheet')}
      />

      <Sheet open={view === 'sheet'} onClose={() => setView('tile')} label={t('quests.title')} className="quests-sheet">
        <h2 className="quests-sheet-title">{t('quests.title')}</h2>
        {rows.length > 0 ? <QuestList rows={rows} /> : <p className="quests-month">{t('quests.none')}</p>}
        <p className="quests-month">{t('quests.month', { count: number(day.monthDone) })}</p>
        {earlier.length > 0 && (
          <section className="quests-earlier" aria-labelledby="quests-earlier-title">
            <h3 className="quests-earlier-title" id="quests-earlier-title">
              {t('quests.earlier')}
            </h3>
            <p className="quests-earlier-note">{t('quests.earlierNote')}</p>
            <QuestList rows={earlier} />
          </section>
        )}
        {chests.length > 0 && (
          <Button size="lg" block onClick={() => setView('chest')}>
            {t('quests.openChest')}
          </Button>
        )}
      </Sheet>

      {view === 'chest' && (
        <ChestScreen
          chests={chests}
          onOpened={(id) => setOpened((s) => new Set(s).add(id))}
          onClose={() => setView('sheet')}
          doneLabel={t('common.done')}
        />
      )}
    </>
  );
}

/** Today's quests as a ring of arcs round the chest, one per quest, each filling in gold with its progress. */
function QuestRing({ rows }: { rows: readonly QuestRow[] }): React.JSX.Element {
  const count = Math.max(1, rows.length);
  const r = 22;
  const around = 2 * Math.PI * r;
  // The space between two arcs, in the ring's own units; the rounded ends take a little of it.
  const gap = count > 1 ? 7 : 0;
  const arc = around / count - gap;
  return (
    <svg className="home-tile-ring" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      {(rows.length > 0 ? rows : [null]).map((row, i) => {
        const share = row && row.target > 0 ? Math.min(1, row.to / row.target) : 0;
        // Clockwise from the top, each arc starting half a gap after its place.
        const turn = -90 + (360 / count) * i + (gap / around) * 180;
        return (
          <g key={row?.id ?? 'none'} transform={`rotate(${turn} 24 24)`}>
            <circle className="home-tile-ring-track" cx="24" cy="24" r={r} strokeDasharray={`${arc} ${around}`} />
            {share > 0 && <circle className={`home-tile-ring-fill${share >= 1 ? ' is-done' : ''}`} cx="24" cy="24" r={r} strokeDasharray={`${arc * share} ${around}`} />}
          </g>
        );
      })}
    </svg>
  );
}
