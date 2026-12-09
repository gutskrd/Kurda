import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { GAME_DIFFICULTIES, WHO_AM_I_TABLE_DEFAULT_MINUTES, WHO_AM_I_TABLE_MINUTES, type GameDifficulty, type LetterDialect } from '@kurda/shared';
import { useI18n } from '../i18n/I18nContext';
import { dialectNameKey } from '../i18n/dialectName';
import type { TranslationKey } from '../i18n/translations';
import { Segmented } from '../theme/glass';
import { spacing } from '../theme/tokens';
import { Note, SectionLabel } from '../stories/ui';
import type { MpDialectOffer } from './mpAvailability';

/**
 * What a host chooses for a table of Who Am I? in the invite sheet (play/InviteSheet.tsx): a difficulty offered in the
 * chosen Kurdish and the longest the game may run, handed up as the lobby's settings, or null when the game cannot be
 * made in that Kurdish.
 */

export const DIFFICULTY_KEY: Record<GameDifficulty, TranslationKey> = {
  beginner: 'games.solo.difficulty.beginner',
  intermediate: 'games.solo.difficulty.intermediate',
  advanced: 'games.solo.difficulty.advanced',
};

export function TableChoices({
  offers,
  dialect,
  onChange,
}: {
  offers: readonly MpDialectOffer[];
  dialect: LetterDialect;
  onChange: (settings: Record<string, unknown> | null) => void;
}): React.JSX.Element {
  const { t } = useI18n();
  const difficulties = GAME_DIFFICULTIES.filter((d) => offers.find((o) => o.dialect === dialect && o.group)?.difficulties?.includes(d));
  const [difficulty, setDifficulty] = useState<GameDifficulty | null>(null);
  const [minutes, setMinutes] = useState<string>(String(WHO_AM_I_TABLE_DEFAULT_MINUTES));
  const chosen = difficulty && difficulties.includes(difficulty) ? difficulty : (difficulties[0] ?? null);
  useEffect(() => {
    // A table this app makes offers all four answers (yes, could be, no, not sure); one without the count is a table of
    // two.
    onChange(chosen ? { dialect, difficulty: chosen, minutes: Number(minutes), answers: 4 } : null);
  }, [dialect, chosen, minutes, onChange]);
  if (!chosen) return <Note icon="question">{t('games.whoAmI.notOffered', { dialect: t(dialectNameKey(dialect)) })}</Note>;
  return (
    <>
      <View style={styles.field}>
        <SectionLabel>{t('games.solo.difficulty')}</SectionLabel>
        <Segmented<GameDifficulty> groupLabel={t('games.solo.difficulty')} options={difficulties} value={chosen} onChange={setDifficulty} labelOf={(d) => t(DIFFICULTY_KEY[d])} />
      </View>
      <View style={styles.field}>
        <SectionLabel>{t('games.whoAmI.minutes')}</SectionLabel>
        <Segmented<string>
          groupLabel={t('games.whoAmI.minutes')}
          options={WHO_AM_I_TABLE_MINUTES.map(String)}
          value={minutes}
          onChange={setMinutes}
          labelOf={(m) => t('games.whoAmI.minutesCount', { count: Number(m) })}
        />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.xs },
});
