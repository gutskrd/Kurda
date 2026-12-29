import { useState } from 'react';
import { StyleSheet, View, type NativeSyntheticEvent, type TextInputSelectionChangeEventData } from 'react-native';
import { TextInput } from '../../theme/Text';
import { Pressable } from '../../theme/Pressable';
import { MIN_TOUCH_TARGET } from '../../a11y/a11y';
import { useI18n } from '../../i18n/I18nContext';
import { useDirection } from '../../reports/direction';
import { Icon } from '../../theme/Icon';
import { useTheme } from '../../theme/ThemeProvider';
import { radii, spacing, typography } from '../../theme/tokens';
import type { StepTools } from './StepFlow';
import { heldDim } from '../../theme/MotionParts';

/** iOS wants its own vocabulary for the same things Android names plainly. */
const TEXT_CONTENT_TYPE = {
  email: 'emailAddress',
  username: 'username',
  'current-password': 'password',
  'new-password': 'newPassword',
  'given-name': 'givenName',
  none: undefined,
} as const;

/**
 * The one field of a step: large, focused as its step arrives, with the return key going on as Continue does
 * (`tools.submit`); typing clears the last refusal (`tools.edited`). The question over it is its visible label; `label`
 * is what a screen reader calls it.
 *
 * A secure field gets the eye toggle, since a password you cannot read gets mistyped on a phone. `complete` tells the
 * keychain and password managers what to offer. Nothing typed is autocorrected, nor capitalised unless it is a name
 * (`capitalize`). A step with a second field focuses only its first (`autoFocus`). A field that inserts
 * text at the caret (the username's Kurdish keys) passes the caret it wants once (`selection`) and hears where it is
 * (`onSelectionChange`).
 */
export function GuideField({
  tools,
  value,
  onChangeText,
  label,
  secure = false,
  keyboardType = 'default',
  complete,
  capitalize = 'none',
  placeholder,
  maxLength,
  last = false,
  autoFocus = true,
  selection,
  onSelectionChange,
  testID,
}: {
  tools: StepTools;
  value: string;
  onChangeText: (next: string) => void;
  label: string;
  secure?: boolean;
  keyboardType?: 'default' | 'email-address';
  complete?: 'email' | 'username' | 'current-password' | 'new-password' | 'given-name';
  capitalize?: 'none' | 'words';
  placeholder?: string;
  maxLength?: number;
  /** The flow's last field: the return key says Done rather than Next. */
  last?: boolean;
  autoFocus?: boolean;
  /** Where the caret goes, once, after the screen inserted text at it. */
  selection?: { start: number; end: number };
  onSelectionChange?: (e: NativeSyntheticEvent<TextInputSelectionChangeEventData>) => void;
  testID?: string;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const mirrored = dir.row === 'row-reverse';
  const [reveal, setReveal] = useState(false);
  const refused = tools.error !== null;
  return (
    <View>
      <TextInput
        style={[
          styles.input,
          // A name is read its own way; an address or a password stands where the page begins.
          capitalize === 'words' ? dir.own : mirrored && styles.inputMirrored,
          secure ? (mirrored ? styles.inputRoomStart : styles.inputRoomEnd) : null,
          { backgroundColor: colors.controlTrack, borderColor: refused ? colors.danger : 'transparent', color: colors.textPrimary },
        ]}
        value={value}
        onChangeText={(next) => {
          tools.edited();
          onChangeText(next);
        }}
        placeholder={placeholder}
        placeholderTextColor={colors.textSecondary}
        secureTextEntry={secure && !reveal}
        autoCapitalize={capitalize}
        autoCorrect={false}
        spellCheck={false}
        selection={selection}
        onSelectionChange={onSelectionChange}
        keyboardType={keyboardType}
        autoComplete={complete}
        textContentType={TEXT_CONTENT_TYPE[complete ?? 'none']}
        accessibilityLabel={label}
        maxLength={maxLength}
        autoFocus={autoFocus}
        returnKeyType={last ? 'done' : 'next'}
        onSubmitEditing={tools.submit}
        // The keyboard stays up between one step and the next, rather than dropping and coming back.
        submitBehavior={last ? 'blurAndSubmit' : 'submit'}
        editable={!tools.busy}
        testID={testID}
      />
      {secure ? (
        <Pressable
          onPress={() => setReveal((v) => !v)}
          accessibilityRole="button"
          accessibilityLabel={reveal ? t('auth.hidePassword') : t('auth.showPassword')}
          accessibilityState={{ selected: reveal }}
          hitSlop={8}
          style={({ pressed }) => [styles.eye, mirrored ? styles.eyeStart : styles.eyeEnd, pressed && heldDim]}
        >
          <Icon name={reveal ? 'eye-off' : 'eye'} size={22} color={colors.textSecondary} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: MIN_TOUCH_TARGET + spacing.sm,
    borderWidth: 1,
    borderRadius: radii.lg,
    paddingVertical: spacing.sm + spacing.xs,
    paddingHorizontal: spacing.md,
    fontSize: typography.sizes.text,
  },
  inputMirrored: { textAlign: 'right' },
  inputRoomEnd: { paddingRight: spacing.xl + spacing.md },
  inputRoomStart: { paddingLeft: spacing.xl + spacing.md },
  eye: { position: 'absolute', top: 0, bottom: 0, justifyContent: 'center', paddingHorizontal: spacing.sm, minWidth: MIN_TOUCH_TARGET },
  eyeEnd: { right: spacing.xs },
  eyeStart: { left: spacing.xs },
});
