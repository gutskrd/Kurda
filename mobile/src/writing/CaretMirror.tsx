import { useEffect, useRef } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type TextLayoutEvent, type TextStyle } from 'react-native';
import { Text } from '../theme/Text';
import { useNewest } from '../theme/useNewest';
import { caretPlace, caretSpan, caretX, linesIn, mirrorText, type CaretPlace } from './caret';

/**
 * A hidden copy of the writing that says where its caret is (caret.ts explains the two measures). It lies over the
 * field in the same type, width and direction, and reports the caret's line and x whenever either changes.
 *
 * The phone measures with each copy's line layout. The web preview has none, so there a mark of no width after the
 * caret's text is measured after each change instead; a test environment that lays nothing out reports nothing.
 */

const WEB = Platform.OS === 'web';
const MARK = '\u200b';

export interface CaretMirrorProps {
  /** The whole writing, and the caret's offset in it. */
  text: string;
  caret: number;
  /** The writing's type and direction, exactly as the field wears them (writing/faces.ts `faceStyle`). */
  style: StyleProp<TextStyle>;
  /** The writing's line height, in points. */
  step: number;
  /** The field's insets from the sheet's sides, in points, so the copy wraps where the field does. */
  inset: { left: number; right: number };
  /** Whether the writing runs right to left. */
  rtl: boolean;
  onCaret: (place: CaretPlace) => void;
}

export function CaretMirror({ text, caret, style, step, inset, rtl, onCaret }: CaretMirrorProps): React.JSX.Element {
  const span = caretSpan(text, caret);
  // Each measure with the text it was taken of, so a measure of text since changed is never used.
  const before = useRef<{ of: string; lines: number } | null>(null);
  const own = useRef<{ of: string; lines: number; x: number } | null>(null);
  const said = useRef<CaretPlace | null>(null);
  const beforeCopy = useRef<Text>(null);
  const mark = useRef<Text>(null);
  // The handlers outlive a render; this keeps what they read current.
  const now = useRef({ span, inset, rtl, step, onCaret });
  useNewest(now, { span, inset, rtl, step, onCaret });

  /** Tells the caret's place once both measures are of the text as it is, and only when the place has moved. */
  const report = (): void => {
    const n = now.current;
    const b = n.span.before === null ? 0 : before.current?.of === n.span.before ? before.current.lines : null;
    const o = own.current?.of === n.span.prefix ? own.current : null;
    if (b === null || !o) return;
    const place = caretPlace(b, o.lines, n.inset.left + o.x);
    const was = said.current;
    if (was && was.line === place.line && Math.abs(was.x - place.x) < 0.5) return;
    said.current = place;
    n.onCaret(place);
  };

  // A caret moved where nothing is laid out again (the start of another empty line) is still told.
  useEffect(() => {
    if (!WEB) {
      report();
      return;
    }
    const { before: beforeText, prefix } = now.current.span;
    if (beforeText !== null) {
      beforeCopy.current?.measure((_x, _y, _w, height) => {
        if (!height) return;
        before.current = { of: beforeText, lines: linesIn(height, now.current.step) };
        report();
      });
    }
    mark.current?.measure((x, y, _w, height) => {
      if (!height) return;
      own.current = { of: prefix, lines: linesIn(y + now.current.step, now.current.step), x };
      report();
    });
  });

  const box = [styles.copy, { left: inset.left, right: inset.right }];
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none" style={StyleSheet.absoluteFill}>
      {span.before !== null ? (
        <Text
          ref={beforeCopy}
          allowFontScaling={false}
          onTextLayout={(e: TextLayoutEvent) => {
            before.current = { of: now.current.span.before ?? '', lines: Math.max(1, e.nativeEvent.lines.length) };
            report();
          }}
          textBreakStrategy="simple"
          style={[style, box]}
        >
          {mirrorText(span.before)}
        </Text>
      ) : null}
      <Text
        allowFontScaling={false}
        onTextLayout={(e: TextLayoutEvent) => {
          const lines = e.nativeEvent.lines;
          own.current = { of: now.current.span.prefix, lines: Math.max(1, lines.length), x: caretX(lines, now.current.rtl) };
          report();
        }}
        textBreakStrategy="simple"
        style={[style, box]}
      >
        {mirrorText(span.prefix)}
        {WEB ? <Text ref={mark}>{MARK}</Text> : null}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  copy: { position: 'absolute', top: 0, opacity: 0 },
});
