/**
 * The ways into learning together from elsewhere, as on the website (web/src/together/TogetherCard.tsx): a card on Learn
 * while there is something to see, and a row on Friends.
 */
import { useCallback, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import { StyleSheet, View } from 'react-native';
import { workPartsAt, type TogetherView } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import type { RootNavigation } from '../navigation/rootStack';
import { useTabFocusLoad } from '../navigation/tabFocusLoad';
import { useDirection } from '../reports/direction';
import { Icon } from '../theme/Icon';
import { PressableScale } from '../theme/MotionParts';
import { pressedDim } from '../theme/motion';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { WorkFill } from './CircleCard';
import { viewOf } from './words';
import { WorkStanding, WorkWhole } from './WorkArt';

/** The picture of what is being built, beside its words. */
const ART = 72;

/**
 * Learning together on Learn, shown only while there is something to see: an ask to answer, what a circle is building,
 * or a friend's milestone not cheered yet. The way in when there is nothing is the tools' button beside it. Read again
 * each time Learn comes back from a page over it, so a circle joined there shows here. `onAnswered` says that whether
 * there is a card is known, or cannot be.
 */
export function TogetherCard({ onAnswered }: { onAnswered?: () => void }): React.JSX.Element | null {
  const navigation = useNavigation<RootNavigation>();
  const { client } = useAuth();
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const [view, setView] = useState<TogetherView | null>(null);

  const load = useCallback(
    async (live: () => boolean) => {
      const res = await client.get<TogetherView>('/me/together');
      if (!live()) return false;
      // An answer without the lists (a server that does not know learning together yet) shows nothing rather than failing.
      if (res.ok) setView(viewOf(res.data));
      onAnswered?.();
      return res.ok;
    },
    [client, onAnswered],
  );
  useTabFocusLoad(load);

  if (!view) return null;
  const asked = view.circles.find((c) => c.asked);
  const mine = view.circles.filter((c) => !c.asked);
  const finished = mine.find((c) => c.work?.built);
  // What waits for the learner comes first: a finished work, then a pick to make, then whatever is being built.
  const work = (finished ?? mine.find((c) => c.work && !c.work.kind) ?? mine.find((c) => c.work))?.work ?? null;
  const uncheered = view.milestones.some((m) => m.mine === null);
  if (!asked && mine.length === 0 && !uncheered) return null;

  const news = Boolean(asked) || Boolean(finished);
  const line = asked
    ? asked.askedBy
      ? t('together.asked', { name: asked.askedBy })
      : t('together.askedSomeone')
    : work
      ? work.built
        ? t('together.work.done')
        : work.kind
          ? t('together.work.count', { pieces: work.pieces, of: work.of })
          : t('together.work.ask')
      : uncheered
        ? t('together.card.cheer')
        : t('together.work.soon');
  const title = t('together.eyebrow');
  return (
    <Pressable
      onPress={() => navigation.navigate('Together')}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${line}`}
      style={({ pressed }) => [
        styles.strip,
        {
          flexDirection: dir.row,
          backgroundColor: news ? colors.accentSoft : colors.surface,
          borderColor: news ? colors.accent : 'transparent',
          opacity: pressed ? pressedDim : 1,
        },
      ]}
      testID="learn-together-card"
    >
      {work && !asked ? (
        work.kind ? (
          <WorkStanding kind={work.kind} parts={workPartsAt(work.kind, work.pieces, work.of)} width={ART} />
        ) : (
          <WorkWhole kind={work.offers[0]} width={ART} />
        )
      ) : null}
      <View style={styles.words}>
        <Text style={[styles.title, dir.text, { color: colors.textSecondary }]}>{title}</Text>
        <Text style={[styles.line, dir.text, { color: colors.textPrimary }]}>{line}</Text>
        {work?.kind && !work.built && !asked ? <WorkFill work={work} slim /> : null}
      </View>
    </Pressable>
  );
}

/** The way to learning together from Friends, a row the size of a friend's own: friends are who a circle is made of. */
export function TogetherLink(): React.JSX.Element {
  const navigation = useNavigation<RootNavigation>();
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  return (
    <PressableScale
      onPress={() => navigation.navigate('Together')}
      accessibilityRole="button"
      accessibilityLabel={t('together.eyebrow')}
      style={[styles.link, { flexDirection: dir.row, backgroundColor: colors.glassFill }]}
      testID="friends-together"
    >
      <View style={[styles.linkArt, { backgroundColor: colors.accentSoft }]}>
        <Icon name="people" size={34} color={colors.accentText} />
      </View>
      <Text style={[styles.linkWord, dir.text, { color: colors.textPrimary }]}>{t('together.eyebrow')}</Text>
      <Icon name="chevron-right" size={18} color={colors.textSecondary} style={dir.flip} grows />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  // The edge shows only while news waits, and is transparent otherwise, so the card never moves when it comes.
  strip: { alignItems: 'center', gap: spacing.ms, paddingVertical: spacing.ms, paddingHorizontal: spacing.md, borderRadius: radii.lg, borderWidth: 1 },
  words: { flex: 1, gap: spacing.xs },
  title: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  line: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  link: { alignItems: 'center', gap: spacing.ms, borderRadius: radii.lg, padding: spacing.ms },
  linkArt: { width: 56, height: 56, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  linkWord: { flex: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
});
