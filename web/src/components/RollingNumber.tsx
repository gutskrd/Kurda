import { numberFormat } from '@kurda/shared';
import { useLocale } from '../i18n/I18nProvider';
import './rolling-number.css';

/**
 * A number changing as a counter does: changed digits slide up and out as the new ones slide in, the rest stay; with
 * `fade`, it cross-fades. Always left to right, as numbers are. Decorative: callers say the number in words too.
 */
export function RollingNumber({ from, to, delayMs = 0, fade }: { from: number; to: number; delayMs?: number; fade: boolean }): React.JSX.Element {
  const locale = useLocale();
  const format = numberFormat(locale, { useGrouping: false });
  const after = format.format(to);
  const before = format.format(from);
  const width = Math.max(before.length, after.length);
  // A figure space holds the place of a digit not there yet (9 → 10).
  const old = before.padStart(width, '\u2007');
  const now = after.padStart(width, '\u2007');
  return (
    <span className={`roll${fade ? ' is-fading' : ''}`} dir="ltr" style={{ '--roll-delay': `${delayMs}ms` } as React.CSSProperties}>
      {[...now].map((digit, i) =>
        digit === old[i] ? (
          <span key={i} className="roll-digit">
            {digit}
          </span>
        ) : (
          <span key={i} className="roll-digit is-rolling">
            <span className="roll-column">
              <span>{old[i]}</span>
              <span>{digit}</span>
            </span>
          </span>
        ),
      )}
    </span>
  );
}
