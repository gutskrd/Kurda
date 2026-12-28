/**
 * Reporting a card's answer as wrong. A tap on "Is this answer wrong?" opens a sheet that asks what the answer should
 * be, and only Send there tells the server, so a stray tap reports nothing. The choices are a fixed list, never free
 * text. The server only counts a report for the card's editors; it never changes the card.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import { reportsOf, type GameDialect, type WhoAmIAnswer, type WhoAmIQuestion, type WhoAmIReport } from '@kurda/shared';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { describeError } from '../api/errors';
import { useAuth } from '../auth/AuthContext';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { BottomSheet } from '../theme/BottomSheet';
import { FilterOption, FilterOptions } from '../theme/FilterSheet';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { heldDim } from '../theme/MotionParts';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { answerWord, gloss } from './answerWords';
import { QuestionCard } from './StageQuestions';

/** A card's answer to a question, with the card and question as the server knows them: by their ids on one phone, by game and seat at an online table. */
export interface ReportedAnswer {
  about: { identity: string; question: string } | { game: string; seat: number; question: string };
  dialect: GameDialect;
  question: WhoAmIQuestion;
  verdict: WhoAmIAnswer;
}

export interface AnswerReports {
  ask: (answer: ReportedAnswer) => void;
  isSent: (answer: ReportedAnswer) => boolean;
  /** The sheet itself, drawn by the screen rather than by the verdict, so it stays open while the table moves on. */
  sheet: ReactNode;
}

const keyOf = (answer: ReportedAnswer): string => JSON.stringify(answer.about);

/** One screen's reports: which answers this reader has reported, and the sheet that asks about the next one. */
export function useAnswerReports(): AnswerReports {
  const [open, setOpen] = useState(false);
  // The answer last asked about, kept while the sheet slides away, and counted so each opening starts with nothing chosen.
  const [asked, setAsked] = useState<{ answer: ReportedAnswer; n: number } | null>(null);
  const [sent, setSent] = useState<readonly string[]>([]);
  const { t } = useI18n();
  return {
    ask: (answer) => {
      setAsked((was) => ({ answer, n: (was?.n ?? 0) + 1 }));
      setOpen(true);
    },
    isSent: (answer) => sent.includes(keyOf(answer)),
    sheet: (
      <BottomSheet visible={open} onClose={() => setOpen(false)} title={t('games.whoAmI.report')} icon="flag" testID="answer-report">
        {asked ? (
          <ReportForm
            key={asked.n}
            answer={asked.answer}
            onSent={() => {
              setSent((was) => [...was, keyOf(asked.answer)]);
              setOpen(false);
            }}
          />
        ) : null}
      </BottomSheet>
    ),
  };
}

/** The way to report an answer, at the foot of its verdict in the card's ink; once reported, a thank-you that is also announced. */
export function ReportAnswer({ answer, reports, ink }: { answer: ReportedAnswer; reports: AnswerReports; ink: string }): React.JSX.Element {
  const { t } = useI18n();
  const dir = useDirection();
  const sent = reports.isSent(answer);
  const was = useRef(sent);
  useEffect(() => {
    if (sent && !was.current) AccessibilityInfo.announceForAccessibility?.(t('games.whoAmI.reported'));
    was.current = sent;
  }, [sent, t]);
  return (
    <View accessibilityLiveRegion="polite" style={styles.report}>
      {sent ? (
        <Text style={[styles.text, { color: ink }]}>{t('games.whoAmI.reported')}</Text>
      ) : (
        <Pressable
          onPress={() => reports.ask(answer)}
          accessibilityRole="button"
          accessibilityLabel={t('games.whoAmI.report')}
          style={({ pressed }) => [styles.button, { flexDirection: dir.row }, pressed && heldDim]}
        >
          <Icon name="flag" size={16} color={ink} grows />
          <Text style={[styles.text, styles.link, { color: ink }]}>{t('games.whoAmI.report')}</Text>
        </Pressable>
      )}
    </View>
  );
}

function ReportForm({ answer, onSent }: { answer: ReportedAnswer; onSent: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const { client } = useAuth();
  const [should, setShould] = useState<WhoAmIReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { dialect, question, verdict } = answer;
  const send = async (): Promise<void> => {
    if (!should || busy) return;
    setBusy(true);
    setError(null);
    const res = await client.post<{ counted: boolean }>('/games/who-am-i/report', { ...answer.about, should });
    if (!res.ok) {
      setBusy(false);
      setError(describeError(res.error, t));
      return;
    }
    haptic('tap');
    onSent();
  };
  /** An answer in the Kurdish being played, with the reader's word for it where that is another. */
  const named = (says: WhoAmIAnswer): string => {
    const own = gloss(dialect, says, t);
    return own ? `${answerWord(dialect, says, t)} (${own})` : answerWord(dialect, says, t);
  };
  return (
    <View style={styles.form}>
      <QuestionCard dialect={dialect} question={question} ink={colors.textPrimary} soft={colors.textSecondary} plain />
      <Text style={[styles.said, { color: colors.textSecondary }]}>{`${t('games.whoAmI.cardSays')} ${named(verdict)}`}</Text>
      <Text accessibilityRole="header" style={[styles.title, dir.text, { color: colors.textPrimary }]}>
        {t('games.whoAmI.report.should')}
      </Text>
      <FilterOptions label={t('games.whoAmI.report.should')}>
        {reportsOf(verdict).map((choice) => (
          <FilterOption key={choice} label={choice === 'misfit' ? t('games.whoAmI.report.misfit') : named(choice)} on={should === choice} onPress={() => setShould(choice)} />
        ))}
      </FilterOptions>
      {error ? (
        <Text accessibilityRole="alert" style={[styles.said, { color: colors.danger }]}>
          {error}
        </Text>
      ) : null}
      <ClayButton label={t('report.send')} tone="primary" busy={busy} disabled={!should} whyDisabled={t('games.whoAmI.report.should')} onPress={() => void send()} />
    </View>
  );
}

const styles = StyleSheet.create({
  report: { alignSelf: 'stretch', alignItems: 'center', gap: 2 },
  button: { minHeight: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: spacing.md, borderRadius: radii.xl },
  text: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
  link: { textDecorationLine: 'underline' },
  form: { gap: spacing.sm, paddingBottom: spacing.sm },
  said: { fontSize: typography.sizes.text, textAlign: 'center' },
  title: { marginTop: spacing.sm, fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
});
