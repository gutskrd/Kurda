import { StyleSheet, View } from 'react-native';
import { useI18n } from '../i18n/I18nContext';
import { haptic } from '../feedback/haptics';
import { Icon } from '../theme/Icon';
import { PressableScale } from '../theme/MotionParts';
import { useTheme } from '../theme/ThemeProvider';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { LAMP_WARM, ROOM_DARK } from './RoomLight';

/**
 * The switch for the room's lights beside the faces: a moon while the lights are on, and the lamp lit warm once they
 * are out and the carriage's lamp is all that lights the page. A switch for screen readers, named "Lights out".
 */
export function LampSwitch({ on, onChange, testID }: { on: boolean; onChange: (on: boolean) => void; testID?: string }): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  return (
    <PressableScale
      onPress={() => {
        haptic('select');
        onChange(!on);
      }}
      accessibilityRole="switch"
      accessibilityState={{ checked: on }}
      accessibilityLabel={t('writing.lightsOut')}
      testID={testID}
      style={[styles.button, { backgroundColor: on ? ROOM_DARK : colors.controlTrack, borderColor: on ? LAMP_WARM : 'transparent' }]}
    >
      {on ? <View style={[styles.halo, { backgroundColor: LAMP_WARM }]} /> : null}
      <Icon name={on ? 'lightbulb' : 'moon'} size={22} color={on ? LAMP_WARM : colors.textPrimary} weight={on ? 'bold' : 'regular'} />
    </PressableScale>
  );
}

const SIZE = MIN_TOUCH_TARGET + 12;

const styles = StyleSheet.create({
  button: { width: SIZE, height: SIZE, borderRadius: SIZE / 2, borderWidth: 2, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  halo: { position: 'absolute', width: SIZE * 0.6, height: SIZE * 0.6, borderRadius: SIZE * 0.3, opacity: 0.18 },
});
