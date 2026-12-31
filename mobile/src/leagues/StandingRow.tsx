import { StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useI18n } from '../i18n/I18nContext';
import { formatNumber } from '../i18n/format';
import type { RootNavigation } from '../navigation/rootStack';
import { Avatar } from '../profile/Avatar';
import { useDirection } from '../reports/direction';
import { Icon } from '../theme/Icon';
import { heldDim } from '../theme/MotionParts';
import { Pressable } from '../theme/Pressable';
import { Skeleton, SkeletonText } from '../theme/Skeleton';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { fontScaleCap, radii, spacing, typography } from '../theme/tokens';
import { standingXp, type Standing } from './standing';
import { openPerson } from '../social/openPerson';

/** What a screen reader says for someone's place: "#2, azad, 1,500 XP", and below a board's cut "You, 35 XP, Not in the top 1,000 yet.". */
export function useStandingLabel(depth = 0): (person: Standing) => string {
  const { t, locale } = useI18n();
  return (person) => {
    const name = person.self ? t('games.you') : (person.name ?? t('leagues.unnamed'));
    const xp = t('leagues.xpCount', { xp: formatNumber(person.xp, locale) });
    if (person.rank === null) return [name, xp, t('rankings.notInTop', { count: formatNumber(depth, locale) })].join(', ');
    const zone = person.zone === 'promotion' ? t('leagues.zone.promotion') : person.zone === 'demotion' ? t('leagues.zone.demotion') : null;
    return [`#${formatNumber(person.rank, locale)}`, name, xp, ...(zone ? [zone] : [])].join(', ');
  };
}

/** A row's height, for how many grey ones fill the screen while a board loads. */
export const ROW_HEIGHT = 60;
/** A face in a row. */
const FACE = 40;

/**
 * One person after the podium, on a card of their own: place, face, name and XP, starting from the reading side. The
 * reader's own card is edged; everybody shown by name opens their profile.
 */
export function StandingRow({ person, depth }: { person: Standing; depth?: number }): React.JSX.Element {
  const { t, locale } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const navigation = useNavigation<RootNavigation>();
  const label = useStandingLabel(depth)(person);
  const moves = person.zone === 'promotion' ? 'move-up' : person.zone === 'demotion' ? 'move-down' : null;
  const card = [styles.row, { flexDirection: dir.row, backgroundColor: colors.surface }];
  const body = (
    <>
      <Text style={[styles.place, { color: colors.textSecondary }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} maxFontSizeMultiplier={fontScaleCap.fixedBox}>
        {person.rank === null ? '–' : formatNumber(person.rank, locale, { minimumIntegerDigits: 2, useGrouping: false })}
      </Text>
      {person.name ? (
        <Avatar name={person.name} size={FACE} photoUrl={person.avatarUrl} />
      ) : (
        // Somebody the reader may not be shown by name: a quiet face rather than anyone's picture.
        <View style={[styles.nobody, { backgroundColor: colors.controlTrack }]}>
          <Icon name="person" size={20} color={colors.textSecondary} />
        </View>
      )}
      <Text style={[styles.name, dir.free, person.self && styles.self, { color: colors.textPrimary }]} numberOfLines={1}>
        {person.self ? t('games.you') : (person.name ?? t('leagues.unnamed'))}
      </Text>
      {moves ? <Icon name={moves} size={14} color={moves === 'move-up' ? colors.success : colors.textSecondary} /> : null}
      <View style={[styles.xp, { flexDirection: dir.row }]}>
        <Text style={[styles.xpText, { color: colors.textPrimary }]}>{standingXp(person.xp, locale)}</Text>
        <Icon name="bolt-fill" size={16} color={colors.gold} />
      </View>
    </>
  );
  if (person.self) {
    return (
      <View accessible accessibilityLabel={label} style={[card, styles.own, { borderColor: colors.primary }]}>
        {body}
      </View>
    );
  }
  const userId = person.userId;
  if (!userId) {
    return (
      <View accessible accessibilityLabel={label} style={card}>
        {body}
      </View>
    );
  }
  return (
    <Pressable
      onPress={() => openPerson(navigation, userId, { displayName: person.name, avatarUrl: person.avatarUrl })}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [card, pressed && heldDim]}
    >
      {body}
    </Pressable>
  );
}

/** The line the group's table is crossed at: everybody over it moves up, or everybody under it may move down. */
export function ZoneLine({ zone }: { zone: 'promotion' | 'demotion' }): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const up = zone === 'promotion';
  const ink = up ? colors.success : colors.textSecondary;
  return (
    <View style={[styles.line, { flexDirection: dir.row }]} accessible accessibilityLabel={t(up ? 'leagues.zone.promotion' : 'leagues.zone.demotion')}>
      <View style={[styles.rule, { backgroundColor: colors.separator }]} />
      <Icon name={up ? 'move-up' : 'move-down'} size={14} color={ink} grows />
      <Text style={[styles.lineText, { color: ink }]}>{t(up ? 'leagues.zone.promotion' : 'leagues.zone.demotion')}</Text>
      <View style={[styles.rule, { backgroundColor: colors.separator }]} />
    </View>
  );
}

/** The cards while a board loads: place, face, name and amount, in grey. */
export function RowsSkeleton({ rows }: { rows: number }): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  return (
    <View accessible accessibilityLabel={t('common.loading')} style={styles.rows}>
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={[styles.row, { flexDirection: dir.row, backgroundColor: colors.surface }]}>
          <SkeletonText size={typography.sizes.text} width={18} align="center" style={styles.placeSkeleton} />
          <Skeleton width={FACE} height={FACE} radius={radii.pill} />
          <SkeletonText size={typography.sizes.text} width={i % 2 ? '40%' : '56%'} style={styles.nameSkeleton} />
          <SkeletonText size={typography.sizes.text} width={52} />
        </View>
      ))}
    </View>
  );
}

/** How wide a place stands: two digits at the text size, and a third drawn smaller. */
const PLACE = 28;

const styles = StyleSheet.create({
  rows: { gap: spacing.sm },
  row: {
    alignItems: 'center',
    gap: spacing.ms,
    minHeight: ROW_HEIGHT,
    paddingHorizontal: spacing.ms,
    borderRadius: radii.lg,
    // Everybody's, so the reader's own edge does not push its words in.
    borderWidth: 1,
    borderColor: 'transparent',
  },
  own: { borderWidth: 1 },
  place: { width: PLACE, textAlign: 'center', fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, fontVariant: ['tabular-nums'] },
  nobody: { width: FACE, height: FACE, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  name: { flex: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.medium },
  self: { fontWeight: typography.weights.bold },
  xp: { alignItems: 'center', gap: 3 },
  xpText: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, fontVariant: ['tabular-nums'] },
  line: { alignItems: 'center', gap: spacing.sm, minHeight: 28 },
  rule: { flex: 1, height: StyleSheet.hairlineWidth },
  lineText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  placeSkeleton: { width: PLACE },
  nameSkeleton: { flex: 1 },
});
