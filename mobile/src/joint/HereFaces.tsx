import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Moving, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import type { JointPerson } from '@kurda/shared';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { Avatar } from '../profile/Avatar';
import { useDirection } from '../reports/direction';
import { shownName } from '../social/format';
import { Icon } from '../theme/Icon';
import { PressableScale } from '../theme/MotionParts';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing } from '../theme/tokens';
import { usePages, type Together } from './together';

/**
 * Everybody else on the board side by side: bright while they are here, pale while not, with a small loudspeaker once they
 * have said something and a tick once they are done.
 */

const FACE = 34;
const STEP = FACE - 8;
const RIM = 2;
/** What is marked on a face stands on its near side, since the next face lies over the other. */
const TICK = 16;

export function HereFaces({ people, here, onOpen }: { people: readonly JointPerson[]; here: Together; onOpen: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const where = usePages(here);
  return (
    <PressableScale
      onPress={() => {
        haptic('tap');
        onOpen();
      }}
      accessibilityRole="button"
      accessibilityLabel={[t('joint.people.title'), ...people.filter((person) => where.has(person.id)).map(shownName)].join(', ')}
      style={[styles.row, { flexDirection: dir.row }]}
      testID="joint-people"
    >
      {people.map((person, i) => (
        <View key={person.id} style={i > 0 ? (dir.rtl ? { marginRight: STEP - FACE - 2 * RIM } : { marginLeft: STEP - FACE - 2 * RIM }) : null}>
          <One person={person} here={where.has(person.id)} ground={colors.background} />
          {person.voice ? (
            <View style={[styles.tick, styles.speaks, { backgroundColor: colors.textPrimary, borderColor: colors.background }, dir.rtl ? { right: 0 } : { left: 0 }]} testID={`joint-speaks-${person.username}`}>
              <Icon name="speaker-high" size={9} color={colors.background} />
            </View>
          ) : null}
          {person.ready ? (
            <View style={[styles.tick, styles.done, { backgroundColor: colors.success, borderColor: colors.background }, dir.rtl ? { right: 0 } : { left: 0 }]} testID={`joint-ready-${person.username}`}>
              <Icon name="check" size={10} color={colors.background} />
            </View>
          ) : null}
        </View>
      ))}
      {people.length === 0 ? <Icon name="user-plus" size={26} color={colors.textPrimary} /> : null}
    </PressableScale>
  );
}

function One({ person, here, ground }: { person: JointPerson; here: boolean; ground: string }): React.JSX.Element {
  const reduce = useReducedMotion();
  const bright = useSharedValue(here ? 1 : 0.4);
  const size = useSharedValue(1);
  const was = useRef(here);
  useEffect(() => {
    bright.set(withTiming(here ? 1 : 0.4, { duration: reduce ? 0 : 200 }));
    if (here && !was.current && !reduce) {
      size.set(0.6);
      size.set(withSpring(1, { damping: 11, stiffness: 220 }));
    }
    was.current = here;
  }, [here, reduce, bright, size]);
  const looks = useAnimatedStyle(() => ({ opacity: bright.get(), transform: [{ scale: size.get() }] }));
  return (
    <View style={[styles.face, { backgroundColor: ground }]}>
      <Moving.View style={looks}>
        <Avatar name={shownName(person)} size={FACE} photoUrl={person.avatarUrl} />
      </Moving.View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { minWidth: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET + 4, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.xs },
  face: { padding: RIM, borderRadius: radii.pill },
  speaks: { top: 0 },
  done: { bottom: 0 },
  tick: { position: 'absolute', width: TICK, height: TICK, borderRadius: radii.pill, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
});
