import { useId, useRef } from 'react';
import { useSlidingCapsule } from '../lib/motion';
import { SwitchLens } from './SwitchLens';
import { useT } from '../i18n/I18nProvider';
import { CountWords, useCountForms } from '../components/Count';
import type { MessageKey } from '../i18n/en';

/** The rankings' boards: the ids are the API's (`GET /leaderboards/:type`). */
export type BoardType = 'weekly_xp' | 'season_xp' | 'all_time_xp';

/** Over what time XP is counted. */
export type XpSpan = 'week' | 'season' | 'all';

interface SpanMeta {
  key: XpSpan;
  labelKey: MessageKey;
  board: BoardType;
  /** The board's name, as its list is called for a screen reader. */
  boardName: MessageKey;
}

const SPANS: readonly SpanMeta[] = [
  { key: 'week', labelKey: 'rankings.span.week', board: 'weekly_xp', boardName: 'rankings.board.weeklyXp' },
  { key: 'season', labelKey: 'rankings.span.season', board: 'season_xp', boardName: 'rankings.board.seasonXp' },
  { key: 'all', labelKey: 'rankings.span.all', board: 'all_time_xp', boardName: 'rankings.board.allTimeXp' },
];

/** The time an address names; this week for none, or for one it does not know. */
export function spanMeta(asked: string | null): SpanMeta {
  return SPANS.find((s) => s.key === asked) ?? SPANS[0]!;
}

/**
 * This week, this season or all time: a segmented control over real radios, so arrow keys and screen readers work, whose
 * chosen ground slides to the option chosen as on the phone. It is segmented rather than chips because the chips below
 * already filter who is compared.
 */
export function SpanSwitch({ value, onChange }: { value: XpSpan; onChange: (next: XpSpan) => void }): React.JSX.Element {
  const t = useT();
  // One radio group per switch on the page.
  const name = `rank-span${useId()}`;
  const box = useRef<HTMLFieldSetElement>(null);
  const capsule = useRef<HTMLSpanElement>(null);
  const lens = useRef<HTMLSpanElement>(null);
  useSlidingCapsule(box, capsule, '.is-active', value, lens);
  return (
    <fieldset ref={box} className="seg rank-span">
      <legend className="sr-only">{t('rankings.span')}</legend>
      {/* The chosen ground, one for the switch, which slides to the option chosen (lib/motion.ts useSlidingCapsule). */}
      <span ref={capsule} className="seg-capsule" aria-hidden="true" />
      {SPANS.map((s) => (
        <label key={s.key} className={`seg-btn rank-span-btn${s.key === value ? ' is-active' : ''}`}>
          <input type="radio" name={name} value={s.key} checked={s.key === value} onChange={() => onChange(s.key)} />
          <span className="seg-btn-label">{t(s.labelKey)}</span>
        </label>
      ))}
      <SwitchLens ref={lens} />
    </fieldset>
  );
}

/** XP on a board, short where it is large (12.3K) so a row never wraps; screen readers hear the whole number. */
export function XpAmount({ amount }: { amount: number }): React.JSX.Element {
  const t = useT();
  const count = useCountForms();
  return <CountWords shown={`${count.short(amount)} ${t('rankings.unit.xp')}`} said={`${count.whole(amount)} ${t('rankings.unit.xp')}`} />;
}
