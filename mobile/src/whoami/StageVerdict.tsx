/** What the card said to a question, how each friend did, and the way to report the card's answer. */
import { StyleSheet, View } from 'react-native';
import type { GameDialect, WhoAmIAnswer, WhoAmIQuestion, WhoAmISays, WhoAmITableMark } from '@kurda/shared';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { useDirection } from '../reports/direction';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { ReportAnswer, type AnswerReports, type ReportedAnswer } from './AnswerReport';
import { answerWord, kurdish } from './answerWords';
import { FILL } from './paper';
import { AnswerMark, Stamp } from './StageAnswers';
import { QuestionCard } from './StageQuestions';

/** How one friend's answer went, as the rows under a verdict name it. */
const MARK_KEY: Record<WhoAmITableMark, TranslationKey> = {
  right: 'games.whoAmI.answer.right',
  close: 'games.whoAmI.answer.close',
  wrong: 'games.whoAmI.answer.wrong',
  unsure: 'games.whoAmI.answer.unsure',
  none: 'games.whoAmI.answer.none',
};

/**
 * How it went, by a mark as well as a word: check right, wave close, cross wrong, question mark not sure. An answer let
 * run out has no mark.
 */
const MARKED_AS: Record<Exclude<WhoAmITableMark, 'none'>, WhoAmISays> = { right: 'yes', close: 'sometimes', wrong: 'no', unsure: 'unsure' };

/** How one seat answered the question, for the verdict. */
export interface VerdictAnswer {
  seat: number;
  name: string;
  /** What they said; null when their time ran out. */
  says: WhoAmISays | null;
  /** How the card scored it: right, close, wrong, not sure, or none for no answer in time. */
  mark: WhoAmITableMark;
}

/**
 * What the card said to a question, on a card of the answer's colour, with who asked, the question and how each friend
 * did. "Could be" says what it means, since a learner may not expect a card to give it. `quiet` draws it on the page's
 * surface, for the last question while the next turn is under way; `report` adds the way to report it.
 */
export function VerdictCard({
  dialect,
  heading,
  question,
  verdict,
  answers = [],
  note,
  quiet = false,
  plain = false,
  report = null,
}: {
  dialect: GameDialect;
  heading: string;
  question: WhoAmIQuestion;
  verdict: WhoAmIAnswer;
  answers?: readonly VerdictAnswer[];
  /** A line under the answer: how the friends did, on one phone. */
  note?: string;
  quiet?: boolean;
  /** The question's meaning is under it from the start, as when it was read out. */
  plain?: boolean;
  /** The card and question as the server knows them, for a reader who could see the card, and the screen's reports. */
  report?: { about: ReportedAnswer['about']; reports: AnswerReports } | null;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const paint = quiet
    ? { fill: colors.glassFill, ink: colors.textPrimary, soft: colors.textSecondary, veil: colors.controlTrack }
    : { fill: FILL[verdict].face, ink: FILL[verdict].ink, soft: FILL[verdict].soft, veil: FILL[verdict].veil };
  const said = answerWord(dialect, verdict, t);
  return (
    <View accessibilityLiveRegion="polite" style={[styles.verdict, { backgroundColor: paint.fill }]}>
      <Text style={[styles.verdictHeading, { color: paint.soft }]}>{heading}</Text>
      <QuestionCard key={question.id} dialect={dialect} question={question} ink={paint.ink} soft={paint.soft} plain={plain} />
      <View accessible accessibilityLabel={t('games.whoAmI.verdict', { answer: said })} style={styles.verdictSays}>
        <Text style={[styles.verdictLabel, { color: paint.soft }]}>{t('games.whoAmI.cardSays')}</Text>
        {quiet ? <Stamp dialect={dialect} answer={verdict} large /> : <Text style={[styles.verdictWord, kurdish(dialect), { color: paint.ink }]}>{said}</Text>}
      </View>
      {verdict === 'sometimes' ? <Text style={[styles.verdictEither, { color: paint.ink }]}>{t('games.whoAmI.eitherNote')}</Text> : null}
      {note ? <Text style={[styles.verdictNote, { color: paint.ink }]}>{note}</Text> : null}
      {answers.length > 0 ? (
        <View style={styles.verdictRows}>
          {answers.map((a) => {
            const word = a.says === null ? null : answerWord(dialect, a.says, t);
            const mark = t(MARK_KEY[a.mark]);
            return (
              <View
                key={a.seat}
                accessible
                accessibilityLabel={word ? `${a.name}: ${word}, ${mark}` : `${a.name}: ${mark}`}
                style={[styles.verdictRow, { flexDirection: dir.row, backgroundColor: paint.veil }]}
              >
                <Text style={[styles.verdictName, dir.text, { color: paint.ink }]} numberOfLines={1}>
                  {a.name}
                </Text>
                {word ? <Text style={[styles.verdictSaid, kurdish(dialect), { color: paint.ink }]}>{word}</Text> : null}
                <View style={[styles.verdictMark, { flexDirection: dir.row }]}>
                  {a.mark === 'none' ? null : <AnswerMark answer={MARKED_AS[a.mark]} size={14} color={paint.ink} />}
                  <Text style={[styles.verdictMarkText, { color: paint.ink }]}>{mark}</Text>
                </View>
              </View>
            );
          })}
        </View>
      ) : null}
      {report ? <ReportAnswer key={JSON.stringify(report.about)} answer={{ about: report.about, dialect, question, verdict }} reports={report.reports} ink={paint.ink} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  verdict: { alignItems: 'center', gap: spacing.sm, padding: spacing.md, borderRadius: radii.xl },
  verdictHeading: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
  verdictSays: { alignItems: 'center', gap: 2 },
  verdictLabel: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, letterSpacing: 0.8, textTransform: 'uppercase', textAlign: 'center' },
  verdictWord: { fontSize: typography.sizes.title, lineHeight: 54, fontWeight: typography.weights.bold, textAlign: 'center' },
  verdictNote: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
  // What "could be" means, straight under the card's word.
  verdictEither: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, textAlign: 'center' },
  // Reporting the card: a quiet line at the foot of the verdict, in the card's ink.
  verdictRows: { alignSelf: 'stretch', gap: spacing.xs },
  verdictRow: { minHeight: 40, alignItems: 'center', gap: spacing.sm, paddingHorizontal: 12, paddingVertical: 6, borderRadius: radii.md },
  verdictName: { flex: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  verdictSaid: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  verdictMark: { alignItems: 'center', gap: 4 },
  verdictMarkText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
});
