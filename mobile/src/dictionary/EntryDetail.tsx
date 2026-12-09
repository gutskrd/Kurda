import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import { PressableScale } from '../theme/MotionParts';
import { ReachGroup } from '../theme/Pressable';
import { characterName, type DictionaryAudio, type RecordingVoice } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { describeError } from '../api/errors';
import { useAudio } from '../lesson/useAudio';
import { CHARACTER_SIZE, SpeakingCharacter, knownVoice } from '../characters/SpeakingCharacter';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { sectionLabel, display } from '../theme/fonts';
import { ErrorRetry, GradientBackground } from '../theme/glass';
import { useTabBarInset } from '../navigation/tabBarLayout';
import { Icon } from '../theme/Icon';
import { useTheme } from '../theme/ThemeProvider';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { Skeleton, SkeletonText } from '../theme/Skeleton';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { SenseSection } from './SenseSection';
import { SourceLine } from './SourceLine';
import type { ApiError } from '../api/types';
import type { Entry } from './types';
import { dialectKey, kurdishWord } from './kurdishWord';
import { useHardwareBack } from '../navigation/hardwareBack';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { useIntents } from '../api/optimistic';
import { useDirection } from '../reports/direction';

/** A pronunciation's speaker and timeline, sent beside its URL. */
function voiceOf(recording: DictionaryAudio): RecordingVoice | null {
  if (!recording.speaker) return null;
  return knownVoice(recording.lipsync ? { speaker: recording.speaker, lipsync: recording.lipsync } : { speaker: recording.speaker });
}

/** Senses beyond this start collapsed so long entries stay scannable. */
const COLLAPSE_AFTER = 8;

/** How a related word stands to this one, in the reader's words; a plain "related" needs none under its heading. */
const RELATION_KEY: Partial<Record<string, TranslationKey>> = {
  synonym: 'dictionary.relation.synonym',
  antonym: 'dictionary.relation.antonym',
  root: 'dictionary.relation.root',
  derived: 'dictionary.relation.derived',
};

/**
 * One word, opened from search results. It replaces the results rather than being pushed over them
 * (search/SearchScreen says why), so the navigator does not know about it: Android's back is routed to the
 * chevron's exit, which returns to the results. A related word opens in its place, and back returns through those
 * before it leaves.
 */
export function EntryDetail({ entryId, onBack }: { entryId: string; onBack: () => void }) {
  const { t } = useI18n();
  const [trail, setTrail] = useState<string[]>([]);
  const shown = trail[trail.length - 1] ?? entryId;
  const back = (): void => (trail.length > 0 ? setTrail((was) => was.slice(0, -1)) : onBack());
  useHardwareBack(back);
  return (
    <EntryPage
      key={shown}
      entryId={shown}
      onBack={back}
      backLabel={trail.length > 0 ? t('common.back') : t('dictionary.backToSearch')}
      onOpen={(id) => setTrail((was) => [...was, id])}
    />
  );
}

/** The entry itself, drawn afresh for each word opened. */
function EntryPage({ entryId, onBack, backLabel, onOpen }: { entryId: string; onBack: () => void; backLabel: string; onOpen: (entryId: string) => void }) {
  const { client } = useAuth();
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const tabBarInset = useTabBarInset();
  const [entry, setEntry] = useState<Entry | null>(null);
  const [saved, setSaved] = useState(false);
  // Why the word did not load, with a way to ask again, rather than a placeholder for ever.
  const [failed, setFailed] = useState<ApiError | null>(null);
  const [attempt, setAttempt] = useState(0);
  // With a character to say them, each pronunciation gets its own row; otherwise a single play button.
  const voiced = !!entry?.audio.some((a) => voiceOf(a) !== null);
  const audio = useAudio(voiced ? undefined : entry?.audio[0]?.url);

  useEffect(() => {
    let active = true;
    setFailed(null);
    void client.get<Entry>(`/dictionary/entries/${entryId}`).then((res) => {
      if (!active) return;
      if (res.ok) {
        setEntry(res.data);
        setSaved(!!res.data.saved);
      } else setFailed(res.error);
    });
    return () => {
      active = false;
    };
  }, [client, entryId, attempt]);

  // Shown at once and sent in the background; a refusal puts it back and says why, a full vocabulary included.
  const saving = useIntents<'saved', boolean>(async (_key, on) => {
    const res = await (on ? client.put(`/dictionary/entries/${entryId}/save`) : client.delete(`/dictionary/entries/${entryId}/save`));
    if (res.ok) setSaved(on);
    return res;
  });
  const shownSaved = saving.shown('saved', saved);
  const toggleSave = () => saving.want('saved', !shownSaved, saved);
  const head = kurdishWord(entry?.headword ?? '');

  return (
    <GradientBackground>
      <View style={styles.screen}>
        <ScreenHeader onBack={onBack} backLabel={backLabel} />

        {!entry && failed ? (
          <ErrorRetry message={describeError(failed, t)} onRetry={() => setAttempt((n) => n + 1)} />
        ) : !entry ? (
          <EntrySkeleton />
        ) : (
          <ScrollView contentContainerStyle={[styles.body, { paddingBottom: tabBarInset }]}>
            <View style={[styles.headwordRow, { flexDirection: dir.row }]}>
              <Text style={[styles.headword, head.style, { color: colors.textPrimary }]} accessibilityLanguage={head.lang}>
                {entry.headword}
              </Text>
              {/* The two round buttons have the row to themselves: each reaches 8 past its edges, sharing the gap between them. */}
              <ReachGroup gap={spacing.md}>
                {entry.audio.length > 0 && !voiced && audio.supported ? (
                  <PressableScale
                    onPress={() => audio.play(1)}
                    accessibilityRole="button"
                    accessibilityLabel={t('dictionary.playPronunciation')}
                    reach="open"
                    style={[styles.audioBtn, { backgroundColor: colors.controlTrack }]}
                  >
                    <Icon name="speaker" size={22} tone="primary" />
                  </PressableScale>
                ) : null}
                <PressableScale
                  onPress={toggleSave}
                  accessibilityRole="button"
                  accessibilityLabel={shownSaved ? t('dictionary.removeBookmark') : t('dictionary.bookmark')}
                  accessibilityState={{ selected: shownSaved }}
                  reach="open"
                  style={[styles.audioBtn, { backgroundColor: colors.controlTrack }]}
                >
                  {/* A saved word's bookmark is yellow, as a saved story's is. */}
                  <Icon name={shownSaved ? 'bookmark-fill' : 'bookmark'} size={22} color={shownSaved ? colors.saved : colors.textSecondary} edge={shownSaved ? colors.savedEdge : undefined} />
                </PressableScale>
              </ReachGroup>
            </View>
            <Text style={[styles.dialect, dir.text, { color: colors.textSecondary }]}>{namedDialect(entry.dialect, t)}</Text>

            {voiced ? (
              <View style={styles.pronunciations}>
                {entry.audio.map((recording) => (
                  <Pronunciation key={recording.id} recording={recording} word={entry.headword} />
                ))}
              </View>
            ) : null}

            <View style={styles.senses}>
              {entry.senses.map((sense, i) => (
                <SenseSection key={sense.id} sense={sense} startCollapsed={entry.senses.length > COLLAPSE_AFTER && i >= 3} />
              ))}
            </View>

            {entry.xrefs.length > 0 ? (
              <View style={styles.xrefs}>
                <Text style={[styles.xrefsTitle, dir.text, { color: colors.textSecondary }]}>{t('dictionary.related')}</Text>
                {/* Each related word opens in this one's place, as the website's buttons do. */}
                <View style={[styles.xrefRow, { flexDirection: dir.row }]}>
                  {entry.xrefs.map((x) => {
                    const word = kurdishWord(x.headword);
                    const relation = RELATION_KEY[x.relation];
                    return (
                      <PressableScale
                        key={x.entryId}
                        onPress={() => onOpen(x.entryId)}
                        accessibilityRole="button"
                        style={[styles.xref, { backgroundColor: colors.controlTrack }]}
                      >
                        <Text style={[styles.xrefWord, word.style, { color: colors.primary }]} accessibilityLanguage={word.lang}>
                          {x.headword}
                        </Text>
                        {relation ? <Text style={[styles.xrefRelation, { color: colors.textSecondary }]}>{t(relation)}</Text> : null}
                      </PressableScale>
                    );
                  })}
                </View>
              </View>
            ) : null}

            <SourceLine />
          </ScrollView>
        )}
      </View>
    </GradientBackground>
  );
}

/** One pronunciation: speaker and variety beside its play button; the character says the word as it plays. */
function Pronunciation({ recording, word }: { recording: DictionaryAudio; word: string }): React.JSX.Element | null {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const audio = useAudio(recording.url);
  const voice = voiceOf(recording);
  if (!audio.supported) return null;
  return (
    <View style={[styles.pronunciation, { flexDirection: dir.row }]}>
      {voice ? (
        <SpeakingCharacter
          speaker={voice.speaker}
          voice={voice}
          text={word}
          player={audio.clock}
          playing={audio.playing}
          source={recording.url}
          size={CHARACTER_SIZE.row}
          onPress={() => audio.play(1)}
        />
      ) : null}
      <View style={styles.flex}>
        {voice ? <Text style={[styles.speakerName, dir.text, { color: colors.textPrimary }]}>{characterName(voice.speaker, locale)}</Text> : null}
        <Text style={[styles.dialect, dir.text, { color: colors.textSecondary }]}>{namedDialect(recording.dialect, t)}</Text>
      </View>
      <PressableScale
        onPress={() => audio.play(1)}
        accessibilityRole="button"
        accessibilityLabel={t('dictionary.playPronunciation')}
        style={[styles.audioBtn, { backgroundColor: colors.controlTrack }]}
      >
        <Icon name="speaker" size={22} tone="primary" />
      </PressableScale>
    </View>
  );
}

/** The loading placeholder: the word with its two round buttons, the variety, and senses with part of speech and meaning. */
function EntrySkeleton(): React.JSX.Element {
  const { t } = useI18n();
  const dir = useDirection();
  const underPos = dir.row === 'row-reverse' ? { marginRight: POS_COLUMN + spacing.sm } : { marginLeft: POS_COLUMN + spacing.sm };
  return (
    <View style={styles.body} accessibilityLabel={t('common.loading')}>
      <View style={[styles.headwordRow, { flexDirection: dir.row }]}>
        <SkeletonText size={typography.sizes.title} lineHeight={HEADWORD_LINE} width={120} />
        <Skeleton width={44} height={44} radius={radii.pill} />
      </View>
      <SkeletonText size={typography.sizes.text} width={72} />
      <View style={styles.senses}>
        {[0, 1, 2].map((i) => (
          <View key={i} style={styles.senseSkeleton}>
            <View style={[styles.senseHead, { flexDirection: dir.row }]}>
              <SkeletonText size={typography.sizes.text} width={32} style={styles.posSkeleton} />
              <SkeletonText size={typography.sizes.text} width={i === 1 ? '50%' : '70%'} style={styles.flex} />
            </View>
            <SkeletonText size={typography.sizes.text} width="46%" style={underPos} />
          </View>
        ))}
      </View>
    </View>
  );
}

/** display(34) sets 1.12. */
const HEADWORD_LINE = Math.round(typography.sizes.title * typography.displayLineHeight);
/** The part of speech's column in a sense (SenseSection.tsx). */
const POS_COLUMN = 64;

/** A dialect named in the reader's language (Kurmancî, کورمانجی) rather than as the dictionary stores it. */
function namedDialect(dialect: string, t: (key: 'dialect.kurmanci' | 'dialect.sorani') => string): string {
  const key = dialectKey(dialect);
  return key ? t(key) : dialect;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1 },
  senseSkeleton: { paddingVertical: spacing.sm, gap: 4 },
  senseHead: { alignItems: 'center', gap: spacing.sm },
  posSkeleton: { minWidth: POS_COLUMN },

  body: { paddingHorizontal: layout.gutter, paddingVertical: spacing.lg, gap: spacing.sm },
  headwordRow: { alignItems: 'center', gap: spacing.md },
  headword: { ...display(typography.sizes.title) },
  audioBtn: {
    width: 44,
    height: 44,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dialect: { fontSize: typography.sizes.text, textTransform: 'capitalize' },
  pronunciations: { marginTop: spacing.sm, gap: spacing.sm },
  pronunciation: { alignItems: 'center', gap: spacing.md },
  speakerName: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  senses: { marginTop: spacing.md },
  xrefs: { marginTop: spacing.lg, gap: spacing.xs },
  xrefsTitle: { ...sectionLabel },
  xrefRow: { flexWrap: 'wrap', gap: spacing.sm },
  // A related word and how it is related, a fingertip tall.
  xref: { minHeight: MIN_TOUCH_TARGET, justifyContent: 'center', borderRadius: radii.md, paddingHorizontal: spacing.md, paddingVertical: spacing.xs },
  xrefWord: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  xrefRelation: { fontSize: typography.sizes.text },
});
