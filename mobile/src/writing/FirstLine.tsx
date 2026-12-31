import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import type { PaperColors, WritingFont } from '@kurda/shared';
import { useI18n } from '../i18n/I18nContext';
import { useCourseDialect } from '../learn/courseDialect';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { PressableScale } from '../theme/MotionParts';
import { ArabicScript, Text } from '../theme/Text';
import { fontScaleCap, radii, spacing, typography } from '../theme/tokens';
import { useNewest } from '../theme/useNewest';
import { haptic } from '../feedback/haptics';
import { faceStyle, pastLines } from './faces';
import { FIRST_LINES, typingPace } from './firstLines';

/**
 * Help for an empty page: a quiet "Need a first line?" that opens a few first lines in the Kurdish the writer is
 * learning, each in the face they write in and with its meaning when that reads differently. The host shows it only
 * while the page is empty, and types the chosen line onto the paper with `useTypeOut`.
 */

export interface FirstLineProps {
  /** Whether the lines are showing; held by the host, which hides its placeholder under them. */
  open: boolean;
  onOpen: (open: boolean) => void;
  /** The line chosen; the host types it out. */
  onPick: (line: string) => void;
  font: WritingFont;
  /** The sheet's colours: the lines in its ink, the question and meanings muted. */
  colors: Pick<PaperColors, 'sheet' | 'ink' | 'muted' | 'edge'>;
  /** The writing's type size on this sheet, in points, so each line looks as it will once written. */
  size: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function FirstLine({ open, onOpen, onPick, font, colors, size, style, testID }: FirstLineProps): React.JSX.Element {
  const { t } = useI18n();
  const dialect = useCourseDialect();
  const id = (part: string): string | undefined => (testID ? `${testID}-${part}` : undefined);
  return (
    <View pointerEvents="box-none" style={[styles.block, style]} testID={testID}>
      <PressableScale
        onPress={() => {
          haptic('select');
          onOpen(!open);
        }}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={t('writing.firstLine.ask')}
        testID={id('ask')}
        style={styles.ask}
      >
        <Text maxFontSizeMultiplier={fontScaleCap.fixedBox} numberOfLines={1} style={[styles.askText, { color: colors.muted }]}>
          {t('writing.firstLine.ask')}
        </Text>
      </PressableScale>
      {open ? (
        <View style={[styles.offers, { backgroundColor: colors.sheet, borderColor: colors.edge }]}>
          {FIRST_LINES[dialect].map(({ line, meaning }, i) => {
            const said = t(meaning);
            const gloss = said.trim() !== line ? said : null;
            return (
              <PressableScale
                key={line}
                onPress={() => {
                  haptic('select');
                  onOpen(false);
                  onPick(line);
                }}
                accessibilityRole="button"
                accessibilityLabel={gloss ? `${line}, ${gloss}` : line}
                testID={id(`line-${i}`)}
                style={styles.offer}
              >
                {/* The line as it will stand on the paper, in the face and at the size it will be written in. */}
                <ArabicScript.Provider value={false}>
                  <Text allowFontScaling={false} style={[faceStyle(font, line, size), pastLines(size), { color: colors.ink, writingDirection: dialect === 'ckb' ? 'rtl' : 'ltr' }]}>
                    {line}
                  </Text>
                </ArabicScript.Provider>
                {gloss ? (
                  <Text maxFontSizeMultiplier={fontScaleCap.heading} style={[styles.gloss, { color: colors.muted }]}>
                    {gloss}
                  </Text>
                ) : null}
              </PressableScale>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

/**
 * A line typed onto the page a letter at a time, at a calm typewriter's pace (firstLines.ts `typingPace`), through
 * `write`, which receives the line so far each time; under Reduce Motion it is all there at once. `stop` leaves it
 * where it got to, as a key from the writer should.
 */
export function useTypeOut(write: (text: string) => void, onDone?: () => void): { typing: boolean; type: (line: string) => void; stop: () => void } {
  const reduce = useReducedMotion();
  const [typing, setTyping] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const live = useRef({ write, onDone });
  useNewest(live, { write, onDone });

  const halt = (): void => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(() => halt, []);

  const stop = useCallback((): void => {
    halt();
    setTyping(false);
  }, []);

  const type = useCallback(
    (line: string): void => {
      halt();
      const letters = [...line];
      if (reduce || letters.length === 0) {
        setTyping(false);
        live.current.write(line);
        live.current.onDone?.();
        return;
      }
      const pace = typingPace(line);
      let shown = 0;
      const next = (): void => {
        shown += 1;
        live.current.write(letters.slice(0, shown).join(''));
        if (shown >= letters.length) {
          timer.current = null;
          setTyping(false);
          live.current.onDone?.();
          return;
        }
        timer.current = setTimeout(next, pace[shown]);
      };
      setTyping(true);
      timer.current = setTimeout(next, pace[0]);
    },
    [reduce],
  );

  return { typing, type, stop };
}

const styles = StyleSheet.create({
  block: { alignItems: 'center', gap: spacing.xs },
  ask: { alignSelf: 'center', minHeight: 30, justifyContent: 'center', paddingHorizontal: spacing.sm, borderRadius: radii.pill },
  askText: { fontSize: typography.sizes.text, fontWeight: typography.weights.medium },
  offers: { alignSelf: 'stretch', borderWidth: StyleSheet.hairlineWidth, borderRadius: radii.sm, paddingVertical: spacing.xs },
  offer: { paddingHorizontal: spacing.ms, paddingVertical: spacing.xs + 2, gap: 2 },
  gloss: { fontSize: typography.sizes.text },
});
