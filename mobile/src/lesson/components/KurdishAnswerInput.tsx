import { StyleSheet, type StyleProp, type TextStyle } from 'react-native';
import { TextInput } from '../../theme/Text';
import { useSubmitAnswer } from './submitAnswer';
import { TipSpot } from './TipSpot';
import { isSoraniDialect, type LessonLang } from '@kurda/shared';
import { meaningText } from '../meaningText';
import { typography } from '../../theme/tokens';
import { useTheme } from '../../theme/ThemeProvider';
import { AnswerMotion } from '../../theme/MotionParts';
import { useValley } from '../ValleyScope';
import { CARD } from '../valley';

/**
 * A lesson's answer box (Translate, Listening, Writing), in the course's variety: Soranî is typed right to left. The
 * phone's own keyboard types every letter, and grading reads a word without its marks too.
 *
 * Once graded the field reacts: green with a small pop when accepted, red with one shake when not (under Reduce
 * Motion only the colour changes).
 */
export function KurdishAnswerInput({
  text,
  onChangeText,
  dialect,
  disabled,
  placeholder,
  placeholderTextColor,
  accessibilityLabel,
  multiline = false,
  verdict = null,
  meaningLang,
  style,
}: {
  text: string;
  onChangeText: (text: string) => void;
  /** The course's variety (`SessionView.dialect`); Kurmancî when unknown. */
  dialect?: string | null;
  disabled: boolean;
  placeholder: string;
  placeholderTextColor: string;
  accessibilityLabel: string;
  multiline?: boolean;
  /** How the answer was graded, once it has been. */
  verdict?: 'right' | 'wrong' | null;
  /** The answer is a meaning in this lesson language (a to-English item), typed its own way. */
  meaningLang?: LessonLang;
  style?: StyleProp<TextStyle>;
}): React.JSX.Element {
  const { colors } = useTheme();
  const valley = useValley();
  const sorani = isSoraniDialect(dialect);
  // Return checks a one-line answer, so a typed answer needs no reach for the button.
  const submit = useSubmitAnswer();
  const sends = !multiline && submit !== null;

  return (
    <TipSpot name="field">
      <AnswerMotion verdict={verdict}>
        <TextInput
          value={text}
          onChangeText={onChangeText}
          editable={!disabled}
          multiline={multiline}
          returnKeyType={sends ? 'go' : undefined}
          submitBehavior={sends ? 'submit' : undefined}
          onSubmitEditing={sends ? () => submit() : undefined}
          placeholder={placeholder}
          placeholderTextColor={placeholderTextColor}
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          accessibilityLabel={accessibilityLabel}
          accessibilityLanguage={meaningLang}
          style={[
            styles.field,
            { color: colors.textPrimary, backgroundColor: valley.card, borderColor: valley.line },
            style,
            meaningLang ? meaningText(meaningLang).style : sorani && styles.rtl,
            verdict &&
              (verdict === 'right'
                ? { opacity: 1, backgroundColor: valley.greenWash, borderColor: valley.green }
                : { opacity: 1, backgroundColor: valley.wrongWash, borderColor: valley.wrong }),
          ]}
        />
      </AnswerMotion>
    </TipSpot>
  );
}

const styles = StyleSheet.create({
  rtl: { writingDirection: 'rtl', textAlign: 'right' },
  field: { borderWidth: CARD.edge, borderRadius: CARD.radius, fontSize: typography.sizes.text },
});
