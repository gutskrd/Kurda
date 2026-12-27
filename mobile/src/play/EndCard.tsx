/** What the end of a game tells: the players in their places and the words that were said, each list on a card of its own. */
import type { ReactNode } from 'react';
import { StyleSheet, View, type TextStyle } from 'react-native';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';

/** A card on a game's ground, with a word over it for what it lists. */
export function EndCard({ title, label, testID, children }: { title?: string; label?: string; testID?: string; children: ReactNode }): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  return (
    <View style={styles.section} accessibilityLabel={label ?? title} testID={testID}>
      {title ? (
        <Text accessibilityRole="header" style={[styles.title, dir.text, { color: colors.textPrimary }]}>
          {title}
        </Text>
      ) : null}
      <View style={[styles.card, { backgroundColor: colors.glassFill }]}>{children}</View>
    </View>
  );
}

/** One player's place: the face, the name with what they came to under it, and the XP and the flag at the end. */
export function PlaceRow({ place, name, isMe, face, line, xp, flag, testID }: {
  place: number;
  name: string;
  isMe: boolean;
  /** Left out where faces are not shown, as to a child. */
  face: ReactNode;
  line: string;
  xp: ReactNode;
  flag: ReactNode;
  testID?: string;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { digits } = useI18n();
  const dir = useDirection();
  return (
    <View style={[styles.row, { flexDirection: dir.row }]} testID={testID}>
      <Text style={[styles.place, { color: colors.textSecondary }]}>{digits(String(place))}</Text>
      {face}
      <View style={styles.who} testID={testID ? `${testID}-who` : undefined}>
        <Text style={[styles.name, dir.free, { color: isMe ? colors.accentText : colors.textPrimary }]} numberOfLines={1}>
          {name}
        </Text>
        <Text style={[styles.line, dir.text, { color: colors.textSecondary }]} numberOfLines={1}>
          {line}
        </Text>
      </View>
      {xp}
      {flag}
    </View>
  );
}

/** A word that was said or could have been, its meaning at the far end, and the face of who said it. */
export function WordRow({ word, script, language, meaning, by }: {
  word: string;
  /** The word's own direction and lettering. */
  script: TextStyle;
  language: string | undefined;
  meaning: string | null;
  by?: { name: string; face: ReactNode };
}): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  return (
    <View
      accessible={by !== undefined}
      accessibilityLabel={by ? [word, meaning, by.name].filter(Boolean).join(', ') : undefined}
      style={[styles.word, { flexDirection: dir.row }]}
    >
      {by?.face}
      <Text style={[styles.said, script, { color: colors.textPrimary }]} accessibilityLanguage={language}>
        {word}
      </Text>
      {meaning ? (
        <Text style={[styles.meaning, dir.free, { color: colors.textSecondary, textAlign: dir.rtl ? 'left' : 'right' }]} numberOfLines={2}>
          {meaning}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { alignSelf: 'stretch', gap: spacing.sm, marginTop: spacing.sm },
  title: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  card: { borderRadius: radii.lg, paddingHorizontal: spacing.md, paddingVertical: spacing.xs },
  row: { alignItems: 'center', gap: spacing.sm, minHeight: 60 },
  place: { minWidth: 16, fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  who: { flex: 1, minWidth: 0 },
  name: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  line: { fontSize: typography.sizes.text },
  word: { alignItems: 'center', gap: spacing.sm, minHeight: 44 },
  said: { flexShrink: 0, maxWidth: '60%', fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  meaning: { flex: 1, fontSize: typography.sizes.text },
});
