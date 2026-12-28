import { Image, StyleSheet, View, type TextStyle } from 'react-native';
import { Text, TextInput } from '../theme/Text';
import { useNavigation } from '@react-navigation/native';
import { POST_ALT_MAX, type WrittenPostType } from '@kurda/shared';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useI18n } from '../i18n/I18nContext';
import { formatNumber } from '../i18n/format';
import type { TranslationKey } from '../i18n/translations';
import type { RootNavigation } from '../navigation/rootStack';
import { useDirection } from '../reports/direction';
import { BottomSheet, SheetScrollView } from '../theme/BottomSheet';
import { ClayButton } from '../theme/glass';
import { Icon, type IconName } from '../theme/Icon';
import { PressableScale, heldDim } from '../theme/MotionParts';
import { Pressable } from '../theme/Pressable';
import { useTheme } from '../theme/ThemeProvider';
import { ToggleRow } from '../theme/Toggle';
import { layout, radii, spacing, typography } from '../theme/tokens';
import type { ComposerPost } from './api';
import { counterFor, type ComposerPicture } from './model';

/** The composer's smaller pieces: its counts, toolbar buttons, switches, kind chips and the sheets it asks in. */

const KINDS: ReadonlyArray<{ type: WrittenPostType; label: TranslationKey }> = [
  { type: 'gotin', label: 'civak.kind.saying' },
  { type: 'story', label: 'civak.kind.story' },
  { type: 'poem', label: 'civak.kind.poem' },
];

/** A kind of post's name: a saying, a story or a poem. */
export function kindLabel(type: WrittenPostType): TranslationKey {
  return KINDS.find((k) => k.type === type)?.label ?? 'civak.kind.saying';
}

export interface BodyCounted {
  counter: { show: boolean; left: number; over: boolean };
  max: number;
}

/**
 * The text's count against its limit, always in sight at the foot as the server counts it, small and grey until it is
 * over. Read as what is left, and spoken as it changes only near the end, so a screen reader is not interrupted at every
 * letter.
 */
export function BodyCount({ counter, max, brief = false }: BodyCounted & { /** Only what is written, in a foot too narrow for the limit beside it. */ brief?: boolean }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const count = (n: number): string => formatNumber(n, locale);
  return (
    <Text
      style={[bodyCountText, { color: counter.over ? colors.danger : colors.textSecondary }]}
      accessibilityLabel={counter.over ? t('composer.charsOver', { count: count(-counter.left) }) : t('composer.charsLeft', { count: count(counter.left) })}
      accessibilityLiveRegion={counter.show ? 'polite' : 'none'}
      numberOfLines={1}
      testID="composer-count"
    >
      {brief ? count(max - counter.left) : t('composer.charCount', { count: count(max - counter.left), max: count(max) })}
    </Text>
  );
}

/** Characters left, or how many over, counted as the server counts. */
export function Counter({ counter }: { counter: { left: number; over: boolean } }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  return (
    <Text
      style={[styles.count, { color: counter.over ? colors.danger : colors.textSecondary }]}
      accessibilityLiveRegion="polite"
    >
      {counter.over ? t('composer.over', { count: -counter.left }) : t('composer.left', { count: counter.left })}
    </Text>
  );
}

export function Tool({
  icon,
  label,
  on = false,
  disabled = false,
  off = false,
  hint,
  onPress,
  testID,
}: {
  icon: IconName;
  label: string;
  on?: boolean;
  disabled?: boolean;
  /** Dimmed as unavailable yet still pressable, so a press can say why rather than going unanswered. */
  off?: boolean;
  /** Why the tool is off, for a screen reader. */
  hint?: string | null;
  onPress: () => void;
  testID?: string;
}): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint ?? undefined}
      accessibilityState={{ disabled, selected: on }}
      testID={testID}
      style={({ pressed }) => [styles.tool, on && { backgroundColor: colors.controlTrack }, (disabled || off) && styles.disabled, pressed && heldDim]}
    >
      {/* The post row's size, so the tools and the buttons under a post read as one set. */}
      <Icon name={icon} size={20} color={on ? colors.textPrimary : colors.textSecondary} />
    </Pressable>
  );
}

/**
 * A switch on a card of its own, with its name and what it does under it. The whole card toggles it, so the words are
 * the target rather than a 31pt switch at the card's edge.
 */
export function SwitchCard({
  title,
  hint,
  value,
  onValueChange,
}: {
  title: string;
  hint: string;
  value: boolean;
  onValueChange: (on: boolean) => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  return (
    <ToggleRow
      label={title}
      hint={hint}
      value={value}
      onValueChange={onValueChange}
      style={({ pressed }) => [styles.switchRow, { flexDirection: dir.row, backgroundColor: colors.glassFill }, pressed && heldDim]}
    >
      {(toggle) => (
        <>
          <View style={styles.flex}>
            <Text style={[styles.switchTitle, dir.text, { color: colors.textPrimary }]}>{title}</Text>
            <Text style={[styles.hint, dir.text, { color: colors.textSecondary }]}>{hint}</Text>
          </View>
          {toggle}
        </>
      )}
    </ToggleRow>
  );
}

/** A calm word at a limit Hevalo+ lifts, with the way to it; the screen shows it only to a known adult whom the checkout lets buy. */
export function PlusLine({ text, testID }: { text: string; testID: string }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const navigation = useNavigation<RootNavigation>();
  return (
    <View style={[styles.plusLine, { flexDirection: dir.row }]} testID={testID}>
      <Text style={[styles.hint, styles.plusText, dir.text, { color: colors.textSecondary }]}>{text}</Text>
      <Pressable onPress={() => navigation.navigate('Plus', { from: 'composer' })} accessibilityRole="link" style={({ pressed }) => [styles.plusLink, pressed && heldDim]}>
        <Text style={[styles.plusLinkText, { color: colors.primary }]}>{t('composer.plusMoreLink')}</Text>
      </Pressable>
    </View>
  );
}

/** The kind of post: a saying, a story or a poem. */
export function KindChips({ kind, onChoose }: { kind: WrittenPostType; onChoose: (type: WrittenPostType) => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  return (
    <View style={styles.kinds}>
      <Text style={[styles.groupLabel, { color: colors.textSecondary }]}>{t('composer.kind')}</Text>
      <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel={t('composer.kind')}>
        {KINDS.map((k) => {
          const on = kind === k.type;
          return (
            <Pressable
              key={k.type}
              onPress={() => onChoose(k.type)}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={t(k.label)}
              style={({ pressed }) => [styles.chip, { backgroundColor: on ? colors.pickedFill : colors.controlTrack }, pressed && heldDim]}
            >
              <Text style={[styles.chipText, { color: on ? colors.pickedInk : colors.textPrimary }]}>{t(k.label)}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Describe a picture for someone who cannot see it, and say whose it is. */
export function AltSheet({
  picture,
  index,
  total,
  onMove,
  onChange,
  onClose,
}: {
  picture: ComposerPicture;
  index: number;
  total: number;
  onMove: (to: number) => void;
  onChange: (patch: Partial<ComposerPicture>) => void;
  onClose: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const counter = counterFor(picture.altText, POST_ALT_MAX);
  return (
    <BottomSheet visible onClose={onClose} title={t('composer.alt.title')} contentStyle={styles.altScroller}>
      <SheetScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.altBody}>
        {picture.localUri ? (
          <Image source={{ uri: picture.localUri }} style={styles.altPreview} resizeMode="contain" accessibilityIgnoresInvertColors />
        ) : null}
        <Text style={[styles.groupLabel, { color: colors.textSecondary }]}>{t('composer.alt.label')}</Text>
        <TextInput
          value={picture.altText}
          onChangeText={(altText) => onChange({ altText })}
          placeholder={t('composer.alt.placeholder')}
          placeholderTextColor={colors.textSecondary}
          accessibilityLabel={t('composer.alt.label')}
          multiline
          autoFocus
          textAlignVertical="top"
          style={[styles.altInput, { color: colors.textPrimary, backgroundColor: colors.controlTrack }]}
        />
        <Text style={[styles.hint, { color: colors.textSecondary }]}>{t('composer.alt.hint')}</Text>
        {counter.show ? <Counter counter={counter} /> : null}
        {total > 1 ? (
          <View style={[styles.moveRow, { flexDirection: dir.row }]}>
            <ClayButton label={t('composer.moveEarlier', { n: index + 1 })} variant="outline" disabled={index === 0} onPress={() => onMove(index - 1)} style={styles.moveButton} />
            <ClayButton label={t('composer.moveLater', { n: index + 1 })} variant="outline" disabled={index === total - 1} onPress={() => onMove(index + 1)} style={styles.moveButton} />
          </View>
        ) : null}
        <ClayButton label={t('common.done')} tone="primary" onPress={onClose} />
      </SheetScrollView>
    </BottomSheet>
  );
}

/** Leaving with something written: keep it, throw it away, or stay (as the sheet's ✕ and a swipe down also do). */
export function LeaveSheet({
  visible,
  isNew,
  onKeep,
  onDelete,
  onStay,
}: {
  visible: boolean;
  /** A new post's draft can be kept; an edit can only be let go. */
  isNew: boolean;
  onKeep: () => void;
  onDelete: () => void;
  onStay: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  return (
    <BottomSheet visible={visible} onClose={onStay} pulledUp title={isNew ? t('composer.close.title') : t('composer.close.editTitle')} testID="composer-closing">
      <View style={styles.ask}>
        {isNew ? (
          <>
            <Text style={[styles.hint, dir.text, { color: colors.textSecondary }]}>{t('composer.close.body')}</Text>
            <ClayButton label={t('composer.close.keep')} tone="primary" onPress={onKeep} />
            <ClayButton label={t('composer.close.delete')} tone="danger" variant="outline" onPress={onDelete} />
          </>
        ) : (
          <ClayButton label={t('composer.close.discard')} tone="danger" variant="outline" onPress={onKeep} />
        )}
        <ClayButton label={t('composer.close.stay')} onPress={onStay} />
      </View>
    </BottomSheet>
  );
}

/**
 * Pictures asked for over a drawing: keep the drawing, or let it go and add them. Gone at once when answered, not sliding
 * away, since the picture library cannot open over a sheet still on the screen.
 */
export function DrawingAsk({ onKeep, onDrop }: { onKeep: () => void; onDrop: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  return (
    <BottomSheet visible onClose={onKeep} title={t('composer.drawing.askTitle')} testID="composer-drawing-ask">
      <View style={styles.ask}>
        <Text style={[styles.hint, dir.text, { color: colors.textSecondary }]}>{t('composer.drawing.askBody')}</Text>
        <ClayButton label={t('composer.drawing.keep')} tone="primary" onPress={onKeep} />
        <ClayButton label={t('composer.drawing.drop')} variant="outline" onPress={onDrop} />
      </View>
    </BottomSheet>
  );
}

/** The drafts an older app left on the server, opened from the top bar, one of which is opened to finish. */
export function OldDraftsSheet({
  visible,
  drafts,
  onOpen,
  onClose,
}: {
  visible: boolean;
  drafts: readonly ComposerPost[];
  onOpen: (draft: ComposerPost) => void;
  onClose: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  return (
    <BottomSheet visible={visible} onClose={onClose} title={t('composer.oldDraftsTitle')} testID="composer-old-drafts">
      <View style={styles.ask}>
        <Text style={[styles.hint, dir.text, { color: colors.textSecondary }]}>{t('composer.oldDraftsBody')}</Text>
        {drafts.map((d) => (
          <PressableScale key={d.id} onPress={() => onOpen(d)} accessibilityRole="button" style={[styles.draftRow, { backgroundColor: colors.controlTrack }]}>
            <Text style={[styles.switchTitle, dir.text, { color: colors.textPrimary }]} numberOfLines={1}>
              {d.title || d.body.slice(0, 60) || t('civak.kind.saying')}
            </Text>
            {d.title && d.body ? (
              <Text style={[styles.hint, dir.text, { color: colors.textSecondary }]} numberOfLines={1}>
                {d.body}
              </Text>
            ) : null}
          </PressableScale>
        ))}
      </View>
    </BottomSheet>
  );
}

/** How the count is written; its figures are all one width. */
export const bodyCountText = { fontSize: typography.sizes.text, fontVariant: ['tabular-nums'], letterSpacing: 0.3 } as const satisfies TextStyle;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  plusLine: { flexWrap: 'wrap', alignItems: 'center', columnGap: spacing.xs },
  plusText: { flexShrink: 1 },
  plusLink: { minHeight: MIN_TOUCH_TARGET, justifyContent: 'center' },
  plusLinkText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  moveRow: { gap: spacing.sm },
  moveButton: { flex: 1 },
  kinds: { gap: spacing.xs },
  groupLabel: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  chip: { minHeight: MIN_TOUCH_TARGET, paddingHorizontal: spacing.md, borderRadius: radii.pill, justifyContent: 'center' },
  chipText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radii.md },
  switchTitle: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  hint: { fontSize: typography.sizes.text },
  tool: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.4 },
  count: { fontSize: typography.sizes.text, fontVariant: ['tabular-nums'] },
  ask: { gap: spacing.sm, paddingBottom: spacing.sm },
  draftRow: { minHeight: MIN_TOUCH_TARGET, padding: spacing.md, borderRadius: radii.md, gap: 2 },
  // The ScrollView keeps the gutter, so the form scrolls edge to edge while the keyboard is up.
  altScroller: { paddingHorizontal: 0 },
  altBody: { paddingHorizontal: layout.gutter, paddingBottom: spacing.sm, gap: spacing.sm },
  altPreview: { width: '100%', height: 160, borderRadius: radii.md },
  altInput: { minHeight: 96, maxHeight: 180, borderRadius: radii.md, padding: spacing.md, fontSize: typography.sizes.text },
});
