/**
 * The animal still to come, on a card that needs no reading: its pale shape, what it likes in pictures with a tick on
 * what the garden has, and one button that does the next thing for it.
 */
import { Image, StyleSheet, View } from 'react-native';
import { BUILD_STONES, likeHow, likePictureOf, visitorAlbumPictureOf, type GardenAsking, type GardenThingView, type WaitingVisitor } from '@kurda/shared';
import { decorative } from '../a11y/a11y';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { spacing, typography } from '../theme/tokens';
import { AsButton, PictureRow, type Go } from './AskCard';
import { likeNamed, visitorNamed } from './names';
import { GARDEN_PICTURE_FILES } from './pictureFiles';

const SHAPE = 148;

export function AnimalCard({
  waiting,
  things,
  asking,
  go,
  number,
}: {
  waiting: WaitingVisitor;
  things: readonly GardenThingView[];
  asking: GardenAsking | null;
  go: Go;
  number: (n: number) => string;
}): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const { meaning } = visitorNamed(t, waiting.kind);
  const waits = (like: WaitingVisitor['likes'][number]['like']): string | null => {
    const { how } = likeHow({ things, asking }, like);
    if (how === 'grow') return t('garden.ask.grow');
    return how === 'build' ? t('garden.build.stones', { done: number(Math.min(asking?.stones ?? 0, BUILD_STONES.mill)), of: number(BUILD_STONES.mill) }) : null;
  };
  return (
    <View style={styles.card} testID="garden-animal">
      <View style={styles.middle}>
        <Image
          source={GARDEN_PICTURE_FILES[visitorAlbumPictureOf(waiting.kind)]}
          style={styles.shape}
          tintColor={colors.textSecondary}
          resizeMode="contain"
          accessibilityIgnoresInvertColors
          {...decorative()}
        />
        {meaning ? <Text style={[styles.line, { color: colors.textSecondary }]}>{meaning}</Text> : null}
      </View>
      <Text style={[styles.title, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
        {t('garden.animal.likes')}
      </Text>
      {waiting.likes.map(({ like, there }) => (
        <PictureRow key={like} picture={likePictureOf(like)} named={likeNamed(t, like)} wait={waits(like)} there={there} testID={`garden-like-${like}`} />
      ))}
      {waiting.ready ? (
        <Text style={[styles.line, dir.text, { color: colors.textPrimary }]} testID="garden-animal-next">
          {t('garden.animal.next')}
        </Text>
      ) : null}
      <AsButton go={go} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.ms, paddingBottom: spacing.sm },
  middle: { alignItems: 'center', gap: spacing.xs },
  shape: { width: SHAPE, height: SHAPE, opacity: 0.55 },
  title: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  line: { fontSize: typography.sizes.text },
});
