/**
 * Cheers on the phone, as on the website (web/src/together/Cheers.tsx): friends' and family's milestones to cheer with
 * one of four warm Kurdish words, and the cheers the learner was given on their own.
 */
import { StyleSheet, View } from 'react-native';
import { CHEERS, type Cheer, type FriendMilestone, type ReceivedCheer } from '@kurda/shared';
import { useI18n } from '../i18n/I18nContext';
import { Avatar } from '../profile/Avatar';
import { useDirection } from '../reports/direction';
import { Pressable, ReachGroup } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { CHEER_MEANS, MILESTONE_LINE, RECEIVED_LINE, cheerWord } from './words';

/** A face beside a line of words. */
const FACE = 36;

/**
 * Friends' milestones from the last days, each with the four words to cheer it with. A cheer can be changed for another
 * but never taken back to nothing, so the words are a choice of one, like radio buttons.
 */
export function CheerList({
  milestones,
  busy,
  onCheer,
}: {
  milestones: readonly FriendMilestone[];
  busy: string | null;
  onCheer: (milestone: FriendMilestone, cheer: Cheer) => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  return (
    <View style={styles.section}>
      <Text style={[styles.heading, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
        {t('together.cheer.title')}
      </Text>
      <Text style={[styles.line, dir.text, { color: colors.textSecondary }]}>{milestones.length > 0 ? t('together.cheer.sub') : t('together.cheer.empty')}</Text>
      {milestones.map((m) => {
        const sending = busy === `cheer:${m.id}`;
        return (
          <View key={m.id} style={[styles.row, { backgroundColor: colors.surface }]} testID={`together-milestone-${m.id}`}>
            <View style={[styles.head, { flexDirection: dir.row }]}>
              <Avatar name={m.who.name} size={FACE} photoUrl={m.who.avatarUrl} />
              <Text style={[styles.line, styles.grow, dir.text, { color: colors.textPrimary }]}>
                {t(MILESTONE_LINE[m.kind], { name: m.who.name, count: m.value })}
              </Text>
            </View>
            <View style={[styles.words, { flexDirection: dir.row }]} accessibilityRole="radiogroup" accessibilityLabel={t('together.cheer.title')}>
              <ReachGroup gap={spacing.sm} rowGap={spacing.sm}>
                {CHEERS.map((c) => {
                  const chosen = m.mine === c;
                  return (
                    <Pressable
                      key={c}
                      style={[
                        styles.word,
                        {
                          backgroundColor: chosen ? colors.accentSoft : colors.controlTrack,
                          borderColor: chosen ? colors.accent : 'transparent',
                          opacity: sending && !chosen ? 0.6 : 1,
                        },
                      ]}
                      disabled={sending}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: chosen, disabled: sending }}
                      aria-checked={chosen}
                      accessibilityLabel={cheerWord(c, locale)}
                      accessibilityHint={t(CHEER_MEANS[c])}
                      onPress={() => onCheer(m, c)}
                      testID={`together-cheer-${m.id}-${c}`}
                    >
                      <Text style={[styles.wordText, { color: colors.textPrimary }]}>{cheerWord(c, locale)}</Text>
                    </Pressable>
                  );
                })}
              </ReachGroup>
            </View>
            {m.mine ? (
              <Text style={[styles.line, dir.text, { color: colors.textSecondary }]} accessibilityLiveRegion="polite">
                {t('together.cheered', { word: cheerWord(m.mine, locale) })}
              </Text>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

/** The cheers the learner was given on their own milestones in the last days; nothing while there are none. */
export function ReceivedList({ received }: { received: readonly ReceivedCheer[] }): React.JSX.Element | null {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  if (received.length === 0) return null;
  return (
    <View style={styles.section}>
      <Text style={[styles.heading, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
        {t('together.received.title')}
      </Text>
      {received.map((r) => (
        <View key={`${r.from.id}:${r.kind}:${r.value}`} style={[styles.row, styles.head, { flexDirection: dir.row, backgroundColor: colors.surface }]}>
          <Avatar name={r.from.name} size={FACE} photoUrl={r.from.avatarUrl} />
          <Text style={[styles.line, styles.grow, dir.text, { color: colors.textPrimary }]}>
            {t(RECEIVED_LINE[r.kind], { name: r.from.name, word: cheerWord(r.cheer, locale), count: r.value })}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.sm },
  heading: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  line: { fontSize: typography.sizes.text },
  grow: { flex: 1 },
  row: { gap: spacing.ms, padding: spacing.md, borderRadius: radii.lg },
  head: { alignItems: 'center', gap: spacing.ms },
  words: { flexWrap: 'wrap', gap: spacing.sm },
  // Each word fills what is left of its line, so a narrow phone shows an even column and a wide one even rows.
  word: { flexGrow: 1, minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.md, borderRadius: radii.pill, borderWidth: 1 },
  wordText: { fontSize: typography.sizes.text, fontWeight: typography.weights.medium, textAlign: 'center' },
});
