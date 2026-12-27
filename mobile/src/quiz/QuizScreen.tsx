import { useEffect, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import { StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import { Pressable } from '../theme/Pressable';
import { QUIZ_SEATS_PLUS, playerRoom, type QuizBoard, type QuizOutcome } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { useCanBuy } from '../checkout/CheckoutProvider';
import { leftResults } from '../feedback/gameFinished';
import { GameFront } from '../games/GameFront';
import { groupDialects, useMpAvailabilityRead } from '../games/mpAvailability';
import { isKnownAdult, isPlusMember } from '../gifts/nudges';
import { sideBySide } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import { dialectNameKey } from '../i18n/dialectName';
import type { RootNavigation } from '../navigation/rootStack';
import { GameGround } from '../games/GameGround';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { HeaderBackScope, useHeaderBack } from '../navigation/headerBack';
import { GameRoom } from '../play/GameRoom';
import { InviteSheet } from '../play/InviteSheet';
import { JoinCodeLine } from '../play/JoinByCode';
import { childTableBase, useGameView } from '../play/useGameView';
import { useDirection } from '../reports/direction';
import { ClayButton, ErrorRetry } from '../theme/glass';
import { heldDim } from '../theme/MotionParts';
import { EmptyNote } from '../theme/EmptyState';
import { TileButton } from '../theme/Tile';
import { useTheme } from '../theme/ThemeProvider';
import { spacing, typography } from '../theme/tokens';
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
  if (!id) return <Start onExit={onExit} />;
  return (
    <GameGround game="quiz">
      <ScreenHeader title={t('games.quiz.name')} onBack={back} />
      <HeaderBackScope value={hold}>
        <QuizRoom key={id} id={id} onNew={() => setId(null)} onOpen={setId} />
      </HeaderBackScope>
    </GameGround>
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

function Start({ onExit }: { onExit: () => void }): React.JSX.Element {
  const { t } = useI18n();
  const { offers, failed, reload } = useMpAvailabilityRead('quiz');
  const [hosting, setHosting] = useState(false);
  const none = offers !== null && !failed && groupDialects(offers).length === 0;
  return (
    <GameFront
      game="quiz"
      title={t('games.quiz.name')}
      line={t('games.card.quiz')}
      how={STEPS.map((key) => t(key))}
      onBack={onExit}
      testID="game-front"
      foot={
        none || failed ? (
          <ClayButton label={t('games.solo.backToGames')} tone="neutral" size="large" onPress={onExit} />
        ) : (
          <TileButton label={t('games.quiz.host')} busy={offers === null} onPress={() => setHosting(true)} testID="quiz-host" />
        )
      }
      sheets={<SheetSlot>{hosting ? <InviteSheet target={{ kind: 'new', game: 'quiz' }} onClose={() => setHosting(false)} /> : null}</SheetSlot>}
    >
      {/* Unread is not the same as not offered: the night may well be there once Hevalo can be reached. */}
      {failed ? (
        <ErrorRetry onRetry={reload} />
      ) : none ? (
        <EmptyNote scene="hen">{t('games.quiz.notOffered')}</EmptyNote>
      ) : (
        <>
          <PlusSeatsLine />
          <JoinCodeLine />
        </>
      )}
    </GameFront>
  );
}

/** The room's settings for those waiting, how many players it seats, and to its host, when the room is not a member's, the one line about bigger rooms. */
function LobbyNote({ view }: { view: QuizView }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const s = view.settings as { questions?: number };
  const players = playerRoom(view);
  return (
    <View style={styles.note}>
      <Text style={[styles.body, styles.centre, { color: colors.textSecondary }]}>
        {sideBySide(
          [t(dialectNameKey(view.dialect)), !!s.questions && t('stories.questionsCount', { count: s.questions }), t('games.quiz.seats', { count: players })],
          locale,
        )}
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
  centre: { textAlign: 'center' },
  body: { fontSize: typography.sizes.text, lineHeight: 24 },
  note: { gap: spacing.sm },
  plusLine: { flexWrap: 'wrap', alignItems: 'center', columnGap: spacing.xs },
  plusText: { flexShrink: 1 },
  plusLink: { minHeight: 44, justifyContent: 'center' },
});
