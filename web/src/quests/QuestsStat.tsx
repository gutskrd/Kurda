import { useEffect, useMemo } from 'react';
import { questRows, waitingRows, type QuestRow } from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { TodayStat, TodayStatSkeleton } from '../home/TodayStat';
import { readSeen, useMoment, writeSeen } from '../home/moments';
import { useLocale, useT } from '../i18n/I18nProvider';
import { Chest } from './Chest';
import type { QuestBoard } from './useQuestDay';
import './quests.css';

/** The chest's width at the card's largest drawing box, so its full drawing is used and the stylesheet only scales it down. */
const STAT_CHEST = 50;

/**
 * Today's quests as the middle column of Home's "Today" card: the next chest inside a ring of one arc per quest, each
 * filling with its progress, and how many are done ("1/3"). While a chest waits, today's or an earlier day's, a soft gold
 * glow sits behind it, which swells in once when a new one is ready. A press opens the quests in full (`QuestsSheet`,
 * held by the card). A failed read keeps the column, and a press reads again.
 */
export function QuestsStat({ board, onOpen }: { board: QuestBoard; onOpen: () => void }): React.JSX.Element {
  const { user } = useAuth();
  const t = useT();
  const locale = useLocale();
  const number = (n: number): string => new Intl.NumberFormat(locale).format(n);
  const who = user?.id ?? null;
  const { day, rows, earlier, chests, done } = board;
  // A chest this browser has not glowed for yet, settled once per answer so marking it does not take it back.
  const fresh = useMemo(() => {
    if (!day || !who) return undefined;
    const seen = new Set(readSeen(who).chests ?? []);
    return [...questRows(day), ...waitingRows(day)].some((r) => r.claimable && !seen.has(r.id));
  }, [day, who]);
  const moment = useMoment('quests', day ? !!fresh : board.loading ? undefined : false);
  useEffect(() => {
    if (moment && who) writeSeen(who, { chests: chests.map((r) => r.id) });
  }, [moment, who, chests]);

  if (!day) {
    if (board.loading) return <TodayStatSkeleton kind="quests" />;
    return (
      <TodayStat
        kind="quests"
        failed
        art={<Chest tier="common" size={STAT_CHEST} />}
        number="–"
        label={t('home.tile.quests')}
        name={`${board.error ?? t('quests.loadFailed')} ${t('common.retry')}`}
        onClick={board.reload}
      />
    );
  }

  const allOpen = rows.length > 0 && rows.every((r) => r.claimed);
  const shown = chests[0] ?? rows[rows.length - 1] ?? earlier[0] ?? null;
  const doneWords = rows.length > 0 ? t('quests.card.done', { done: number(done), total: number(rows.length) }) : t('quests.none');
  const chestWords = chests.length > 1 ? t('quests.card.chests', { count: number(chests.length) }) : chests.length === 1 ? t('quests.card.chest') : null;
  return (
    <TodayStat
      kind="quests"
      art={
        <>
          {chests.length > 0 && <span className="today-stat-glow" />}
          <QuestRing rows={rows} />
          <span className="today-stat-chest">
            <Chest tier={shown?.chest ?? 'common'} open={allOpen} size={STAT_CHEST} />
          </span>
        </>
      }
      glow="var(--gold)"
      moment={moment}
      number={rows.length > 0 ? `${number(done)}/${number(rows.length)}` : '–'}
      label={t('home.tile.quests')}
      name={[t('quests.title'), doneWords, chestWords].filter(Boolean).join(', ')}
      dialog
      onClick={onOpen}
    />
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
    <svg className="today-stat-ring" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      {(rows.length > 0 ? rows : [null]).map((row, i) => {
        const share = row && row.target > 0 ? Math.min(1, row.to / row.target) : 0;
        // Clockwise from the top, each arc starting half a gap after its place.
        const turn = -90 + (360 / count) * i + (gap / around) * 180;
        return (
          <g key={row?.id ?? 'none'} transform={`rotate(${turn} 24 24)`}>
            <circle className="today-stat-ring-track" cx="24" cy="24" r={r} strokeDasharray={`${arc} ${around}`} />
            {share > 0 && (
              <circle className={`today-stat-ring-fill${share >= 1 ? ' is-done' : ''}`} cx="24" cy="24" r={r} strokeDasharray={`${arc * share} ${around}`} />
            )}
          </g>
        );
      })}
    </svg>
  );
}
