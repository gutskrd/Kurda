import { ROJ_NOW, compactCount, numberText, type MessageReaction, type MessageReactionCount } from '@kurda/shared';
import { useLocale, useT } from '../i18n/I18nProvider';

/**
 * The reactions under a chat message: one chip per emoji with how many put it there, the reader's own lit. Tapping a
 * chip puts that reaction on or takes the reader's off; where the reader cannot react, the chips are only shown. A picture
 * taken on the spot has no emoji, and is seen in the phone app alone.
 */
export function ReactionChips({
  reactions,
  mine,
  onToggle,
}: {
  reactions: readonly MessageReactionCount[];
  /** under the reader's own message, so the chips sit on its side */
  mine: boolean;
  onToggle?: (emoji: MessageReaction) => void;
}): React.JSX.Element | null {
  const t = useT();
  const locale = useLocale();
  const emoji = reactions.flatMap((r) => (r.emoji === ROJ_NOW ? [] : [{ ...r, emoji: r.emoji }]));
  if (emoji.length === 0) return null;
  return (
    <div className={`reaction-chips${mine ? ' mine' : ''}`} role="group" aria-label={t('chat.reactions.label')}>
      {emoji.map((r) => {
        const count = numberText(r.count, locale);
        const face = (
          <>
            <span className="reaction-chip-emoji" aria-hidden="true">
              {r.emoji}
            </span>
            {r.count > 1 && (
              <span className="reaction-chip-count" aria-hidden="true">
                {compactCount(r.count, locale)}
              </span>
            )}
          </>
        );
        // read as the emoji's own name and its whole count; whether it is the reader's is the pressed state
        const label = `${r.emoji} ${count}`;
        return onToggle ? (
          <button
            key={r.emoji}
            type="button"
            className={`reaction-chip${r.mine ? ' is-mine' : ''}`}
            aria-pressed={r.mine}
            aria-label={label}
            onClick={() => onToggle(r.emoji)}
          >
            {face}
          </button>
        ) : (
          <span key={r.emoji} className={`reaction-chip${r.mine ? ' is-mine' : ''}`} role="img" aria-label={label}>
            {face}
          </span>
        );
      })}
    </div>
  );
}
