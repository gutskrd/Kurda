import { useEffect, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import { StyleSheet, View } from 'react-native';
import { ScrollView } from '../theme/Scroll';
import { Text } from '../theme/Text';
import { Pressable } from '../theme/Pressable';
import { QUIZ_SEATS_PLUS, playerRoom, type QuizBoard, type QuizOutcome } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { useCanBuy } from '../checkout/CheckoutProvider';
import { leftResults } from '../feedback/gameFinished';
import { GameArt } from '../games/GameArt';
import { groupDialects, useMpAvailabilityRead } from '../games/mpAvailability';
import { isKnownAdult, isPlusMember } from '../gifts/nudges';
import { useI18n } from '../i18n/I18nContext';
import { dialectNameKey } from '../i18n/dialectName';
import type { RootNavigation } from '../navigation/rootStack';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { HeaderBackScope, useHeaderBack } from '../navigation/headerBack';
import { GameRoom } from '../play/GameRoom';
import { InviteSheet } from '../play/InviteSheet';
import { JoinCodeCard } from '../play/JoinByCode';
import { childTableBase, useGameView } from '../play/useGameView';
import { useDirection } from '../reports/direction';
import { ClayButton, ErrorRetry, GlassCard, GradientBackground } from '../theme/glass';
import { heldDim } from '../theme/MotionParts';
import { Icon } from '../theme/Icon';
import { Loading } from '../theme/Loading';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { SheetSlot } from '../theme/SheetSlot';
import { QuizBoardView, QuizPodium, type QuizView } from './QuizBoard';

const STEPS = ['games.quiz.how.host', 'games.quiz.how.answer', 'games.quiz.how.podium'] as const;

/**
 * Şeva Pirsan, the quiz night, on the phone (web/src/quiz/Quiz.tsx): one person hosts on a screen the room can see,
 * everyone else answers on their own phone, unless the host chose to play along and no one presents. Without an id,
 * the start; with one, the room (play/GameRoom.tsx). How many a room seats is the server's to say, from the host's
 * membership.
 */
export function QuizScreen({ id: initialId, onExit }: { id?: string; onExit: () => void }): React.JSX.Element {
  const { t } = useI18n();
  const [id, setId] = useState<string | null>(initialId ?? null);
  useEffect(() => {
    if (initialId) setId(initialId);
  }, [initialId]);
  useEffect(() => () => leftResults(), [id]);
  const { back, hold } = useHeaderBack(onExit);
  return (
    <GradientBackground>
      <ScreenHeader title={t('games.quiz.name')} onBack={back} />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <HeaderBackScope value={hold}>{id ? <QuizRoom key={id} id={id} onNew={() => setId(null)} onOpen={setId} /> : <Start />}</HeaderBackScope>
      </ScrollView>
    </GradientBackground>
  );
}

/**
 * The one line a host who is not a member is shown about bigger rooms: what membership gives, and a way to read about
 * it. Only to a known adult the checkout lets buy; it asks nothing, and the server sizes rooms whatever it says.
 */
export function PlusSeatsLine(): React.JSX.Element | null {
  const { user } = useAuth();
  const navigation = useNavigation<RootNavigation>();
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const canBuy = useCanBuy('plus');
  if (!canBuy || !isKnownAdult(user) || isPlusMember(user)) return null;
  return (
    <View style={[styles.plusLine, { flexDirection: dir.row }]} testID="quiz-plus-seats">
      <Text style={[styles.body, styles.plusText, dir.text, { color: colors.textSecondary }]}>{t('games.quiz.plusSeats', { count: QUIZ_SEATS_PLUS })}</Text>
      <Pressable onPress={() => navigation.navigate('Plus', { from: 'host' })} accessibilityRole="link" style={({ pressed }) => [styles.plusLink, pressed && heldDim]}>
        <Text style={[styles.body, { color: colors.primary }]}>{t('games.quiz.plusLink')}</Text>
      </Pressable>
    </View>
  );
}

function Start(): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const { offers, failed, reload } = useMpAvailabilityRead('quiz');
  const [hosting, setHosting] = useState(false);
  if (offers === null) return <Loading style={styles.loading} />;
  // Unread is not the same as not offered: the night may well be there once Hevalo can be reached.
  if (failed) return <ErrorRetry onRetry={reload} />;
  if (groupDialects(offers).length === 0) {
    return (
      <GlassCard>
        <View style={styles.none}>
          <Icon name="trophy" size={40} tone="primary" />
          <Text style={[styles.body, styles.centre, { color: colors.textSecondary }]}>{t('games.quiz.notOffered')}</Text>
        </View>
      </GlassCard>
    );
  }
  return (
    <>
      <View style={styles.hero}>
        <GameArt game="quiz" size={160} moving />
        <Text style={[styles.body, styles.centre, { color: colors.textPrimary }]}>{t('games.quiz.blurb')}</Text>
      </View>
      <GlassCard>
        <View style={styles.how}>
          <Text accessibilityRole="header" style={[styles.title, { color: colors.textPrimary }]}>
            {t('games.party.howTitle')}
          </Text>
          {STEPS.map((key, i) => (
            <View key={key} style={[styles.howStep, { flexDirection: dir.row }]}>
              <View style={[styles.howN, { backgroundColor: colors.textPrimary }]}>
                <Text style={[styles.howNText, { color: colors.background }]}>{i + 1}</Text>
              </View>
              <Text style={[styles.howText, dir.text, { color: colors.textPrimary }]}>{t(key)}</Text>
            </View>
          ))}
        </View>
      </GlassCard>
      <ClayButton label={t('games.quiz.host')} icon="trophy" tone="primary" size="large" onPress={() => setHosting(true)} testID="quiz-host" />
      <PlusSeatsLine />
      {/* A night somebody else hosts: its code opens it. */}
      <JoinCodeCard />
      <SheetSlot>{hosting ? <InviteSheet target={{ kind: 'new', game: 'quiz' }} onClose={() => setHosting(false)} /> : null}</SheetSlot>
    </>
  );
}

/** The room's settings for those waiting, how many players it seats, and to its host, when the room is not a member's, the one line about bigger rooms. */
function LobbyNote({ view }: { view: QuizView }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const s = view.settings as { questions?: number };
  const players = playerRoom(view);
  return (
    <View style={styles.note}>
      <Text style={[styles.body, styles.centre, { color: colors.textSecondary }]}>
        {t(dialectNameKey(view.dialect))}
        {s.questions ? ` · ${t('stories.questionsCount', { count: s.questions })}` : ''}
        {` · ${t('games.quiz.seats', { count: players })}`}
      </Text>
      {view.isHost && players < QUIZ_SEATS_PLUS ? <PlusSeatsLine /> : null}
    </View>
  );
}

/** One quiz night's room. With `child`, a child's profile sits at it on its own routes (Play with a code). */
export function QuizRoom({ id, onNew, onOpen, child = false }: { id: string; onNew: () => void; onOpen: (id: string) => void; child?: boolean }): React.JSX.Element {
  const { t } = useI18n();
  const room = useGameView<QuizBoard | null, QuizOutcome>('quiz', id, {
    base: child ? childTableBase(id) : undefined,
    deadlineOf: (v) => (v.board && v.board.phase !== 'done' ? v.board.endsAt : null),
  });
  return (
    <GameRoom
      game="quiz"
      id={id}
      room={room}
      onNew={onNew}
      onOpen={onOpen}
      child={child}
      newLabel={child ? t('child.codeGames.another') : t('games.newGame')}
      lobbyNote={(v) => <LobbyNote view={v} />}
      hostNote={false}
      playing={(v) => <QuizBoardView view={v} skew={room.skew} move={room.move} />}
      ending={(v) => <QuizPodium view={v} />}
      scoreOf={(r) => t('games.party.points', { count: r.score })}
    />
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.md },
  loading: { marginTop: spacing.xl },
  none: { alignItems: 'center', gap: spacing.sm },
  centre: { textAlign: 'center' },
  body: { fontSize: typography.sizes.text, lineHeight: 24 },
  title: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  hero: { alignItems: 'center', gap: spacing.sm },
  how: { gap: spacing.sm },
  howStep: { alignItems: 'flex-start', gap: spacing.sm },
  howN: { width: 26, height: 26, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  howNText: { fontWeight: typography.weights.bold },
  howText: { flex: 1, fontSize: typography.sizes.text, lineHeight: 23 },
  note: { gap: spacing.sm },
  plusLine: { flexWrap: 'wrap', alignItems: 'center', columnGap: spacing.xs },
  plusText: { flexShrink: 1 },
  plusLink: { minHeight: 44, justifyContent: 'center' },
});
