import { Button } from '../components/Button';
import { Sheet } from '../components/Sheet';
import { useLocale, useT } from '../i18n/I18nProvider';
import { PotionCount } from '../learn/Hearts';
import { useApiGet } from '../lib/useApi';
import { QuestList } from './QuestList';
import type { QuestBoard } from './useQuestDay';
import './quests.css';

/**
 * Today's quests in full, opened from Home's "Today" card: the quests, this month's count, the learner's potions (which
 * brass and gold chests hold), the past week's unopened chests ("Earlier", so none is lost at midnight) and "Open chest",
 * which the card answers with the chest screen.
 */
export function QuestsSheet({ board, open, onClose, onOpenChest }: { board: QuestBoard; open: boolean; onClose: () => void; onOpenChest: () => void }): React.JSX.Element | null {
  const t = useT();
  const locale = useLocale();
  const number = (n: number): string => new Intl.NumberFormat(locale).format(n);
  const { day, rows, earlier, chests } = board;
  const shelf = useApiGet<{ potions: number }>(open && day ? '/me/potions' : null);
  if (!day) return null;
  return (
    <Sheet open={open} onClose={onClose} label={t('quests.title')} className="quests-sheet">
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
    </Sheet>
  );
}
