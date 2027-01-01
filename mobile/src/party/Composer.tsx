import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text, TextInput } from '../theme/Text';
import { dialectDirection, type GameDialect } from '@kurda/shared';
import type { ApiError, ApiResult } from '../api/types';
import { ClayButton } from '../theme/glass';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';

/**
 * The box a party-game clue or guess is typed into, in the game's Kurdish (right to left for Soranî). Local slips
 * are shown before sending and server refusals after, both announced. Cleared once the move is taken. While `waiting`, the
 * words can be written ahead and are sent once the turn comes.
 */
export function PartyComposer({
  label,
  placeholder,
  sendLabel,
  dialect,
  maxLength,
  slip,
  waiting = false,
  onSend,
  errorOf,
}: {
  label: string;
  placeholder: string;
  sendLabel: string;
  dialect: GameDialect;
  maxLength: number;
  slip: (text: string) => string | null;
  /** It is somebody else's turn. */
  waiting?: boolean;
  onSend: (text: string) => Promise<ApiResult<unknown>>;
  errorOf: (error: ApiError) => string;
}): React.JSX.Element {
  const { colors } = useTheme();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const field = useRef<TextInput>(null);
  const rtl = dialectDirection(dialect).dir === 'rtl';
  const hint = text.trim() ? slip(text) : null;

  const send = async (): Promise<void> => {
    if (!text.trim() || hint || busy || waiting) return;
    setBusy(true);
    setError(null);
    const res = await onSend(text);
    setBusy(false);
    if (!res.ok) return setError(errorOf(res.error));
    setText('');
    // The table is what there is to look at now; a clue that was refused keeps the keyboard for another.
    field.current?.blur();
  };

  const note = error ?? hint;
  return (
    <View style={styles.compose}>
      <TextInput
        ref={field}
        value={text}
        onChangeText={(v) => {
          setText(v);
          setError(null);
        }}
        onSubmitEditing={() => void send()}
        submitBehavior="submit"
        waiting={busy}
        placeholder={placeholder}
        placeholderTextColor={colors.textSecondary}
        accessibilityLabel={label}
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={maxLength}
        returnKeyType="send"
        style={[
          styles.input,
          { writingDirection: rtl ? 'rtl' : 'ltr', textAlign: rtl ? 'right' : 'left' },
          { color: colors.textPrimary, borderColor: hint ? colors.danger : colors.clayBorder },
        ]}
      />
      <ClayButton label={busy ? '…' : sendLabel} tone="primary" busy={busy} disabled={!text.trim() || hint !== null || waiting} onPress={() => void send()} />
      {note ? (
        <Text accessibilityLiveRegion="polite" style={[styles.hint, { color: colors.danger }]}>
          {note}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  compose: { gap: spacing.sm },
  input: { minHeight: 48, fontSize: typography.sizes.text, borderWidth: 1, borderRadius: radii.md, paddingHorizontal: 12 },
  hint: { fontSize: typography.sizes.text },
});
