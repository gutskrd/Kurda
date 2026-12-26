import { type Ref } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { TextInput } from '../theme/Text';
import { PressAtOnce, Pressable } from '../theme/Pressable';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { Icon } from '../theme/Icon';
import { BAR_FIELD } from '../theme/KeyboardFollow';
import { useTheme } from '../theme/ThemeProvider';
import type { StickerKind } from '@kurda/shared';
import type { Mentioning } from '../social/MentionPeople';
import { StickerButton } from './StickerButton';
import { radii, spacing, typography } from '../theme/tokens';
import { pressedDim } from '../theme/motion';

/** The filled circle the arrow sits in, inside the 44pt touch. */
const DISC = 34;

/**
 * A conversation's message field: one rounded pill with the text on one side and Send inside it on the other,
 * growing upward to about five lines with Send staying by the last line.
 */
export function MessageField({
  value,
  onChangeText,
  onSend,
  maxLength,
  placeholder,
  onSticker,
  naming,
  ref,
}: {
  value: string;
  onChangeText: (text: string) => void;
  onSend: () => void;
  maxLength: number;
  /** What the empty field says; "Message" without one, which is also its name to a screen reader. */
  placeholder?: string;
  /** Sends a sticker: its button stands in Send's place until something is typed. */
  onSticker?: (kind: StickerKind) => void;
  /** Somebody being mentioned in it (social/MentionPeople.tsx), whose row the screen stands over the field. */
  naming?: Mentioning['field'];
  /** The text field itself, to bring the keyboard up for an answer. */
  ref?: Ref<TextInput>;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  return (
    <View style={[styles.field, { flexDirection: dir.row, backgroundColor: colors.controlTrack }]}>
      <TextInput
        ref={ref}
        style={[styles.fieldInput, dir.free, { color: colors.textPrimary }]}
        placeholder={placeholder ?? t('chat.messagePlaceholder')}
        placeholderTextColor={colors.textSecondary}
        value={value}
        onChangeText={onChangeText}
        {...naming}
        maxLength={maxLength}
        multiline
        // A browser draws an empty multi-line field two lines tall; a phone draws one, and is left to it.
        {...(Platform.OS === 'web' ? { rows: 1 } : null)}
        accessibilityLabel={t('chat.messagePlaceholder')}
        nativeID={BAR_FIELD}
      />
      {onSticker && value.trim() === '' ? <StickerButton onPick={onSticker} testID="chat-sticker" /> : <SendButton ready={value.trim().length > 0} onPress={onSend} />}
    </View>
  );
}

/**
 * The composer's Send button, shared by chats, club threads and comments: an arrow in a filled circle once there
 * is something to send, a faint arrow before, filled in the colour your own messages use. Empty, it is disabled
 * and announced as such. `label` names it when it is not sending a message ("Post comment").
 */
export function SendButton({ ready, onPress, label }: { ready: boolean; onPress: () => void; label?: string }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  return (
    // Beside the keyboard, where nothing scrolls under it.
    <PressAtOnce>
      <Pressable
        onPress={onPress}
        disabled={!ready}
        accessibilityRole="button"
        accessibilityLabel={label ?? t('chat.send')}
        accessibilityState={{ disabled: !ready }}
        style={({ pressed }) => [styles.button, { opacity: pressed ? pressedDim : 1 }]}
      >
        <View style={[styles.disc, { backgroundColor: ready ? colors.bubbleMine : 'transparent' }]}>
          <Icon name="send" size={18} color={ready ? colors.bubbleMineInk : colors.textSecondary} />
        </View>
      </Pressable>
    </PressAtOnce>
  );
}

const styles = StyleSheet.create({
  // The buttons stay by the last line as a long message grows the field upwards.
  field: { flex: 1, alignItems: 'flex-end', borderRadius: radii.xl },
  // 44 on one line, as every field is: the line and the padding round it add up to it.
  fieldInput: {
    flex: 1,
    minHeight: MIN_TOUCH_TARGET,
    maxHeight: 120,
    paddingHorizontal: spacing.md,
    paddingTop: 11,
    paddingBottom: 11,
    fontSize: typography.sizes.text,
    lineHeight: 22,
    textAlignVertical: 'center',
  },
  button: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' },
  disc: { width: DISC, height: DISC, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
});
