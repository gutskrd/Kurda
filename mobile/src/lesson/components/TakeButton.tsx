import { useEffect } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { voiceLoudness } from '@kurda/shared';
import { decorative } from '../../a11y/a11y';
import { useReducedMotion } from '../../a11y/useReducedMotion';
import { useI18n } from '../../i18n/I18nContext';
import { formatNumber } from '../../i18n/format';
import { timing } from '../../theme/animate';
import { Icon } from '../../theme/Icon';
import { PressableScale } from '../../theme/MotionParts';
import { Text } from '../../theme/Text';
import { useTheme } from '../../theme/ThemeProvider';
import { radii, spacing, typography, wash } from '../../theme/tokens';
import { useAnimated } from '../../theme/useAnimated';
import { MAX_TAKE_MS, type RecorderState } from '../recording';
import { TipSpot } from './TipSpot';

const BUTTON = 88;
const RING = 106;
const THICK = 5;
/** The room the voice may fill round the button at its loudest. */
const HALO = 140;
/** How soon the halo has caught up with a moment's loudness: about as often as the phone measures one. */
const FOLLOW_MS = 90;

/**
 * The speaking exercise's one round button: the microphone, and while a take runs Stop, in a ring that fills as its time
 * is used up. A halo grows and shrinks with the learner's voice, so they see that they are heard.
 */
export function TakeButton({
  recorder,
  disabled,
  onRecord,
  onStop,
}: {
  recorder: Pick<RecorderState, 'recording' | 'busy' | 'durationMs' | 'levels'>;
  disabled: boolean;
  onRecord: () => void;
  onStop: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const reduce = useReducedMotion();
  const { recording, busy, durationMs, levels } = recorder;
  const loud = recording && !reduce ? voiceLoudness(levels[levels.length - 1] ?? -Infinity) : 0;
  const halo = useAnimated(0);
  useEffect(() => {
    const run = timing(halo, loud, FOLLOW_MS);
    run.start();
    return () => run.stop();
  }, [loud, halo]);

  const off = disabled || busy;
  const round = Math.PI * (RING - THICK);
  const said = recording ? t('lesson.speak.stop') : t('lesson.speak.start');
  return (
    <View style={styles.box}>
      <View style={styles.stage}>
        <Animated.View
          style={[styles.halo, { backgroundColor: wash(colors.danger), transform: [{ scale: halo.interpolate({ inputRange: [0, 1], outputRange: [RING / HALO, 1] }) }], opacity: recording ? 1 : 0 }]}
          {...decorative()}
        />
        {recording ? (
          <View style={styles.ring} {...decorative()}>
            <Svg width={RING} height={RING}>
              <Circle cx={RING / 2} cy={RING / 2} r={(RING - THICK) / 2} stroke={colors.meterTrack} strokeWidth={THICK} fill="none" />
              <Circle
                cx={RING / 2}
                cy={RING / 2}
                r={(RING - THICK) / 2}
                stroke={colors.danger}
                strokeWidth={THICK}
                strokeLinecap="round"
                strokeDasharray={[round * Math.min(1, durationMs / MAX_TAKE_MS), round]}
                transform={`rotate(-90 ${RING / 2} ${RING / 2})`}
                fill="none"
              />
            </Svg>
          </View>
        ) : null}
        <TipSpot name="take">
          <PressableScale
            onPress={recording ? onStop : onRecord}
            disabled={off}
            accessibilityRole="button"
            accessibilityLabel={said}
            accessibilityState={{ disabled: off, busy }}
            testID="lesson-take"
            style={[styles.button, { backgroundColor: off ? colors.controlTrack : recording ? colors.danger : colors.accent }]}
          >
            <Icon name={recording ? 'stop' : 'microphone'} size={recording ? 32 : 40} color={off ? colors.textSecondary : recording ? colors.background : colors.textOnAccent} />
          </PressableScale>
        </TipSpot>
      </View>
      <Text style={[styles.words, { color: colors.textPrimary }]} {...decorative()}>
        {recording ? t('games.party.seconds', { count: formatNumber(durationMs / 1000, locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) }) : said}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', gap: spacing.xs },
  stage: { width: HALO, height: HALO, alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute', width: HALO, height: HALO, borderRadius: radii.pill },
  ring: { position: 'absolute', width: RING, height: RING },
  button: { width: BUTTON, height: BUTTON, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  words: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, fontVariant: ['tabular-nums'], textAlign: 'center' },
});
