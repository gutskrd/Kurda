import { useMemo } from 'react';
import { useNavigation } from '@react-navigation/native';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import { SvgXml } from 'react-native-svg';
import { KURDISH_NUMBER_MAX, WORD_SET_IDS, wordSet, wordSetSvg, type AlphabetScript, type WordSetId, type WordsCardId } from '@kurda/shared';
import { DayWindow } from '../dayword/DayWindow';
import { useDayWords } from '../dayword/store';
import { useI18n } from '../i18n/I18nContext';
import { formatNumber } from '../i18n/format';
import type { TranslationKey } from '../i18n/translations';
import { ScreenHeader } from '../navigation/ScreenHeader';
import type { RootNavigation } from '../navigation/rootStack';
import { useScreenBottomInset } from '../navigation/tabBarLayout';
import { useDirection } from '../reports/direction';
import { display } from '../theme/fonts';
import { GradientBackground } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { PressableScale } from '../theme/MotionParts';
import { useTheme } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { useLettersSeen, useSeenCounts } from './seen';
import { SET_TITLE } from './WordSetScreen';

const SET_BODY: Record<WordSetId, TranslationKey> = {
  colours: 'words.set.coloursBody',
  numbers: 'words.set.numbersBody',
  days: 'words.set.daysBody',
  months: 'words.set.monthsBody',
};

/**
 * Letters and words: the alphabet first, then colours, numbers, weekdays and months, each a set taught like the
 * alphabet. One large card each, with a picture of its contents and how much has been opened on this device; the
 * letters' card opens the alphabet (AlphabetScreen), a set's card opens the set (WordSetScreen).
 */
export function WordsScreen({ onExit }: { onExit: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const navigation = useNavigation<RootNavigation>();
  const bottom = useScreenBottomInset(spacing.xl);
  const counts = useSeenCounts();
  // The alphabet opens in the reader's own script, so its card counts that one.
  const script: AlphabetScript = locale === 'ckb' ? 'ckb' : 'kmr';
  const letters = useLettersSeen(script);

  return (
    <GradientBackground>
      <View style={styles.screen}>
        <ScreenHeader title={t('words.title')} onBack={onExit} browse />
        <ScrollView style={styles.screen} contentContainerStyle={[styles.column, { paddingBottom: bottom }]} showsVerticalScrollIndicator={false}>
          <Text style={[styles.lead, dir.text, { color: colors.textSecondary }]}>{t('words.lead')}</Text>
          <MineCard onPress={() => navigation.navigate('MyWords')} />
          <Card
            id="letters"
            script={script}
            title={t('nav.alphabet')}
            body={t('learn.tools.alphabetHint')}
            seen={letters.seen}
            total={letters.total}
            onPress={() => navigation.navigate('Alphabet')}
          />
          {WORD_SET_IDS.map((set) => (
            <Card
              key={set}
              id={set}
              script={script}
              title={t(SET_TITLE[set])}
              body={t(SET_BODY[set], { max: formatNumber(KURDISH_NUMBER_MAX, locale) })}
              seen={counts[set] ?? 0}
              total={wordSet(set).length}
              onPress={() => navigation.navigate('WordSet', { set })}
            />
          ))}
        </ScrollView>
      </View>
    </GradientBackground>
  );
}

interface CardProps {
  id: WordsCardId;
  script: AlphabetScript;
  title: string;
  body: string;
  seen: number;
  total: number;
  onPress: () => void;
}

function Card({ id, script, title, body, seen, total, onPress }: CardProps): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const all = total > 0 && seen >= total;
  const progress = all
    ? t(id === 'letters' ? 'alphabet.exploredAll' : 'words.exploredAll', { total: formatNumber(total, locale) })
    : t('words.explored', { n: formatNumber(seen, locale), total: formatNumber(total, locale) });
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t('words.tileLabel', { word: title, meaning: progress })}
      accessibilityHint={body}
      style={[styles.card, { backgroundColor: colors.surface, flexDirection: dir.row }]}
    >
      <Teaser id={id} script={script} />
      <View style={styles.text}>
        <Text style={[styles.title, dir.text, { color: colors.textPrimary }]}>{title}</Text>
        <Text style={[styles.body, dir.text, { color: colors.textSecondary }]}>{body}</Text>
        <View style={[styles.progress, { flexDirection: dir.row }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <View style={[styles.track, { backgroundColor: colors.controlTrack }]}>
            <View style={[styles.fill, { width: `${total > 0 ? Math.round((Math.min(seen, total) / total) * 100) : 0}%`, backgroundColor: colors.primary }, dir.rtl && styles.fillEnd]} />
          </View>
          <Text style={[styles.count, { color: all ? colors.primary : colors.textSecondary }]}>{progress}</Text>
        </View>
      </View>
      <Icon name="chevron-right" size={18} color={colors.textSecondary} style={dir.flip ?? undefined} />
    </PressableScale>
  );
}

/** The day's words met so far, behind the newest one's window; before the first, behind a shut one. */
function MineCard({ onPress }: { onPress: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const { met } = useDayWords();
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${t('dayWord.mine')}, ${formatNumber(met.length, locale)}`}
      testID="words-mine"
      style={[styles.card, { backgroundColor: colors.surface, flexDirection: dir.row }]}
    >
      <View style={[styles.teaser, { backgroundColor: colors.controlTrack }]}>
        <DayWindow key={met[0]?.word ?? 'none'} word={met[0]?.word ?? null} width={WINDOW} open={met.length > 0} shutters={met.length === 0} />
      </View>
      <View style={styles.text}>
        <Text style={[styles.title, dir.text, { color: colors.textPrimary }]}>{t('dayWord.mine')}</Text>
        <Text style={[styles.body, dir.text, { color: colors.textSecondary }]}>{t('dayWord.daily')}</Text>
      </View>
      {met.length > 0 ? <Text style={[styles.body, { color: colors.textSecondary }]}>{formatNumber(met.length, locale)}</Text> : null}
      <Icon name="chevron-right" size={18} color={colors.textSecondary} style={dir.flip ?? undefined} />
    </PressableScale>
  );
}

/**
 * A picture of what a card holds: toy blocks with the first letters, a paint palette, an abacus, the sun (roj,
 * the day) and a wall calendar, from the shared art so the web shows the same five.
 */
function Teaser({ id, script }: { id: WordsCardId; script: AlphabetScript }): React.JSX.Element {
  const { colors } = useTheme();
  const xml = useMemo(() => wordSetSvg({ set: id, size: PICTURE, script: script === 'ckb' ? 'arabic' : 'latin' }), [id, script]);
  return (
    <View style={[styles.teaser, { backgroundColor: colors.controlTrack }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <SvgXml xml={xml} width={PICTURE} height={PICTURE} />
    </View>
  );
}

const TEASER = 56;
const PICTURE = 44;
const WINDOW = 38;

const styles = StyleSheet.create({
  screen: { flex: 1 },
  column: { width: '100%', maxWidth: layout.column, alignSelf: 'center', paddingHorizontal: layout.gutter, paddingTop: spacing.xs, gap: layout.rowGap },
  lead: { fontSize: typography.sizes.text, marginBottom: spacing.xs },

  card: { alignItems: 'center', gap: spacing.md, borderRadius: radii.lg, padding: spacing.md, minHeight: 96 },
  text: { flex: 1, gap: 4 },
  title: { ...display(typography.sizes.text), lineHeight: Math.round(typography.sizes.text * 1.2) },
  body: { fontSize: typography.sizes.text, lineHeight: 21 },
  progress: { alignItems: 'center', gap: spacing.sm, marginTop: spacing.xs },
  // On a narrow phone the bar gives way before the words beside it wrap.
  track: { width: 72, minWidth: 24, flexShrink: 100, height: 6, borderRadius: radii.pill, overflow: 'hidden' },
  fill: { height: 6, borderRadius: radii.pill },
  fillEnd: { alignSelf: 'flex-end' },
  count: { flexShrink: 1, fontSize: typography.sizes.text },

  teaser: { width: TEASER, height: TEASER, borderRadius: radii.md, alignItems: 'center', justifyContent: 'center' },
});
