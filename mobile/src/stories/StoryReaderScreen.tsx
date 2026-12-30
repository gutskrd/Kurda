import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { ScrollView } from '../theme/Scroll';
import { Text } from '../theme/Text';
import { Pressable } from '../theme/Pressable';
import {
  STORY_DIALECTS,
  characterName,
  storyAudioSentences,
  type StoryCategory,
  type StoryDetail,
  type StoryDialect,
  type StoryGameMode,
  type StoryGlossEntry,
  type StoryMe,
} from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { describeError } from '../api/errors';
import type { ApiError } from '../api/types';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useClipPlayer } from '../alphabet/useClipPlayer';
import type { RootNavigation } from '../navigation/rootStack';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { SwipeBack } from '../navigation/SwipeBack';
import { useHardwareBack } from '../navigation/hardwareBack';
import { useScreenBottomInset } from '../navigation/tabBarLayout';
import { ClayButton, ErrorRetry, GradientBackground, Segmented } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { useI18n } from '../i18n/I18nContext';
import { getCategories, getStory } from './api';
import { StoryCover } from './covers';
import { narrationItems, narrationLine, narrationTrack } from './narration';
import { TEXT_SCALES, useStoryPrefs, type TextScale } from './prefs';
import { SetupSheet } from './SetupSheet';
import { STORY_BODY_SIZE, StoryText } from './StoryText';
import { storyTextProps, storyTextStyle } from './storyText';
import { useNarration } from './useNarration';
import { COLUMN, Note, SectionLabel, Sheet, useAnnouncer } from './ui';
import { NarrationBar } from './NarrationBar';
import { AboutStory, Reflections, StorySources } from './Afterword';
import { chapterAt } from './legend';
import { CHARACTER_SIZE, SpeakingCharacter } from '../characters/SpeakingCharacter';
import { pressedDim } from '../theme/motion';
import { SheetSlot } from '../theme/SheetSlot';
import { dialectNameKey } from '../i18n/dialectName';
import { sideBySide } from '../i18n/format';
import { useDirection } from '../reports/direction';
import { ChapterLine, ChapterList } from './Chapters';
import { minutesLeft, translationFor, withBookmark } from './reading';
import { CheckCard, UnfinishedSheet } from './StoryCheck';
import { StoryHeaderButtons } from './StoryHeaderButtons';
import { COVER_HEIGHT, OverviewHead, OverviewSkeleton } from './StoryOverview';
import { GlossSheet, VocabularyList } from './StoryWords';
import { useBookmark } from './useBookmark';
import { useParagraphScroll } from './useParagraphScroll';
import { useReadingProgress } from './useReadingProgress';
import { useSavedWords } from './useSavedWords';
import { useStoryCheck } from './useStoryCheck';

export { minutesLeft, readingPosition, translationFor } from './reading';

type Mode = 'overview' | 'reading';

/**
 * A story (design notes §1–§3): its overview, then the text. The overview is the cover page: picture, title, level,
 * category, minutes and words, narration, author and tradition, synopsis, Read (or Continue with minutes left) and
 * Listen, the key vocabulary with play and Save, and the check, locked until the story is finished.
 *
 * A story told in both varieties shows the library's Kurmancî/Soranî switch; the other side opens that telling at
 * the top of its cover page (the tellings are not split alike) and becomes the reader's choice. A link to a story
 * of the other variety shows it without changing the choice.
 *
 * The text uses StoryText, in the story's own direction and language (`storyTextStyle`) at the reader's remembered
 * size. The reading position comes from scrolling and is saved at most every ten seconds and on leaving, so the
 * overview can offer "Continue · 3 min left". Touching text never starts audio; Listen buttons and the player bar
 * do.
 *
 * A legend reads as a book of chapters: the overview lists them with read ones ticked, and a sticky line shows the
 * current chapter and opens the list. After the text and its check come reflections, notes and sources. The check
 * is a solo game with the assessment's settings (five untimed questions, text at hand); playing with others opens
 * the setup sheet with this story.
 */
export function StoryReaderScreen({ slug, onExit }: { slug: string; onExit: () => void }): React.JSX.Element {
  const { client, isChild } = useAuth();
  const navigation = useNavigation<RootNavigation>();
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const flow = useDirection();
  const reduceMotion = useReducedMotion();
  const { prefs, update } = useStoryPrefs();
  const bottomInset = useScreenBottomInset(spacing.md);
  const [story, setStory] = useState<StoryDetail | null>(null);
  const [me, setMe] = useState<StoryMe | null>(null);
  const [categories, setCategories] = useState<StoryCategory[] | undefined>(undefined);
  const [error, setError] = useState<ApiError | null>(null);
  const [mode, setMode] = useState<Mode>('overview');
  const [gloss, setGloss] = useState<StoryGlossEntry | null>(null);
  const [setupMode, setSetupMode] = useState<StoryGameMode | null>(null);
  const [translated, setTranslated] = useState<ReadonlySet<number>>(new Set());
  // The end of the text reached in this sitting, before the server has said so.
  const [reachedEnd, setReachedEnd] = useState(false);
  const [continueFrom, setContinueFrom] = useState<number | null>(null);
  // The paragraph being read, for the chapter line, and whether the chapter list is open.
  const [at, setAt] = useState(0);
  const [chaptersOpen, setChaptersOpen] = useState(false);
  // Glossary words already in the reader's vocabulary, asked for only when the story has any.
  const headwords = !!story?.glossary.some((g) => !!g.entryId);
  const { isSaved, toggleSave, saveError, clearSaveError } = useSavedWords(headwords);
  // The other telling being fetched while the switch already shows it, and why the last fetch failed.
  const [switching, setSwitching] = useState<StoryDialect | null>(null);
  const [switchError, setSwitchError] = useState<string | null>(null);
  const { narrator, state: narration } = useNarration(prefs.rate);
  const clips = useClipPlayer();
  const { announce, region } = useAnnouncer();
  const overview = useRef<ScrollView>(null);
  // The paragraph narration is reading through the whole story, followed while the text is open.
  const followed = mode === 'reading' && narration.scope === 'story' ? narration.current?.paragraph : undefined;
  const { scroll, forget, scrollToParagraph, onTextLayout, onParagraphLayout, positionOf } = useParagraphScroll(reduceMotion, followed);
  // The telling on show, for answers that arrive after the page has switched.
  const shown = useRef<{ id: string; slug: string } | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // The reading position and the bookmark, kept in the record of the telling they were written for (unless the
  // switch has moved since).
  const progressSaved = useCallback((id: string, record: StoryMe) => {
    if (shown.current?.id === id) setMe(record);
  }, []);
  const { note: noteProgress, flush } = useReadingProgress(client, story?.id ?? null, progressSaved);
  const bookmarkKept = useCallback((id: string, on: boolean) => {
    if (shown.current?.id === id) setMe((was) => withBookmark(was, on));
  }, []);
  const { bookmarked, toggle: toggleBookmark } = useBookmark(story?.id ?? null, me?.bookmarked ?? false, bookmarkKept);
  const { starting, startError, unfinished, startCheck, resumeUnfinished, dismissUnfinished, resetCheck } = useStoryCheck(
    story,
    prefs.extraTime,
    () => narrator.stop(),
    flush,
  );

  /**
   * Shows a story, from the first load or the switch: everything known of the previous telling (place, open
   * translations, an open sheet) is dropped, and the page opens on the cover at the top.
   */
  const show = useCallback(
    (next: StoryDetail): void => {
      shown.current = { id: next.id, slug: next.slug };
      forget();
      setStory(next);
      setMe(next.me ?? null);
      // A place to continue from, unless it is the first paragraph or the story was read to its end.
      setContinueFrom(next.me && next.me.paragraph > 0 && !next.me.finishedAt ? next.me.paragraph : null);
      setMode('overview');
      setAt(0);
      setReachedEnd(false);
      setTranslated(new Set());
      setGloss(null);
      clearSaveError();
      resetCheck();
      setSetupMode(null);
      setChaptersOpen(false);
    },
    [forget, clearSaveError, resetCheck],
  );

  const load = useCallback(() => {
    setError(null);
    void getStory(client, slug).then((res) => {
      if (!alive.current) return;
      if (res.ok) show(res.data);
      else setError(res.error);
    });
  }, [client, slug, show]);
  useEffect(() => {
    // The address follows the switch (below), so the telling it now names is already here.
    if (shown.current?.slug === slug) return;
    load();
  }, [load, slug]);
  // Returning to the story, above all from its check, re-reads the reader's record (best score, checks today). The
  // first focus is the load itself.
  const refreshMe = useCallback(() => {
    const asked = shown.current;
    if (!asked) return;
    void getStory(client, asked.slug).then((res) => {
      if (res.ok && shown.current?.id === asked.id) setMe(res.data.me ?? null);
    });
  }, [client]);
  const focusedBefore = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (focusedBefore.current) refreshMe();
      focusedBefore.current = true;
    }, [refreshMe]),
  );

  // The category's name for the story's slug; the list is small and cached on the server.
  useEffect(() => {
    let live = true;
    void getCategories(client).then((res) => {
      if (live && res.ok) setCategories(res.data.categories);
    });
    return () => {
      live = false;
    };
  }, [client]);

  // Leaving this screen stops the sound and saves the position.
  useFocusEffect(
    useCallback(
      () => () => {
        narrator.stop();
        flush();
      },
      [narrator, flush],
    ),
  );

  // Each paragraph's recordings for its Listen, and the server's stitched track for the bar.
  const items = useMemo(() => (story ? narrationItems(story.paragraphs, story.audio) : []), [story]);
  const track = useMemo(() => (story?.narration ? narrationTrack(story.narration) : items), [story, items]);
  const listenable = useMemo(() => new Set(items.map((i) => i.paragraph)), [items]);
  // Paragraphs with a character's sentence keep room for the character, so nothing moves when it appears.
  const voiced = useMemo(
    () => new Set(items.filter((i) => narrationLine(story?.paragraphs ?? [], story?.voices, i).voice).map((i) => i.paragraph)),
    [items, story],
  );
  // How many sentences could be recorded, for "n of m recorded" when not all are.
  const recordable = useMemo(() => (story ? story.paragraphs.reduce((n, p) => n + storyAudioSentences(p).length, 0) : 0), [story]);
  const translation = useMemo(() => (story ? translationFor(story, locale) : null), [story, locale]);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>): void => {
    if (!story || mode !== 'reading') return;
    const position = positionOf(e, story.paragraphs.length);
    if (position.paragraph !== at) setAt(position.paragraph);
    if (position.finished) setReachedEnd(true);
    noteProgress(position);
  };

  const startReading = (from: number | null): void => {
    setMode('reading');
    setAt(from ?? 0);
    if (from !== null && from > 0) scrollToParagraph(from);
  };
  const toOverview = (): void => {
    flush();
    narrator.stop();
    setMode('overview');
  };
  // Every way back from the text leads to the overview it was opened from.
  useHardwareBack(mode === 'reading' ? toOverview : null);

  const listenTo = (paragraph: number): void => {
    if (narration.scope === 'paragraph' && narration.paragraph === paragraph) {
      narrator.toggle();
      return;
    }
    narrator.play(items.filter((i) => i.paragraph === paragraph), 'paragraph');
  };
  /** Listen from the overview: the whole story, from the paragraph being read. */
  const listenFrom = (paragraph: number): void => {
    startReading(paragraph);
    const start = track.findIndex((i) => i.paragraph >= paragraph);
    narrator.play(track, 'story', Math.max(0, start));
  };

  /**
   * The switch: opens the same story in the other variety here. The switch moves at once and the telling replaces
   * this one when it arrives, on its own cover page; only then is the choice kept and the address updated. A failed
   * fetch leaves the reader where they were and says so.
   */
  const switchTo = (dialect: StoryDialect): void => {
    const version = story?.versions.find((v) => v.dialect === dialect);
    if (!story || !version || switching || dialect === story.dialect) return;
    flush();
    narrator.stop();
    setSwitching(dialect);
    setSwitchError(null);
    void getStory(client, version.slug).then((res) => {
      if (!alive.current) return;
      setSwitching(null);
      if (!res.ok) {
        setSwitchError(res.error.status === 404 ? t('stories.reader.unavailable') : describeError(res.error, t));
        return;
      }
      update({ dialect });
      show(res.data);
      overview.current?.scrollTo({ y: 0, animated: false });
      navigation.setParams({ slug: res.data.slug });
      announce(`${t(dialectNameKey(dialect))}: ${res.data.title}`);
    });
  };

  const textScale = prefs.textScale;
  const scaleIndex = TEXT_SCALES.indexOf(textScale);
  const resize = (step: 1 | -1): void => {
    const next = TEXT_SCALES[Math.max(0, Math.min(TEXT_SCALES.length - 1, scaleIndex + step))] as TextScale;
    update({ textScale: next });
  };

  if (error || !story) {
    return (
      <GradientBackground>
        <ScreenHeader title={t('stories.title')} onBack={onExit} />
        {error ? (
          error.status === 404 ? (
            <View style={styles.content}>
              <Note icon="story">{t('stories.reader.unavailable')}</Note>
            </View>
          ) : (
            <ErrorRetry message={describeError(error, t)} onRetry={load} />
          )
        ) : (
          <OverviewSkeleton />
        )}
      </GradientBackground>
    );
  }

  const dir = storyTextStyle(story.dialect);
  const props = storyTextProps(story.dialect);
  const finished = !!me?.finishedAt || reachedEnd;
  const share = me?.finishedAt ? 1 : (me?.share ?? 0);
  const left = minutesLeft(story.readingMinutes, share);
  const reading = narration.current;
  // The same story in the other variety, when it has both.
  const otherTelling = story.versions.find((v) => v.dialect !== story.dialect) ?? null;
  const sections = story.sections ?? [];
  // How far the reader has got, for ticking read chapters: this sitting's place, else the server's.
  const readTo = finished ? story.paragraphs.length : Math.max(at, me?.paragraph ?? 0);
  const chapterNow = chapterAt(sections, at);
  // The current sentence's text and speaker, from whichever queue it came.
  const line = reading ? narrationLine(story.paragraphs, story.voices, reading) : undefined;
  // The character faces back toward the Listen it stands after.
  const speaker =
    reading && line?.voice
      ? {
          paragraph: reading.paragraph,
          view: (
            <SpeakingCharacter
              speaker={line.voice.speaker}
              voice={line.voice}
              text={line.text}
              player={narrator.clock}
              playing={narration.playing}
              source={reading.url}
              size={CHARACTER_SIZE.row}
              flip={dir.writingDirection !== 'rtl'}
            />
          ),
        }
      : null;

  // A check is a story game, and a child plays none: a child's account reads stories and is never sent a game.
  const check = isChild ? null : (
    <CheckCard
      me={me}
      unlocked={finished}
      starting={starting}
      error={startError}
      onStart={() => void startCheck()}
    />
  );

  const vocabulary = (
    <VocabularyList
      story={story}
      clips={clips}
      isSaved={isSaved}
      onSave={toggleSave}
      onOpen={setGloss}
      saveColumn={headwords}
      // A save refused from the list shows under it; one refused in the word's sheet shows there.
      error={saveError && !gloss ? saveError.text : null}
    />
  );

  return (
    <GradientBackground>
      {mode === 'reading' ? <SwipeBack onBack={toOverview} /> : null}
      {/* The bar names the place in the app's words; the story's title is in the body in its own script. */}
      <ScreenHeader
        title={t('stories.title')}
        onBack={mode === 'reading' ? toOverview : onExit}
        right={<StoryHeaderButtons sizes={mode === 'reading' ? { index: scaleIndex, onResize: resize } : null} bookmarked={bookmarked} onBookmark={toggleBookmark} />}
      />
      {mode === 'overview' ? (
        <ScrollView ref={overview} contentContainerStyle={[styles.content, { paddingBottom: bottomInset + spacing.lg }]} showsVerticalScrollIndicator={false}>
          <StoryCover slug={story.slug} cover={story.cover} style={styles.cover} radius={radii.lg} />
          {otherTelling ? (
            // One story, two tellings: the library's switch, set to the one on show.
            <View style={styles.variety}>
              <Segmented<StoryDialect>
                options={STORY_DIALECTS}
                value={switching ?? story.dialect}
                onChange={switchTo}
                labelOf={(d) => t(dialectNameKey(d))}
                groupLabel={t('stories.variety')}
              />
              {switchError ? <Note tone="danger" icon="alert">{switchError}</Note> : null}
            </View>
          ) : null}
          {/* Which Kurdish it is shows as a pill, unless the switch already says it. */}
          <OverviewHead story={story} categories={categories} showDialect={!otherTelling} />

          <View style={styles.actions}>
            <ClayButton
              label={continueFrom !== null || (share > 0 && !finished) ? sideBySide([t('stories.overview.continue'), t('stories.overview.minutesLeft', { count: left })], locale) : t('stories.overview.read')}
              icon="book"
              tone="primary"
              size="large"
              onPress={() => startReading(continueFrom)}
            />
            {track.length > 0 ? (
              <ClayButton label={t('stories.overview.listen')} icon="headphones" onPress={() => listenFrom(continueFrom ?? 0)} />
            ) : null}
          </View>

          {sections.length > 0 ? (
            <View style={styles.section}>
              <SectionLabel>{t('stories.reader.chapters')}</SectionLabel>
              <ChapterList story={story} readTo={readTo} here={null} onOpen={(p) => startReading(p)} />
            </View>
          ) : null}

          {vocabulary}
          {check}
          <AboutStory story={story} />
          <StorySources story={story} />

          {isChild ? null : (
            <View style={styles.section}>
              <SectionLabel>{t('stories.library.together')}</SectionLabel>
              <View style={styles.actions}>
                <ClayButton label={t('stories.mode.duo')} icon="person" onPress={() => setSetupMode('duo')} />
                <ClayButton label={t('stories.mode.group')} icon="people" onPress={() => setSetupMode('group')} />
              </View>
            </View>
          )}
        </ScrollView>
      ) : (
        <>
          <ScrollView
            ref={scroll}
            testID="story-text"
            contentContainerStyle={[styles.content, { paddingBottom: bottomInset + spacing.lg }]}
            // The chapter line is the second child, after the title, when the story has chapters.
            stickyHeaderIndices={sections.length > 0 ? [1] : undefined}
            showsVerticalScrollIndicator={false}
            onScroll={onScroll}
            scrollEventThrottle={100}
          >
            <View style={styles.readingHead}>
              <Text {...props} style={[styles.readingTitle, { color: colors.textPrimary }, dir]} numberOfLines={1} accessibilityRole="header">
                {story.title}
              </Text>
              <Text style={[styles.readingMeta, { color: colors.textSecondary }]}>
                {finished ? t('stories.library.finished') : t('stories.overview.minutesLeft', { count: left })}
              </Text>
            </View>
            {sections.length > 0 ? (
              // Stays at the top while the text scrolls under it, so the current place is a glance away.
              <View style={[styles.chapterSticky, { backgroundColor: colors.background }]}>
                <ChapterLine story={story} chapter={chapterNow} readTo={readTo} onOpen={() => setChaptersOpen(true)} />
              </View>
            ) : null}
            {continueFrom !== null ? (
              <Pressable
                onPress={() => {
                  scrollToParagraph(continueFrom);
                  setContinueFrom(null);
                }}
                accessibilityRole="button"
                style={({ pressed }) => [styles.continueChip, { flexDirection: flow.row, backgroundColor: colors.controlTrack, opacity: pressed ? pressedDim : 1 }]}
              >
                <Icon name="move-down" size={16} color={colors.primary} grows />
                <Text style={[styles.continueChipText, { color: colors.primary }]}>{t('stories.reader.continueFrom', { n: continueFrom + 1 })}</Text>
              </Pressable>
            ) : null}

            <View onLayout={(e) => onTextLayout(e.nativeEvent.layout.y)}>
              <StoryText
                story={story}
                fontSize={Math.round(STORY_BODY_SIZE * textScale)}
                current={narration.current ? { paragraph: narration.current.paragraph, sentence: narration.current.sentence } : null}
                onGloss={setGloss}
                listenable={listenable}
                listening={narration.scope === 'paragraph' ? narration.paragraph : null}
                playing={narration.playing}
                onListen={listenTo}
                onReplay={narration.scope ? () => narrator.replay() : undefined}
                voiced={voiced}
                speaker={speaker}
                translation={translation}
                translated={translated}
                onToggleTranslation={(p) =>
                  setTranslated((was) => {
                    const next = new Set(was);
                    if (next.has(p)) next.delete(p);
                    else next.add(p);
                    return next;
                  })
                }
                onParagraphLayout={onParagraphLayout}
              />
            </View>

            <View style={styles.end}>
              <Text style={[styles.endText, { color: colors.textSecondary }]}>{t('stories.reader.finished')}</Text>
              {check}
              <Reflections story={story} />
              <AboutStory story={story} />
              <StorySources story={story} />
              {vocabulary}
              <ClayButton label={t('stories.reader.overview')} variant="outline" icon="story" onPress={toOverview} />
            </View>
          </ScrollView>
          {track.length > 0 ? (
            <View style={[styles.player, { paddingBottom: Math.max(bottomInset, spacing.sm) }]}>
              <NarrationBar
                narrator={narrator}
                state={narration}
                items={track}
                rate={prefs.rate}
                onRate={(rate) => update({ rate })}
                speaker={narration.scope === 'story' && line?.voice ? characterName(line.voice.speaker, locale) : null}
                recorded={story.narration && !story.narration.complete ? { recorded: story.narration.sentences.length, total: recordable } : null}
              />
            </View>
          ) : null}
        </>
      )}

      <SheetSlot>
        {chaptersOpen ? (
          <Sheet title={t('stories.reader.chapters')} onClose={() => setChaptersOpen(false)}>
            <ChapterList
              story={story}
              readTo={readTo}
              here={chapterNow}
              onOpen={(p) => {
                setChaptersOpen(false);
                setAt(p);
                scrollToParagraph(p);
              }}
            />
          </Sheet>
        ) : null}
      </SheetSlot>

      <SheetSlot>
        {gloss ? (
          <GlossSheet
            entry={gloss}
            story={story}
            clips={clips}
            saved={isSaved(gloss.entryId)}
            onSave={gloss.entryId ? () => toggleSave(gloss.entryId!) : undefined}
            error={saveError && saveError.entryId === gloss.entryId ? saveError.text : null}
            onClose={() => {
              setGloss(null);
              clearSaveError();
            }}
          />
        ) : null}
      </SheetSlot>

      <SheetSlot>
        {setupMode ? (
          <SetupSheet
            dialect={story.dialect}
            stories={[story]}
            story={story}
            initialMode={setupMode}
            onClose={() => setSetupMode(null)}
            onCreated={(view) => {
              setSetupMode(null);
              narrator.stop();
              navigation.navigate('StoryGame', { id: view.id });
            }}
          />
        ) : null}
      </SheetSlot>

      <SheetSlot>
        {unfinished ? (
          <UnfinishedSheet starting={starting} onContinue={resumeUnfinished} onStartAgain={() => void startCheck(true)} onClose={dismissUnfinished} />
        ) : null}
      </SheetSlot>
      {region}
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  content: { ...COLUMN, padding: spacing.lg, gap: spacing.lg },
  cover: { width: '100%', height: COVER_HEIGHT },
  chapterSticky: { marginVertical: -spacing.sm, paddingVertical: spacing.sm },
  variety: { gap: spacing.sm },
  actions: { gap: spacing.sm },
  section: { gap: spacing.sm },
  readingHead: { gap: 2 },
  readingTitle: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  readingMeta: { fontSize: typography.sizes.text },
  continueChip: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minHeight: MIN_TOUCH_TARGET, borderRadius: radii.pill, paddingHorizontal: spacing.md },
  continueChipText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  end: { gap: spacing.lg, paddingTop: spacing.md },
  endText: { fontSize: typography.sizes.text, textAlign: 'center', fontStyle: 'italic' },
  player: { paddingHorizontal: spacing.md, paddingTop: spacing.xs },
});
