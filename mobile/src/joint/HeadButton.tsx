import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useDirection } from '../reports/direction';
import { ClayButton } from '../theme/glass';
import { Icon, type IconName } from '../theme/Icon';
import { useTheme } from '../theme/ThemeProvider';
import { WordRuler } from '../theme/WordRuler';
import { fontScaleCap, spacing, typography } from '../theme/tokens';

/** What stands round the word inside the button. */
const AROUND = 2 * spacing.md + 4;

/** The page's main button in what the friends' faces leave of its row: its word, or a picture where that has no room. */
export function HeadButton({ label, icon, onPress, disabled, testID }: { label: string; icon: IconName; onPress: () => void; disabled?: boolean; testID: string }): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  const [room, setRoom] = useState(0);
  const [needs, setNeeds] = useState(0);
  const small = room > 0 && needs + AROUND > room;
  return (
    <View style={[styles.room, { flexDirection: dir.row }]} onLayout={(e) => setRoom(e.nativeEvent.layout.width)}>
      <WordRuler words={[label]} style={styles.word} maxFontSizeMultiplier={fontScaleCap.page} onWidths={([width]) => setNeeds(width!)} />
      <ClayButton
        label={label}
        picture={small ? <Icon name={icon} size={22} color={colors.textOnAccent} weight="bold" /> : undefined}
        onPress={onPress}
        tone="primary"
        size="compact"
        disabled={disabled}
        testID={testID}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  room: { flex: 1, justifyContent: 'flex-end' },
  word: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
});
