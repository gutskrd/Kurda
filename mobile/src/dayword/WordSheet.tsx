import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { dateText, dayCardColors, dayWordKurdish, type DayWordId } from '@kurda/shared';
import { useI18n } from '../i18n/I18nContext';
import { useCourseDialect, type CourseScript } from '../learn/courseDialect';
import { useDirection } from '../reports/direction';
import { BottomSheet } from '../theme/BottomSheet';
import { PressableScale } from '../theme/MotionParts';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { CardButton } from './CardButton';
import { DayThing } from './DayThing';
import { meaningOf, spokenIn } from './meaning';
import type { DayWordVoice } from './sound';

/** One word, large: its card, both Kurdishes with their voices, what it means and the day it was met. */

const THING = 176;

export interface ShownWord {
  word: DayWordId;
  metOn: string;
}

export function WordSheet({ shown, voice, onClose }: { shown: ShownWord | null; voice: DayWordVoice; onClose: () => void }): React.JSX.Element {
  const { locale } = useI18n();
  const { colors, scheme } = useTheme();
  const dialect = useCourseDialect();
  // The word stays on the sheet while it slides away.
  const [last, setLast] = useState(shown);
  if (shown && shown !== last) setLast(shown);
  const [hops, setHops] = useState(0);
  const other: CourseScript = dialect === 'kmr' ? 'ckb' : 'kmr';
  const kurdishReader = locale === 'ku' || locale === 'ckb';
  return (
    <BottomSheet visible={shown !== null} onClose={onClose} testID="my-word-sheet">
      {last ? (
        <View style={styles.sheet}>
          <PressableScale
            onPress={() => {
              setHops((n) => n + 1);
              voice.say(last.word)?.();
            }}
            accessible={false}
            style={[styles.card, { backgroundColor: dayCardColors(last.word, scheme === 'dark').sheet }]}
          >
            <DayThing word={last.word} size={THING} hops={hops} />
          </PressableScale>
          <Said word={last.word} dialect={dialect} voice={voice} large />
          <Said word={last.word} dialect={other} voice={voice} />
          <Text style={[styles.about, { color: colors.textSecondary }]}>
            {[kurdishReader ? null : meaningOf(last.word, locale, dialect), dateText(new Date(`${last.metOn}T12:00:00`), locale, { day: 'numeric', month: 'long' })].filter(Boolean).join(' · ')}
          </Text>
        </View>
      ) : null}
    </BottomSheet>
  );
}

function Said({ word, dialect, voice, large = false }: { word: DayWordId; dialect: CourseScript; voice: DayWordVoice; large?: boolean }): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const say = voice.say(word, dialect);
  const name = dayWordKurdish(word, dialect);
  const tongue = t(dialect === 'ckb' ? 'dialect.sorani' : 'dialect.kurmanci');
  return (
    <View style={[styles.said, { flexDirection: dir.row }]}>
      <View style={styles.saidWords} accessible accessibilityLabel={`${tongue}: ${name}`}>
        <Text style={[large ? styles.big : styles.small, dir.text, { color: colors.textPrimary }]} accessibilityLanguage={spokenIn(dialect)}>
          {name}
        </Text>
        <Text style={[styles.tongue, dir.text, { color: colors.textSecondary }]}>{tongue}</Text>
      </View>
      {say ? <CardButton icon="speaker" label={`${t('roj.hearWord')}, ${tongue}`} bare ink={colors.primary} on={voice.speaking(word, dialect)} onPress={say} testID={`my-word-say-${dialect}`} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { alignItems: 'stretch', gap: spacing.ms, paddingBottom: spacing.sm },
  card: { alignItems: 'center', paddingVertical: spacing.ms, borderRadius: radii.xl },
  said: { alignItems: 'center', gap: spacing.ms },
  saidWords: { flex: 1 },
  big: { fontSize: typography.sizes.title, fontWeight: typography.weights.bold },
  small: { fontSize: typography.sizes.title, fontWeight: typography.weights.regular },
  tongue: { fontSize: typography.sizes.text },
  about: { textAlign: 'center', fontSize: typography.sizes.text },
});
