import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Moving, { useAnimatedStyle, useSharedValue, withDelay, withSequence, type SharedValue } from 'react-native-reanimated';
import { ADULT_TAGS, POST_TAGS_MAX, postTagsFor, type PostTag } from '@kurda/shared';
import { decorative } from '../a11y/a11y';
import { useLargeText } from '../a11y/useFontScale';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useAuth } from '../auth/AuthContext';
import { haptic } from '../feedback/haptics';
import { usePageLetters } from '../feed/page/letters';
import { MeetNote, tagIcon, tagLabel } from '../feed/postTags';
import { formatNumber } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { BottomSheet, SheetScrollView } from '../theme/BottomSheet';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { heldDim } from '../theme/MotionParts';
import { duration } from '../theme/motion';
import { usePageWidth } from '../theme/pageWidth';
import { Pressable } from '../theme/Pressable';
import { glide, settle } from '../theme/settle';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { blend } from '../theme/tileTones';
import { fontScaleCap, radii, spacing, typography } from '../theme/tokens';
import { useSteady } from '../theme/useSteady';
import { layOutTags, type TagSpot } from './tagFlow';

/**
 * Saying what a post is about: the chip at the end of the composer's tools, which shows the pictures of the tags it has,
 * and the sheet that chooses them. A tag that is tapped lifts out of the list, tilts and lands in the field at the top, where it
 * gets a ✕; tapped there it flies back, and its row closes up or makes room.
 */

export function TagsChip({ tags, onPress }: { tags: readonly PostTag[]; onPress: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const large = useLargeText();
  // On the narrowest phones, and on any phone in large letters, the picture alone stands beside the tools.
  const worded = usePageWidth() >= (large ? WORDED_LARGE_FROM : WORDED_FROM);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={tags.length > 0 ? `${t('postTags.title')}: ${tags.map((tag) => t(tagLabel(tag))).join(', ')}` : t('postTags.add')}
      testID="composer-tags"
      style={({ pressed }) => [styles.opener, { flexDirection: dir.row, backgroundColor: colors.controlTrack }, pressed && heldDim]}
    >
      {tags.length > 0 ? (
        tags.map((tag) => <Icon key={tag} name={tagIcon(tag)} size={18} color={colors.primary} />)
      ) : (
        <>
          <Icon name="tag" size={18} color={colors.primary} />
          {worded ? (
            <Text maxFontSizeMultiplier={fontScaleCap.fixedBox} style={[styles.openerText, { color: colors.primary }]} numberOfLines={1}>
              {t('postTags.title')}
            </Text>
          ) : null}
        </>
      )}
    </Pressable>
  );
}

export function TagsSheet({
  visible,
  value,
  onChange,
  onClose,
}: {
  visible: boolean;
  value: readonly PostTag[];
  onChange: (tags: PostTag[]) => void;
  onClose: () => void;
}): React.JSX.Element {
  const { t } = useI18n();
  return (
    <BottomSheet visible={visible} onClose={onClose} title={t('postTags.title')} testID="tags-sheet">
      <SheetScrollView style={styles.list} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <TagField value={value} onChange={onChange} />
      </SheetScrollView>
      <View style={styles.foot}>
        {value.some((tag) => ADULT_TAGS.includes(tag)) ? <MeetNote /> : null}
        <ClayButton label={t('common.done')} tone="primary" onPress={onClose} />
      </View>
    </BottomSheet>
  );
}

/** The field with the chosen tags and the others under it, which are the same chips in two places. */
function TagField({ value, onChange }: { value: readonly PostTag[]; onChange: (tags: PostTag[]) => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const reduce = useReducedMotion();
  const letters = usePageLetters();
  const tall = Math.max(LEAST_TALL, Math.round(LINE * letters) + 2 * spacing.sm);
  const tags = postTagsFor(useAuth().user?.knownAdult === true);
  const [across, setAcross] = useState(0);
  const [asks, setAsks] = useState(0);
  const [widths, setWidths] = useState<Partial<Record<PostTag, number>>>({});
  // Each word says its own width, all of them in the same moment, so they are laid out once.
  const measured = useRef<Partial<Record<PostTag, number>>>({});
  const onWidth = useCallback((tag: PostTag, width: number) => {
    if (measured.current[tag] === width) return;
    measured.current = { ...measured.current, [tag]: width };
    if (tags.every((one) => measured.current[one] !== undefined)) setWidths(measured.current);
  }, [tags]);
  const mirrored = dir.rtl;
  const laid = useMemo(
    () => layOutTags({ tags, chosen: value, widthOf: (tag, on) => (widths[tag] ?? 0) + (on ? CROSS : 0), across, tall, least: asks, mirrored }),
    [tags, value, widths, across, tall, asks, mirrored],
  );
  const field = useSharedValue(laid.field);
  const shake = useSharedValue(0);
  const no = useSharedValue(1);
  const ready = across > 0 && tags.every((tag) => widths[tag] !== undefined);
  const max = formatNumber(POST_TAGS_MAX, locale);
  const full = value.length >= POST_TAGS_MAX;
  const press = useSteady((tag: PostTag) => {
    if (value.includes(tag)) {
      haptic('select');
      onChange(value.filter((one) => one !== tag));
    } else if (full) {
      // The chosen ones shake their heads; a notice would stand behind the sheet.
      haptic('wrong');
      AccessibilityInfo.announceForAccessibility?.(t('postTags.full', { max }));
      if (reduce) no.set(withSequence(glide(0.5, duration.quick), glide(1, duration.base)));
      else shake.set(withSequence(...[-7, 6, -4, 2, 0].map((x) => glide(x, SHAKE_MS))));
    } else {
      haptic('select');
      onChange([...value, tag]);
    }
  });

  const height = useSharedValue(laid.height);
  const stood = useRef(false);
  useEffect(() => {
    const still = !stood.current || reduce;
    field.set(still ? laid.field : glide(laid.field, duration.slow));
    height.set(still ? laid.height : glide(laid.height, duration.slow));
    stood.current = ready;
  }, [laid.field, laid.height, ready, reduce, field, height]);
  const fieldStyle = useAnimatedStyle(() => ({ height: field.get(), opacity: no.get() }));
  const allStyle = useAnimatedStyle(() => ({ height: height.get() }));

  return (
    <Moving.View style={allStyle} onLayout={(e: LayoutChangeEvent) => setAcross(Math.floor(e.nativeEvent.layout.width))} testID="tags-field">
      <Moving.View style={[styles.field, { backgroundColor: colors.controlTrack }, fieldStyle]} {...decorative()} />
      <Text
        onLayout={(e) => setAsks(Math.ceil(e.nativeEvent.layout.height))}
        maxFontSizeMultiplier={fontScaleCap.page}
        style={[styles.asks, dir.text, { color: colors.textSecondary, opacity: value.length > 0 ? 0 : 1 }]}
        accessibilityElementsHidden={value.length > 0}
        importantForAccessibility={value.length > 0 ? 'no' : 'auto'}
        aria-hidden={value.length > 0}
      >
        {t('postTags.about', { max })}
      </Text>
      {tags.map((tag) => {
        const on = value.includes(tag);
        const spot = laid.spots[tag]!;
        return <TagChip key={tag} tag={tag} on={on} off={full && !on} x={spot.x} y={spot.y} width={widths[tag] ?? 0} tall={tall} ready={ready} still={reduce} mirrored={mirrored} shake={shake} onPress={press} onWidth={onWidth} />;
      })}
    </Moving.View>
  );
}

interface TagChipProps extends TagSpot {
  tag: PostTag;
  /** In the field. */
  on: boolean;
  /** There is no more room in the field. */
  off: boolean;
  /** Its own, without the ✕. */
  width: number;
  tall: number;
  /** All are measured, so it can stand in its place. */
  ready: boolean;
  still: boolean;
  mirrored: boolean;
  /** How far those in the field stand aside just now, as they refuse another. */
  shake: SharedValue<number>;
  onPress: (tag: PostTag) => void;
  onWidth: (tag: PostTag, width: number) => void;
}

const TagChip = memo(function TagChip({ tag, on, off, x, y, width, tall, ready, still, mirrored, shake, onPress, onWidth }: TagChipProps): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const left = useSharedValue(x);
  const top = useSharedValue(y);
  const cross = useSharedValue(on ? 1 : 0);
  const tilt = useSharedValue(0);
  const lift = useSharedValue(0);
  // Where it stands and whether it is in the field, as last drawn: what flies is what has changed sides.
  const was = useRef<{ on: boolean } | null>(null);
  const [above, setAbove] = useState(0);
  useEffect(() => {
    if (!ready) return;
    const before = was.current;
    was.current = { on };
    if (!before || still) {
      left.set(x);
      top.set(y);
      cross.set(on ? 1 : 0);
      return;
    }
    if (before.on === on) {
      left.set(glide(x, duration.slow));
      top.set(glide(y, duration.slow));
      return;
    }
    flights += 1;
    setAbove(flights);
    left.set(settle(x, 0, 'arrive'));
    top.set(settle(y, 0, 'arrive'));
    cross.set(on ? withDelay(duration.quick, glide(1)) : glide(0, duration.quick));
    tilt.set(withSequence(glide(on ? -TILT : TILT, duration.quick), glide(0, duration.slow)));
    lift.set(withSequence(glide(1, duration.quick), glide(0, duration.slow)));
  }, [ready, still, on, x, y, left, top, cross, tilt, lift]);
  const place = useAnimatedStyle(() => ({
    width: width + CROSS * cross.get(),
    transform: [{ translateX: left.get() + (on ? shake.get() : 0) }, { translateY: top.get() }, { rotate: `${tilt.get()}deg` }, { scale: 1 + 0.08 * lift.get() }],
  }));
  const mark = useAnimatedStyle(() => ({ opacity: cross.get() }));
  const ink = on ? colors.chosenInk : colors.textPrimary;
  const word = t(tagLabel(tag));
  return (
    <Moving.View style={[styles.chip, { height: tall, zIndex: above, opacity: ready ? 1 : 0 }, place]}>
      <Pressable
        onPress={() => onPress(tag)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: on }}
        accessibilityLabel={word}
        testID={`tag-${tag}`}
        style={({ pressed }) => [
          styles.chipBody,
          // Solid, since others fly over it.
          { backgroundColor: on ? colors.background : blend(colors.controlTrack, colors.panel), borderColor: on ? colors.chosenEdge : 'transparent' },
          (pressed || off) && heldDim,
        ]}
      >
        <View style={[styles.words, mirrored ? styles.fromRight : styles.fromLeft, { flexDirection: dir.row }]} onLayout={(e) => onWidth(tag, Math.ceil(e.nativeEvent.layout.width))}>
          <Icon name={tagIcon(tag)} size={20} color={ink} />
          <Text maxFontSizeMultiplier={fontScaleCap.page} numberOfLines={1} style={[styles.word, { color: ink }]}>
            {word}
          </Text>
        </View>
        <Moving.View style={[styles.cross, mirrored ? styles.fromLeft : styles.fromRight, mark]} {...decorative()}>
          <Icon name="close" size={14} color={ink} />
        </Moving.View>
      </Pressable>
    </Moving.View>
  );
});

/** Counts the flights, so the last tag to fly passes over the others. */
let flights = 0;
const LEAST_TALL = 44;
const SHAKE_MS = 55;
const WORDED_FROM = 375;
const WORDED_LARGE_FROM = 480;
const LINE = 24;
/** The room the ✕ adds to a chosen tag. */
const CROSS = 20;
/** How far a tag leans as it flies, in degrees. */
const TILT = 9;

const styles = StyleSheet.create({
  // Drawn smaller than a fingertip, like the chip beside it; the Pressable makes up its reach.
  opener: { flexShrink: 0, alignItems: 'center', gap: spacing.xs + 2, minHeight: 32, paddingHorizontal: spacing.ms, borderRadius: radii.pill },
  openerText: { flexShrink: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  list: { flexShrink: 1 },
  body: { paddingBottom: spacing.ms },
  // In sight however long the list, as is how to meet safely.
  foot: { gap: spacing.ms, paddingTop: spacing.ms },
  field: { position: 'absolute', top: 0, left: 0, right: 0, borderRadius: radii.xl },
  asks: { position: 'absolute', top: 6, left: 0, right: 0, paddingVertical: spacing.sm + 2, paddingHorizontal: spacing.md, fontSize: typography.sizes.text, lineHeight: LINE },
  chip: { position: 'absolute', top: 0, left: 0 },
  chipBody: { flex: 1, borderWidth: 1.5, borderRadius: radii.pill },
  words: { position: 'absolute', top: 0, bottom: 0, alignItems: 'center', gap: spacing.xs + 2, paddingHorizontal: spacing.ms },
  word: { fontSize: typography.sizes.text, lineHeight: LINE, fontWeight: typography.weights.medium },
  cross: { position: 'absolute', top: 0, bottom: 0, width: CROSS + spacing.sm, justifyContent: 'center', alignItems: 'center' },
  fromLeft: { left: 0 },
  fromRight: { right: 0 },
});
