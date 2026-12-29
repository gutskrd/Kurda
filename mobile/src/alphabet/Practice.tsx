import { StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import {
  LATIN_LETTERS,
  SORANI_LETTERS,
  alphabetRound,
  askAgain,
  compareLocaleOf,
  likeFor,
  type AlphabetOption,
  type AlphabetQuestion,
  type AlphabetScript,
} from '@kurda/shared';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { useDirection } from '../reports/direction';
import { display } from '../theme/fonts';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import type { AlphabetAudio } from './audio';
import { Like, Meaning, PlayButton, scriptLanguage, scriptText } from './parts';
import { SelfCheck } from './SelfCheck';
import type { ClipPlayer } from './useClipPlayer';

const POSITION: Record<'start' | 'middle' | 'end', TranslationKey> = {
  start: 'alphabet.form.start',
  middle: 'alphabet.form.middle',
  end: 'alphabet.form.end',
};

/** What each kind asks. */
function askKey(q: AlphabetQuestion): TranslationKey {
  switch (q.kind) {
    case 'hear':
      return 'alphabet.practice.qHear';
    case 'like':
      return 'alphabet.practice.qSound';
    case 'spell':
      return 'alphabet.practice.qSpell';
    case 'pair':
      return 'alphabet.practice.qPair';
    case 'form':
      return 'alphabet.practice.qForm';
    case 'script':
      return q.prompt.script === 'kmr' ? 'alphabet.practice.qToSorani' : 'alphabet.practice.qToLatin';
  }
}

/** "Check yourself" for the letters (SelfCheck.tsx): eight short questions, as on the web (`alphabetRound` in @kurda/shared). */
export function Practice({
  script,
  audio,
  player,
  ...screen
}: {
  script: AlphabetScript;
  audio: AlphabetAudio;
  player: ClipPlayer;
  onBegin: () => void;
  onVerdict: (end: number) => void;
  onOpen: (id: string) => void;
}): React.JSX.Element {
  const { t, locale } = useI18n();
  return (
    <SelfCheck<AlphabetQuestion>
      {...screen}
      audio={audio}
      player={player}
      optionsID="alphabet-options"
      rules={{
        round: (focus) => alphabetRound(script, locale, focus, Math.random, audio.sounds),
        again: askAgain,
        answer: (q) => q.answer,
        answerSaid: (q) => q.options.find((o) => o.id === q.answer)!.text,
        clip: (q) => ('clip' in q ? q.clip : null),
        ask: (q) => t(askKey(q)),
        prompt: (q) => <Prompt q={q} />,
        // For a Kurmancî reader the meaning would be the answer, so they get the Soranî word instead.
        beside: (q) => (q.kind === 'spell' ? <Meaning meaning={q.meaning} script="kmr" style={styles.promptMeaning} /> : null),
        options: (q) =>
          q.options.map((o) => ({
            id: o.id,
            said: o.text,
            face: <Glyph o={o} size={q.kind === 'spell' || q.kind === 'pair' ? typography.sizes.text : typography.sizes.title} />,
          })),
        explain: (q) => <Explain q={q} audio={audio} player={player} />,
        topic: ({ topic }) => {
          const text = topic.script === 'kmr' ? topic.id : (SORANI_LETTERS.find((l) => l.id === topic.id)?.char ?? topic.id);
          return { id: topic.id, said: text, face: <Glyph o={{ id: topic.id, text, script: topic.script }} size={typography.sizes.title} /> };
        },
        words: { perfect: 'alphabet.practice.perfect', reviewHint: 'alphabet.practice.reviewHint', focus: 'alphabet.practice.focus' },
      }}
    />
  );
}

/** What a question without a recording is about: a sound by its likeness, or a letter as it is written. */
function Prompt({ q }: { q: AlphabetQuestion }): React.JSX.Element | null {
  const { colors } = useTheme();
  const { t } = useI18n();
  if (q.kind === 'like') return <Like like={q.like} style={styles.promptLike} />;
  if (q.kind === 'script') return <Glyph o={q.prompt} size={typography.sizes.title} />;
  if (q.kind !== 'form') return null;
  return (
    <View style={[styles.form, { backgroundColor: colors.controlTrack }]}>
      <Glyph o={{ id: q.topic.id, text: q.prompt, script: 'ckb' }} size={typography.sizes.title} />
      <Text style={[styles.formLabel, { color: colors.textSecondary }]}>{t(POSITION[q.position])}</Text>
    </View>
  );
}

/** A letter or a word in its own script, the way it is written there. */
function Glyph({ o, size }: { o: AlphabetOption; size: number }): React.JSX.Element {
  const { colors } = useTheme();
  const arabic = o.script === 'ckb';
  return (
    <Text
      style={[
        arabic ? { fontSize: size, lineHeight: Math.round(size * 1.45) } : { ...display(size), lineHeight: Math.round(size * 1.2) },
        scriptText(o.script),
        { color: colors.textPrimary },
      ]}
      accessibilityLanguage={scriptLanguage(o.script)}
      maxFontSizeMultiplier={1.3}
    >
      {o.text}
    </Text>
  );
}

/** Why the answer is what it is: the letter, its sound, a word with it in. */
function Explain({ q, audio, player }: { q: AlphabetQuestion; audio: AlphabetAudio; player: ClipPlayer }): React.JSX.Element | null {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const box = [styles.explain, { backgroundColor: colors.controlTrack }];
  const line = (children: React.ReactNode, key?: string) => (
    <View key={key} style={[styles.explainLine, { flexDirection: dir.row }]}>
      {children}
    </View>
  );

  if (q.kind === 'pair') {
    return (
      <View style={box}>
        <Text style={[styles.explainNote, dir.text, { color: colors.textSecondary }]}>{t('alphabet.practice.pairWhy')}</Text>
        {[q.pair.a, q.pair.b].map((w) =>
          line(
            <>
              <Glyph o={{ id: w.word, text: w.word, script: 'kmr' }} size={typography.sizes.text} />
              <Meaning meaning={w.meaning} script="kmr" style={styles.flex} />
              <PlayButton src={audio.sounds.pairWord(w.word)} label={t('alphabet.listenWord')} player={player} />
            </>,
            w.word,
          ),
        )}
      </View>
    );
  }

  if (q.topic.script === 'kmr') {
    const l = LATIN_LETTERS.find((x) => x.id === q.topic.id);
    if (!l) return null;
    const like = compareLocaleOf(locale) ? likeFor(l.id, locale) : null;
    return (
      <View style={box}>
        {line(
          <>
            <Glyph o={{ id: l.id, text: `${l.upper} ${l.id}`, script: 'kmr' }} size={typography.sizes.title} />
            <View style={styles.flex}>
              {like ? (
                <Like like={like} style={[styles.explainLike, dir.text]} />
              ) : l.sorani ? (
                <Text style={[styles.explainLike, dir.text, { color: colors.textPrimary }]} accessibilityLanguage="ckb">
                  {l.sorani}
                </Text>
              ) : null}
            </View>
            <PlayButton src={audio.sounds.latinSound(l.id)} label={t('alphabet.listen')} player={player} />
          </>,
        )}
        {line(
          <>
            <Glyph o={{ id: l.word, text: l.word, script: 'kmr' }} size={typography.sizes.text} />
            <Meaning meaning={l.meaning} script="kmr" style={styles.flex} />
            <PlayButton src={audio.sounds.latinWord(l.id)} label={t('alphabet.listenWord')} player={player} />
          </>,
        )}
      </View>
    );
  }

  const l = SORANI_LETTERS.find((x) => x.id === q.topic.id);
  if (!l) return null;
  return (
    <View style={box}>
      {line(
        <>
          <Glyph o={{ id: l.id, text: l.char, script: 'ckb' }} size={typography.sizes.title} />
          <View style={styles.flex}>
            {l.latin ? <Text style={[styles.explainNote, dir.text, { color: colors.textSecondary }]}>{`${t('alphabet.inKurmanci')}: ${l.latin}`}</Text> : null}
          </View>
          <PlayButton src={audio.sounds.soraniSound(l)} label={t('alphabet.listen')} player={player} />
        </>,
      )}
      {line(
        <>
          <Glyph o={{ id: l.word, text: l.word, script: 'ckb' }} size={typography.sizes.text} />
          <Meaning meaning={l.meaning} script="ckb" style={styles.flex} />
          <PlayButton src={audio.sounds.soraniWord(l)} label={t('alphabet.listenWord')} player={player} />
        </>,
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  promptMeaning: { fontSize: typography.sizes.text, flexShrink: 1 },
  promptLike: { flexShrink: 1 },
  form: { alignItems: 'center', gap: 2, minWidth: 84, borderRadius: radii.md, paddingHorizontal: spacing.md, paddingTop: spacing.xs, paddingBottom: spacing.sm },
  formLabel: { fontSize: typography.sizes.text },
  explain: { borderRadius: radii.md, padding: spacing.ms, gap: spacing.sm },
  explainLine: { alignItems: 'center', gap: spacing.ms },
  explainLike: { fontSize: typography.sizes.text, lineHeight: 23 },
  explainNote: { fontSize: typography.sizes.text },
});
