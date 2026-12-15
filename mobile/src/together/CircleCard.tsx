/**
 * A circle on the phone, as the website draws it (web/src/together/CircleCard.tsx): who is in it and who has learned this
 * week, the shared goal and its gems, and the asks waiting for an answer.
 */
import { StyleSheet, View } from 'react-native';
import { CIRCLE_MAX, goalShare, type TogetherCircle, type TogetherGoal, type TogetherPerson } from '@kurda/shared';
import { useI18n } from '../i18n/I18nContext';
import { Avatar } from '../profile/Avatar';
import { useDirection } from '../reports/direction';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { ReachGroup } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { goalLine } from './words';

/** A face's picture; the ring and the tick sit round it. */
const FACE = 40;
/** The tick's round, small enough to sit on the picture's edge. */
const TICK = 18;

/** One person's face: ringed with a tick once they have learned this week, faded and marked while an ask waits for an answer. */
function Face({ person }: { person: TogetherPerson }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const name = person.you ? t('together.you') : person.name;
  const state = !person.joined ? t('together.waiting') : person.helped ? t('together.helped') : t('together.notHelped');
  return (
    <View style={styles.face} accessible accessibilityLabel={`${name}, ${state}`}>
      {/* only the picture fades, so the name and the word for an ask stay easy to read */}
      <View style={[styles.ring, { borderColor: person.helped ? colors.accent : 'transparent' }, !person.joined && styles.asked]}>
        <Avatar name={person.name} size={FACE} photoUrl={person.avatarUrl} />
        {person.helped ? (
          <View style={[styles.tick, { backgroundColor: colors.accent }]} testID={`together-tick-${person.id}`}>
            <Icon name="check" size={12} color={colors.textOnAccent} weight="bold" />
          </View>
        ) : null}
      </View>
      <Text style={[styles.name, { color: colors.textSecondary }]} numberOfLines={1}>
        {name}
      </Text>
      {!person.joined ? (
        <Text style={[styles.state, { color: colors.textSecondary }]} numberOfLines={2}>
          {t('together.waiting')}
        </Text>
      ) : null}
    </View>
  );
}

/** The faces in a row, wrapping on a narrow phone. Nobody is counted or ranked: a tick says only that someone learned. */
function Faces({ people }: { people: readonly TogetherPerson[] }): React.JSX.Element {
  const dir = useDirection();
  return (
    <View style={[styles.faces, { flexDirection: dir.row }]}>
      {people.map((p) => (
        <Face key={p.id} person={p} />
      ))}
    </View>
  );
}

/** A goal's bar, its fill growing from the reading side; `slim` for the card on Learn. */
export function GoalFill({ goal, slim = false }: { goal: Pick<TogetherGoal, 'progress' | 'target'>; slim?: boolean }): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  const from = dir.row === 'row-reverse' ? 'flex-end' : 'flex-start';
  return (
    <View style={[styles.bar, slim && styles.slim, { backgroundColor: colors.controlTrack }]}>
      <View style={[styles.fill, { width: `${Math.round(goalShare(goal) * 100)}%`, alignSelf: from, backgroundColor: colors.accent }]} />
    </View>
  );
}

/** A week's shared goal: the bar with its count in words, read to a screen reader once, and the learner's own part. */
function GoalBar({ goal }: { goal: TogetherGoal }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const line = goalLine(goal, t);
  const share = goal.kind === 'days' ? t('together.share.days', { count: goal.yourShare }) : t('together.share.lessons', { count: goal.yourShare });
  return (
    <View style={styles.goal}>
      <View
        style={styles.measure}
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={line}
        accessibilityValue={{ min: 0, max: goal.target, now: Math.min(goal.progress, goal.target) }}
      >
        <GoalFill goal={goal} />
        <Text style={[styles.line, styles.strong, dir.text, { color: goal.done ? colors.accentText : colors.textPrimary }]}>
          {goal.done ? t('together.done') : line}
        </Text>
      </View>
      {!goal.done ? <Text style={[styles.line, dir.text, { color: colors.textSecondary }]}>{share}</Text> : null}
    </View>
  );
}

/** Collecting a met goal's gems, in the same few words for this week's goal and last week's. */
function Collect({ goal, busy, onClaim, testID }: { goal: TogetherGoal; busy: boolean; onClaim: () => void; testID: string }): React.JSX.Element | null {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  if (goal.claimed) {
    return (
      <View style={[styles.collected, { flexDirection: dir.row }]}>
        <Icon name="check" size={18} color={colors.accentText} weight="bold" />
        <Text style={[styles.line, styles.strong, dir.text, { color: colors.accentText }]}>{t('together.collected')}</Text>
      </View>
    );
  }
  if (!goal.claimable) return goal.done ? <Text style={[styles.line, dir.text, { color: colors.textSecondary }]}>{t('together.notYet')}</Text> : null;
  return <ClayButton label={t('together.claim', { count: goal.gems })} icon="gem" tone="primary" size="large" busy={busy} onPress={onClaim} testID={testID} />;
}

/**
 * A circle the learner is in: its faces, this week's goal and its gems once met, last week's gems while they still
 * wait, and ways to ask one more person in or to leave.
 */
export function CircleCard({
  circle,
  busy,
  onClaim,
  onAsk,
  onLeave,
}: {
  circle: TogetherCircle;
  busy: string | null;
  onClaim: (week: string) => void;
  onAsk: () => void;
  onLeave: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const room = circle.people.length < CIRCLE_MAX;
  const last = circle.last;
  return (
    <View
      style={[styles.card, { backgroundColor: colors.surface, borderColor: circle.goal.done ? colors.accent : 'transparent' }]}
      testID={`together-circle-${circle.id}`}
    >
      <Faces people={circle.people} />
      <GoalBar goal={circle.goal} />
      <Collect
        goal={circle.goal}
        busy={busy === `claim:${circle.id}:${circle.goal.week}`}
        onClaim={() => onClaim(circle.goal.week)}
        testID={`together-claim-${circle.id}`}
      />
      {last ? (
        <View style={[styles.last, { borderTopColor: colors.separator }]}>
          <Text style={[styles.line, dir.text, { color: colors.textSecondary }]}>{t('together.last')}</Text>
          <Collect
            goal={last}
            busy={busy === `claim:${circle.id}:${last.week}`}
            onClaim={() => onClaim(last.week)}
            testID={`together-claim-last-${circle.id}`}
          />
        </View>
      ) : null}
      <View style={[styles.actions, { flexDirection: dir.row }]}>
        <ReachGroup gap={spacing.sm}>
          {room ? <ClayButton label={t('together.ask')} variant="outline" size="compact" onPress={onAsk} testID={`together-ask-${circle.id}`} /> : null}
          <ClayButton label={t('together.leave')} variant="outline" size="compact" onPress={onLeave} testID={`together-leave-${circle.id}`} />
        </ReachGroup>
      </View>
    </View>
  );
}

/** A circle the learner was asked into: who asked, who is there already, and Join or Not now. */
export function AskedCard({
  circle,
  busy,
  onJoin,
  onDecline,
}: {
  circle: TogetherCircle;
  busy: string | null;
  onJoin: () => void;
  onDecline: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const others = circle.people.filter((p) => !p.you && p.joined);
  return (
    <View style={[styles.card, { backgroundColor: colors.accentSoft, borderColor: colors.accent }]} testID={`together-asked-${circle.id}`}>
      <Text style={[styles.line, styles.strong, dir.text, { color: colors.textPrimary }]}>
        {circle.askedBy ? t('together.asked', { name: circle.askedBy }) : t('together.askedSomeone')}
      </Text>
      <Faces people={others} />
      <View style={[styles.actions, { flexDirection: dir.row }]}>
        <ReachGroup gap={spacing.sm}>
          <ClayButton
            label={t('together.join')}
            tone="primary"
            size="compact"
            busy={busy === `join:${circle.id}`}
            onPress={onJoin}
            testID={`together-join-${circle.id}`}
          />
          <ClayButton
            label={t('together.decline')}
            variant="outline"
            size="compact"
            busy={busy === `leave:${circle.id}`}
            onPress={onDecline}
            testID={`together-decline-${circle.id}`}
          />
        </ReachGroup>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // The edge is there only once the goal is met or an ask waits, and is transparent otherwise, so nothing moves when it shows.
  card: { gap: spacing.ms, padding: spacing.md, borderRadius: radii.lg, borderWidth: 1 },
  // a face with the word for an ask under it is taller; the others keep to the top of the row
  faces: { flexWrap: 'wrap', alignItems: 'flex-start', gap: spacing.ms },
  face: { width: 64, alignItems: 'center', gap: spacing.xs },
  asked: { opacity: 0.55 },
  ring: { padding: 3, borderRadius: radii.pill, borderWidth: 2 },
  tick: {
    position: 'absolute',
    bottom: -2,
    end: -2,
    width: TICK,
    height: TICK,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: { maxWidth: '100%', fontSize: typography.sizes.text },
  state: { maxWidth: '100%', fontSize: typography.sizes.text, lineHeight: 20, textAlign: 'center' },
  goal: { gap: spacing.xs },
  measure: { gap: spacing.sm },
  bar: { height: 10, borderRadius: radii.pill, overflow: 'hidden' },
  slim: { height: 8 },
  fill: { height: '100%', borderRadius: radii.pill },
  line: { fontSize: typography.sizes.text },
  strong: { fontWeight: typography.weights.semibold },
  collected: { alignItems: 'center', gap: spacing.xs, minHeight: 44 },
  last: { gap: spacing.sm, paddingTop: spacing.ms, borderTopWidth: StyleSheet.hairlineWidth },
  actions: { flexWrap: 'wrap', gap: spacing.sm },
});
