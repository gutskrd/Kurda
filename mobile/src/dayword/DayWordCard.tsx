import { useCallback, useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { dayCardColors, dayWordChoices, dayWordKurdish, type DayCardColors, type DayWordId, type RojItem } from '@kurda/shared';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useAccountGate } from '../auth/AccountGate';
import { useAuth } from '../auth/AuthContext';
import { haptic } from '../feedback/haptics';
import { feelVerdict } from '../feedback/verdict';
import { useI18n } from '../i18n/I18nContext';
import { formatNumber } from '../i18n/format';
import { useCourseDialect } from '../learn/courseDialect';
import type { RootNavigation } from '../navigation/rootStack';
import { useClosedHere, useParentalOff } from '../parental/supervision';
import { Avatar } from '../profile/Avatar';
import { useAccountHeld } from '../reports/HeldNotice';
import { useDirection } from '../reports/direction';
import { useRoj } from '../roj/store';
import { Icon } from '../theme/Icon';
import { PressableScale, Rise } from '../theme/MotionParts';
import { Pressable } from '../theme/Pressable';
import { pressedDim } from '../theme/motion';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { useSteady } from '../theme/useSteady';
import { fontScaleCap, radii, spacing, typography } from '../theme/tokens';
import { CardButton } from './CardButton';
import { DayThing } from './DayThing';
import { WordSheet, type ShownWord } from './WordSheet';
import { meaningOf, spokenIn } from './meaning';
import { useDayWordVoice } from './sound';
import { useDayWords, useMeetToday } from './store';

/**
 * The day's word on Home: one card in the word's own colour with the thing, its Kurdish name and its meaning in plain
 * sight, to hear and to find in your own day. On some days an earlier word asks first which of three things it is; one
 * tap answers it, and the day's word takes its place on the same card.
 */

const PAD = spacing.md;
const THING = 124;
/** How long the right thing stays marked before today's word takes the card. */
const SHOWN_MS = 1500;
/** The word is said once the chime of a right answer has passed. */
const SAID_AFTER_MS = 350;
const FACES_MOST = 3;
const FACE = 34;
const CHOICE_GAP = spacing.sm;
/** What a thing to choose stands on: the card's own colour, lifted. */
const TILE = { light: 'rgba(255, 255, 255, 0.62)', dark: 'rgba(255, 255, 255, 0.12)' } as const;

/** Says a word, or nothing where nobody has recorded it. */
type Say = (() => void) | undefined;

interface Question {
  word: DayWordId;
  choices: readonly DayWordId[];
  picked: DayWordId | null;
}

export function DayWordCard(): React.JSX.Element | null {
  const words = useDayWords();
  const { t, locale } = useI18n();
  const { scheme } = useTheme();
  const dir = useDirection();
  const dialect = useCourseDialect();
  const navigation = useNavigation<RootNavigation>();
  const voice = useDayWordVoice();
  const { ready, today, word, met, ask, answer } = words;
  const [shown, setShown] = useState<ShownWord | null>(null);

  // A question answered stays on the card for a moment, though the store has already put it away.
  const [answered, setAnswered] = useState<Question | null>(null);
  // Taking a question's place, today's word arrives; found on the card, it is simply there.
  const [arrives, setArrives] = useState(false);
  const question = useMemo<Question | null>(
    () => answered ?? (ask ? { word: ask, choices: dayWordChoices(ask, today, met), picked: null } : null),
    [answered, ask, today, met],
  );
  useMeetToday(words, answered !== null);
  const say = useSteady((id: DayWordId) => voice.say(id)?.());
  const tellToday = useSteady(() => AccessibilityInfo.announceForAccessibility?.(`${t('dictionary.wordOfDay')}: ${dayWordKurdish(word, dialect)}, ${meaningOf(word, locale, dialect)}`));
  useEffect(() => {
    if (!answered) return undefined;
    const speaking = setTimeout(() => say(answered.word), SAID_AFTER_MS);
    const over = setTimeout(() => {
      setAnswered(null);
      setArrives(true);
      tellToday();
    }, SHOWN_MS);
    return () => {
      clearTimeout(speaking);
      clearTimeout(over);
    };
  }, [answered, say, tellToday]);
  const pick = useCallback(
    (picked: DayWordId) => {
      if (!question || question.picked) return;
      const right = picked === question.word;
      // Not knowing is no mistake here: the right thing simply shows itself.
      if (right) feelVerdict(true);
      else haptic('tap');
      setAnswered({ ...question, picked });
      answer(question.word, right);
    },
    [question, answer],
  );

  const colors = dayCardColors(question ? null : word, scheme === 'dark');
  return (
    <View>
      <View testID="day-word" style={[styles.card, { backgroundColor: colors.sheet }]}>
        <View style={[styles.head, { flexDirection: dir.row }]}>
          <Text
            accessibilityRole="header"
            maxFontSizeMultiplier={fontScaleCap.fixedBox}
            style={[styles.title, dir.text, { color: colors.quiet }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.8}
          >
            {t(ready && question ? 'dayWord.which' : 'dictionary.wordOfDay')}
          </Text>
          {met.length > 0 ? (
            <Pressable
              onPress={() => navigation.navigate('MyWords')}
              accessibilityRole="button"
              accessibilityLabel={`${t('dayWord.mine')}, ${formatNumber(met.length, locale)}`}
              testID="day-word-mine"
              reach="open"
              style={({ pressed }) => [styles.mine, { flexDirection: dir.row }, pressed && { opacity: pressedDim }]}
            >
              <Text maxFontSizeMultiplier={fontScaleCap.fixedBox} style={[styles.mineText, { color: colors.quiet }]} numberOfLines={1}>
                {t('dayWord.mine')}
              </Text>
              <Text maxFontSizeMultiplier={fontScaleCap.fixedBox} style={[styles.mineText, styles.count, { color: colors.ink }]}>
                {formatNumber(met.length, locale)}
              </Text>
              <Icon name={dir.rtl ? 'chevron-left' : 'chevron-right'} size={16} color={colors.quiet} />
            </Pressable>
          ) : null}
        </View>
        {!ready ? null : question ? (
          <Asking question={question} say={voice.say(question.word)} colors={colors} onPick={pick} />
        ) : (
          <Today key={word} arrives={arrives} word={word} say={voice.say(word)} colors={colors} onOpen={() => setShown({ word, metOn: met.find((m) => m.word === word)?.metOn ?? today })} />
        )}
      </View>
      <WordSheet shown={shown} voice={voice} onClose={() => setShown(null)} />
    </View>
  );
}

const wordOf = (item: RojItem): string | null => item.layers.word?.id ?? null;

/** Today's word: a tap on it says it and opens it large; under it, hearing it and finding it in your own day. */
function Today({ word, arrives, say, colors, onOpen }: { word: DayWordId; arrives: boolean; say: Say; colors: DayCardColors; onOpen: () => void }): React.JSX.Element {
  const navigation = useNavigation<RootNavigation>();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const dialect = useCourseDialect();
  const { user, isChild } = useAuth();
  const { own, friends } = useRoj();
  const { require } = useAccountGate();
  const held = useAccountHeld();
  const off = useParentalOff('posts');
  const closed = useClosedHere('posts') !== null;
  const [hops, setHops] = useState(0);
  const name = dayWordKurdish(word, dialect);
  const meaning = meaningOf(word, locale, dialect);
  const mine = own.find((item) => wordOf(item) === word) ?? null;
  const found = friends
    .map((day) => ({ user: day.user, item: day.items.find((item) => wordOf(item) === word) }))
    .filter((d) => d.item !== undefined)
    .slice(0, FACES_MOST);
  const mayFind = !isChild && !off && !closed && !held;

  const hear = (): void => {
    setHops((n) => n + 1);
    say?.();
  };
  const open = (): void => {
    hear();
    onOpen();
  };

  return (
    <Rise delay={arrives ? 0 : null}>
      <View style={[styles.row, { flexDirection: dir.row }]}>
        <PressableScale onPress={open} accessibilityRole="button" accessibilityLabel={`${name}, ${meaning}`} accessibilityLanguage={spokenIn(dialect)} testID="day-word-thing">
          <DayThing word={word} size={THING} hops={hops} />
        </PressableScale>
        <View style={styles.side}>
          <Pressable onPress={open} reach="none" accessible={false} importantForAccessibility="no-hide-descendants" testID="day-word-name" style={({ pressed }) => pressed && { opacity: pressedDim }}>
            <Text maxFontSizeMultiplier={fontScaleCap.page} style={[styles.word, dir.text, { color: colors.ink }]} accessibilityLanguage={spokenIn(dialect)} adjustsFontSizeToFit numberOfLines={1}>
              {name}
            </Text>
            <Text maxFontSizeMultiplier={fontScaleCap.page} style={[styles.meaning, dir.text, { color: colors.quiet }]} numberOfLines={2}>
              {meaning}
            </Text>
          </Pressable>
          {found.length > 0 ? (
            <View style={[styles.faces, { flexDirection: dir.row }]}>
              {found.map(({ user: friend, item }) => {
                const who = friend.displayName || friend.username;
                return (
                  <Pressable
                    key={friend.id}
                    onPress={() => navigation.navigate('Roj', { userId: friend.id, itemId: item!.id })}
                    accessibilityRole="button"
                    accessibilityLabel={t('dayWord.foundBy', { name: who })}
                    testID={`day-word-found-${friend.id}`}
                    style={({ pressed }) => [styles.face, pressed && { opacity: pressedDim }]}
                  >
                    <Avatar name={who} photoUrl={friend.avatarUrl} size={FACE} />
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </View>
      </View>
      {say || mine || mayFind ? (
        <View style={[styles.actions, { flexDirection: dir.row }]}>
          {/* Alone, hearing it has the whole width and says so. */}
          {say ? <CardButton icon="speaker" label={t('roj.hearWord')} bare={mayFind || mine !== null} ink={colors.ink} onPress={hear} testID="day-word-say" /> : null}
          {mine ? (
            <CardButton label={t('dayWord.found')} icon="check" ink={colors.ink} onPress={() => navigation.navigate('Roj', { userId: user?.id, itemId: mine.id })} testID="day-word-yours" />
          ) : mayFind ? (
            <CardButton
              label={t('postCamera.take')}
              icon="camera"
              ink={colors.ink}
              onPress={() => {
                if (require('post')) navigation.navigate('RojMake', { word });
              }}
              testID="day-word-find"
            />
          ) : null}
        </View>
      ) : null}
    </Rise>
  );
}

/** An earlier word, and the three things it may be. The right one is marked whichever was tapped. */
function Asking({ question, say, colors, onPick }: { question: Question; say: Say; colors: DayCardColors; onPick: (word: DayWordId) => void }): React.JSX.Element {
  const { word, choices, picked } = question;
  const { t, locale } = useI18n();
  const { colors: theme, scheme } = useTheme();
  const dir = useDirection();
  const dialect = useCourseDialect();
  const name = dayWordKurdish(word, dialect);
  // The three share the card's width, and each thing is as large as its place.
  const [each, setEach] = useState(0);

  return (
    <View testID="day-word-asking" onLayout={(e) => setEach(Math.floor((e.nativeEvent.layout.width - CHOICE_GAP * 2) / 3))}>
      <View style={[styles.asked, { flexDirection: dir.row }]}>
        <Text
          maxFontSizeMultiplier={fontScaleCap.page}
          style={[styles.word, styles.askedWord, dir.text, { color: colors.ink }]}
          accessibilityLanguage={spokenIn(dialect)}
          accessibilityLabel={`${t('dayWord.which')} ${name}`}
          accessibilityRole="header"
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {name}
        </Text>
        {say ? <CardButton icon="speaker" label={t('roj.hearWord')} bare ink={colors.ink} onPress={say} testID="day-word-ask-say" /> : null}
      </View>
      <View style={[styles.choices, { flexDirection: dir.row }]}>
        {choices.map((choice) => {
          const right = choice === word;
          const settled = picked !== null;
          return (
            <PressableScale
              key={choice}
              onPress={() => onPick(choice)}
              disabled={settled}
              haptic={false}
              accessibilityRole="button"
              accessibilityLabel={meaningOf(choice, locale, dialect)}
              accessibilityState={{ selected: picked === choice }}
              testID={`day-word-choice-${choice}`}
              style={[styles.choice, { backgroundColor: TILE[scheme] }, settled && !right && styles.quiet]}
            >
              <DayThing word={choice} size={Math.max(0, Math.min(THING, each) - spacing.sm)} hops={settled && right ? 1 : 0} />
              {settled && right ? (
                <View style={[styles.mark, dir.rtl ? styles.markLeft : styles.markRight, { backgroundColor: theme.accent }]} testID="day-word-right">
                  <Icon name="check" size={18} color={theme.textOnAccent} />
                </View>
              ) : null}
            </PressableScale>
          );
        })}
      </View>
    </View>
  );
}

const MARK = 28;
/** The button's height, with the room round it. */
const ACTION = MIN_TOUCH_TARGET + 4;

const styles = StyleSheet.create({
  card: { minHeight: MIN_TOUCH_TARGET + THING + ACTION + spacing.sm + PAD, paddingHorizontal: PAD, paddingBottom: PAD, borderRadius: radii.xl, overflow: 'hidden' },
  head: { alignItems: 'center', justifyContent: 'space-between', gap: spacing.ms, minHeight: MIN_TOUCH_TARGET },
  title: { flexShrink: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  mine: { alignItems: 'center', gap: spacing.xs + 2, minHeight: MIN_TOUCH_TARGET },
  mineText: { fontSize: typography.sizes.text },
  count: { fontWeight: typography.weights.semibold },
  row: { alignItems: 'center', gap: spacing.md },
  side: { flex: 1, minHeight: THING, justifyContent: 'center', gap: spacing.sm },
  word: { fontSize: typography.sizes.title, fontWeight: typography.weights.bold },
  meaning: { fontSize: typography.sizes.text },
  faces: { alignItems: 'center', gap: spacing.sm },
  face: { width: FACE, height: FACE },
  actions: { alignItems: 'center', gap: spacing.sm, marginTop: spacing.sm },
  asked: { alignItems: 'center', gap: spacing.sm, minHeight: ACTION, marginBottom: spacing.sm },
  askedWord: { flex: 1 },
  choices: { gap: CHOICE_GAP },
  // As tall as the day's thing, so that the card keeps its height when today's word takes the question's place.
  choice: { flex: 1, height: THING, borderRadius: radii.lg, alignItems: 'center', justifyContent: 'center' },
  quiet: { opacity: 0.35 },
  mark: { position: 'absolute', top: spacing.xs, width: MARK, height: MARK, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  markLeft: { left: spacing.xs },
  markRight: { right: spacing.xs },
});
