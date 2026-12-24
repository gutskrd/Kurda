import { useCallback, useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { SvgXml } from 'react-native-svg';
import { DAY_WINDOW, WALL_INK, dayWallSvg, dayWordChoices, dayWordKurdish, type DayWordId, type RojItem } from '@kurda/shared';
import { MIN_TOUCH_TARGET, decorative } from '../a11y/a11y';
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
import { radii, spacing, typography } from '../theme/tokens';
import { DayWindow, windowHeight } from './DayWindow';
import { WallButton } from './WallButton';
import { meaningOf, spokenIn } from './meaning';
import { useDayWordVoice } from './sound';
import { useDayWords, type DayWords } from './store';

/**
 * The day's word on Home: a shut window in a village wall. Tapped, it opens on one thing and says its Kurdish name;
 * then the thing is there to be found in your own day. Before that, on some days, an earlier word asks which of three
 * windows it lives in. One thing at a time, in one place of one size, all of it usable without reading.
 */

const PAD = spacing.md;
/** The window's width, and the card's least height with it: larger text makes the card grow, never spill. */
const WINDOW = 132;
/** On a narrow wall the window gives way to the word beside it. */
const NARROW = { wall: 290, window: 108 };
const HEIGHT = windowHeight(WINDOW) + PAD * 2;
/** How long the right window stays marked before today's takes the wall. */
const SHOWN_MS = 1500;
/** The word is said once the chime of a right answer has passed. */
const SAID_AFTER_MS = 350;
const FACES_MOST = 3;
const FACE = 34;
/** An asked word's three windows are small enough to stand under it in the same room. */
const CHOICE = 90;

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
  const { colors } = useTheme();
  const dir = useDirection();
  const navigation = useNavigation<RootNavigation>();
  const voice = useDayWordVoice();
  const { today, met, ask, answer } = words;

  // A question answered stays on the wall for a moment, though the store has already put it away.
  const [answered, setAnswered] = useState<Question | null>(null);
  const question = useMemo<Question | null>(
    () => answered ?? (ask ? { word: ask, choices: dayWordChoices(ask, today, met), picked: null } : null),
    [answered, ask, today, met],
  );
  const say = useSteady((word: DayWordId) => voice.say(word)?.());
  useEffect(() => {
    if (!answered) return undefined;
    const speaking = setTimeout(() => say(answered.word), SAID_AFTER_MS);
    const over = setTimeout(() => setAnswered(null), SHOWN_MS);
    return () => {
      clearTimeout(speaking);
      clearTimeout(over);
    };
  }, [answered, say]);
  const pick = useCallback(
    (picked: DayWordId) => {
      if (!question || question.picked) return;
      const right = picked === question.word;
      // Not knowing is no mistake here: the right window simply shows itself.
      if (right) feelVerdict(true);
      else haptic('tap');
      setAnswered({ ...question, picked });
      answer(question.word, right);
    },
    [question, answer],
  );

  return (
    <View testID="day-word">
      <View style={[styles.head, { flexDirection: dir.row }]}>
        <Text accessibilityRole="header" style={[styles.title, dir.text, { color: colors.textPrimary }]} numberOfLines={1}>
          {t('dictionary.wordOfDay')}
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
            <Text style={[styles.mineText, { color: colors.textSecondary }]} numberOfLines={1}>
              {t('dayWord.mine')}
            </Text>
            <Text style={[styles.mineText, styles.count, { color: colors.textPrimary }]}>{formatNumber(met.length, locale)}</Text>
            <Icon name={dir.rtl ? 'chevron-left' : 'chevron-right'} size={16} color={colors.textSecondary} />
          </Pressable>
        ) : null}
      </View>
      <Wall>{(width) => (!words.ready ? null : question ? <Asking question={question} say={voice.say(question.word)} width={width} onPick={pick} /> : <Today words={words} say={voice.say(words.word)} width={width} />)}</Wall>
    </View>
  );
}

/** The painted wall everything stands on, which measures itself for the windows in it. */
function Wall({ children }: { children: (width: number) => React.ReactNode }): React.JSX.Element {
  const { scheme } = useTheme();
  const dark = scheme === 'dark';
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const measure = (e: LayoutChangeEvent): void => {
    const { width, height } = e.nativeEvent.layout;
    setSize((was) => (was && was.width === width && was.height === height ? was : { width, height }));
  };
  const xml = useMemo(() => (size ? dayWallSvg({ width: Math.round(size.width), height: Math.round(size.height), dark }) : null), [size, dark]);
  return (
    <View onLayout={measure} style={[styles.wall, { backgroundColor: WALL_INK[dark ? 'night' : 'day'].wall }]}>
      {xml && size ? (
        <View style={StyleSheet.absoluteFill} pointerEvents="none" {...decorative()}>
          <SvgXml xml={xml} width={size.width} height={size.height} />
        </View>
      ) : null}
      {children((size?.width ?? 361) - PAD * 2)}
    </View>
  );
}

const useWallInk = (): { ink: string; quiet: string; wall: string } => WALL_INK[useTheme().scheme === 'dark' ? 'night' : 'day'];

/** Today's window: shut until it is tapped, then open for the rest of the day. */
function Today({ words, say, width }: { words: DayWords; say: Say; width: number }): React.JSX.Element {
  const { word, opened, open } = words;
  const { t, locale } = useI18n();
  const dir = useDirection();
  const ink = useWallInk();
  const dialect = useCourseDialect();
  const name = dayWordKurdish(word, dialect);
  const meaning = meaningOf(word, locale, dialect);
  const [hops, setHops] = useState(0);
  // Opened by this tap: what follows arrives; found open already, it is simply there.
  const [fresh, setFresh] = useState(false);

  const press = (): void => {
    if (opened) {
      setHops((n) => n + 1);
      say?.();
      return;
    }
    setFresh(true);
    open();
    say?.();
    AccessibilityInfo.announceForAccessibility?.(`${name}. ${meaning}`);
  };

  return (
    <View style={[styles.row, { flexDirection: dir.row }]}>
      <PressableScale
        onPress={press}
        accessibilityRole="button"
        accessibilityLabel={opened ? `${name}, ${meaning}` : t('dayWord.open')}
        testID="day-word-window"
      >
        <DayWindow word={word} width={width < NARROW.wall ? NARROW.window : WINDOW} open={opened} shutters peek hops={hops} />
      </PressableScale>
      <View style={styles.side}>
        {opened ? (
          <Rise key="open" delay={fresh ? 160 : null} style={styles.words}>
            <View style={[styles.said, { flexDirection: dir.row }]}>
              <Text style={[styles.word, dir.text, { color: ink.ink }]} accessibilityLanguage={spokenIn(dialect)} adjustsFontSizeToFit numberOfLines={1}>
                {name}
              </Text>
              {say ? <WallButton icon="speaker" label={t('roj.hearWord')} bare ink={ink.ink} onPress={say} testID="day-word-say" /> : null}
            </View>
            <Text style={[styles.meaning, dir.text, { color: ink.quiet }]} numberOfLines={2}>
              {meaning}
            </Text>
            <Finding word={word} />
          </Rise>
        ) : (
          <Pressable onPress={press} reach="none" style={styles.invite} accessible={false} importantForAccessibility="no-hide-descendants" testID="day-word-invite">
            <Text style={[styles.inviteText, dir.text, { color: ink.ink }]}>{t('dayWord.open')}</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const wordOf = (item: RojItem): string | null => item.layers.word?.id ?? null;

/** What the open window leads to: whoever found the thing already, and finding it yourself. */
function Finding({ word }: { word: DayWordId }): React.JSX.Element | null {
  const navigation = useNavigation<RootNavigation>();
  const { t } = useI18n();
  const dir = useDirection();
  const ink = useWallInk();
  const { user, isChild } = useAuth();
  const { own, friends } = useRoj();
  const { require } = useAccountGate();
  const held = useAccountHeld();
  const off = useParentalOff('posts');
  const closed = useClosedHere('posts') !== null;
  const mine = own.find((item) => wordOf(item) === word) ?? null;
  const found = friends
    .map((day) => ({ user: day.user, item: day.items.find((item) => wordOf(item) === word) }))
    .filter((d) => d.item !== undefined)
    .slice(0, FACES_MOST);
  const mayFind = !isChild && !off && !closed && !held;

  return (
    <View style={[styles.finding, dir.rtl ? styles.fromRight : styles.fromLeft]}>
      {found.length > 0 ? (
        <View style={[styles.faces, { flexDirection: dir.row }]}>
          {found.map(({ user, item }) => {
            const name = user.displayName || user.username;
            return (
              <Pressable
                key={user.id}
                onPress={() => navigation.navigate('Roj', { userId: user.id, itemId: item!.id })}
                accessibilityRole="button"
                accessibilityLabel={t('dayWord.foundBy', { name })}
                testID={`day-word-found-${user.id}`}
                style={({ pressed }) => [styles.face, pressed && { opacity: pressedDim }]}
              >
                <Avatar name={name} photoUrl={user.avatarUrl} size={FACE} />
              </Pressable>
            );
          })}
        </View>
      ) : null}
      {mine ? (
        <WallButton label={t('dayWord.found')} icon="check" ink={ink.ink} onPress={() => navigation.navigate('Roj', { userId: user?.id, itemId: mine.id })} testID="day-word-yours" />
      ) : mayFind ? (
        <WallButton
          label={t('postCamera.take')}
          icon="camera"
          ink={ink.ink}
          onPress={() => {
            if (require('post')) navigation.navigate('RojMake', { word });
          }}
          testID="day-word-find"
        />
      ) : null}
    </View>
  );
}

/** An earlier word, and the three windows it may live in. The right one is marked whichever was tapped. */
function Asking({ question, say, width, onPick }: { question: Question; say: Say; width: number; onPick: (word: DayWordId) => void }): React.JSX.Element {
  const { word, choices, picked } = question;
  const { t, locale } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const ink = useWallInk();
  const dialect = useCourseDialect();
  const name = dayWordKurdish(word, dialect);
  const each = Math.min(CHOICE, Math.floor((width - spacing.ms * 2) / 3));

  return (
    <View style={styles.asking} testID="day-word-asking">
      <View style={[styles.asked, { flexDirection: dir.row }]}>
        <Text style={[styles.word, { color: ink.ink }]} accessibilityLanguage={spokenIn(dialect)} accessibilityLabel={`${t('dayWord.which')} ${name}`} accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit>
          {name}
        </Text>
        {say ? <WallButton icon="speaker" label={t('roj.hearWord')} bare ink={ink.ink} onPress={say} testID="day-word-ask-say" /> : null}
      </View>
      <View style={[styles.choices, { flexDirection: dir.row }]}>
        {choices.map((choice) => {
          const right = choice === word;
          const quiet = picked !== null && !right;
          return (
            <PressableScale
              key={choice}
              onPress={() => onPick(choice)}
              disabled={picked !== null}
              haptic={false}
              accessibilityRole="button"
              accessibilityLabel={meaningOf(choice, locale, dialect)}
              accessibilityState={{ selected: picked === choice }}
              testID={`day-word-choice-${choice}`}
              style={quiet ? styles.quiet : undefined}
            >
              <DayWindow word={choice} width={each} hops={picked !== null && right ? 1 : 0} />
              {picked !== null && right ? (
                <View style={[styles.mark, { backgroundColor: colors.accent }]} testID="day-word-right">
                  <Icon name="check" size={18} color={colors.textOnAccent} />
                </View>
              ) : null}
            </PressableScale>
          );
        })}
      </View>
    </View>
  );
}

const MARK = 30;

const styles = StyleSheet.create({
  head: { alignItems: 'center', justifyContent: 'space-between', gap: spacing.ms, minHeight: MIN_TOUCH_TARGET },
  title: { flexShrink: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  mine: { alignItems: 'center', gap: spacing.xs + 2, minHeight: MIN_TOUCH_TARGET },
  mineText: { fontSize: typography.sizes.text },
  count: { fontWeight: typography.weights.semibold },
  wall: { minHeight: HEIGHT, padding: PAD, borderRadius: radii.xl, overflow: 'hidden' },
  row: { flexGrow: 1, gap: spacing.md, alignItems: 'stretch' },
  side: { flex: 1, justifyContent: 'center' },
  words: { flexGrow: 1, justifyContent: 'space-between' },
  said: { alignItems: 'center', gap: spacing.sm, minHeight: MIN_TOUCH_TARGET },
  word: { flexShrink: 1, fontSize: typography.sizes.title, fontWeight: typography.weights.bold },
  meaning: { fontSize: typography.sizes.text },
  invite: { flexGrow: 1, justifyContent: 'center' },
  inviteText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  finding: { flexGrow: 1, justifyContent: 'flex-end', gap: spacing.xs },
  fromLeft: { alignItems: 'flex-start' },
  fromRight: { alignItems: 'flex-end' },
  faces: { alignItems: 'center', gap: spacing.sm },
  face: { width: FACE, height: FACE },
  asking: { flexGrow: 1, justifyContent: 'space-between' },
  asked: { alignItems: 'center', justifyContent: 'center', gap: spacing.sm, minHeight: MIN_TOUCH_TARGET },
  choices: { justifyContent: 'space-evenly' },
  quiet: { opacity: 0.35 },
  mark: { position: 'absolute', alignSelf: 'center', top: `${Math.round((DAY_WINDOW.opening.y / DAY_WINDOW.h) * 100)}%`, width: MARK, height: MARK, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
});
