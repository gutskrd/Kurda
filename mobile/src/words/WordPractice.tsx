import { StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import { askWordAgain, makeWordRound, wordIn, type AlphabetScript, type SetWord, type WordQuestion, type WordSetId } from '@kurda/shared';
import { PlayButton, scriptBeside, scriptText } from '../alphabet/parts';
import { SelfCheck } from '../alphabet/SelfCheck';
import type { ClipPlayer } from '../alphabet/useClipPlayer';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { useDirection } from '../reports/direction';
import { display } from '../theme/fonts';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import type { WordsAudio } from './audio';
import { DayName, Digits, Swatch, WordText, meaningOf } from './parts';

/** What each kind asks, by set where the set changes the question. */
function askKey(q: WordQuestion): TranslationKey {
  const by = (colour: TranslationKey, number: TranslationKey, word: TranslationKey) => (q.set === 'colours' ? colour : q.set === 'numbers' ? number : word);
  switch (q.kind) {
    case 'hear':
      return by('words.practice.qHearColour', 'words.practice.qHearNumber', 'words.practice.qHearWord');
    case 'see':
      return by('words.practice.qSeeColour', 'words.practice.qSeeNumber', 'words.practice.qSeeWord');
    case 'read':
      return by('words.practice.qReadColour', 'words.practice.qReadNumber', 'words.practice.qReadWord');
    case 'after':
      return 'words.practice.qAfter';
    case 'next':
      return 'words.practice.qNext';
    case 'newroz':
      return q.topic.set === 'months' && q.topic.calendar === 'kurdish' ? 'words.practice.qNewrozKurdish' : 'words.practice.qNewroz';
  }
}

/** "Check yourself" for a word set (alphabet/SelfCheck.tsx): eight short questions, as on the web (`makeWordRound` in @kurda/shared). */
export function WordPractice({
  set,
  dialect,
  audio,
  player,
  ...screen
}: {
  set: WordSetId;
  dialect: AlphabetScript;
  audio: WordsAudio;
  player: ClipPlayer;
  onBegin: () => void;
  onVerdict: (end: number) => void;
  onOpen: (id: string) => void;
}): React.JSX.Element {
  const { t, locale } = useI18n();
  // A swatch or a number is read out as what it is.
  const said = (word: SetWord, shows: 'word' | 'meaning'): string => (shows === 'word' ? wordIn(word, dialect) : meaningOf(word, dialect, locale, t).text);
  return (
    <SelfCheck<WordQuestion>
      {...screen}
      audio={audio}
      player={player}
      centred
      optionsID="word-options"
      rules={{
        round: (focus) => makeWordRound(set, dialect, focus, Math.random, audio.sounds, locale),
        again: askWordAgain,
        answer: (q) => q.answer,
        answerSaid: (q) => wordIn(q.topic, dialect),
        clip: (q) => q.clip ?? null,
        ask: (q) => t(askKey(q)),
        prompt: (q) => (q.prompt ? <Face word={q.prompt} dialect={dialect} shows={q.kind === 'see' ? 'meaning' : 'word'} size="prompt" /> : null),
        options: (q) => q.options.map((o) => ({ id: o.id, said: said(o, q.shows), face: <Face word={o} dialect={dialect} shows={q.shows} size="option" /> })),
        explain: (q) => <Explain word={q.topic} dialect={dialect} audio={audio} player={player} />,
        topic: ({ topic }) => ({ id: topic.id, said: wordIn(topic, dialect), face: <Face word={topic} dialect={dialect} shows="word" size="option" /> }),
        words: { perfect: 'words.practice.perfect', reviewHint: 'words.practice.reviewHint', focus: 'words.practice.focus' },
      }}
    />
  );
}

const FACE = { prompt: { word: typography.sizes.title, digits: typography.sizes.title, swatch: 72, text: typography.sizes.text }, option: { word: typography.sizes.text, digits: typography.sizes.title, swatch: 40, text: typography.sizes.text } } as const;

/**
 * A word as a question or option shows it: the Kurdish word (a day with its number marked), or its meaning (a
 * colour's swatch, a number's digits, the reader's word for a day or month).
 */
function Face({ word, dialect, shows, size }: { word: SetWord; dialect: AlphabetScript; shows: 'word' | 'meaning'; size: keyof typeof FACE }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const s = FACE[size];
  if (shows === 'word') {
    if (word.set !== 'days') return <WordText word={word} dialect={dialect} size={s.word} latin={size === 'prompt'} />;
    const arabic = dialect === 'ckb';
    return (
      <DayName
        day={word}
        dialect={dialect}
        style={[arabic ? { fontSize: s.word, lineHeight: Math.round(s.word * 1.5) } : { ...display(s.word), lineHeight: Math.round(s.word * 1.2) }, styles.centre]}
      />
    );
  }
  if (word.set === 'colours') return <Swatch hex={word.hex} size={s.swatch} />;
  if (word.set === 'numbers') return <Digits value={word.value} dialect={dialect} size={s.digits} />;
  const meaning = meaningOf(word, dialect, locale, t);
  return (
    <Text style={[{ ...display(s.text), lineHeight: Math.round(s.text * 1.3) }, styles.centre, meaning.script ? scriptText(meaning.script) : dir.text, { color: colors.textPrimary }]}>
      {meaning.text}
    </Text>
  );
}

/** Why the answer is what it is: the word, what it means, and its sound. */
function Explain({ word, dialect, audio, player }: { word: SetWord; dialect: AlphabetScript; audio: WordsAudio; player: ClipPlayer }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const meaning = meaningOf(word, dialect, locale, t);
  return (
    <View style={[styles.explain, { backgroundColor: colors.controlTrack, flexDirection: dir.row }]}>
      {word.set === 'colours' ? <Swatch hex={word.hex} size={32} /> : null}
      <View style={styles.flex}>
        {/* Where both dialects spell it alike, the Latin line would say the same word twice. */}
        <WordText word={word} dialect={dialect} size={typography.sizes.text} align="start" latin={meaning.text !== word.ckbLatin} />
        <Text style={[styles.explainNote, meaning.script ? scriptBeside(meaning.script, dir) : dir.text, { color: colors.textSecondary }]}>{meaning.text}</Text>
      </View>
      <PlayButton src={audio.sounds.of(word, dialect)} label={t('alphabet.listen')} player={player} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  centre: { textAlign: 'center' },
  explain: { alignItems: 'center', borderRadius: radii.md, padding: spacing.ms, gap: spacing.ms },
  explainNote: { fontSize: typography.sizes.text },
});
