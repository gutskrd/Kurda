import { numberText } from '@kurda/shared';
import { CheckIcon } from '../components/icons';
import { useLocale, useT } from '../i18n/I18nProvider';

/**
 * The weekly goal as a ring that fills with this week's league XP and turns gold with a tick once met, said in words
 * too. Used by the league, personal mode and Home; it only ever fills, never counts down.
 */
export function GoalRing({ xp, goal, size = 96, label = true }: { xp: number; goal: number; size?: number; label?: boolean }): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const met = xp >= goal;
  const fraction = goal > 0 ? Math.max(0, Math.min(1, xp / goal)) : 1;
  const stroke = Math.max(5, Math.round(size / 11));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <span
      className={`goal-ring${met ? ' is-met' : ''}`}
      role="img"
      aria-label={t('leagues.goalRing', { xp: numberText(xp, locale), goal: numberText(goal, locale) })}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle className="goal-ring-track" cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} fill="none" />
        <circle
          className="goal-ring-fill"
          cx={size / 2}
          cy={size / 2}
          r={r}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - fraction)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      {(label || met) && (
        <span className="goal-ring-text" aria-hidden="true">
          {met && !label ? (
            <CheckIcon size={Math.round(size / 2.6)} weight="bold" />
          ) : (
            <>
              {met && <CheckIcon size={Math.round(size / 6)} weight="bold" />}
              <span className="goal-ring-num">{numberText(xp, locale)}</span>
              <span className="goal-ring-of">{t('leagues.goalOf', { goal: numberText(goal, locale) })}</span>
            </>
          )}
        </span>
      )}
    </span>
  );
}
