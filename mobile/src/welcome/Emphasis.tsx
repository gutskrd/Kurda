import { useEffect, useState } from 'react';
import { StyleSheet, type StyleProp, type TextProps, type TextStyle } from 'react-native';
import { HevaloName } from '../theme/HevaloName';
import { Text } from '../theme/Text';
import { SERIF, loadSerif, serifLoaded } from './serif';

/** Arabic script has no italic serif of its own here: its words lean on weight instead. */
const ARABIC_LETTERS = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;

/** A line in parts: plain words, and the words between asterisks the line leans on. */
export function emphasised(text: string): { text: string; em: boolean }[] {
  return text
    .split('*')
    .map((part, i) => ({ text: part, em: i % 2 === 1 }))
    .filter((p) => p.text !== '');
}

/** The line as it reads aloud, its marks taken out. */
export const plain = (text: string): string => text.replaceAll('*', '');

/** The name at the head of a leaning word, and the ending some languages give it ("Hevaloyê"), which its letters do not have. */
const NAME = /^Hevalo(.*)$/;

/**
 * A heading with one or two words set in the welcome's italic serif, a little larger, as a voice leans on a word:
 * "Choose your *language*". Each language marks its own word in its catalogue. Hevalo's own name stands in its own letters.
 */
export function Emphasis({ text, style, ...props }: { text: string; style?: StyleProp<TextStyle> } & Omit<TextProps, 'style' | 'children'>): React.JSX.Element {
  const ready = useSerif();
  const base = StyleSheet.flatten(style) ?? {};
  const size = typeof base.fontSize === 'number' ? base.fontSize : 17;
  return (
    <Text style={style} accessibilityLabel={plain(text)} {...props}>
      {emphasised(text).map((p, i) =>
        !p.em ? (
          p.text
        ) : NAME.test(p.text) ? (
          <Text key={i}>
            <HevaloName style={{ fontSize: size * NAMED }} />
            {NAME.exec(p.text)![1]}
          </Text>
        ) : ARABIC_LETTERS.test(p.text) || !ready ? (
          <Text key={i} style={styles.leanArabic}>
            {p.text}
          </Text>
        ) : (
          <Text key={i} style={[styles.serif, { fontSize: size * LEAN }]}>
            {p.text}
          </Text>
        ),
      )}
    </Text>
  );
}

/** How much larger the serif word stands than the words round it, so its smaller letters match theirs. */
const LEAN = 1.16;
/** The same for the name, whose capital is a little lower in its box than the heading's. */
const NAMED = 1.04;

/** The serif face, once it is there. */
export function useSerif(): boolean {
  const [ready, setReady] = useState(serifLoaded);
  useEffect(() => {
    if (ready) return;
    let live = true;
    void loadSerif().then(() => live && setReady(true));
    return () => {
      live = false;
    };
  }, [ready]);
  return ready;
}

const styles = StyleSheet.create({
  serif: { fontFamily: SERIF, fontWeight: 'normal', fontStyle: 'normal', letterSpacing: 0 },
  leanArabic: { fontWeight: '700' },
});
