import { createContext, createElement, useContext, type ReactNode, type Ref } from 'react';
import {
  Animated,
  PixelRatio,
  Platform,
  StyleSheet,
  Text as NativeText,
  TextInput as NativeTextInput,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type TextStyle,
} from 'react-native';
import { lineRoom } from './lineRoom';
import { hintWay, withOwnWay } from './ownWay';
import { seeThrough, type Palette } from './palette';
import { useTheme } from './ThemeProvider';
import { fontScaleCap, typography } from './tokens';

/**
 * The app's text and text field. Arabic-script languages (Soranî, Arabic) are set larger and with taller lines, since
 * their letters stand smaller than Latin ones at the same size and their dots and marks need room above and below.
 * Every screen imports Text and TextInput from here, so a change of language resizes every word at once. Words in
 * Latin letters inside an Arabic-script interface (a Kurmancî line in a lesson, a username) keep their written size.
 */

/** Whether the app's language is written in Arabic script; I18nProvider sets it. */
export const ArabicScript = createContext(false);

/** Writes a figure in the digits of the app's language; I18nProvider sets it. */
export const OwnDigits = createContext<(figure: number | string) => string>(String);

/** How much larger Arabic script is set (`fitted` for a size already shrunk), and how much taller its lines are (the size's growth and some air). */
export const ARABIC = { size: 1.12, fitted: 1.1, leading: 1.25 } as const;

/** A size in Arabic script. One shrunk to fit its place (`fitted`) grows a touch less than a whole one, since rounding it up would push the word out again. */
const grown = (size: number): number => (Number.isInteger(size) ? Math.round(size * ARABIC.size) : size * ARABIC.fitted);

/**
 * The style in Arabic script: a size or line height written here grows (one inherited from an outer Text already has),
 * and letter spacing is dropped, since spacing pulls joined letters apart. In a box sized in points (where the
 * reader's text size is capped, `inBox`) the line grows only with the letters, so the box still holds it.
 */
function arabic(style: StyleProp<TextStyle>, inBox: boolean): TextStyle | undefined {
  const flat = StyleSheet.flatten(style);
  if (!flat) return undefined;
  const out: TextStyle = { ...flat };
  if (typeof flat.fontSize === 'number') out.fontSize = grown(flat.fontSize);
  if (typeof flat.lineHeight === 'number') out.lineHeight = Math.round(flat.lineHeight * (inBox ? ARABIC.size : ARABIC.leading));
  if (flat.letterSpacing !== undefined) out.letterSpacing = 0;
  return out;
}

const boxed = (cap: number | null | undefined): boolean => typeof cap === 'number' && cap >= 1;

/** A cap on the reader's text size, lowered by the script's growth so the box it protects still holds the word. */
function capped(cap: number | null | undefined): number | null | undefined {
  return boxed(cap) ? Math.max(1, (cap as number) / ARABIC.size) : cap;
}

/** Arabic-script letters, presentation forms and Arabic-Indic digits included. */
const ARABIC_LETTERS = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;

/** Whether a text's own words are all in other letters; a child element decides for itself, so it counts as Arabic. */
function noArabic(children: ReactNode): boolean {
  if (typeof children === 'string') return !ARABIC_LETTERS.test(children);
  if (typeof children === 'number' || typeof children === 'boolean' || children == null) return true;
  if (Array.isArray(children)) return children.every(noArabic);
  return false;
}

/** A text's cap on the reader's size: its own, or a title's. The style is read only where the letters are large enough to need it. */
export function titleCap(style: StyleProp<TextStyle>, cap: number | null | undefined): number | null | undefined {
  if (cap !== undefined || PixelRatio.getFontScale() <= fontScaleCap.title) return cap;
  const size = StyleSheet.flatten(style)?.fontSize;
  return typeof size === 'number' && size >= typography.sizes.title ? fontScaleCap.title : undefined;
}

/** The words of a text without the elements among them; `said` stands for those. */
const wordsIn = (children: ReactNode): string => (typeof children === 'string' ? children : Array.isArray(children) ? children.map(wordsIn).join('') : '');

const isNumber = (child: ReactNode): child is number => typeof child === 'number';

export type Text = NativeText;
/** `said` is the whole text where `children` hold stretches of it (a mentioned name), so it is sized by all its words. */
export function Text({ said, ...props }: TextProps & { ref?: Ref<NativeText>; said?: string }): React.JSX.Element {
  const rtl = useContext(ArabicScript);
  const digits = useContext(OwnDigits);
  const { children } = props;
  // A number is the app's own, never something a person wrote, so it is always in the reader's digits.
  if (digits !== String && isNumber(children)) return <Text {...props}>{digits(children)}</Text>;
  if (digits !== String && Array.isArray(children) && children.some(isNumber)) {
    return createElement(Text, props, ...children.map((child: ReactNode) => (isNumber(child) ? digits(child) : child)));
  }
  const own = withOwnWay(props.style, () => said ?? wordsIn(children), rtl);
  if (!rtl || noArabic(said ?? children)) return <NativeText {...props} style={lineRoom(own)} maxFontSizeMultiplier={titleCap(props.style, props.maxFontSizeMultiplier)} />;
  const style = arabic(own, boxed(props.maxFontSizeMultiplier));
  return <NativeText {...props} style={lineRoom(style)} maxFontSizeMultiplier={capped(titleCap(props.style, props.maxFontSizeMultiplier))} />;
}

/** A field shows it is being written in by its caret and the keyboard, as on a phone; a browser adds a line round it. */
const UNLINED = { outlineWidth: 0, outlineStyle: 'solid' } as const;

/** How much of the caret's colour lies over marked words on Android, whose colour covers them. An iPhone thins it by itself. */
const MARKED = 0.3;

/**
 * What a phone would otherwise do its own way. The caret, the marked words and their handles share one colour: the
 * app's green, or the one a page gives as `selectionColor` because its words stand on a ground of their own. The words in
 * an empty field are the page's quiet ink. No phone's dictionaries have Kurdish, so right words would be marked as
 * mistakes: an iPhone is told here not to look, Android by the app's window (plugins/withUnmarkedWords.cjs).
 */
function fieldLook({ selectionColor, cursorColor, selectionHandleColor, placeholderTextColor, spellCheck }: TextInputProps, colors: Palette): Partial<TextInputProps> {
  const ink = selectionColor ?? colors.accent;
  const every = { placeholderTextColor: placeholderTextColor ?? colors.textSecondary, spellCheck: spellCheck ?? false };
  if (Platform.OS !== 'android') return { ...every, selectionColor: ink };
  return { ...every, cursorColor: cursorColor ?? ink, selectionHandleColor: selectionHandleColor ?? ink, selectionColor: typeof ink === 'string' ? seeThrough(ink, MARKED) : ink };
}

export type TextInput = NativeTextInput;
export function TextInput(props: TextInputProps & { ref?: Ref<NativeTextInput> }): React.JSX.Element {
  const rtl = useContext(ArabicScript);
  const { colors } = useTheme();
  const style = withOwnWay(props.style, () => props.value ?? props.defaultValue ?? '', rtl);
  const look = { ...fieldLook(props, colors), ...(props.placeholder ? { placeholder: hintWay(props.placeholder, StyleSheet.flatten(style)?.writingDirection) } : {}) };
  if (!rtl) return <NativeTextInput {...props} {...look} style={[UNLINED, style]} />;
  return <NativeTextInput {...props} {...look} style={[UNLINED, arabic(style, boxed(props.maxFontSizeMultiplier))]} maxFontSizeMultiplier={capped(props.maxFontSizeMultiplier)} />;
}

/** Text whose style an animation drives (a fade, a count), sized as every other. */
export const AnimatedText = Animated.createAnimatedComponent(Text);
