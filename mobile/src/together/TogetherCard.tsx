/**
 * The ways into learning together from elsewhere, as on the website (web/src/together/TogetherCard.tsx): a card on Learn
 * while there is something to see, and a row on Friends.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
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
import { lastNews, newsOf } from './lastNews';
import { viewOf } from './words';
import { WorkStanding, WorkWhole } from './WorkArt';

/** The picture of what is being built, beside its words. */
const ART = 72;

/**
 * Learning together on Learn, shown only while there is something to see: an ask to answer, what a circle is building,
 * or a friend's milestone not cheered yet. The way in when there is nothing is the tools' button beside it. Read again
 * each time Learn comes back from a page over it, so a circle joined there shows here. `onAnswered` says that whether
 * there is a card is known, from last time or by the answer, or cannot be.
 */
export function TogetherCard({ onAnswered }: { onAnswered?: () => void }): React.JSX.Element | null {
  const navigation = useNavigation<RootNavigation>();
  const { client, user } = useAuth();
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

  // Until the answer, the card as it last stood here, or none where there was none.
  const now = useMemo(() => (view ? { news: newsOf(view) } : null), [view]);
  const last = lastNews.useLast(user?.id ?? null, now);
  useEffect(() => {
    if (last) onAnswered?.();
  }, [last, onAnswered]);

  const news = (now ?? last)?.news;
  if (!news) return null;
  const { asked, work, uncheered } = news;
  const waits = Boolean(asked) || Boolean(work?.built);
  const line = asked
    ? asked.by
      ? t('together.asked', { name: asked.by })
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
          backgroundColor: waits ? colors.accentSoft : colors.surface,
          borderColor: waits ? colors.accent : 'transparent',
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
