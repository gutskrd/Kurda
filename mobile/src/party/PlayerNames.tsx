import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { pressedDim } from '../theme/motion';
import { Pressable } from '../theme/Pressable';
import { Text, TextInput } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';

/**
 * The players' names for a game on one phone (impostor/CouchGame, whoami/WhoAmICouch): a box per player, removable
 * down to the fewest the game takes, and a way to add one up to the most. Each row keeps its own id however rows are
 * removed, so the box being typed in keeps its focus and its text.
 */

let seats = 0;
const seatId = (): string => `seat-${(seats += 1)}`;

export function PlayerNames({
  names,
  onNames,
  min,
  max,
  maxLength,
}: {
  names: readonly string[];
  onNames: (next: string[]) => void;
  min: number;
  max: number;
  maxLength: number;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const [ids, setIds] = useState<string[]>(() => names.map(seatId));
  // Each box by its row's id, so Next on the keyboard moves to the box below and the last one closes the keyboard.
  const boxes = useRef(new Map<string, TextInput>());
  // Names put in from elsewhere (those kept from last time) are a fresh set of rows.
  let rows = ids;
  if (ids.length !== names.length) {
    rows = names.map(seatId);
    setIds(rows);
  }
  const canRemove = names.length > min;
  const canAdd = names.length < max;
  const remove = (i: number): void => {
    setIds(rows.filter((_, j) => j !== i));
    onNames(names.filter((_, j) => j !== i));
  };
  const add = (): void => {
    setIds([...rows, seatId()]);
    onNames([...names, '']);
  };

  return (
    <>
      <View style={styles.names}>
        {names.map((name, i) => {
          // An empty box takes the name on its placeholder: "Player 3".
          const placeholder = t('games.couch.playerName', { n: i + 1 });
          const row = rows[i] ?? `row-${i}`;
          const below = rows[i + 1];
          return (
            <View key={row} style={[styles.nameRow, { flexDirection: dir.row }]}>
              {/* The player's initial on a quiet disc, for contrast off the table. */}
              <View style={[styles.nameN, { backgroundColor: colors.controlTrack }]}>
                <Text style={[styles.nameNText, { color: colors.textPrimary }]}>{name.trim() === '' ? i + 1 : name.trim().slice(0, 1).toUpperCase()}</Text>
              </View>
              <TextInput
                ref={(box) => {
                  if (box) boxes.current.set(row, box);
                  else boxes.current.delete(row);
                }}
                value={name}
                onChangeText={(v) => onNames(names.map((n, j) => (j === i ? v : n)))}
                maxLength={maxLength}
                placeholder={placeholder}
                placeholderTextColor={colors.textSecondary}
                accessibilityLabel={placeholder}
                autoCorrect={false}
                autoComplete="off"
                returnKeyType={below ? 'next' : 'done'}
                submitBehavior={below ? 'submit' : 'blurAndSubmit'}
                onSubmitEditing={() => (below ? boxes.current.get(below)?.focus() : undefined)}
                style={[styles.nameInput, dir.text, { color: colors.textPrimary, backgroundColor: colors.controlTrack }]}
              />
              {canRemove ? (
                <Pressable
                  onPress={() => remove(i)}
                  accessibilityRole="button"
                  accessibilityLabel={t('games.couch.removePlayer', { name: name.trim() === '' ? placeholder : name })}
                  style={({ pressed }) => [styles.nameRemove, { opacity: pressed ? pressedDim : 1 }]}
                >
                  <Icon name="close" size={18} color={colors.textSecondary} />
                </Pressable>
              ) : null}
            </View>
          );
        })}
      </View>
      {canAdd ? <ClayButton label={t('games.couch.addPlayer')} icon="plus" variant="outline" onPress={add} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  names: { gap: spacing.sm },
  nameRow: { alignItems: 'center', gap: spacing.sm },
  nameN: { width: 36, height: 36, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  nameNText: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  // A text field is as wide as its text unless allowed to shrink; without it the row runs off the card.
  nameInput: { flex: 1, minWidth: 0, minHeight: 48, fontSize: typography.sizes.text, borderRadius: radii.md, paddingHorizontal: 12 },
  nameRemove: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' },
});
