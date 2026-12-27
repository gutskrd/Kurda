import { StyleSheet, View } from 'react-native';
import { ACCENT } from '@kurda/shared';
import { useDirection } from '../reports/direction';
import { Icon } from '../theme/Icon';
import { Rise } from '../theme/MotionParts';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing } from '../theme/tokens';

/**
 * How a round went, one mark for each question in its order: a tick, a tick that took another try, a cross, or nothing
 * for one left open. They come in one after another. A picture of the score, which the words beside it say.
 */
export type RoundMark = 'right' | 'later' | 'wrong' | 'open';

/** More than these stand smaller, so a round of ten is still one row on a small phone. */
const LARGE_UP_TO = 6;
const STEP_MS = 50;

export function RoundMarks({ marks }: { marks: readonly RoundMark[] }): React.JSX.Element {
  const { colors, scheme } = useTheme();
  const dir = useDirection();
  const large = marks.length <= LARGE_UP_TO;
  const LOOK = {
    right: { fill: ACCENT[scheme].fill, ink: ACCENT[scheme].ink, icon: 'check' },
    later: { fill: colors.successFill, ink: colors.success, icon: 'check' },
    wrong: { fill: colors.dangerFill, ink: colors.danger, icon: 'close' },
    open: { fill: colors.controlTrack, ink: colors.textSecondary, icon: null },
  } as const;
  return (
    <View style={[styles.row, large && styles.wide, { flexDirection: dir.row }]} aria-hidden>
      {marks.map((mark, i) => {
        const { fill, ink, icon } = LOOK[mark];
        return (
          <Rise key={i} delay={i * STEP_MS} style={[styles.mark, large && styles.large, { backgroundColor: fill }]}>
            {icon ? <Icon name={icon} size={large ? 22 : 16} color={ink} /> : null}
          </Rise>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { justifyContent: 'center', flexWrap: 'wrap', gap: 6 },
  wide: { gap: spacing.ms },
  mark: { width: 28, height: 28, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  large: { width: 40, height: 40 },
});
