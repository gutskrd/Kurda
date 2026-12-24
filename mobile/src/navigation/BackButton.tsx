import { useContext } from 'react';
import { StyleSheet } from 'react-native';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { Icon } from '../theme/Icon';
import { PressableScale } from '../theme/MotionParts';
import { useTheme } from '../theme/ThemeProvider';
import { radii } from '../theme/tokens';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { GlassFill, useGlassShape } from '../theme/LiquidGlass';
import { BAR_BUTTON } from './HeaderButton';
import { InSystemBar } from './pageBar';

/** At this size and weight the chevron is the phone's own: 11 by 19 points, its line two and a half. */
const CHEVRON = 26;

/**
 * The way out of a page: a disc of glass at the top, on the side reading starts from. A chevron on a pushed page, an ✕ on one
 * presented over the app; the chevron points the other way in right-to-left languages.
 *
 * It reaches a fingertip past its edge on every side (`reach="open"`), since leaving a page should never take a second
 * try. A pressable neighbour (a conversation's name) shares the gap through their group. In the phone's own bar it is the
 * glyph alone.
 */
export function BackButton({
  onPress,
  kind = 'back',
  label,
  testID = 'header-back',
}: {
  onPress: () => void;
  kind?: 'back' | 'close';
  /** What a screen reader calls it, where "Back" is vaguer than it needs to be. */
  label?: string;
  testID?: string;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const flip = useDirection().flip;
  const glass = useGlassShape('control');
  const bare = useContext(InSystemBar);
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      // An ✕ closes the page and cancels nothing, so it says "Close".
      accessibilityLabel={label ?? (kind === 'close' ? t('common.close') : t('common.back'))}
      testID={testID}
      reach="open"
      style={[styles.button, ...(bare ? [styles.inBar] : glass)]}
    >
      {bare ? null : <GlassFill interactive />}
      {kind === 'close' ? (
        <Icon name="close" size={20} weight="bold" color={colors.textPrimary} />
      ) : (
        <Icon name="chevron-left" size={CHEVRON} weight="bold" color={colors.textPrimary} style={flip ?? undefined} />
      )}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  button: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  inBar: { width: BAR_BUTTON },
});
