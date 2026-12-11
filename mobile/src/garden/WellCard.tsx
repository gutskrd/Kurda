/**
 * The garden's well, as on the website: whether it is full or how long until it fills again, the way to fetch it, free
 * when full or at once for the gems its wait costs now, and the rows of what fetching early costs by the time left.
 */
import { Image, StyleSheet, View } from 'react-native';
import { GARDEN_WATER_MOST, gardenPictureOf, hurryPrice } from '@kurda/shared';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { pictureOf } from './GardenScene';
import { kindLabel } from './names';
import { hurryRowOf, hurryRows, minutesWords, waitWords, wellClock } from './well';

/** How wide the well's picture is drawn on its card, in points. */
const PICTURE = 56;

/**
 * Full, with the drops a fetch brings, or the time until it is: a clock on screen, and for a screen reader the wait in
 * words that change once a minute, never announced as they change.
 */
export function WellStatus({ left, drops, number }: { left: number; drops: number; number: (n: number) => string }): React.JSX.Element {
  const { t, locale } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  if (left <= 0) {
    return (
      <Text style={[styles.status, dir.text, { color: colors.textPrimary }]} testID="garden-well-status">
        {t('garden.well.full', { count: number(drops) })}
      </Text>
    );
  }
  return (
    <Text
      style={[styles.status, styles.clock, dir.text, { color: colors.textSecondary }]}
      accessibilityRole="timer"
      accessibilityLabel={t('garden.well.in', { time: waitWords(t, left, number) })}
      testID="garden-well-status"
    >
      {t('garden.well.in', { time: wellClock(left, locale) })}
    </Text>
  );
}

/**
 * The well's button: "Fetch water" while it is full; while it rests, fetching now for the gems the time left costs,
 * which is the most the learner agrees to pay, and out of reach, with why, when the gems are short.
 */
export function WellFetch({
  left,
  water,
  gems,
  busy,
  number,
  onFetch,
}: {
  left: number;
  water: number;
  gems: number;
  busy: boolean;
  number: (n: number) => string;
  onFetch: (pay?: number) => void;
}): React.JSX.Element {
  const { t } = useI18n();
  // A store with no room left takes nothing in, so the well waits until some is poured.
  const room = GARDEN_WATER_MOST - water > 0;
  if (left <= 0) {
    return (
      <ClayButton
        label={t('garden.well.fetch')}
        icon="water"
        tone="primary"
        busy={busy}
        disabled={!room}
        whyDisabled={t('garden.well.store')}
        onPress={() => onFetch()}
        testID="garden-fetch"
      />
    );
  }
  const price = hurryPrice(left);
  const short = Math.max(0, price - gems);
  return (
    <ClayButton
      label={t('garden.well.now', { count: number(price) })}
      accessibilityLabel={t('garden.well.nowNamed', { count: number(price) })}
      icon="gem"
      variant="outline"
      busy={busy}
      disabled={short > 0 || !room}
      // Gems are never bought: the way to more is learning, or waiting costs nothing.
      whyDisabled={room ? t('gems.short', { count: number(short) }) : t('garden.well.store')}
      onPress={() => onFetch(price)}
      testID="garden-fetch-now"
    />
  );
}

/** The well on the garden's page, under the line saying what to do next. */
export function WellCard({
  level,
  drops,
  left,
  water,
  gems,
  busy,
  number,
  onFetch,
}: {
  level: number;
  drops: number;
  left: number;
  water: number;
  gems: number;
  busy: boolean;
  number: (n: number) => string;
  onFetch: (pay?: number) => void;
}): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  return (
    <View style={[styles.card, { backgroundColor: colors.surface }]} testID="garden-well">
      <View style={[styles.head, { flexDirection: dir.row }]}>
        <Image source={pictureOf(gardenPictureOf('well', 2, left <= 0, level))} style={styles.picture} resizeMode="contain" accessibilityIgnoresInvertColors />
        <View style={styles.grow}>
          <Text style={[styles.title, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
            {kindLabel(t, 'well')}
          </Text>
          <WellStatus left={left} drops={drops} number={number} />
        </View>
      </View>
      <WellFetch left={left} water={water} gems={gems} busy={busy} number={number} onFetch={onFetch} />
    </View>
  );
}

/** What fetching early costs, a row for each stretch of time left up to the well's whole rest, the one now marked. */
export function HurryLadder({ rest, left, number }: { rest: number; left: number; number: (n: number) => string }): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const rows = hurryRows(rest);
  const now = hurryRowOf(rows, left);
  return (
    <View style={[styles.ladder, { backgroundColor: colors.surface }]} testID="garden-well-ladder">
      <Text style={[styles.title, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
        {t('garden.well.ladder')}
      </Text>
      <Text style={[styles.line, dir.text, { color: colors.textSecondary }]}>{t('garden.well.ladderSub')}</Text>
      {rows.map((r, i) => {
        const time = t('garden.well.upTo', { time: minutesWords(t, r.upTo, number) });
        const marked = i === now;
        return (
          <View
            key={r.upTo}
            style={[styles.rung, { flexDirection: dir.row, backgroundColor: marked ? colors.accentSoft : 'transparent' }]}
            accessible
            accessibilityLabel={`${time}, ${t('garden.gems', { count: number(r.gewher) })}`}
            accessibilityState={{ selected: marked }}
            testID={marked ? 'garden-well-rung-now' : `garden-well-rung-${r.upTo}`}
          >
            <Text style={[styles.line, styles.grow, dir.text, { color: colors.textPrimary }]}>{time}</Text>
            <View style={[styles.price, { flexDirection: dir.row }]}>
              <Icon name="gem" size={14} />
              <Text style={[styles.line, styles.number, { color: colors.textPrimary }]}>{number(r.gewher)}</Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.sm, padding: spacing.md, borderRadius: radii.lg },
  head: { alignItems: 'center', gap: spacing.ms },
  picture: { width: PICTURE, height: PICTURE },
  grow: { flex: 1 },
  title: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  line: { fontSize: typography.sizes.text },
  status: { fontSize: typography.sizes.text },
  // The clock's digits keep their width as they tick, so the line does not shiver.
  clock: { fontVariant: ['tabular-nums'] },
  ladder: { gap: spacing.xs, padding: spacing.ms, borderRadius: radii.lg },
  rung: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xs, paddingHorizontal: spacing.sm, borderRadius: radii.md },
  price: { alignItems: 'center', gap: spacing.xs },
  number: { fontVariant: ['tabular-nums'], fontWeight: typography.weights.semibold },
});
