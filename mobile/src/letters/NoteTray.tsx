import type { ComponentRef, RefObject } from 'react';
import { StyleSheet, View } from 'react-native';
import { NOTE_MAX, NOTE_SIZES, PAINTS, type PaperNote, type PaperTone } from '@kurda/shared';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { Text, TextInput } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { PAINT_NAME, writingDirection } from './PaperSheet';
import { Choice, PaintDot, SwatchRow, ToolAction } from './PaperTools';
import { turnNote } from './paperKit';

/** What is under a sheet while a note on it is written: its words, how large and which way they lean, and their colour. */

/** The size of the "A" each note size shows as, in points. */
const LETTER_A: Readonly<Record<PaperNote['size'], number>> = { s: 13, m: 17, l: 23 };

export type NoteField = ComponentRef<typeof TextInput>;

export function NoteTray({
  note,
  onNote,
  onDone,
  onDelete,
  tone,
  problem,
  field,
  onFocus,
  onBlur,
  id,
}: {
  note: PaperNote;
  onNote: (change: (note: PaperNote) => PaperNote) => void;
  onDone: () => void;
  onDelete: () => void;
  tone: PaperTone;
  /** Why it cannot stay as it is. */
  problem: string | null;
  field: RefObject<NoteField | null>;
  onFocus?: () => void;
  onBlur?: () => void;
  id: (part: string) => string | undefined;
}): React.JSX.Element {
  const { t, rtl } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  return (
    <View style={styles.panel}>
      <View style={[styles.line, { flexDirection: dir.row }]}>
        <TextInput
          ref={field}
          value={note.text}
          onChangeText={(text) => onNote((n) => ({ ...n, text }))}
          onFocus={onFocus}
          onBlur={onBlur}
          maxLength={NOTE_MAX}
          accessibilityLabel={t('letters.paper.note')}
          returnKeyType="done"
          onSubmitEditing={() => field.current?.blur()}
          testID={id('note-input')}
          style={[styles.noteField, writingDirection(note.text, rtl), { color: colors.textPrimary, backgroundColor: colors.controlTrack }]}
        />
        <ClayButton label={t('common.done')} onPress={onDone} variant="outline" testID={id('note-done')} />
      </View>
      <View style={[styles.line, { flexDirection: dir.row }]}>
        <View style={[styles.group, { flexDirection: dir.row }]} accessibilityRole="radiogroup" accessibilityLabel={t('letters.paper.size')}>
          {NOTE_SIZES.map((size) => (
            <Choice key={size} label={t(`letters.paper.size.${size}`)} checked={note.size === size} onPress={() => onNote((n) => ({ ...n, size }))} testID={id(`note-size-${size}`)}>
              <Text allowFontScaling={false} style={[styles.sizeA, { fontSize: LETTER_A[size], color: colors.textPrimary }]}>
                A
              </Text>
            </Choice>
          ))}
        </View>
        <View style={[styles.group, { flexDirection: dir.row }]}>
          <ToolAction label={t('letters.paper.tiltLeft')} onPress={() => onNote((n) => turnNote(n, -1))} testID={id('note-tilt-left')}>
            <View style={styles.tiltLeft}>
              <Icon name="text-t" size={19} color={colors.textPrimary} />
            </View>
          </ToolAction>
          <ToolAction label={t('letters.paper.tiltRight')} onPress={() => onNote((n) => turnNote(n, 1))} testID={id('note-tilt-right')}>
            <View style={styles.tiltRight}>
              <Icon name="text-t" size={19} color={colors.textPrimary} />
            </View>
          </ToolAction>
          <ToolAction label={t('letters.paper.deleteNote')} onPress={onDelete} testID={id('note-delete')}>
            <Icon name="trash" size={19} color={colors.textPrimary} />
          </ToolAction>
        </View>
      </View>
      <SwatchRow label={t('letters.paper.colour')} testID={id('paints')}>
        {PAINTS.map((color) => (
          <Choice key={color} label={t(PAINT_NAME[color])} checked={color === note.color} onPress={() => onNote((n) => ({ ...n, color }))} testID={id(`paint-${color}`)}>
            <PaintDot paint={color} tone={tone} />
          </Choice>
        ))}
      </SwatchRow>
      {problem ? (
        <Text style={[styles.said, dir.text, { color: colors.danger }]} accessibilityLiveRegion="polite" testID={id('note-problem')}>
          {problem}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: spacing.xs + 2 },
  line: { alignItems: 'center', justifyContent: 'space-between', gap: spacing.xs },
  group: { alignItems: 'center', gap: 2 },
  sizeA: { fontWeight: typography.weights.semibold },
  tiltLeft: { transform: [{ rotate: '-15deg' }] },
  tiltRight: { transform: [{ rotate: '15deg' }] },
  noteField: { flex: 1, minWidth: 0, minHeight: MIN_TOUCH_TARGET, borderRadius: radii.md, paddingHorizontal: spacing.ms, fontSize: typography.sizes.text },
  said: { fontSize: typography.sizes.text, lineHeight: 21 },
});
