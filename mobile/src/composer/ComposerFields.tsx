import type { ReactNode, RefObject } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text, TextInput } from '../theme/Text';
import { MIN_TOUCH_TARGET, decorative } from '../a11y/a11y';
import { useI18n } from '../i18n/I18nContext';
import { HeaderButton, HeaderMenu } from '../navigation/HeaderButton';
import { useScreenTopInset } from '../navigation/tabBarLayout';
import { useDirection } from '../reports/direction';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { heldDim } from '../theme/MotionParts';
import { Pressable } from '../theme/Pressable';
import { useTheme } from '../theme/ThemeProvider';
import type { SheetAction } from '../theme/actionSheet';
import { haptic } from '../feedback/haptics';
import { showNotice } from '../theme/notice';
import { radii, spacing, typography } from '../theme/tokens';
import { Counter, Tool } from './ComposerParts';

/**
 * The composer's frame and fields: the bar at the top, the line naming who writes, the title and source fields, the
 * picture count, the tools under the words and the foot with who may reply, the count and Post.
 */

/** Cancel at the start, the heading in the middle, and the saved drafts and the "⋯" at the end. */
export function ComposerTopBar({
  heading,
  sheet,
  onCancel,
  drafts,
  menu,
}: {
  heading: string;
  /** Up as the system's page sheet, which already starts below the status bar. */
  sheet: boolean;
  onCancel: () => void;
  /** How many drafts an older app saved, and the way to them; null while there are none. */
  drafts: { count: number; open: () => void } | null;
  /** What the "⋯" offers: who may reply, the title and source on or off, starting over; none while nothing can be written. */
  menu: SheetAction[] | null;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const topInset = useScreenTopInset();
  return (
    <View style={[styles.top, styles.column, { flexDirection: dir.row, paddingTop: sheet ? spacing.ms : topInset }]}>
      <View style={[styles.end, { alignItems: 'flex-start' }]}>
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
      </View>
      <Text style={[styles.headingText, { color: colors.textPrimary }]} accessibilityRole="header" numberOfLines={1}>
        {heading}
      </Text>
      <View style={[styles.end, styles.endTools, { flexDirection: dir.row, justifyContent: 'flex-end' }]}>
        {drafts ? <HeaderButton icon="note" label={t('composer.oldDrafts', { count: drafts.count })} onPress={drafts.open} testID="composer-drafts" /> : null}
        {menu ? <HeaderMenu label={t('composer.menu')} actions={menu} cancel={t('common.cancel')} testID="composer-menu" /> : null}
      </View>
    </View>
  );
}

/**
 * Who is writing, as the post will show it: their name, then a quiet chip for the title and the kind of post, which
 * names them once they are set.
 */
export function AuthorLine({ name, chip, chipOn, onChip }: { name: string; chip: string; chipOn: boolean; onChip: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  return (
    <View style={[styles.author, { flexDirection: dir.row }]}>
      <Text style={[styles.authorName, dir.free, { color: colors.textPrimary }]} numberOfLines={1}>
        {name}
      </Text>
      <View style={dir.flip} {...decorative()}>
        <Icon name="chevron-right" size={14} color={colors.textSecondary} />
      </View>
      <Pressable
        onPress={onChip}
        accessibilityRole="button"
        accessibilityLabel={chip}
        accessibilityState={{ selected: chipOn }}
        testID="composer-title-chip"
        style={({ pressed }) => [styles.chip, { borderColor: colors.separator }, chipOn && { backgroundColor: colors.controlTrack }, pressed && heldDim]}
      >
        <Text style={[styles.chipText, dir.free, { color: colors.textSecondary }]} numberOfLines={1}>
          {chip}
        </Text>
      </Pressable>
    </View>
  );
}

/**
 * The foot, above the keyboard: who may reply at the start, and the text's count beside Post at the end, a pill in the
 * accent once there is something to post. Held back, Post stays in reach and a press says what it waits for, above it.
 */
export function ComposerFoot({
  rule,
  count,
  postLabel,
  posting,
  postable,
  whyDisabled,
  bottom,
  onPost,
  onWhy,
}: {
  /** The chip saying who may reply (ReplyRule.tsx). */
  rule: ReactNode;
  count: ReactNode;
  postLabel: string;
  posting: boolean;
  postable: boolean;
  /** What an empty post waits for, said over Post when it is pressed. */
  whyDisabled: string | null;
  /** The room kept under it for the home indicator while the keyboard is down. */
  bottom: number;
  onPost: () => void;
  onWhy: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  return (
    <View style={[styles.footWrap, { borderTopColor: colors.separator, paddingBottom: bottom }]}>
      <View style={[styles.foot, styles.column, { flexDirection: dir.row }]}>
        {rule}
        <View style={[styles.footCount, { alignItems: dir.row === 'row-reverse' ? 'flex-start' : 'flex-end' }]}>{count}</View>
        <ClayButton
          label={postLabel}
          tone={postable || posting ? 'primary' : 'neutral'}
          size="compact"
          busy={posting}
          disabled={!postable}
          whyDisabled={whyDisabled}
          whyPlace="above"
          onWhy={onWhy}
          onPress={onPost}
          style={styles.post}
          testID="composer-post"
        />
      </View>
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

/**
 * The media tools right under the words, glyphs alone at the post row's size: Photos, Camera, Stickers and Poll, with a
 * word on credit. A post carries pictures or a poll, so while one is on the other's tools are off; an off tool still
 * answers a press, saying why, rather than ignoring it. Each press is felt as a light knock.
 */
export function ComposerToolbar({
  noRoom,
  camera,
  pollOffered,
  pollOn,
  pictures,
  onPictures,
  onCamera,
  onStickers,
  onPoll,
}: {
  /** No room for another picture. */
  noRoom: boolean;
  /** Whether the camera is offered; not to a teen whose parent turned posting off. */
  camera: boolean;
  /** Whether a poll can be added: only to a new post, since a poll cannot be edited in. */
  pollOffered: boolean;
  /** A poll is being written, so pictures cannot be added. */
  pollOn: boolean;
  /** Pictures are on the post, so a poll cannot be added. */
  pictures: boolean;
  onPictures: () => void;
  onCamera: () => void;
  onStickers: () => void;
  onPoll: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  /** A tool's press: felt and done, or refused with the reason. */
  const press = (refusal: string | null, then: () => void) => () => {
    if (refusal) {
      haptic('wrong');
      showNotice(refusal);
      return;
    }
    haptic('tap');
    then();
  };
  const noPictures = pollOn ? t('composer.picturesOffPoll') : null;
  return (
    <View style={styles.tools}>
      <View style={[styles.toolbar, { flexDirection: dir.row }]} testID="composer-tools">
        <Tool icon="image" label={t('composer.addPicture')} disabled={noRoom && !pollOn} off={pollOn} hint={noPictures} onPress={press(noPictures, onPictures)} />
        {camera ? (
          <Tool icon="camera" label={t('postCamera.take')} disabled={noRoom && !pollOn} off={pollOn} hint={noPictures} onPress={press(noPictures, onCamera)} />
        ) : null}
        <Tool icon="sticker" label={t('composer.stickers.add')} onPress={press(null, onStickers)} />
        {pollOffered ? (
          <Tool
            icon="poll"
            label={t('composer.addPoll')}
            on={pollOn}
            off={pictures}
            hint={pictures ? t('composer.pollOffPictures') : null}
            onPress={press(pictures ? t('composer.pollOffPictures') : null, onPoll)}
          />
        ) : null}
      </View>
      <Text style={[styles.copyHint, dir.text, { color: colors.textSecondary }]}>{t('composer.copyHint')}</Text>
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
  // The bar's two ends share what the heading leaves, so the heading stays in the middle with or without drafts.
  end: { flex: 1, minHeight: MIN_TOUCH_TARGET, justifyContent: 'center' },
  endTools: { alignItems: 'center', gap: spacing.xs },
  cancel: { minHeight: MIN_TOUCH_TARGET, justifyContent: 'center', paddingHorizontal: spacing.xs },
  cancelText: { fontSize: typography.sizes.text },
  headingText: { flexShrink: 1, textAlign: 'center', fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  author: { alignItems: 'center', gap: spacing.xs, minHeight: MIN_TOUCH_TARGET },
  authorName: { flexShrink: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  // Drawn smaller than a fingertip; the Pressable makes up its reach.
  chip: { flexShrink: 1, minHeight: 30, justifyContent: 'center', paddingHorizontal: spacing.ms, borderRadius: radii.pill, borderWidth: StyleSheet.hairlineWidth },
  chipText: { fontSize: typography.sizes.text },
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
  tools: { gap: 2 },
  // The first tool's glyph lines up with the words above it; its fingertip reaches past the column's edge.
  toolbar: { flexDirection: 'row', alignItems: 'center', marginHorizontal: -spacing.ms + 2 },
  copyHint: { fontSize: typography.sizes.text },
  // The rule runs edge to edge; what sits on it keeps the column's edges, as the top bar does.
  footWrap: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.sm },
  foot: { alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.md },
  // The count keeps its one line beside Post; the reply chip gives up room first.
  footCount: { flexGrow: 1, flexShrink: 0 },
  post: { minWidth: 88 },
});
