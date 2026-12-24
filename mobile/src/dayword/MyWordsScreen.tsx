import { useCallback, useMemo, useState } from 'react';
import { FlatList, StyleSheet, View, useWindowDimensions } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { WALL_INK, dateText, dayWordKurdish, type MetDayWord } from '@kurda/shared';
import { useI18n } from '../i18n/I18nContext';
import { useCourseDialect, type CourseScript } from '../learn/courseDialect';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { useScreenBottomInset } from '../navigation/tabBarLayout';
import { useDirection } from '../reports/direction';
import { BottomSheet } from '../theme/BottomSheet';
import { PressableScale } from '../theme/MotionParts';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { layout, spacing, typography } from '../theme/tokens';
import { DayWindow } from './DayWindow';
import { WallButton } from './WallButton';
import { meaningOf, spokenIn } from './meaning';
import { useDayWordVoice, type DayWordVoice } from './sound';
import { useDayWords } from './store';

/**
 * "My words": every word met so far, each at its own window of one long wall, the newest first. Today's stands shut at
 * the front until it is opened, here as on Home, and shut ones at the end say more are coming. A tap opens a word large, with both
 * Kurdishes to hear.
 */

const ACROSS = 3;

type Place = { key: string; met: MetDayWord } | { key: string; met: null; today: boolean };

/** The wall's windows: today's while it is shut, then what was met, then shut ones up to the end of a row, one at least. */
export function wallOf(met: readonly MetDayWord[], todayShut: string | null): Place[] {
  const places: Place[] = todayShut ? [{ key: todayShut, met: null, today: true }] : [];
  for (const m of met) if (m.word !== todayShut) places.push({ key: m.word, met: m });
  const shut = ACROSS - (places.length % ACROSS);
  for (let i = 0; i < shut; i += 1) places.push({ key: `shut-${i}`, met: null, today: false });
  return places;
}

export function MyWordsScreen({ onExit }: { onExit: () => void }): React.JSX.Element {
  const { ready, met, word, opened, open } = useDayWords();
  const { t } = useI18n();
  const { scheme } = useTheme();
  const ink = WALL_INK[scheme === 'dark' ? 'night' : 'day'];
  const dir = useDirection();
  const dialect = useCourseDialect();
  const voice = useDayWordVoice();
  const bottom = useScreenBottomInset(spacing.xl);
  const { width: screen } = useWindowDimensions();
  const each = Math.floor((Math.min(screen, layout.column) - layout.gutter * 2 - spacing.ms * (ACROSS - 1)) / ACROSS);
  const [shown, setShown] = useState<MetDayWord | null>(null);
  const places = useMemo(() => (ready ? wallOf(met, opened ? null : word) : []), [ready, met, opened, word]);

  const openToday = useCallback(() => {
    open();
    voice.say(word)?.();
  }, [open, voice, word]);

  return (
    <View style={[styles.screen, { backgroundColor: ink.wall }]}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <ScreenHeader title={t('dayWord.mine')} onBack={onExit} />
      <FlatList
        data={places}
        numColumns={ACROSS}
        keyExtractor={(p) => p.key}
        columnWrapperStyle={{ flexDirection: dir.row, gap: spacing.ms }}
        contentContainerStyle={[styles.wall, { paddingBottom: bottom }]}
        initialNumToRender={12}
        showsVerticalScrollIndicator={false}
        testID="my-words"
        renderItem={({ item }) => {
          const today = item.key === word;
          const id = item.met?.word ?? (today ? word : null);
          const name = item.met ? dayWordKurdish(item.met.word, dialect) : '';
          const shut = item.met === null;
          const picture = <DayWindow word={id} width={each} open={!shut} shutters={shut || today} peek={today} />;
          if (shut && !today) return <View style={{ width: each }}>{picture}</View>;
          return (
            <PressableScale
              onPress={() => (item.met ? setShown(item.met) : openToday())}
              accessibilityRole="button"
              accessibilityLabel={shut ? t('dayWord.open') : name}
              accessibilityLanguage={shut ? undefined : spokenIn(dialect)}
              testID={`my-word-${item.key}`}
              style={{ width: each }}
            >
              {picture}
              <Text style={[styles.name, { color: ink.ink }]} accessibilityLanguage={spokenIn(dialect)} numberOfLines={1} adjustsFontSizeToFit>
                {name}
              </Text>
            </PressableScale>
          );
        }}
        ListFooterComponent={<Text style={[styles.daily, { color: ink.quiet }]}>{t('dayWord.daily')}</Text>}
      />
      <WordSheet met={shown} dialect={dialect} voice={voice} onClose={() => setShown(null)} />
    </View>
  );
}

/** One word, large: its window, both Kurdishes with their voices, what it means and the day it was met. */
function WordSheet({ met, dialect, voice, onClose }: { met: MetDayWord | null; dialect: CourseScript; voice: DayWordVoice; onClose: () => void }): React.JSX.Element {
  const { locale } = useI18n();
  const { colors } = useTheme();
  // The word stays on the sheet while it slides away.
  const [last, setLast] = useState(met);
  if (met && met !== last) setLast(met);
  const [hops, setHops] = useState(0);
  const other: CourseScript = dialect === 'kmr' ? 'ckb' : 'kmr';
  const kurdishReader = locale === 'ku' || locale === 'ckb';
  return (
    <BottomSheet visible={met !== null} onClose={onClose} testID="my-word-sheet">
      {last ? (
        <View style={styles.sheet}>
          <PressableScale
            onPress={() => {
              setHops((n) => n + 1);
              voice.say(last.word)?.();
            }}
            accessible={false}
            style={styles.large}
          >
            <DayWindow word={last.word} width={168} hops={hops} />
          </PressableScale>
          <Said word={last} dialect={dialect} voice={voice} large />
          <Said word={last} dialect={other} voice={voice} />
          <Text style={[styles.about, { color: colors.textSecondary }]}>
            {[kurdishReader ? null : meaningOf(last.word, locale, dialect), dateText(new Date(`${last.metOn}T12:00:00`), locale, { day: 'numeric', month: 'long' })].filter(Boolean).join(' · ')}
          </Text>
        </View>
      ) : null}
    </BottomSheet>
  );
}

function Said({ word, dialect, voice, large = false }: { word: MetDayWord; dialect: CourseScript; voice: DayWordVoice; large?: boolean }): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const say = voice.say(word.word, dialect);
  const name = dayWordKurdish(word.word, dialect);
  const tongue = t(dialect === 'ckb' ? 'dialect.sorani' : 'dialect.kurmanci');
  return (
    <View style={[styles.said, { flexDirection: dir.row }]}>
      <View style={styles.saidWords} accessible accessibilityLabel={`${tongue}: ${name}`}>
        <Text style={[large ? styles.big : styles.small, dir.text, { color: colors.textPrimary }]} accessibilityLanguage={spokenIn(dialect)}>
          {name}
        </Text>
        <Text style={[styles.tongue, dir.text, { color: colors.textSecondary }]}>{tongue}</Text>
      </View>
      {say ? <WallButton icon="speaker" label={`${t('roj.hearWord')}, ${tongue}`} bare ink={colors.primary} on={voice.speaking(word.word, dialect)} onPress={say} testID={`my-word-say-${dialect}`} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  wall: { width: '100%', maxWidth: layout.column, alignSelf: 'center', paddingHorizontal: layout.gutter, paddingTop: spacing.sm, gap: spacing.md },
  name: { marginTop: spacing.xs, textAlign: 'center', fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  daily: { marginTop: spacing.sm, textAlign: 'center', fontSize: typography.sizes.text },
  sheet: { alignItems: 'stretch', gap: spacing.ms, paddingBottom: spacing.sm },
  large: { alignSelf: 'center' },
  said: { alignItems: 'center', gap: spacing.ms },
  saidWords: { flex: 1 },
  big: { fontSize: typography.sizes.title, fontWeight: typography.weights.bold },
  small: { fontSize: typography.sizes.title, fontWeight: typography.weights.regular },
  tongue: { fontSize: typography.sizes.text },
  about: { textAlign: 'center', fontSize: typography.sizes.text },
});
