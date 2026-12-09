/** What the card said to a question, how each friend did, and the way to report the card's answer. */
import { useEffect, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import type { GameDialect, WhoAmIAnswer, WhoAmIQuestion, WhoAmISays, WhoAmITableMark } from '@kurda/shared';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { describeError } from '../api/errors';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { useDirection } from '../reports/direction';
import { Icon } from '../theme/Icon';
import { heldDim } from '../theme/MotionParts';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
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

/** A card and a question as the server knows them: by their ids on one phone, by game and seat at an online table. */
export type ReportBody = { identity: string; question: string } | { game: string; seat: number; question: string };

/**
 * Reporting a card's answer as wrong, at the foot of its verdict, for a reader who could see the card: one tap, then a
 * thank-you (also announced). The server only flags the card for its editors; nothing a player sends changes it. `done`
 * is for a verdict drawn again further down, so the thank-you stays.
 */
function ReportAnswer({ body, ink, done = false, onDone }: { body: ReportBody; ink: string; done?: boolean; onDone?: () => void }): React.JSX.Element {
  const { t } = useI18n();
  const { client } = useAuth();
  const dir = useDirection();
  const [state, setState] = useState<'ready' | 'sending' | 'done'>(done ? 'done' : 'ready');
  const [error, setError] = useState<string | null>(null);
  const thanked = state === 'done';
  useEffect(() => {
    if (thanked && !done) AccessibilityInfo.announceForAccessibility?.(t('games.whoAmI.reported'));
  }, [thanked, done, t]);
  const send = async (): Promise<void> => {
    setState('sending');
    setError(null);
    const res = await client.post<{ counted: boolean }>('/games/who-am-i/report', body);
    if (!res.ok) {
      setState('ready');
      setError(describeError(res.error, t));
      return;
    }
    setState('done');
    onDone?.();
  };
  return (
    <View accessibilityLiveRegion="polite" style={styles.report}>
      {thanked ? (
        <Text style={[styles.reportText, { color: ink }]}>{t('games.whoAmI.reported')}</Text>
      ) : (
        <Pressable
          onPress={() => void send()}
          disabled={state === 'sending'}
          accessibilityRole="button"
          accessibilityLabel={t('games.whoAmI.report')}
          accessibilityState={{ disabled: state === 'sending', busy: state === 'sending' }}
          style={({ pressed }) => [styles.reportButton, { flexDirection: dir.row }, pressed && heldDim]}
        >
          <Icon name="flag" size={16} color={ink} />
          <Text style={[styles.reportText, styles.reportLink, { color: ink }]}>{t('games.whoAmI.report')}</Text>
        </Pressable>
      )}
      {error ? (
        <Text accessibilityRole="alert" style={[styles.reportText, { color: ink }]}>
          {error}
        </Text>
      ) : null}
    </View>
  );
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
  /** The card and question to report, and whether this reader already has. */
  report?: { body: ReportBody; done?: boolean; onDone?: () => void } | null;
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
      {report ? <ReportAnswer key={JSON.stringify(report.body)} body={report.body} ink={paint.ink} done={report.done} onDone={report.onDone} /> : null}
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
  report: { alignSelf: 'stretch', alignItems: 'center', gap: 2 },
  reportButton: { minHeight: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: spacing.md, borderRadius: radii.xl },
  reportText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
  reportLink: { textDecorationLine: 'underline' },
  verdictRows: { alignSelf: 'stretch', gap: spacing.xs },
  verdictRow: { minHeight: 40, alignItems: 'center', gap: spacing.sm, paddingHorizontal: 12, paddingVertical: 6, borderRadius: radii.md },
  verdictName: { flex: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  verdictSaid: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  verdictMark: { alignItems: 'center', gap: 4 },
  verdictMarkText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
});
