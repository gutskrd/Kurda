import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Moving, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ROJ_GROUND_COLOUR, ROJ_H, ROJ_PAGE_MAX, ROJ_W, cleanPageText, type RojPage } from '@kurda/shared';
import { useI18n } from '../i18n/I18nContext';
import { useBarRoom } from '../navigation/tabBarLayout';
import { useDirection } from '../reports/direction';
import { Icon } from '../theme/Icon';
import { KeyboardFollow } from '../theme/KeyboardFollow';
import { ON_MEDIA } from '../theme/MediaGlass';
import { pressedDim } from '../theme/motion';
import { Pressable } from '../theme/Pressable';
import { glide } from '../theme/settle';
import { ArabicScript, TextInput } from '../theme/Text';
import { DarkScheme } from '../theme/ThemeProvider';
import { blend } from '../theme/tileTones';
import { layout, radii, spacing } from '../theme/tokens';
import { FontChips } from '../writing/FontChips';
import { hasArabic, underLastLine, useWritingFaces } from '../writing/faces';
import { GroundDots, INK, RojGroundArt, inkFor } from './RojGround';
import { Beyond, pageLetters } from './RojPage';
import { beyond, setWriting, whileWriting } from './page';

/**
 * Writing a photo's other side: its painted ground fills the screen, the words stand on it in the size they will have,
 * and over the keyboard are the six grounds and the four faces. Done, or a tap beside the words, puts the page down;
 * a page left empty is none.
 */

const FADE_MS = 140;
/** The painting making way for the words as the keyboard comes and goes. */
const MOVE_MS = 240;
/** Letters under this are too small to write in, so a long page scrolls instead. */
const LEAST_POINTS = 19;
const SAMPLES = { sheet: 'rgba(255,255,255,0.16)', ink: ON_MEDIA.ink, edge: ON_MEDIA.rim };

export function RojPageWrite({ start, scale, arabic, onDone }: { start: RojPage; /** points to one unit of the frame the page is made for */ scale: number; /** the writer's language is in Arabic script */ arabic: boolean; onDone: (page: RojPage | null) => void }): React.JSX.Element {
  const { t } = useI18n();
  const dir = useDirection();
  const insets = useSafeAreaInsets();
  const screen = useWindowDimensions();
  const { bottom, behind } = useBarRoom(spacing.sm);
  useWritingFaces();
  const [draft, setDraft] = useState(start);
  const [room, setRoom] = useState({ width: Math.min(screen.width, layout.page) - 2 * layout.gutter, top: insets.top + spacing.sm + DONE, height: screen.height * 0.3 });

  const here = useSharedValue(0);
  useEffect(() => here.set(glide(1, FADE_MS)), [here]);
  const comes = useAnimatedStyle(() => ({ opacity: here.get() }));

  const done = (): void => {
    const text = cleanPageText(draft.text);
    onDone(text === '' ? null : { ...draft, text });
  };

  const { ground, font } = draft;
  const hint = t('roj.make.write');
  const words = { text: draft.text || hint, ground, font };
  const set = setWriting(words, { width: room.width, height: room.height - 2 * PAD }, scale, LEAST_POINTS);
  // The field cuts what leaves it: this much more of it, which takes no place, for letters that reach past their line.
  const past = underLastLine(set.size);
  const { ink } = INK[inkFor(ground)];
  // The painting covers the screen, whatever its shape, with its quiet part behind the words.
  const wide = Math.max(screen.width, (screen.height * ROJ_W) / ROJ_H);
  const unit = wide / ROJ_W;
  const [middle, half] = [room.top + room.height / 2, (set.lines * set.leading) / 2 + PAD];
  const way = Math.round(whileWriting(ground, (middle - half) / unit, (middle + half) / unit) * unit);
  const moved = useSharedValue(way);
  const painted = useRef(ground);
  useLayoutEffect(() => {
    // Another painting is at once where it belongs.
    moved.set(painted.current === ground ? glide(way, MOVE_MS) : way);
    painted.current = ground;
  }, [way, ground, moved]);
  const moves = useAnimatedStyle(() => ({ transform: [{ translateY: moved.get() }] }));
  return (
    <Moving.View style={[StyleSheet.absoluteFill, { backgroundColor: beyond(ground).below }, comes]} testID="roj-page-writing">
      <View style={[StyleSheet.absoluteFill, styles.clip]} pointerEvents="none">
        <Moving.View style={[{ position: 'absolute', top: 0, left: (screen.width - wide) / 2 }, moves]}>
          <RojGroundArt ground={ground} width={wide} />
          <Beyond ground={ground} scale={unit} />
        </Moving.View>
      </View>
      <KeyboardFollow behind={behind}>
        <Pressable onPress={done} accessible={false} importantForAccessibility="no" style={StyleSheet.absoluteFill} testID="roj-page-away" />
        <View style={[styles.top, { flexDirection: dir.row, paddingTop: insets.top + spacing.sm }]} pointerEvents="box-none">
          <Pressable
            onPress={done}
            accessibilityRole="button"
            accessibilityLabel={t('common.done')}
            testID="roj-page-done"
            style={({ pressed }) => [styles.done, pressed && { opacity: pressedDim }]}
          >
            <Icon name="check" size={28} color="#17242B" weight="bold" />
          </Pressable>
        </View>
        <View style={styles.middle} pointerEvents="box-none" onLayout={({ nativeEvent: { layout: at } }) => setRoom({ width: Math.min(at.width, layout.page) - 2 * layout.gutter, top: at.y, height: at.height })}>
          {/* Set as the page is, whose words are the same size in every language of the app. */}
          <ArabicScript.Provider value={false}>
            <TextInput
              autoFocus
              multiline
              value={draft.text}
              onChangeText={(text) => setDraft((d) => ({ ...d, text }))}
              maxLength={ROJ_PAGE_MAX}
              placeholder={hint}
              placeholderTextColor={blend(ink, ROJ_GROUND_COLOUR[ground], 0.62)}
              selectionColor={ink}
              accessibilityLabel={hint}
              allowFontScaling={false}
              style={[styles.input, pageLetters(words, set.size, set.leading), { width: set.width, minHeight: Math.min(room.height, set.lines * set.leading + 2 * PAD) + 2 * past, maxHeight: room.height + 2 * past, paddingVertical: PAD + past, marginVertical: -past }]}
              testID="roj-page-field"
            />
          </ArabicScript.Provider>
        </View>
        <View style={[styles.tools, { paddingBottom: bottom }]}>
          <GroundDots ground={ground} room={room.width} onChange={(next) => setDraft((d) => ({ ...d, ground: next }))} />
          <DarkScheme>
            <FontChips value={font} onChange={(next) => setDraft((d) => ({ ...d, font: next }))} arabic={draft.text ? hasArabic(draft.text) : arabic} colors={SAMPLES} testID="roj-page-fonts" />
          </DarkScheme>
        </View>
      </KeyboardFollow>
    </Moving.View>
  );
}

const PAD = spacing.sm;
const DONE = 52;

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  top: { justifyContent: 'flex-end', paddingHorizontal: spacing.ms },
  done: { width: DONE, height: DONE, borderRadius: radii.pill, backgroundColor: ON_MEDIA.ink, alignItems: 'center', justifyContent: 'center' },
  middle: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  input: { paddingHorizontal: 0 },
  // Dark under every ground, so each ground's dot and each face's sample is told from what is behind it.
  tools: { gap: spacing.ms, paddingTop: spacing.ms, paddingHorizontal: layout.gutter, backgroundColor: 'rgba(11,16,19,0.72)', borderTopLeftRadius: radii.xl, borderTopRightRadius: radii.xl },
});
