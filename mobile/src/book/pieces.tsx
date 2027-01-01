import { createContext, use, useState, type ReactNode } from 'react';
import { StyleSheet, View, useWindowDimensions, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { isSpeakerId, speakerName, type BookBack, type BookChapter, type BookLesson, type BookLine, type BookTalkLine, type BookWord, type LessonLang } from '@kurda/shared';
import { decorative } from '../a11y/a11y';
import type { Translate } from '../api/errors';
import { CharacterFace } from '../characters/CharacterFace';
import { MarkdownView } from '../grammar/MarkdownView';
import { formatNumber } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import { PictureOf } from '../lesson/components/AskChoices';
import { meaningText } from '../lesson/meaningText';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { pressedDim } from '../theme/motion';
import { Picture } from '../theme/Picture';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography, wash } from '../theme/tokens';
import { faceStyle } from '../writing/faces';
import { paragraphs, type Placed } from './flow';
import { chapterPicture } from './pictures';

/**
 * What stands on the book's pages, in order: a chapter's opening, its lessons with their words, lines and conversations,
 * each part's note, and Hamo's story. Every piece brings the room under it, so a page is as high as its pieces together.
 */
export interface BookPiece extends Placed {
  node: ReactNode;
  /** The recording of the line it holds, so that the page follows a conversation being heard. */
  audio?: string;
}

interface Way {
  t: Translate;
  /** About how many letters a paragraph may have: fewer on a small phone and with large letters. */
  letters: number;
  /** Opens a story read aloud. */
  onTale: (slug: string) => void;
  /** What stands at the chapter's end. */
  end: ReactNode;
}

const TITLE = 34;
const BODY = 28;

export function chapterPieces(chapter: BookChapter, { t, letters, onTale, end }: Way): BookPiece[] {
  const { lang, number, tale } = chapter;
  const pieces: BookPiece[] = [
    { id: 'art', fresh: true, heads: true, node: <Opening chapter={number} /> },
    { id: 'title', heads: true, node: <Title ku={chapter.titleKu} title={chapter.title} lang={lang} /> },
    ...paragraphs(chapter.opening, letters).map((text, i) => ({ id: `opening-${i}`, gap: i > 0 ? spacing.sm : 0, node: <Told text={text} lang={lang} /> })),
  ];
  chapter.parts.forEach((part, i) => {
    for (const lesson of part.lessons) pieces.push(...lessonPieces(lesson, lang, t));
    const notes = part.grammarMd.split(NOTE).filter(Boolean);
    notes.forEach((source, j) => {
      const id = `note-${i}`;
      if (j === 0) pieces.push({ id, gap: spacing.xl, heads: true, node: <Notes title={t('book.notes')} ku={part.titleKu} /> });
      pieces.push({ id: `${id}-${j}`, node: <View style={styles.after}><MarkdownView source={source} lang={lang} /></View> });
    });
  });
  if (tale) {
    pieces.push({ id: 'tale', fresh: true, heads: true, node: <Title ku={tale.title} title={t('book.tale')} lang={lang} app face /> });
    const { slug } = tale;
    if (slug) pieces.push({ id: 'tale-listen', heads: true, node: <View style={[styles.listen, meaningText(lang).rtl && styles.far]}><ClayButton label={t('stories.reader.listen')} icon="audio-play" variant="outline" onPress={() => onTale(slug)} testID="book-tale-listen" /></View> });
    tale.paragraphs.forEach((p, i) => pieces.push({ id: `tale-${i}`, node: <Paragraph line={p} lang={lang} /> }));
    if (tale.words.length > 0) pieces.push(...rows('tale-word', t('lesson.newWords'), tale.words, lang, true));
  }
  pieces.push({ id: 'end', node: end });
  return pieces;
}

/** Each character's part of a note is a piece of its own. */
const NOTE = /\n\s*\n(?=\*\*[^*\n]+:\*\*)/;

function lessonPieces(lesson: BookLesson, lang: LessonLang, t: Translate): BookPiece[] {
  const { key, talk } = lesson;
  const pieces: BookPiece[] = [
    { id: key, gap: spacing.xl, heads: true, node: <Title ku={lesson.titleKu} title={lesson.title} lang={lang} /> },
    { id: `${key}-told`, heads: true, node: <Told text={lesson.telling} lang={lang} /> },
  ];
  if (lesson.words.length > 0) pieces.push(...rows(`${key}-word`, t('lesson.newWords'), lesson.words, lang, true));
  if (lesson.lines.length > 0) pieces.push(...rows(`${key}-line`, t('book.aloud'), lesson.lines, lang));
  if (talk) {
    pieces.push({ id: `${key}-talk`, gap: spacing.md, heads: true, node: <TalkHead title={t('book.talk')} listen={t('stories.reader.listen')} lines={talk.lines} /> });
    talk.lines.forEach((line, i) => pieces.push({ id: `${key}-talk-${i}`, audio: line.audio, node: <Said line={line} lang={lang} you={t('lesson.conversation.you')} /> }));
  }
  return pieces;
}

/** A heading and what it heads; words stand beside what they mean, whole lines above it. */
function rows(id: string, title: string, lines: ReadonlyArray<BookLine | BookWord>, lang: LessonLang, words = false): BookPiece[] {
  return [{ id, gap: spacing.md, heads: true, node: <Label text={title} /> }, ...lines.map((line, i) => ({ id: `${id}-${i}`, node: <Row line={line} lang={lang} beside={words} /> }))];
}

export function backPieces(back: BookBack, t: Translate, end: ReactNode): BookPiece[] {
  const { lang } = back;
  return [
    ...rows('months', t('words.set.months'), back.months, lang, true).map((p, i) => (i === 0 ? { ...p, fresh: true } : p)),
    { id: 'numbers', fresh: true, heads: true, node: <Label text={t('words.set.numbers')} /> },
    ...back.numbers.map((w) => ({ id: `number-${w.n}`, node: <Row line={{ ku: w.ku, meaning: null, audio: w.audio }} lang={lang} n={w.n} /> })),
    ...rows('little', t('book.littleWords'), back.littleWords, lang, true).map((p, i) => (i === 0 ? { ...p, fresh: true } : p)),
    { id: 'end', fresh: true, node: end },
  ];
}

/** The one player of the pages, given to the pieces by the reader (BookReader.tsx). */
export interface Voice {
  /** Plays these one after another, in place of what is heard. */
  play: (...srcs: string[]) => void;
  stop: () => void;
  /** The recording heard now, and all that were asked for with it. */
  sounding: string | null;
  asked: readonly string[];
}
/** None where this phone plays no recordings. */
export const BookVoice = createContext<Voice | null>(null);

/**
 * How many times the reader has covered the meanings, or 0 while they are open: a line uncovered at a tap is covered
 * again the next time.
 */
export const Covered = createContext(0);

function useCovered(): { covered: boolean; uncover: () => void } {
  const time = use(Covered);
  const [seen, setSeen] = useState(0);
  return { covered: time > 0 && seen !== time, uncover: () => setSeen(time) };
}

/**
 * On while the pieces are only measured, unseen (BookReader.tsx): what is drawn is left out, and its room kept. A
 * chapter has some three hundred little drawings, and measuring them took longer than all its words.
 */
export const Measuring = createContext(false);

/** A drawing, or the room it takes while the pieces are measured. */
function Drawn({ size, children }: { size: number; children: ReactNode }): ReactNode {
  return use(Measuring) ? <View style={{ width: size, height: size }} /> : children;
}

/** Kurdish as the book writes it; on the page's far side beside a language read from there. */
function useKurdish(lang: LessonLang): TextStyle {
  const { colors } = useTheme();
  return { color: colors.textPrimary, writingDirection: 'ltr', textAlign: meaningText(lang).rtl ? 'right' : 'left' };
}

/** A chapter's painted postcard. */
export function Opening({ chapter }: { chapter: number }): React.JSX.Element {
  const { colors } = useTheme();
  const measuring = use(Measuring);
  const picture = chapterPicture(chapter);
  return (
    <View style={[styles.art, { backgroundColor: colors.surface }]} {...decorative()}>
      {picture && !measuring ? <Picture uri={picture} style={styles.fill} /> : null}
    </View>
  );
}

function Title({ ku, title, lang, app = false, face = false }: { ku: string; title: string; lang: LessonLang; app?: boolean; face?: boolean }): React.JSX.Element {
  const { colors } = useTheme();
  const { locale } = useI18n();
  const kurdish = useKurdish(lang);
  const set = meaningText(lang);
  const words = (
    <View style={styles.titles}>
      <Text accessibilityRole="header" accessibilityLanguage="ku" style={[kurdish, faceStyle('book', ku, typography.sizes.title, TITLE)]}>
        {ku}
      </Text>
      <Text accessibilityLanguage={app ? locale : lang} style={[styles.under, set.style, { color: colors.textSecondary }]}>
        {title}
      </Text>
    </View>
  );
  if (!face) return <View style={styles.after}>{words}</View>;
  return (
    <View style={[styles.after, styles.faced, set.rtl && styles.mirrored]}>
      <Drawn size={FACE}>
        <CharacterFace who="hamo" size={FACE} id="book" />
      </Drawn>
      {words}
    </View>
  );
}

/** What heads a part's note, in the app's language, over the Kurdish it is about. */
function Notes({ title, ku }: { title: string; ku: string }): React.JSX.Element {
  const { colors } = useTheme();
  const { rtl } = useI18n();
  const align = { textAlign: rtl ? 'right' : 'left' } as const;
  return (
    <View style={[styles.titles, styles.after]}>
      <Text accessibilityRole="header" style={[faceStyle('book', title, typography.sizes.title, TITLE), align, { color: colors.textPrimary, writingDirection: rtl ? 'rtl' : 'ltr' }]}>
        {title}
      </Text>
      <Text accessibilityLanguage="ku" style={[styles.under, align, { color: colors.textSecondary, writingDirection: 'ltr' }]}>
        {ku}
      </Text>
    </View>
  );
}

function Told({ text, lang }: { text: string; lang: LessonLang }): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <Text accessibilityLanguage={lang} style={[styles.told, faceStyle('book', text, typography.sizes.text, BODY), meaningText(lang).style, { color: colors.textPrimary }]}>
      {text}
    </Text>
  );
}

/** What the rows under it are, in the app's language. */
function Label({ text }: { text: string }): React.JSX.Element {
  const { colors } = useTheme();
  const { rtl } = useI18n();
  return (
    <Text accessibilityRole="header" style={[styles.label, { color: colors.accentText, writingDirection: rtl ? 'rtl' : 'ltr', textAlign: rtl ? 'right' : 'left' }]}>
      {text}
    </Text>
  );
}

/** Kurdish and what it means, with its number before it or its picture after it; one with a recording says it at a tap. */
function Row({ line, lang, n, beside = false }: { line: BookLine | BookWord; lang: LessonLang; n?: number; beside?: boolean }): React.JSX.Element {
  const { colors } = useTheme();
  // Large letters leave no room for two columns.
  const abreast = useWindowDimensions().fontScale <= ABREAST && beside;
  const { locale } = useI18n();
  const set = meaningText(lang);
  const kurdish = useKurdish(lang);
  const drawn = 'picture' in line ? line.picture : null;
  const cover = useCovered();
  const picture = drawn ? (
    <View {...decorative()} style={styles.picture}>
      <Drawn size={PICTURE}>
        <PictureOf option={drawn} size={PICTURE} ink={colors.textPrimary} idPrefix={`book-${drawn}`} />
      </Drawn>
    </View>
  ) : null;
  return (
    <Heard line={line} cover={cover} style={[styles.row, set.rtl && styles.mirrored, { borderColor: colors.controlTrack }]}>
      {n === undefined ? null : <Text style={[styles.number, { color: colors.textSecondary }]}>{formatNumber(n, locale)}</Text>}
      <View style={[styles.words, abreast && styles.abreast, abreast && set.rtl && styles.mirrored]}>
        <Text accessibilityLanguage="ku" style={[kurdish, faceStyle('book', line.ku, typography.sizes.text, BODY), abreast && styles.word]}>
          {line.ku}
        </Text>
        <Meaning text={line.meaning} lang={lang} covered={cover.covered} style={abreast && styles.means} />
        {/* inside the columns, so that every meaning on the page starts at the same place */}
        {abreast ? picture : null}
      </View>
      {abreast ? null : picture}
    </Heard>
  );
}

/** A line of a conversation: who says it, with their face, and the reader's own part across from them. */
function Said({ line, lang, you }: { line: BookTalkLine; lang: LessonLang; you: string }): React.JSX.Element {
  const { colors } = useTheme();
  const set = meaningText(lang);
  const kurdish = useKurdish(lang);
  const { speaker } = line;
  const name = speaker.learner ? you : speakerName(speaker, lang);
  const who = isSpeakerId(speaker.character) ? speaker.character : null;
  const cover = useCovered();
  // The reader's part starts from the page's other side.
  const across = speaker.learner !== set.rtl;
  return (
    <View style={[styles.said, across && styles.mirrored]}>
      {who ? (
        <Drawn size={FACE}>
          <CharacterFace who={who} size={FACE} id="book" />
        </Drawn>
      ) : null}
      <Heard line={line} cover={cover} style={[styles.bubble, set.rtl && styles.mirrored, { backgroundColor: speaker.learner ? wash(colors.bubbleMine) : colors.surfaceRaised }]}>
        <View style={styles.words}>
          <Text style={[styles.name, set.style, { color: colors.textSecondary }]}>{name}</Text>
          <Text accessibilityLanguage="ku" style={[kurdish, faceStyle('book', line.ku, typography.sizes.text, BODY)]}>
            {line.ku}
          </Text>
          <Meaning text={line.meaning} lang={lang} covered={cover.covered} />
        </View>
      </Heard>
    </View>
  );
}

function Paragraph({ line, lang }: { line: BookLine; lang: LessonLang }): React.JSX.Element {
  const cover = useCovered();
  return (
    <Heard line={line} cover={cover} style={styles.paragraph}>
      <Text accessibilityLanguage="ku" style={[useKurdish(lang), faceStyle('book', line.ku, typography.sizes.text, BODY)]}>
        {line.ku}
      </Text>
      <Meaning text={line.meaning} lang={lang} covered={cover.covered} />
    </Heard>
  );
}

/** What a line means; covered, it leaves the same room on the page. */
function Meaning({ text, lang, covered, style }: { text: string | null; lang: LessonLang; covered: boolean; style?: StyleProp<TextStyle> }): React.JSX.Element | null {
  const { colors } = useTheme();
  if (!text) return null;
  return (
    <Text accessibilityLanguage={lang} style={[styles.meaning, meaningText(lang).style, style, covered ? [styles.covered, { backgroundColor: colors.controlTrack }] : { color: colors.textSecondary }]}>
      {text}
    </Text>
  );
}

/** Over a conversation: what it is, and a button that plays it from its first line to its last. */
function TalkHead({ title, listen, lines }: { title: string; listen: string; lines: readonly BookTalkLine[] }): React.JSX.Element {
  const voice = use(BookVoice);
  const { rtl } = useI18n();
  const heard = lines.flatMap((l) => (l.audio ? [l.audio] : []));
  const on = !!voice?.sounding && voice.asked.length > 1 && voice.asked[0] === heard[0];
  return (
    <View style={[styles.talk, rtl && styles.mirrored]}>
      <Label text={title} />
      {voice && heard.length > 1 ? <ClayButton label={listen} icon={on ? 'audio-pause' : 'audio-play'} tone="neutral" onPress={() => (on ? voice.stop() : voice.play(...heard))} testID="book-talk-listen" /> : null}
    </View>
  );
}

/** A line that is said aloud at a tap, where it has a recording; the speaker shows that it can be. The tap also uncovers what it means. */
function Heard({ line, cover, style, children }: { line: BookLine; cover: { covered: boolean; uncover: () => void }; style: StyleProp<ViewStyle>; children: ReactNode }): React.JSX.Element {
  const { colors } = useTheme();
  const voice = use(BookVoice);
  const audio = voice ? line.audio : undefined;
  const covered = cover.covered && line.meaning !== null;
  if (!audio && !covered) return <View style={style} accessible>{children}</View>;
  return (
    <Pressable
      onPress={() => {
        cover.uncover();
        if (audio) voice!.play(audio);
      }}
      accessibilityRole="button"
      accessibilityLabel={[line.ku, covered ? null : line.meaning].filter(Boolean).join('. ')}
      style={({ pressed }) => [style, { opacity: pressed ? pressedDim : 1 }]}
    >
      {children}
      {audio ? (
        <Drawn size={SPEAKER}>
          <Icon name="speaker" size={SPEAKER} color={voice!.sounding === audio ? colors.primary : colors.textSecondary} />
        </Drawn>
      ) : null}
    </Pressable>
  );
}

const PICTURE = 36;
const ABREAST = 1.3;
const FACE = 48;
const SPEAKER = 20;

const styles = StyleSheet.create({
  fill: { width: '100%', height: '100%' },
  art: { width: '100%', aspectRatio: 16 / 9, borderRadius: radii.lg, overflow: 'hidden', marginBottom: spacing.ml },
  titles: { flexShrink: 1, gap: spacing.xs },
  after: { paddingBottom: spacing.md },
  faced: { flexDirection: 'row', alignItems: 'center', gap: spacing.ms },
  mirrored: { flexDirection: 'row-reverse' },
  under: { fontSize: typography.sizes.text, lineHeight: 24 },
  told: { paddingBottom: spacing.xs },
  label: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, lineHeight: 24, paddingBottom: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.ms, minHeight: 48, paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth },
  number: { minWidth: 48, fontSize: typography.sizes.text, fontVariant: ['tabular-nums'] },
  words: { flex: 1 },
  abreast: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.ms },
  word: { width: '38%' },
  means: { flex: 1 },
  picture: { alignSelf: 'center' },
  meaning: { fontSize: typography.sizes.text, lineHeight: 24 },
  said: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, paddingBottom: spacing.ms },
  bubble: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.ms, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radii.lg },
  name: { fontSize: typography.sizes.text, lineHeight: 24 },
  paragraph: { paddingBottom: spacing.md, gap: spacing.xs },
  covered: { color: 'transparent', borderRadius: radii.xs, overflow: 'hidden' },
  talk: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.ms, paddingBottom: spacing.ms },
  listen: { alignItems: 'flex-start', paddingBottom: spacing.md },
  far: { alignItems: 'flex-end' },
});
