import { useMemo, useState } from 'react';
import { FlatList, StyleSheet, View, useWindowDimensions } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { dayCardColors, dayWordKurdish, type MetDayWord } from '@kurda/shared';
import { useI18n } from '../i18n/I18nContext';
import { useCourseDialect } from '../learn/courseDialect';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { useScreenBottomInset } from '../navigation/tabBarLayout';
import { useDirection } from '../reports/direction';
import { PressableScale } from '../theme/MotionParts';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { DayThing } from './DayThing';
import { WordSheet } from './WordSheet';
import { spokenIn } from './meaning';
import { useDayWordVoice } from './sound';
import { useDayWords, useMeetToday } from './store';

/**
 * "My words": a card in its own colour for every word met so far, the newest first, and the empty places of the last row
 * waiting for the next. A tap opens a word large, with both Kurdishes to hear.
 */

const ACROSS = 3;
/** A card is a little taller than it is wide, for the name under its thing. */
const TALL = 1.28;

type Place = { key: string; met: MetDayWord | null };

/** The cards, and the empty places left in the last row. */
export function cardsOf(met: readonly MetDayWord[]): Place[] {
  const places: Place[] = met.map((m) => ({ key: m.word, met: m }));
  while (places.length % ACROSS > 0) places.push({ key: `empty-${places.length}`, met: null });
  return places;
}

export function MyWordsScreen({ onExit }: { onExit: () => void }): React.JSX.Element {
  const words = useDayWords();
  const { ready, met } = words;
  const { t } = useI18n();
  const { colors, scheme } = useTheme();
  const dark = scheme === 'dark';
  const dir = useDirection();
  const dialect = useCourseDialect();
  const voice = useDayWordVoice();
  const bottom = useScreenBottomInset(spacing.xl);
  const { width: screen } = useWindowDimensions();
  const each = Math.floor((Math.min(screen, layout.column) - layout.gutter * 2 - spacing.ms * (ACROSS - 1)) / ACROSS);
  const card = { width: each, height: Math.round(each * TALL) };
  const [shown, setShown] = useState<MetDayWord | null>(null);
  const places = useMemo(() => (ready ? cardsOf(met) : []), [ready, met]);
  useMeetToday(words);

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <ScreenHeader title={t('dayWord.mine')} onBack={onExit} />
      <FlatList
        data={places}
        numColumns={ACROSS}
        keyExtractor={(p) => p.key}
        columnWrapperStyle={{ flexDirection: dir.row, gap: spacing.ms }}
        contentContainerStyle={[styles.cards, { paddingBottom: bottom }]}
        initialNumToRender={15}
        showsVerticalScrollIndicator={false}
        testID="my-words"
        renderItem={({ item }) => {
          const { met: one } = item;
          if (!one) return <View style={[styles.card, card, styles.empty, { borderColor: colors.separator }]} />;
          const name = dayWordKurdish(one.word, dialect);
          const { sheet, ink } = dayCardColors(one.word, dark);
          return (
            <PressableScale
              onPress={() => {
                setShown(one);
                voice.say(one.word)?.();
              }}
              accessibilityRole="button"
              accessibilityLabel={name}
              accessibilityLanguage={spokenIn(dialect)}
              testID={`my-word-${item.key}`}
              style={[styles.card, card, { backgroundColor: sheet }]}
            >
              <DayThing word={one.word} size={Math.round(each * 0.82)} />
              <Text style={[styles.name, { color: ink }]} accessibilityLanguage={spokenIn(dialect)} numberOfLines={1} adjustsFontSizeToFit>
                {name}
              </Text>
            </PressableScale>
          );
        }}
        ListFooterComponent={<Text style={[styles.daily, { color: colors.textSecondary }]}>{t('dayWord.daily')}</Text>}
      />
      <WordSheet shown={shown} voice={voice} onClose={() => setShown(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  cards: { width: '100%', maxWidth: layout.column, alignSelf: 'center', paddingHorizontal: layout.gutter, paddingTop: spacing.sm, gap: spacing.ms },
  card: { borderRadius: radii.lg, alignItems: 'center', justifyContent: 'space-evenly', paddingHorizontal: spacing.xs },
  empty: { borderWidth: 1.5 },
  name: { textAlign: 'center', fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  daily: { marginTop: spacing.sm, textAlign: 'center', fontSize: typography.sizes.text },
});
