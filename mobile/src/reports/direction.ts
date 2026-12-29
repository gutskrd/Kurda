import { useMemo } from 'react';
import { I18nManager, type TextStyle, type ViewStyle } from 'react-native';
import { useI18n } from '../i18n/I18nContext';
import { OWN_WAY } from '../theme/ownWay';

export interface Direction {
  rtl: boolean;
  /** A row that starts on the reading side. */
  row: ViewStyle['flexDirection'];
  /** Text that reads, and lines up, the way the language does. */
  text: TextStyle;
  /**
   * Words someone else wrote (a moderator's reasons, a name): lined up with the screen, but read in their own
   * direction, so an English sentence on a Soranî screen does not put its full stop first.
   */
  free: TextStyle;
  /** What a person wrote or is writing, a sentence or more: its own direction and its own side (theme/ownWay.ts). */
  own: TextStyle;
  /** A chevron or an arrow that should point the way the reader reads. */
  flip: ViewStyle | null;
}

/**
 * Right to left for Soranî and Arabic. The platform never flips the layout as a whole: app.json turns its own
 * right to left off, or a phone set to Arabic or Persian would mirror a Kurmancî or English screen. So screens
 * using this mirror themselves: rows start on the right, text is aligned and directed right to left, chevrons point
 * the other way. If the platform ever mirrors everything, this steps aside rather than mirroring twice.
 */
export function useDirection(): Direction {
  const { rtl } = useI18n();
  return useMemo(() => directionFor(rtl, I18nManager.isRTL), [rtl]);
}

/** Pure, for the tests: `rtl` the language, `platformRtl` whether the platform already mirrors. */
export function directionFor(rtl: boolean, platformRtl: boolean): Direction {
  const mirror = rtl && !platformRtl;
  return {
    rtl,
    row: mirror ? 'row-reverse' : 'row',
    text: rtl ? { writingDirection: 'rtl', textAlign: mirror ? 'right' : 'left' } : { writingDirection: 'ltr' },
    free: rtl ? { writingDirection: 'auto', textAlign: mirror ? 'right' : 'left' } : { writingDirection: 'auto' },
    own: OWN_WAY,
    flip: rtl ? { transform: [{ scaleX: -1 }] } : null,
  };
}
