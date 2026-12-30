import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ROJ_INKS, ROJ_TEXT_MAX, cleanRojText, type RojInk } from '@kurda/shared';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { useBarRoom } from '../navigation/tabBarLayout';
import { useDirection } from '../reports/direction';
import { Icon } from '../theme/Icon';
import { KeyboardFollow } from '../theme/KeyboardFollow';
import { ON_MEDIA } from '../theme/MediaGlass';
import { pressedDim } from '../theme/motion';
import { Pressable } from '../theme/Pressable';
import { TextInput } from '../theme/Text';
import { DarkScheme } from '../theme/ThemeProvider';
import { layout, radii, spacing } from '../theme/tokens';
import { FontChips } from '../writing/FontChips';
import { faceStyle, hasArabic, overFirstLine, underLastLine, useWritingFaces } from '../writing/faces';
import { startSize, type NewText } from './make';
import { INK } from './RojGround';

/**
 * Writing on a Roj: the picture dims, the words stand in the middle as they will look, and over the keyboard are the
 * four faces, the colours and the paper behind the words. Done, or a tap beside the words, puts them on the picture.
 */

/** Each colour's name, for screen readers. */
const INK_NAME: Readonly<Record<RojInk, TranslationKey>> = {
  white: 'letters.paint.white',
  black: 'letters.paint.charcoal',
  sun: 'letters.paint.sun',
  leaf: 'letters.paint.leaf',
  rose: 'letters.paper.tone.rose',
  sea: 'letters.paint.sea',
};

/** The sheet the face samples stand on: the dark of the dimmed picture. */
const SAMPLES = { sheet: 'rgba(255,255,255,0.16)', ink: ON_MEDIA.ink, edge: ON_MEDIA.rim };

export function RojWrite({ start, arabic, onDone }: { start: NewText; /** the writer's language is in Arabic script */ arabic: boolean; onDone: (text: NewText | null) => void }): React.JSX.Element {
  const { t } = useI18n();
  const dir = useDirection();
  const insets = useSafeAreaInsets();
  const { bottom, behind } = useBarRoom(spacing.sm);
  useWritingFaces();
  const [draft, setDraft] = useState(start);

  const done = (): void => {
    const text = cleanRojText(draft.text);
    onDone(text === '' ? null : { ...draft, text });
  };

  const { ink, on } = INK[draft.ink];
  const hint = t('roj.make.write');
  const size = Math.round(startSize(draft.text) * 0.32);
  // The field cuts what leaves it, so its own room takes in how far a handwritten letter reaches past its line.
  const letters = { ...faceStyle(draft.font, draft.text || hint, size), paddingTop: Math.max(spacing.sm, overFirstLine(size)), paddingBottom: Math.max(spacing.sm, underLastLine(size)) };
  return (
    <View style={[StyleSheet.absoluteFill, styles.dim]} testID="roj-writing">
      <KeyboardFollow behind={behind}>
        <Pressable onPress={done} accessible={false} importantForAccessibility="no" style={StyleSheet.absoluteFill} testID="roj-writing-away" />
        <View style={[styles.top, { flexDirection: dir.row, paddingTop: insets.top + spacing.sm }]} pointerEvents="box-none">
          <Pressable
            onPress={done}
            accessibilityRole="button"
            accessibilityLabel={t('common.done')}
            testID="roj-writing-done"
            style={({ pressed }) => [styles.done, pressed && { opacity: pressedDim }]}
          >
            <Icon name="check" size={28} color="#17242B" weight="bold" />
          </Pressable>
        </View>
        <View style={styles.middle} pointerEvents="box-none">
          <TextInput
            autoFocus
            multiline
            selectionColor={draft.plate ? on : ink}
            value={draft.text}
            onChangeText={(text) => setDraft((d) => ({ ...d, text }))}
            maxLength={ROJ_TEXT_MAX}
            placeholder={hint}
            placeholderTextColor={draft.plate ? on : 'rgba(255,255,255,0.6)'}
            accessibilityLabel={hint}
            allowFontScaling={false}
            style={[styles.input, letters, { color: draft.plate ? on : ink, backgroundColor: draft.plate ? ink : 'transparent' }]}
            testID="roj-writing-field"
          />
        </View>
        <View style={[styles.tools, { paddingBottom: bottom }]}>
          <View style={[styles.row, { flexDirection: dir.row }]}>
            <Pressable
              onPress={() => {
                haptic('select');
                setDraft((d) => ({ ...d, plate: !d.plate }));
              }}
              accessibilityRole="switch"
              accessibilityState={{ checked: draft.plate }}
              accessibilityLabel={t('roj.make.plate')}
              testID="roj-writing-plate"
              reach="none"
              style={styles.tool}
            >
              <View style={[styles.plate, draft.plate && styles.plateOn]}>
                <Icon name="text-t" size={22} color={draft.plate ? '#17242B' : ON_MEDIA.ink} weight="bold" />
              </View>
            </Pressable>
            <View style={[styles.row, styles.inks, { flexDirection: dir.row }]} accessibilityRole="radiogroup" accessibilityLabel={t('letters.paper.colour')}>
              {ROJ_INKS.map((name) => {
                const checked = draft.ink === name;
                return (
                  <Pressable
                    key={name}
                    onPress={() => {
                      if (checked) return;
                      haptic('select');
                      setDraft((d) => ({ ...d, ink: name }));
                    }}
                    accessibilityRole="radio"
                    accessibilityState={{ checked }}
                    accessibilityLabel={t(INK_NAME[name])}
                    testID={`roj-ink-${name}`}
                    reach="none"
                    style={styles.tool}
                  >
                    <View style={[styles.ink, checked && styles.inkOn]}>
                      <View style={[styles.dot, { backgroundColor: INK[name].ink }]} />
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>
          <DarkScheme>
            <FontChips value={draft.font} onChange={(font) => setDraft((d) => ({ ...d, font }))} arabic={draft.text ? hasArabic(draft.text) : arabic} colors={SAMPLES} testID="roj-writing-fonts" />
          </DarkScheme>
        </View>
      </KeyboardFollow>
    </View>
  );
}

const styles = StyleSheet.create({
  dim: { backgroundColor: 'rgba(11,16,19,0.72)' },
  top: { justifyContent: 'flex-end', paddingHorizontal: spacing.ms },
  done: { width: 52, height: 52, borderRadius: radii.pill, backgroundColor: ON_MEDIA.ink, alignItems: 'center', justifyContent: 'center' },
  middle: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: layout.gutter },
  input: { minHeight: MIN_TOUCH_TARGET, maxWidth: '100%', minWidth: 160, textAlign: 'center', fontWeight: '600', paddingHorizontal: spacing.md, borderRadius: radii.lg },
  tools: { gap: spacing.sm, paddingHorizontal: layout.gutter },
  // All in sight at once: each takes an equal share of the row, and the whole of it answers a finger.
  row: { alignItems: 'center' },
  inks: { flex: ROJ_INKS.length },
  tool: { flex: 1, height: 48, alignItems: 'center', justifyContent: 'center' },
  plate: { width: 42, height: 42, borderRadius: radii.md, borderWidth: 2, borderColor: ON_MEDIA.ink, alignItems: 'center', justifyContent: 'center' },
  plateOn: { backgroundColor: ON_MEDIA.ink },
  ink: { width: 42, height: 42, borderRadius: radii.pill, borderWidth: 2, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  inkOn: { borderColor: ON_MEDIA.ink },
  dot: { width: 32, height: 32, borderRadius: radii.pill, borderWidth: 2, borderColor: ON_MEDIA.rim },
});
