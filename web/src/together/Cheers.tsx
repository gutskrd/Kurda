import { CHEERS, type Cheer, type FriendMilestone, type ReceivedCheer } from '@kurda/shared';
import { Avatar } from '../components/Avatar';
import { useLocale, useT } from '../i18n/I18nProvider';
import { CHEER_MEANS, MILESTONE_LINE, RECEIVED_LINE, cheerWord } from './words';

/**
 * Friends' and family's milestones from the last days, each with the four warm Kurdish words to cheer it with. A cheer
 * can be changed for another, never taken back to nothing, so a word once given stays given.
 */
export function CheerList({
  milestones,
  busy,
  number,
  onCheer,
}: {
  milestones: readonly FriendMilestone[];
  busy: string | null;
  number: (n: number) => string;
  onCheer: (milestone: FriendMilestone, cheer: Cheer) => void;
}): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  return (
    <section className="together-section" aria-labelledby="together-cheer-title">
      <h2 className="together-heading" id="together-cheer-title">
        {t('together.cheer.title')}
      </h2>
      <p className="together-note">{milestones.length > 0 ? t('together.cheer.sub') : t('together.cheer.empty')}</p>
      {milestones.length > 0 && (
        <ul className="together-list">
          {milestones.map((m) => (
            <li key={m.id} className="together-row">
              <div className="together-row-head">
                <Avatar url={m.who.avatarUrl} glyphSize={20} />
                <p className="together-row-text">{t(MILESTONE_LINE[m.kind], { name: m.who.name, count: number(m.value) })}</p>
              </div>
              <div className="together-cheers" role="group" aria-label={t('together.cheer.title')}>
                {CHEERS.map((c) => {
                  const word = cheerWord(c, locale);
                  return (
                    <button
                      key={c}
                      type="button"
                      className={`garden-word together-cheer${m.mine === c ? ' is-chosen' : ''}`}
                      aria-pressed={m.mine === c}
                      title={t(CHEER_MEANS[c])}
                      disabled={busy === `cheer:${m.id}`}
                      onClick={() => onCheer(m, c)}
                    >
                      {word}
                    </button>
                  );
                })}
              </div>
              {m.mine && (
                <p className="together-note" role="status">
                  {t('together.cheered', { word: cheerWord(m.mine, locale) })}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** The cheers the learner was given on their own milestones in the last days. */
export function ReceivedList({ received, number }: { received: readonly ReceivedCheer[]; number: (n: number) => string }): React.JSX.Element | null {
  const t = useT();
  const locale = useLocale();
  if (received.length === 0) return null;
  return (
    <section className="together-section" aria-labelledby="together-received-title">
      <h2 className="together-heading" id="together-received-title">
        {t('together.received.title')}
      </h2>
      <ul className="together-list">
        {received.map((r) => (
          <li key={`${r.from.id}:${r.kind}:${r.value}`} className="together-row">
            <div className="together-row-head">
              <Avatar url={r.from.avatarUrl} glyphSize={20} />
              <p className="together-row-text">
                {t(RECEIVED_LINE[r.kind], { name: r.from.name, word: cheerWord(r.cheer, locale), count: number(r.value) })}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
