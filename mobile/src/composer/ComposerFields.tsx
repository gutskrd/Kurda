import type { ReactNode, RefObject } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text, TextInput } from '../theme/Text';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useI18n } from '../i18n/I18nContext';
import { useScreenTopInset } from '../navigation/tabBarLayout';
import { useDirection } from '../reports/direction';
import { ClayButton } from '../theme/glass';
import { heldDim } from '../theme/MotionParts';
import { Pressable } from '../theme/Pressable';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { Counter, Tool } from './ComposerParts';

/** The composer's frame and fields: the bar at the top, the title and source fields, the picture count and the toolbar. */

/** Cancel, the heading with the text's count under it, and Post, at the top and clear of the keyboard. */
export function ComposerTopBar({
  heading,
  count,
  postLabel,
  posting,
  postable,
  whyDisabled,
  onCancel,
  onPost,
  onWhy,
}: {
  heading: string;
  count: ReactNode;
  postLabel: string;
  posting: boolean;
  postable: boolean;
  /** What an empty post waits for, said under Post when it is pressed. */
  whyDisabled: string | null;
  onCancel: () => void;
  onPost: () => void;
  onWhy: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const topInset = useScreenTopInset();
  return (
    <View style={[styles.top, styles.column, { flexDirection: dir.row, paddingTop: topInset }]}>
      <Pressable
        onPress={onCancel}
        accessibilityRole="button"
        accessibilityLabel={t('common.cancel')}
        style={({ pressed }) => [styles.cancel, pressed && heldDim]}
        // The way out stands alone at the bar's start, as a back button does, and reaches past every edge.
        reach="open"
      >
        <Text style={[styles.cancelText, { color: colors.textPrimary }]}>{t('common.cancel')}</Text>
      </Pressable>
      <View style={styles.heading}>
        <Text style={[styles.headingText, { color: colors.textPrimary }]} accessibilityRole="header" numberOfLines={1}>
          {heading}
        </Text>
        {count}
      </View>
      {/* Empty, Post stays in reach and a press says what it waits for, under it since the bar is at the top. */}
      <ClayButton
        label={postLabel}
        tone="primary"
        busy={posting}
        disabled={!postable}
        whyDisabled={whyDisabled}
        whyPlace="below"
        onWhy={onWhy}
        onPress={onPost}
        style={styles.post}
      />
    </View>
  );
}

export function TitleField({
  inputRef,
  value,
  onChange,
  missing,
  counter,
  onNext,
}: {
  inputRef: RefObject<TextInput | null>;
  value: string;
  onChange: (value: string) => void;
  /** A story or a poem still waiting for its title. */
  missing: boolean;
  counter: { show: boolean; left: number; over: boolean };
  onNext: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  return (
    <View>
      <TextInput
        ref={inputRef}
        value={value}
        onChangeText={onChange}
        placeholder={t('composer.titlePlaceholder')}
        placeholderTextColor={colors.textSecondary}
        accessibilityLabel={t('composer.titleLabel')}
        style={[styles.titleInput, dir.free, { color: colors.textPrimary }]}
        returnKeyType="next"
        onSubmitEditing={onNext}
      />
      {missing ? (
        // A hint while the title is still to come, not an error: nothing has gone wrong yet.
        <Text style={[styles.fieldNote, { color: colors.textSecondary }]}>{t('composer.error.titleRequired')}</Text>
      ) : null}
      {counter.show ? <Counter counter={counter} /> : null}
    </View>
  );
}

export function SourceField({
  inputRef,
  value,
  onChange,
  counter,
}: {
  inputRef: RefObject<TextInput | null>;
  value: string;
  onChange: (value: string) => void;
  counter: { show: boolean; left: number; over: boolean };
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  return (
    <View>
      <Text style={[styles.groupLabel, { color: colors.textSecondary }]}>{t('composer.sourceLabel')}</Text>
      <TextInput
        ref={inputRef}
        value={value}
        onChangeText={onChange}
        placeholder={t('composer.sourcePlaceholder')}
        placeholderTextColor={colors.textSecondary}
        accessibilityLabel={t('composer.sourceLabel')}
        style={[styles.sourceInput, dir.free, { color: colors.textPrimary, backgroundColor: colors.controlTrack }]}
      />
      {counter.show ? <Counter counter={counter} /> : null}
    </View>
  );
}

/** How many pictures of how many, with how to reorder them once there are two. */
export function PictureCount({ count, max }: { count: number; max: number }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  return (
    <View style={[styles.picturesHead, { flexDirection: dir.row }]}>
      <Text
        style={[styles.pictureCount, { color: colors.textPrimary }]}
        accessibilityLabel={t('composer.pictureCountLabel', { count, max })}
        testID="composer-picture-count"
      >
        {t('composer.pictureCount', { count, max })}
      </Text>
      {count > 1 ? (
        <Text style={[styles.hint, styles.picturesHint, { color: colors.textSecondary, textAlign: dir.rtl ? 'left' : 'right' }]}>
          {t('composer.reorderHint')}
        </Text>
      ) : null}
    </View>
  );
}

/** The tools under the form: a picture from the library, a photo, a title and a source. */
export function ComposerToolbar({
  noRoom,
  camera,
  showTitle,
  showSource,
  onPictures,
  onCamera,
  onTitle,
  onSource,
}: {
  /** No room for another picture. */
  noRoom: boolean;
  /** Whether the camera is offered; not to a teen whose parent turned posting off. */
  camera: boolean;
  showTitle: boolean;
  showSource: boolean;
  onPictures: () => void;
  onCamera: () => void;
  onTitle: () => void;
  onSource: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  return (
    <View style={[styles.toolbarWrap, { borderTopColor: colors.separator }]}>
      <Text style={[styles.copyHint, styles.column, { color: colors.textSecondary }]}>{t('composer.copyHint')}</Text>
      <View style={[styles.toolbar, styles.column, { flexDirection: dir.row }]}>
        <Tool icon="image" label={t('composer.addPicture')} disabled={noRoom} onPress={onPictures} />
        {camera ? <Tool icon="camera" label={t('postCamera.take')} disabled={noRoom} onPress={onCamera} /> : null}
        <Tool icon="text-t" label={t('composer.addTitle')} on={showTitle} onPress={onTitle} />
        <Tool icon="quotes" label={t('composer.addSource')} on={showSource} onPress={onSource} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // On a tablet or a wide window the composer keeps a reading width.
  column: { width: '100%', maxWidth: 640, alignSelf: 'center' },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
  },
  cancel: { minHeight: MIN_TOUCH_TARGET, justifyContent: 'center', paddingHorizontal: spacing.xs },
  cancelText: { fontSize: typography.sizes.text },
  heading: { flex: 1, minWidth: 0, alignItems: 'center' },
  headingText: { textAlign: 'center', fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  post: { minWidth: 88 },
  titleInput: {
    minHeight: MIN_TOUCH_TARGET,
    fontSize: typography.sizes.text,
    fontWeight: typography.weights.bold,
    paddingVertical: spacing.sm,
  },
  fieldNote: { fontSize: typography.sizes.text },
  picturesHead: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm, marginBottom: -spacing.xs },
  pictureCount: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, fontVariant: ['tabular-nums'] },
  picturesHint: { flex: 1 },
  groupLabel: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  hint: { fontSize: typography.sizes.text },
  sourceInput: { minHeight: MIN_TOUCH_TARGET, borderRadius: radii.md, paddingHorizontal: spacing.md, fontSize: typography.sizes.text, marginTop: spacing.xs },
  // The rule runs edge to edge; what sits on it keeps the column's edges, as the top bar does.
  toolbarWrap: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.xs, paddingBottom: spacing.sm, gap: 2 },
  copyHint: { fontSize: typography.sizes.text, paddingHorizontal: spacing.md },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.md },
});
