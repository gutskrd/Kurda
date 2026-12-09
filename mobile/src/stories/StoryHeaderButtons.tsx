/** The story header's buttons: the bookmark, and while reading the text a size smaller or larger beside it. */
import { StyleSheet, View } from 'react-native';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useI18n } from '../i18n/I18nContext';
import { Icon } from '../theme/Icon';
import { heldDim } from '../theme/MotionParts';
import { Pressable, ReachGroup } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { typography } from '../theme/tokens';
import { TEXT_SCALES } from './prefs';

export function StoryHeaderButtons({
  sizes,
  bookmarked,
  onBookmark,
}: {
  /** Only while reading: where the text size stands in TEXT_SCALES, and a step either way. */
  sizes: { index: number; onResize: (step: 1 | -1) => void } | null;
  bookmarked: boolean;
  onBookmark: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const bookmarkButton = (
    <Pressable
      onPress={onBookmark}
      accessibilityRole="button"
      accessibilityLabel={bookmarked ? t('stories.library.bookmarked') : t('stories.library.bookmark')}
      accessibilityState={{ selected: bookmarked }}
      style={({ pressed }) => [styles.headerButton, pressed && heldDim]}
    >
      <Icon name={bookmarked ? 'bookmark-fill' : 'bookmark'} size={22} color={bookmarked ? colors.saved : colors.textPrimary} edge={bookmarked ? colors.savedEdge : undefined} />
    </Pressable>
  );
  if (!sizes) return bookmarkButton;
  const { index: scaleIndex, onResize: resize } = sizes;
  return (
    <View style={styles.sizeControls}>
      {/* Three buttons with no gap: each reaches up and down, none into the next. */}
      <ReachGroup gap={0}>
        <Pressable
          onPress={() => resize(-1)}
          disabled={scaleIndex <= 0}
          accessibilityRole="button"
          accessibilityLabel={t('stories.reader.smaller')}
          accessibilityState={{ disabled: scaleIndex <= 0 }}
          style={({ pressed }) => [styles.sizeButton, { opacity: scaleIndex <= 0 ? 0.35 : 1 }, pressed && heldDim]}
        >
          <Text style={[styles.sizeSmall, { color: colors.primary }]}>A</Text>
        </Pressable>
        <Pressable
          onPress={() => resize(1)}
          disabled={scaleIndex >= TEXT_SCALES.length - 1}
          accessibilityRole="button"
          accessibilityLabel={t('stories.reader.larger')}
          accessibilityState={{ disabled: scaleIndex >= TEXT_SCALES.length - 1 }}
          style={({ pressed }) => [styles.sizeButton, { opacity: scaleIndex >= TEXT_SCALES.length - 1 ? 0.35 : 1 }, pressed && heldDim]}
        >
          <Text style={[styles.sizeLarge, { color: colors.primary }]}>A</Text>
        </Pressable>
        {bookmarkButton}
      </ReachGroup>
    </View>
  );
}

const styles = StyleSheet.create({
  headerButton: { minWidth: MIN_TOUCH_TARGET, minHeight: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' },
  sizeControls: { flexDirection: 'row', alignItems: 'center' },
  sizeButton: { minWidth: MIN_TOUCH_TARGET, minHeight: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' },
  sizeSmall: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  sizeLarge: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
});
