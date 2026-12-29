/**
 * A circle on the phone: the thing its people build, big and first, then who they are and who has learned this week; and
 * the asks waiting for an answer.
 */
import { StyleSheet, View } from 'react-native';
import { CIRCLE_MAX, goalShare, workOffers, type CircleWorkKey, type TogetherCircle, type TogetherPerson, type TogetherWork } from '@kurda/shared';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { kindNamed } from '../garden/names';
import { useI18n } from '../i18n/I18nContext';
import { Avatar } from '../profile/Avatar';
import { useDirection } from '../reports/direction';
import { ActionMenu } from '../theme/ActionMenu';
import { display } from '../theme/fonts';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { heldDim } from '../theme/MotionParts';
import { usePageWidth } from '../theme/pageWidth';
import { Pressable, ReachGroup } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { fontScaleCap, layout, radii, spacing, typography } from '../theme/tokens';
import { ChooseWork } from './ChooseWork';
import { WorkSite, WorkWhole } from './WorkArt';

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
      <Text style={[styles.name, { color: colors.textSecondary }]} numberOfLines={1} maxFontSizeMultiplier={fontScaleCap.fixedBox}>
        {name}
      </Text>
      {!person.joined ? (
        <Text style={[styles.state, { color: colors.textSecondary }]} numberOfLines={2} maxFontSizeMultiplier={fontScaleCap.fixedBox}>
          {t('together.waiting')}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * The faces in a row, wrapping on a narrow phone, with an empty place at the end while there is room to ask one more.
 * Nobody is counted or ranked: a tick says only that someone learned.
 */
function Faces({ people, onAsk, askID }: { people: readonly TogetherPerson[]; onAsk?: () => void; askID?: string }): React.JSX.Element {
  const dir = useDirection();
  const { colors } = useTheme();
  const { t } = useI18n();
  return (
    <View style={[styles.faces, { flexDirection: dir.row }]}>
      {people.map((p) => (
        <Face key={p.id} person={p} />
      ))}
      {onAsk ? (
        <Pressable
          onPress={onAsk}
          accessibilityRole="button"
          accessibilityLabel={t('together.ask')}
          style={({ pressed }) => [styles.place, pressed && heldDim]}
          testID={askID}
        >
          <View style={[styles.empty, { borderColor: colors.textSecondary }]}>
            <Icon name="user-plus" size={22} color={colors.textPrimary} />
          </View>
          <Text style={[styles.name, { color: colors.textPrimary }]} numberOfLines={1} maxFontSizeMultiplier={fontScaleCap.fixedBox}>
            {t('together.pick.ask')}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** How far a work has come, its fill growing from the reading side; `slim` for the card on Learn. */
export function WorkFill({ work, slim = false }: { work: Pick<TogetherWork, 'pieces' | 'of'>; slim?: boolean }): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  const from = dir.row === 'row-reverse' ? 'flex-end' : 'flex-start';
  const share = goalShare({ progress: work.pieces, target: work.of });
  return (
    <View style={[styles.bar, slim && styles.slim, { backgroundColor: colors.meterTrack }]}>
      <View style={[styles.fill, { width: `${Math.round(share * 100)}%`, alignSelf: from, backgroundColor: colors.accent }]} />
    </View>
  );
}

/** What is being built: its picture as it stands, how many pieces lie, and, once it is finished, the way home with it. */
function Building({ circleId, work, kind, width, busy, onCollect }: { circleId: string; work: TogetherWork; kind: CircleWorkKey; width: number; busy: boolean; onCollect: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const line = t('together.work.count', { pieces: work.pieces, of: work.of });
  return (
    <>
      <View style={styles.site}>
        <WorkSite circleId={circleId} work={work} kind={kind} width={width} />
      </View>
      {work.built ? (
        <ClayButton label={t('together.work.take')} icon="plant" tone="primary" size="large" busy={busy} onPress={onCollect} testID={`together-take-${circleId}`} />
      ) : (
        <View style={styles.measure}>
          <View
            style={styles.measure}
            accessible
            accessibilityRole="progressbar"
            accessibilityLabel={line}
            accessibilityValue={{ min: 0, max: work.of, now: Math.min(work.pieces, work.of) }}
          >
            <WorkFill work={work} />
            <Text style={[styles.line, styles.strong, styles.middle, { color: colors.textPrimary }]}>{line}</Text>
          </View>
          <Text style={[styles.line, styles.middle, { color: colors.textSecondary }]}>{t('together.work.how')}</Text>
        </View>
      )}
    </>
  );
}

/** The widest a work's meadow grows, so on a large phone the bar and the faces stay in sight under it. */
const SITE_MAX = 300;

/**
 * A circle the learner is in. What it says first is what there is to do: pick the next thing to build, watch it grow, or
 * take it home. Alone in it, the learner sees what will be built once someone joins. It stands on the page itself, with a
 * line above every circle but the first.
 */
export function CircleCard({
  circle,
  first,
  chosen,
  busy,
  onChoose,
  onCollect,
  onAsk,
  onLeave,
}: {
  circle: TogetherCircle;
  first: boolean;
  /** what this learner has picked, shown before the server has it */
  chosen: CircleWorkKey | null;
  busy: string | null;
  onChoose: (kind: CircleWorkKey) => void;
  onCollect: () => void;
  onAsk: () => void;
  onLeave: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const inner = usePageWidth() - layout.gutter * 2;
  const width = Math.min(inner, SITE_MAX);
  const work = circle.work ?? null;
  const kind = work?.kind ?? null;
  const named = kind ? kindNamed(t, kind) : null;
  const title = work?.built ? t('together.work.done') : (named?.name ?? t(work ? 'together.work.ask' : 'together.work.start'));
  const meaning = named ? (work?.built ? [named.name, named.meaning].filter(Boolean).join(' · ') : named.meaning) : null;
  return (
    <View style={[styles.circle, !first && [styles.next, { borderTopColor: colors.separator }]]} testID={`together-circle-${circle.id}`}>
      <View style={[styles.top, { flexDirection: dir.row }]}>
        <View style={styles.grow}>
          <Text style={[styles.title, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
            {title}
          </Text>
          {meaning ? <Text style={[styles.line, dir.text, { color: colors.textSecondary }]}>{meaning}</Text> : null}
        </View>
        <ActionMenu actions={[{ label: t('together.leave'), destructive: true, onPress: onLeave }]} cancel={t('common.cancel')}>
          {(open) => (
            <Pressable
              onPress={open}
              accessibilityRole="button"
              accessibilityLabel={t('composer.menu')}
              style={({ pressed }) => [styles.more, pressed && heldDim]}
              testID={`together-more-${circle.id}`}
            >
              <Icon name="more" size={22} color={colors.textPrimary} />
            </Pressable>
          )}
        </ActionMenu>
      </View>
      {work && kind ? (
        <Building circleId={circle.id} work={work} kind={kind} width={width} busy={busy === `collect:${circle.id}`} onCollect={onCollect} />
      ) : work ? (
        <>
          <ChooseWork work={work} people={circle.people} mine={chosen} width={inner} onChoose={onChoose} />
          <Text style={[styles.line, styles.middle, { color: colors.textSecondary }]}>{t('together.work.settling')}</Text>
        </>
      ) : (
        <>
          <View style={styles.site}>
            <WorkWhole kind={workOffers(circle.id, [])[0]} width={width} />
          </View>
          <Text style={[styles.line, styles.middle, { color: colors.textSecondary }]}>{t('together.work.soon')}</Text>
        </>
      )}
      <Faces people={circle.people} onAsk={circle.people.length < CIRCLE_MAX ? onAsk : undefined} askID={`together-ask-${circle.id}`} />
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
  card: { gap: spacing.ms, padding: spacing.md, borderRadius: radii.lg, borderWidth: 1 },
  circle: { gap: spacing.md },
  next: { paddingTop: spacing.lg, borderTopWidth: StyleSheet.hairlineWidth },
  top: { alignItems: 'flex-start', gap: spacing.sm },
  grow: { flex: 1 },
  title: { ...display(typography.sizes.title) },
  more: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' },
  site: { alignItems: 'center' },
  middle: { textAlign: 'center' },
  // a face with the word for an ask under it is taller; the others keep to the top of the row
  faces: { flexWrap: 'wrap', alignItems: 'flex-start', columnGap: spacing.sm, rowGap: spacing.ms },
  empty: { width: FACE + 10, height: FACE + 10, borderRadius: radii.pill, borderWidth: 2, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  face: { width: 64, alignItems: 'center', gap: spacing.xs },
  // its word is never cut, so it may stand wider than a face
  place: { minWidth: 64, alignItems: 'center', gap: spacing.xs },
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
  measure: { gap: spacing.sm },
  bar: { height: 10, borderRadius: radii.pill, overflow: 'hidden' },
  slim: { height: 8 },
  fill: { height: '100%', borderRadius: radii.pill },
  line: { fontSize: typography.sizes.text },
  strong: { fontWeight: typography.weights.semibold },
  actions: { flexWrap: 'wrap', gap: spacing.sm },
});
