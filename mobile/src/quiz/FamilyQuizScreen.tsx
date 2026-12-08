import { useState } from 'react';
import { Animated, ScrollView, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '../theme/Text';
import { JOIN_CODE_LENGTH, type MultiView, type QuizBoard, type QuizOutcome } from '@kurda/shared';
import type { Translate } from '../api/errors';
import type { ApiError } from '../api/types';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useAuth } from '../auth/AuthContext';
import { haptic } from '../feedback/haptics';
import { FormError } from '../family/parts';
import { useI18n } from '../i18n/I18nContext';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { typedCode } from '../play/joinCode';
import { useGameView } from '../play/useGameView';
import { useDirection } from '../reports/direction';
import { useErrorShake } from '../theme/animate';
import { ClayButton, GradientBackground } from '../theme/glass';
import { Loading } from '../theme/Loading';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { QuizBoardView, QuizPodium } from './QuizBoard';

/**
 * A child's profile at a quiz night its own family hosts: the room's code, then the same answering phone and podium as
 * anyone's (QuizBoard.tsx), read and answered through the child's own routes (api `/me/family/quiz`). The server admits
 * a child only to a room their family hosts, so a code from anyone else finds nothing. There is no roster, chat, invite
 * or report here: only the questions, the child's answers and the places.
 */
export function FamilyQuizScreen({ onExit }: { onExit: () => void }): React.JSX.Element {
  const { t } = useI18n();
  const [id, setId] = useState<string | null>(null);
  return (
    <GradientBackground>
      <ScreenHeader title={t('games.quiz.name')} onBack={onExit} />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {id ? <FamilyRoom key={id} id={id} onAnother={() => setId(null)} /> : <JoinFamilyNight onJoined={setId} />}
      </ScrollView>
    </GradientBackground>
  );
}

/** A refusal to join, in words for a child: a code that finds nothing points back to the family, never to friends. */
function joinError(error: ApiError, t: Translate): string {
  if (error.code === 'GAME_FULL') return t('stories.join.full');
  if (error.code === 'GAME_STARTED') return t('stories.join.started');
  if (error.kind === 'rate_limited' || error.status === 429) return t('play.join.tooMany');
  return t('games.quiz.family.notFound');
}

function JoinFamilyNight({ onJoined }: { onJoined: (id: string) => void }): React.JSX.Element {
  const { client } = useAuth();
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = code.length === JOIN_CODE_LENGTH;
  const shake = useErrorShake();

  const join = async (): Promise<void> => {
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    const res = await client.post<MultiView<QuizBoard | null>>('/me/family/quiz/join', { code });
    setBusy(false);
    if (res.ok && res.data && 'id' in res.data) {
      haptic('tap');
      onJoined(res.data.id);
      return;
    }
    shake.run();
    setError(res.ok ? t('games.quiz.family.notFound') : joinError(res.error, t));
  };

  return (
    <View style={styles.join}>
      <Text style={[styles.body, dir.text, { color: colors.textPrimary }]}>{t('games.quiz.family.intro')}</Text>
      <Animated.View style={{ transform: [{ translateX: shake.translateX }] }}>
        <TextInput
          value={code}
          onChangeText={(text) => {
            setCode(typedCode(text));
            setError(null);
          }}
          onSubmitEditing={() => void join()}
          autoCapitalize="characters"
          autoCorrect={false}
          autoComplete="off"
          maxLength={JOIN_CODE_LENGTH * 2}
          accessibilityLabel={t('games.quiz.family.code')}
          testID="family-quiz-code"
          style={[styles.field, { color: colors.textPrimary, backgroundColor: colors.glassFill, borderColor: error ? colors.danger : 'transparent' }]}
        />
      </Animated.View>
      {error ? <FormError text={error} testID="family-quiz-error" /> : null}
      <ClayButton
        label={t('games.quiz.family.join')}
        tone="primary"
        size="large"
        busy={busy}
        disabled={!ready}
        whyDisabled={t('press.why.codeFirst')}
        onPress={() => void join()}
        testID="family-quiz-join"
      />
    </View>
  );
}

function FamilyRoom({ id, onAnother }: { id: string; onAnother: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const room = useGameView<QuizBoard | null, QuizOutcome>('quiz', id, {
    base: `/me/family/quiz/${encodeURIComponent(id)}`,
    deadlineOf: (v) => (v.board && v.board.phase !== 'done' ? v.board.endsAt : null),
  });
  const [leaving, setLeaving] = useState(false);
  const { load } = room;
  if (load.state === 'loading') return <Loading style={styles.loading} />;
  const another = <ClayButton label={t('games.quiz.family.another')} tone="primary" size="large" onPress={onAnother} testID="family-quiz-another" />;
  if (load.state !== 'ready' || load.view.status === 'cancelled') {
    return (
      <View style={styles.join}>
        <Text style={[styles.body, styles.centre, { color: colors.textSecondary }]}>{t(load.state === 'ready' ? 'play.room.over' : 'games.quiz.family.notFound')}</Text>
        {another}
      </View>
    );
  }
  const view = load.view;
  const leave = async (): Promise<void> => {
    setLeaving(true);
    await room.act('leave');
    onAnother();
  };
  const leaveButton = <ClayButton label={t('play.room.leaveGame')} variant="outline" busy={leaving} onPress={() => void leave()} testID="family-quiz-leave" />;

  if (view.status === 'lobby') {
    return (
      <View style={styles.join}>
        <Text accessibilityLiveRegion="polite" style={[styles.body, styles.centre, { color: colors.textPrimary }]}>
          {t('play.room.waitingHost')}
        </Text>
        {leaveButton}
      </View>
    );
  }
  if (view.status === 'active') {
    return (
      <View style={styles.join}>
        <QuizBoardView view={view} skew={room.skew} move={room.move} />
        {leaveButton}
      </View>
    );
  }
  const mine = view.results?.find((r) => r.seat === view.me?.seat);
  return (
    <View style={styles.join}>
      <Text accessibilityRole="header" style={[styles.title, styles.centre, { color: colors.textPrimary }]}>
        {mine?.place === 1 ? t('games.youWon') : t('play.room.over')}
      </Text>
      <QuizPodium view={view} />
      {another}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.md },
  loading: { marginTop: spacing.xl },
  join: { gap: spacing.md },
  body: { fontSize: typography.sizes.text, lineHeight: 24 },
  centre: { textAlign: 'center' },
  title: { fontSize: typography.sizes.title, fontWeight: typography.weights.bold },
  field: {
    minHeight: MIN_TOUCH_TARGET + 20,
    borderRadius: radii.lg,
    borderWidth: 2,
    paddingHorizontal: spacing.md,
    fontSize: typography.sizes.title,
    fontWeight: typography.weights.semibold,
    letterSpacing: 8,
    textAlign: 'center',
  },
});
