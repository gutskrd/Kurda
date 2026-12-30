import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, type NativeSyntheticEvent, type TextInputSelectionChangeEventData } from 'react-native';
import { ScrollView } from '../theme/Scroll';
import { Text, TextInput } from '../theme/Text';
import { Pressable } from '../theme/Pressable';
import { Icon } from '../theme/Icon';
import { PressableScale, heldDim } from '../theme/MotionParts';
import {
  BACKTICK_WAIT_MS,
  compareTyping,
  displayTarget,
  type RaceLength,
  type TypingDialect,
} from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { haptic } from '../feedback/haptics';
import { playSound } from '../feedback/sounds';
import { describeError } from '../api/errors';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { KeyboardFollow } from '../theme/KeyboardFollow';
import { ClayButton, Segmented } from '../theme/glass';
import { TileButton } from '../theme/Tile';
import { Stopwatch } from '../games/GameClock';
import { GameFront } from '../games/GameFront';
import { PersonalBest } from '../games/PersonalBest';
import { RoundNote, RoundPlayed, useDailyRound } from '../games/dailyRound';
import { radii, spacing, typography } from '../theme/tokens';
import { display } from '../theme/fonts';
import { useTheme } from '../theme/ThemeProvider';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { GameGround } from '../games/GameGround';
import { OnPaper, Piece } from '../games/pieces';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { HeaderButton } from '../navigation/HeaderButton';
import { KeyboardGuide } from '../keyboard/KeyboardGuide';
import { KeyboardSettingsSheet } from '../keyboard/KeyboardSettings';
import { GUIDE_AFTER_MISSES } from '../keyboard/guide';
import { keyboardPrefs, useKeyboardPrefs } from '../keyboard/prefs';
import { useDirection } from '../reports/direction';
import { leftResults, reportGameFinished } from '../feedback/gameFinished';
import { applyTypingChange } from './input';
import { RaceSource } from './RaceSource';
import { RaceText } from './RaceText';
import { finishRace, startRace, type RaceGame, type RaceResult } from './raceApi';
import { dialectNameKey } from '../i18n/dialectName';
import { formatNumber, sideBySide } from '../i18n/format';
import { useQuietInvites } from '../play/quietInvites';

const LENGTHS: readonly RaceLength[] = [1, 2, 3];

const LENGTH_KEY: Record<RaceLength, TranslationKey> = {
  1: 'games.race.short',
  2: 'games.race.medium',
  3: 'games.race.long',
};

const DIALECTS: readonly TypingDialect[] = ['kurmanci', 'sorani'];

/** Tenths, as the clock and the results show speed and time, with the reader's own decimal mark. */
const TENTHS: Intl.NumberFormatOptions = { minimumFractionDigits: 1, maximumFractionDigits: 1 };
/** A share as a whole percentage, in the reader's own digits and sign. */
const PERCENT: Intl.NumberFormatOptions = { style: 'percent', maximumFractionDigits: 0 };

/** The API takes up to this much typing; the field never holds more. */
const API_MAX_TYPED = 4000;

/**
 * Typing Race: type a Kurdish text against the clock. A solo time trial with no lobby or invite. The server
 * measures speed from when it handed the text over, so the on-screen timer is never sent. It earns no XP; the
 * result shows speed, accuracy and time, with one line on where XP comes from.
 *
 * The text is drawn word by word and coloured as you type, under an invisible field the keyboard types into. The
 * field's cursor is pinned to the end and every change is read as a keystroke at the end (input.ts), so taps, the
 * iPhone's space-bar trackpad or a long press cannot insert a letter mid-text. It has no menu, autocorrect,
 * suggestions or paste.
 *
 * Typing is compared word by word with `@kurda/shared` compareTyping, so a missed letter costs only that letter,
 * in the accent mode the racer chose, which the server stores with the race.
 */
export function RaceScreen({ onExit }: { onExit: () => void }): React.JSX.Element {
  const { client } = useAuth();
  const { colors } = useTheme();
  const dir = useDirection();
  const { t, locale } = useI18n();
  const reduceMotion = useReducedMotion();
  const [prefs, setPrefs, prefsReady] = useKeyboardPrefs();

  const [game, setGame] = useState<RaceGame | null>(null);
  const [length, setLength] = useState<RaceLength>(1);
  const [typed, setTyped] = useState('');
  const [result, setResult] = useState<RaceResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [finishing, setFinishing] = useState(false);
  // The server says this race is already over: it cannot be finished again, only raced anew.
  const [over, setOver] = useState(false);
  /** When the text appeared here, by this phone's clock. */
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const inputRef = useRef<TextInput>(null);
  const scrollRef = useRef<ScrollView>(null);
  const typeAreaY = useRef(0);
  // A finish already on its way: auto-finish and "Give up" must not both send one.
  const finishingRef = useRef(false);
  // Set when "Start" opened the guide, so closing it starts the race.
  const startAfterGuide = useRef(false);

  // The variety to race in: the last one chosen here, else the one the app is read in.
  const dialect: TypingDialect = prefs.raceDialect ?? (locale === 'ckb' ? 'sorani' : 'kurmanci');
  const raceDialect = game?.dialect ?? dialect;
  const shown = useMemo(
    () => (game ? displayTarget(game.text.body, game.accentMode, game.dialect) : ''),
    [game],
  );
  const length_ = useMemo(() => [...shown].length, [shown]);
  const maxTyped = Math.min(API_MAX_TYPED, 2 * length_ + 160);
  const comparison = useMemo(
    () =>
      game
        ? compareTyping(game.text.body, typed, game.accentMode, {
            dialect: game.dialect,
          })
        : null,
    [game, typed],
  );
  const progress = length_ === 0 || !comparison ? 0 : Math.min(comparison.caret / length_, 1);
  // The invite banner would sit over the clock and the text while racing.
  useQuietInvites(game !== null && result === null && !over);

  const round = useDailyRound('race', { over: result !== null });
  const { refused } = round;
  const start = useCallback(async () => {
    if (starting) return;
    // The first Kurmancî race on this device starts with the keyboard guide, before the clock (which starts when
    // the server hands over the text).
    if (dialect === 'kurmanci' && prefsReady && !prefs.guideShown) {
      setPrefs({ guideShown: true });
      startAfterGuide.current = true;
      setGuideOpen(true);
      return;
    }
    haptic('tap');
    setStarting(true);
    setError(null);
    setNotice(null);
    // The rating box belonged to the results this replaces.
    leftResults();
    // Clear the previous race first, so nothing typed while the next text loads lands in it and its clock stops.
    setGame(null);
    setResult(null);
    setOver(false);
    setTyped('');
    setStartedAt(null);
    finishingRef.current = false;
    // The current mode, not this render's: "Make accents forgiving" in the guide changes it and starts the race
    // in one tap.
    const res = await startRace(client, { length, dialect, accentMode: keyboardPrefs.current.accentMode });
    setStarting(false);
    if (res.ok) {
      setGame(res.data);
      setStartedAt(Date.now());
    } else if (!refused(res.error)) {
      setError(res.error.code === 'EMPTY_RACE_POOL' ? t('games.race.emptyPool') : describeError(res.error, t));
    }
  }, [starting, dialect, prefsReady, prefs.guideShown, setPrefs, client, length, refused, t]);

  /*
   * The clock is running when the text appears, so the field takes focus as soon as it exists, which also opens
   * the keyboard; it refocuses when a failed finish lets the racer type again.
   */
  useEffect(() => {
    if (game && !result && !finishing) inputRef.current?.focus();
  }, [game, result, finishing]);

  // A sheet over the race took the keyboard while the clock runs: give it back once the sheet has finished leaving.
  const racing = !!game && !result;
  const refocus = () => {
    if (racing) setTimeout(() => inputRef.current?.focus(), 350);
  };

  const closeGuide = () => {
    setGuideOpen(false);
    if (startAfterGuide.current) {
      startAfterGuide.current = false;
      void start();
    } else refocus();
  };

  const finish = useCallback(
    async (gaveUp: boolean) => {
      if (!game || result || finishingRef.current) return;
      finishingRef.current = true;
      setFinishing(true);
      setError(null);
      const res = await finishRace(client, game.id, typed);
      setFinishing(false);
      if (res.ok) {
        setResult(res.data);
        inputRef.current?.blur();
        // A personal best is earned: heard and felt as a reward, once, as it is shown.
        if (res.data.personalBest && !res.data.implausible) {
          haptic('celebrate');
          playSound('reward');
        } else playSound('round');
        reportGameFinished({
          moment: res.data.personalBest && !res.data.implausible ? 'personal_best' : 'other',
          gaveUp: gaveUp || res.data.implausible,
        });
      } else {
        // Shown in the race itself, where the racer is looking, and the race can be finished again.
        finishingRef.current = false;
        if (res.error.code === 'ALREADY_FINISHED') setOver(true);
        setError(
          res.error.code === 'ALREADY_FINISHED' ? t('games.race.alreadyOver') : describeError(res.error, t),
        );
      }
    },
    [client, game, typed, result, t],
  );

  // Reaching the end finishes the race without a button. Not while an accent is being composed, and a last letter
  // a backtick may still accent waits a moment.
  useEffect(() => {
    if (!game || result || !comparison) return;
    if (comparison.done) {
      void finish(false);
      return;
    }
    if (comparison.awaitingBacktick && comparison.caret >= length_ - 1) {
      const timer = setTimeout(() => void finish(false), BACKTICK_WAIT_MS);
      return () => clearTimeout(timer);
    }
  }, [comparison, game, result, finish, length_]);

  const onChangeText = (next: string) => {
    if (!game || result) return;
    const change = applyTypingChange(typed, next, { backtick: true, maxLength: maxTyped });
    setNotice(change.pasted ? t('games.race.noPaste') : null);
    setTyped(change.typed);
  };

  // The cursor goes back to the end whenever anything moves it.
  const onSelectionChange = (e: NativeSyntheticEvent<TextInputSelectionChangeEventData>) => {
    const { start: s, end } = e.nativeEvent.selection;
    if (s !== typed.length || end !== typed.length) inputRef.current?.setSelection?.(typed.length, typed.length);
  };

  // Keep the line being typed in sight above the keyboard.
  const onCaretLine = useCallback(
    (y: number) => {
      scrollRef.current?.scrollTo({ y: Math.max(0, typeAreaY.current + y - 48), animated: !reduceMotion });
    },
    [reduceMotion],
  );

  const accentTrouble = !!result && result.accentMisses >= GUIDE_AFTER_MISSES;

  const sheets = (
    <>
      <KeyboardSettingsSheet
        visible={settingsOpen}
        dialect={raceDialect}
        midRace={!!game && !result}
        onClose={() => {
          setSettingsOpen(false);
          refocus();
        }}
      />
      <KeyboardGuide visible={guideOpen} dialect={raceDialect} onClose={closeGuide} />
    </>
  );
  const keys = <HeaderButton icon="keyboard" label={t('keyboard.settings.title')} onPress={() => setSettingsOpen(true)} />;

  if (!game) {
    return (
      <GameFront
        game="race"
        title={t('games.race.name')}
        line={t('games.card.race')}
        how={[t('games.race.intro')]}
        action={keys}
        onBack={onExit}
        testID="game-front"
        foot={round.spent ? null : <TileButton label={t('games.race.start')} busy={starting} onPress={() => void start()} />}
        sheets={sheets}
      >
        {round.spent ? (
          <RoundPlayed round={round} />
        ) : (
          <>
            <Segmented<TypingDialect>
              options={DIALECTS}
              value={dialect}
              onChange={(d) => setPrefs({ raceDialect: d })}
              labelOf={(d) => t(dialectNameKey(d))}
              groupLabel={t('games.race.textIn')}
            />
            <Segmented<string>
              options={LENGTHS.map(String)}
              value={String(length)}
              onChange={(v) => setLength(Number(v) as RaceLength)}
              labelOf={(v) => t(LENGTH_KEY[Number(v) as RaceLength])}
              groupLabel={t('games.race.length')}
            />
            <RoundNote round={round} />
          </>
        )}
        {error ? (
          <Text style={[styles.error, { color: colors.danger }]} accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : null}
      </GameFront>
    );
  }

  if (result) {
    return (
      <GameFront
        game="race"
        title={t(result.implausible ? 'games.race.notScored' : result.perfect ? 'games.race.perfect' : 'games.race.finished')}
        // Said out loud rather than a silent zero: whoever meets this has probably got round the typing box, and a bare 0 looks broken.
        line={result.implausible ? t('games.race.refused') : null}
        onBack={onExit}
        leading="close"
        testID="game-end"
        foot={
          <>
            {round.spent ? null : <TileButton label={t('games.race.again')} busy={starting} onPress={() => void start()} />}
            <ClayButton label={t('common.done')} tone="neutral" size="large" onPress={onExit} />
          </>
        }
        sheets={sheets}
      >
        <Result result={result} dialect={raceDialect} accentTrouble={accentTrouble} onGuide={() => setGuideOpen(true)} />
        {round.spent ? <RoundPlayed round={round} small /> : null}
        {/* What was typed, with what was missed in it. */}
        <Piece radius={radii.lg} faceStyle={styles.typedArea}>
          <OnPaper>
            <RaceText text={shown} dialect={raceDialect} comparison={comparison} finished />
          </OnPaper>
        </Piece>
      </GameFront>
    );
  }

  return (
    <GameGround game="race">
      <KeyboardFollow>
        <ScreenHeader
          leading="close"
          onBack={onExit}
          right={
            <View style={[styles.bar, { flexDirection: dir.row }]}>
              <HeaderButton icon="keyboard" label={t('keyboard.settings.title')} onPress={() => setSettingsOpen(true)} />
              {over || comparison?.done ? null : <HeaderButton icon="flag" label={t('games.race.giveUp')} onPress={() => void finish(true)} />}
            </View>
          }
        />

          <View style={styles.flex}>
            <View style={[styles.stats, { flexDirection: dir.row }]}>
              <Stopwatch since={startedAt} />
              <View
                style={[styles.track, { backgroundColor: colors.meterTrack }]}
                accessibilityRole="progressbar"
                accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}
              >
                <View style={[styles.trackFill, { backgroundColor: colors.primary, width: `${progress * 100}%` }, dir.rtl && styles.trackFillEnd]} />
              </View>
            </View>
            <RaceSource text={game.text} />

            <ScrollView
              ref={scrollRef}
              contentContainerStyle={styles.raceContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {/* The way back to typing when the keyboard went away — by touch and by a screen reader. */}
              <Pressable
                onPress={() => inputRef.current?.focus()}
                onLayout={(e) => {
                  typeAreaY.current = e.nativeEvent.layout.y;
                }}
                accessibilityRole="button"
                accessibilityLabel={t('games.race.tapToType')}
                focusable={false}
                style={({ pressed }) => pressed && heldDim}
              >
                <Piece radius={radii.xl} lip={6} faceStyle={styles.typeArea}>
                  <OnPaper>
                    <RaceText
                      text={shown}
                      dialect={raceDialect}
                      comparison={comparison}
                      finished={false}
                      onCaretLine={onCaretLine}
                    />

                    {/*
                      The invisible field the keyboard types into. It takes no touches (the area does, and focuses
                      it), and its cursor is pinned to the end for gestures that move it without a tap.
                    */}
                    <TextInput
                      ref={inputRef}
                      value={typed}
                      onChangeText={onChangeText}
                      selection={{ start: typed.length, end: typed.length }}
                      onSelectionChange={onSelectionChange}
                      editable={!finishing}
                      contextMenuHidden
                      autoCapitalize="none"
                      autoCorrect={false}
                      autoComplete="off"
                      spellCheck={false}
                      importantForAutofill="no"
                      textContentType="none"
                      submitBehavior="submit"
                      caretHidden
                      accessibilityLabel={t('games.race.typeTheText')}
                      pointerEvents="none"
                      style={[styles.capture, raceDialect === 'sorani' && styles.captureRtl]}
                    />
                  </OnPaper>
                </Piece>
              </Pressable>

              {notice ? (
                <Text style={[styles.notice, { color: colors.textSecondary }]} accessibilityLiveRegion="polite">
                  {notice}
                </Text>
              ) : null}
              {error ? (
                <Text style={[styles.error, { color: colors.danger }]} accessibilityLiveRegion="assertive">
                  {error}
                </Text>
              ) : null}

              {over && round.spent ? (
                <RoundPlayed round={round} />
              ) : over ? (
                <TileButton label={t('games.race.again')} busy={starting} onPress={() => void start()} />
              ) : comparison?.done ? (
                // The text is all typed: scoring it, or retrying when that failed.
                <TileButton label={error ? t('common.retry') : t('games.race.scoring')} busy={finishing} onPress={() => void finish(false)} />
              ) : null}
            </ScrollView>
          </View>
      </KeyboardFollow>

      {sheets}
    </GameGround>
  );
}

/** What the race came to: the three figures, the player's own best, and the letters it was missed on. */
function Result({
  result,
  dialect,
  accentTrouble,
  onGuide,
}: {
  result: RaceResult;
  dialect: TypingDialect;
  accentTrouble: boolean;
  onGuide: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const keyboardTitle = dialect === 'sorani' ? 'keyboard.guide.titleSorani' : 'keyboard.guide.title';
  // The run to beat, shown after a race that did not beat it.
  const toBeat = result.personalBest || result.implausible ? null : result.best;
  return (
    <>
      {result.personalBest && !result.implausible ? <PersonalBest /> : null}
      <View style={[styles.figures, { flexDirection: dir.row }]}>
        <Figure value={formatNumber(result.wpm, locale, TENTHS)} label={t('games.race.wpm')} />
        <Figure value={formatNumber(result.accuracy, locale, PERCENT)} label={t('games.race.accuracy')} />
        <Figure value={t('games.party.seconds', { count: formatNumber(result.elapsedMs / 1000, locale, TENTHS) })} label={t('games.race.time')} />
      </View>
      {toBeat ? (
        <Text style={[styles.accents, { color: colors.textSecondary }]}>
          {t('games.best', { score: sideBySide([formatNumber(toBeat.wpm, locale, TENTHS), formatNumber(toBeat.accuracy, locale, PERCENT)], locale) })}
        </Text>
      ) : null}
      {result.accented > 0 && result.accentMode !== 'hidden' ? (
        <Text style={[styles.accents, { color: colors.textSecondary }]}>
          {t('games.race.accents', { right: result.accented - result.accentMisses, total: result.accented })}
        </Text>
      ) : null}
      <Text style={[styles.accents, { color: colors.textSecondary }]}>{t('games.noXpAlone')}</Text>
      {accentTrouble ? (
        <PressableScale
          onPress={onGuide}
          accessibilityRole="button"
          accessibilityLabel={t(keyboardTitle)}
          style={[styles.nudge, { flexDirection: dir.row, backgroundColor: colors.glassFill }]}
        >
          <Icon name="keyboard" size={24} color={colors.textPrimary} />
          <Text style={[styles.nudgeText, dir.text, { color: colors.textPrimary }]}>{t(keyboardTitle)}</Text>
          <Icon name="chevron-right" size={18} color={colors.textSecondary} style={dir.flip} grows />
        </PressableScale>
      ) : null}
    </>
  );
}

function Figure({ value, label }: { value: string; label: string }): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <View style={styles.figure}>
      {/* A figure, not something to press: in the page's ink. */}
      <Text style={[styles.figureValue, { color: colors.textPrimary }]}>{value}</Text>
      <Text style={[styles.figureLabel, { color: colors.textSecondary }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
  raceContent: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl, gap: spacing.md },
  error: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, textAlign: 'center' },
  notice: { fontSize: typography.sizes.text, textAlign: 'center' },
  stats: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  track: { flex: 1, height: 6, borderRadius: radii.pill, overflow: 'hidden' },
  trackFill: { height: 6, borderRadius: radii.pill },
  trackFillEnd: { alignSelf: 'flex-end' },
  typeArea: { padding: spacing.md, minHeight: 160 },
  // What was typed, on the page that ends the race, is as tall as it is.
  typedArea: { padding: spacing.md },
  // Full-bleed and invisible: it takes the keystrokes, the text above is read.
  capture: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: 0, color: 'transparent', minHeight: MIN_TOUCH_TARGET },
  captureRtl: { writingDirection: 'rtl' },
  figures: { alignSelf: 'stretch', gap: spacing.sm },
  // Three across; a long label takes a second line.
  figure: { flex: 1, alignItems: 'center' },
  figureValue: { ...display(typography.sizes.title) },
  figureLabel: { fontSize: typography.sizes.text, marginTop: 2, textAlign: 'center' },
  accents: { fontSize: typography.sizes.text, textAlign: 'center' },
  nudge: { alignItems: 'center', gap: spacing.md, borderRadius: radii.lg, padding: spacing.md },
  nudgeText: { flex: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, lineHeight: 22 },
});
