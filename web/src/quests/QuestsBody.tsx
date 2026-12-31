import { numberText } from '@kurda/shared';
import { Button } from '../components/Button';
import { useLocale, useT } from '../i18n/I18nProvider';
import { PotionCount } from '../learn/Hearts';
import { useApiGet } from '../lib/useApi';
import { QuestList } from './QuestList';
import type { QuestBoard } from './useQuestDay';
import './quests.css';

/**
 * Today's quests, this month's count, the learner's potions (which brass and gold chests hold), the past week's unopened
 * chests ("Earlier", so none is lost at midnight) and "Open chest", which the opener answers with the chest screen.
 * The potions are asked for only while `active`.
 */
export function QuestsBody({ board, active, onOpenChest }: { board: QuestBoard; active: boolean; onOpenChest: () => void }): React.JSX.Element | null {
  const t = useT();
  const locale = useLocale();
  const number = (n: number): string => numberText(n, locale);
  const { day, rows, earlier, chests } = board;
  const shelf = useApiGet<{ potions: number }>(active && day ? '/me/potions' : null);
  if (!day) return null;
  return (
    <>
      <h2 className="quests-sheet-title">{t('quests.title')}</h2>
      {rows.length > 0 ? <QuestList rows={rows} /> : <p className="quests-month">{t('quests.none')}</p>}
      <p className="quests-month">{t('quests.month', { count: number(day.monthDone) })}</p>
      {shelf.data && typeof shelf.data.potions === 'number' && <PotionCount potions={shelf.data.potions} note />}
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
        <Button size="lg" block onClick={onOpenChest}>
          {t('quests.openChest')}
        </Button>
      )}
    </>
  );
}
