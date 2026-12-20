/** A story's key words: its vocabulary list, and the sheet a word opens with its meaning, clip and Save. */
import { StyleSheet, View } from 'react-native';
import { glossFor, type StoryDetail, type StoryGlossEntry } from '@kurda/shared';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import type { useClipPlayer } from '../alphabet/useClipPlayer';
import { useI18n } from '../i18n/I18nContext';
import { posName } from '../dictionary/pos';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { heldRow } from '../theme/MotionParts';
import { pressedDim } from '../theme/motion';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { display } from '../theme/fonts';
import { radii, spacing, typography } from '../theme/tokens';
import { ENGLISH_TEXT_PROPS, ENGLISH_TEXT_STYLE, storyTextProps, storyTextStyle } from './storyText';
import { Card, Note, SectionLabel, Sheet } from './ui';

/** The one player a screen shares for word clips (alphabet/useClipPlayer). */
export type Clips = ReturnType<typeof useClipPlayer>;

/** The key vocabulary on the cover page and after the text; none when the story lists no words. */
export function VocabularyList({
  story,
  clips,
  isSaved,
  onSave,
  onOpen,
  saveColumn,
  error,
}: {
  story: Pick<StoryDetail, 'dialect' | 'glossary'>;
  clips: Clips;
  isSaved: (entryId: string | null | undefined) => boolean;
  onSave: (entryId: string) => void;
  onOpen: (entry: StoryGlossEntry) => void;
  saveColumn: boolean;
  /** Why a save from this list failed. */
  error: string | null;
}): React.JSX.Element | null {
  const { t } = useI18n();
  if (story.glossary.length === 0) return null;
  return (
    <View style={styles.section}>
      <SectionLabel>{t('stories.overview.vocabulary')}</SectionLabel>
      <Card padding="tight">
        {story.glossary.map((entry) => (
          <VocabularyRow
            key={entry.term}
            entry={entry}
            story={story}
            onOpen={() => onOpen(entry)}
            clips={clips}
            saved={isSaved(entry.entryId)}
            onSave={entry.entryId ? () => onSave(entry.entryId!) : undefined}
            saveColumn={saveColumn}
          />
        ))}
      </Card>
      {error ? (
        <Note tone="danger" icon="alert" live>
          {error}
        </Note>
      ) : null}
    </View>
  );
}

/** A key vocabulary row: word and meaning (tap for its sheet), play where the dictionary has a clip, Save where it is a headword. */
export function VocabularyRow({
  entry,
  story,
  onOpen,
  clips,
  saved,
  onSave,
  saveColumn,
}: {
  entry: StoryGlossEntry;
  story: Pick<StoryDetail, 'dialect'>;
  onOpen: () => void;
  clips: Clips;
  saved: boolean;
  /** Only for a word the dictionary has. */
  onSave?: () => void;
  /** Some word in the list can be saved, so a row without Save keeps its place and play buttons stay in one column. */
  saveColumn: boolean;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = storyTextStyle(story.dialect);
  const props = storyTextProps(story.dialect);
  const meaning = glossFor(entry, locale);
  const english = meaning.lang === 'en' && locale !== 'en';
  const url = entry.audioUrl ?? null;
  const playable = !!url && clips.supported;
  const playing = clips.isPlaying(url);
  return (
    <View style={[styles.wordRow, { flexDirection: dir.textAlign === 'right' ? 'row-reverse' : 'row' }]}>
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        // The word in the story's language; its meaning in the app's (or English) as the value.
        accessibilityLabel={entry.term}
        {...props}
        accessibilityValue={{ text: meaning.text }}
        style={({ pressed }) => [styles.wordMain, { alignItems: dir.textAlign === 'right' ? 'flex-end' : 'flex-start' }, pressed && heldRow(colors.controlTrack)]}
      >
        <Text {...props} style={[styles.wordTerm, { color: colors.textPrimary }, dir]}>
          {entry.term}
        </Text>
        <Text {...(english ? ENGLISH_TEXT_PROPS : {})} style={[styles.wordMeaning, { color: colors.textSecondary }, english ? ENGLISH_TEXT_STYLE : null]}>
          {meaning.text}
        </Text>
      </Pressable>
      {playable && url ? (
        <Pressable
          onPress={() => clips.play(url)}
          accessibilityRole="button"
          accessibilityLabel={t('stories.reader.playWord')}
          style={({ pressed }) => [styles.wordPlay, { backgroundColor: playing ? colors.primary : colors.controlTrack, opacity: pressed ? pressedDim : 1 }]}
        >
          <Icon name="speaker" size={18} color={playing ? colors.textOnPrimary : colors.primary} />
        </Pressable>
      ) : null}
      {onSave ? (
        <Pressable
          onPress={onSave}
          accessibilityRole="button"
          // Read after the word, as the play button is, so "Save word" needs no name repeated.
          accessibilityLabel={saved ? t('stories.reader.saved') : t('stories.reader.saveWord')}
          accessibilityState={{ selected: saved }}
          style={({ pressed }) => [styles.wordPlay, { backgroundColor: colors.controlTrack, opacity: pressed ? pressedDim : 1 }]}
        >
          <Icon name={saved ? 'bookmark-fill' : 'bookmark'} size={18} color={saved ? colors.saved : colors.primary} edge={saved ? colors.savedEdge : undefined} />
        </Pressable>
      ) : saveColumn && playable ? (
        <View style={styles.wordSlot} />
      ) : null}
    </View>
  );
}

/**
 * A word's sheet (design notes §3): the word, part of speech when known, its meaning in the interface language
 * (English, marked so, when there is none), play where there is a clip, and Save where it is a headword, with the
 * vocabulary limit shown when full.
 */
export function GlossSheet({
  entry,
  story,
  clips,
  saved,
  onSave,
  error,
  onClose,
}: {
  entry: StoryGlossEntry;
  story: Pick<StoryDetail, 'dialect'>;
  clips: Clips;
  saved: boolean;
  /** Only for a word the dictionary has. */
  onSave?: () => void;
  /** Why the last save of this word failed. */
  error: string | null;
  onClose: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const meaning = glossFor(entry, locale);
  const english = meaning.lang === 'en' && locale !== 'en';
  const url = entry.audioUrl ?? null;

  return (
    <Sheet title={t('stories.reader.meaning')} onClose={onClose}>
      <Text {...storyTextProps(story.dialect)} style={[styles.glossTerm, { color: colors.textPrimary }, storyTextStyle(story.dialect)]}>
        {entry.term}
      </Text>
      {posName(t, entry.pos) ? <Text style={[styles.glossPos, { color: colors.textSecondary }]}>{posName(t, entry.pos)}</Text> : null}
      <Text {...(english ? ENGLISH_TEXT_PROPS : {})} style={[styles.glossMeaning, { color: colors.textPrimary }, english ? ENGLISH_TEXT_STYLE : null]}>
        {meaning.text}
      </Text>
      {english ? <Text style={[styles.sheetText, { color: colors.textSecondary }]}>{t('stories.reader.inEnglish')}</Text> : null}
      {(url && clips.supported) || onSave ? (
        <View style={styles.glossActions}>
          {url && clips.supported ? (
            <ClayButton label={t('stories.reader.playWord')} icon="speaker" onPress={() => clips.play(url)} />
          ) : null}
          {onSave ? (
            <ClayButton
              label={saved ? t('stories.reader.saved') : t('stories.reader.saveWord')}
              icon={saved ? 'bookmark-fill' : 'bookmark'}
              tone={saved ? 'neutral' : 'primary'}
              onPress={onSave}
              accessibilityLabel={saved ? t('stories.reader.saved') : t('stories.reader.saveWord')}
            />
          ) : null}
        </View>
      ) : null}
      {error ? (
        <Note tone="danger" icon="alert" live>
          {error}
        </Note>
      ) : null}
    </Sheet>
  );
}

/**
 * Word play and save buttons are drawn at 40 so the row stays compact, and answer over 48 (4 past every edge): the
 * two meet in the middle of the 8 between them, and rows are 8 apart, so none takes another's tap.
 */
const WORD_BUTTON = 40;
const styles = StyleSheet.create({
  section: { gap: spacing.sm },
  wordRow: { alignItems: 'center', gap: spacing.sm, minHeight: MIN_TOUCH_TARGET },
  wordMain: { flex: 1, justifyContent: 'center', paddingVertical: spacing.xs, gap: 2 },
  wordTerm: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  wordMeaning: { fontSize: typography.sizes.text },
  wordPlay: { width: WORD_BUTTON, height: WORD_BUTTON, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  wordSlot: { width: WORD_BUTTON, height: WORD_BUTTON },
  sheetText: { fontSize: typography.sizes.text, lineHeight: 23 },
  glossTerm: { ...display(typography.sizes.title) },
  glossPos: { fontSize: typography.sizes.text, fontStyle: 'italic' },
  glossMeaning: { fontSize: typography.sizes.text, lineHeight: 28 },
  glossActions: { gap: spacing.sm },
});
