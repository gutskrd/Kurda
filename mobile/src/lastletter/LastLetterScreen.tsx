import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import {
  LAST_LETTER_DEFAULT_TURN_SECONDS,
  LAST_LETTER_TURN_SECONDS,
  beatsBest,
  type LastLetterBoard,
  type LastLetterOutcome,
  type LetterDialect,
  type MultiView,
} from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { describeError } from '../api/errors';
import { leftResults } from '../feedback/gameFinished';
import { haptic } from '../feedback/haptics';
import { playSound } from '../feedback/sounds';
import { useI18n } from '../i18n/I18nContext';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { HeaderBackScope, useHeaderBack } from '../navigation/headerBack';
import { GameRoom, multiSeatName } from '../play/GameRoom';
import { InviteSheet } from '../play/InviteSheet';
import { JoinCodeCard } from '../play/JoinByCode';
import { childTableBase, useGameView } from '../play/useGameView';
import { ClayButton, GlassCard, GradientBackground, Segmented } from '../theme/glass';
import { KEYBOARD_ROOM } from '../theme/keyboard';
import { useTheme } from '../theme/ThemeProvider';
import { spacing, typography } from '../theme/tokens';
import { ChainReview, LastLetterBoardView } from './LastLetterBoard';
import { offeredDialects, useLastLetterAvailability } from './availability';
import { Loading } from '../theme/Loading';
import { SheetSlot } from '../theme/SheetSlot';
import { GameArt } from '../games/GameArt';
import { PersonalBest } from '../games/PersonalBest';
import { RoundNote, RoundPlayed, useDailyRound } from '../games/dailyRound';
import { dialectNameKey } from '../i18n/dialectName';

/** A dialect is called by its own name in every language, the way a language is. */

/**
 * The Last Letter: a word chain in one Kurdish, with friends or against Hevalo. Without an id it shows the start
 * (how to play, a game with friends via the invite sheet, a game against Hevalo, each only in dialects that
 * support it); with one, the room (play/GameRoom.tsx) with the chain inside. Codes, invites, cards and rematches
 * open a room as new params on this screen. Games with friends earn XP by finishing place; games against Hevalo
 * earn none.
 */
export function LastLetterScreen({ id: initialId, onExit }: { id?: string; onExit: () => void }): React.JSX.Element {
  const { t } = useI18n();
  const [id, setId] = useState<string | null>(initialId ?? null);
  useEffect(() => {
    if (initialId) setId(initialId);
  }, [initialId]);
  useEffect(() => () => leftResults(), [id]);
  const { back, hold } = useHeaderBack(onExit);
  return (
    <GradientBackground>
      <ScreenHeader title={t('games.lastLetter.name')} onBack={back} />
      {/* The word field sits under the chain: iOS insets the scroller for the keyboard, Android gives up its height. */}
      <KeyboardAvoidingView style={styles.flex} behavior={KEYBOARD_ROOM} enabled={Platform.OS === 'android'}>
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
        >
          <HeaderBackScope value={hold}>
            {id ? <LastLetterRoom key={id} id={id} onNew={() => setId(null)} onOpen={setId} /> : <Start onEnter={setId} onExit={onExit} />}
          </HeaderBackScope>
        </ScrollView>
      </KeyboardAvoidingView>
    </GradientBackground>
  );
}

function Start({ onEnter, onExit }: { onEnter: (id: string) => void; onExit: () => void }): React.JSX.Element {
  const { client } = useAuth();
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const answer = useLastLetterAvailability();
  const group = offeredDialects(answer, 'group');
  const solo = offeredDialects(answer, 'solo');
  const [dialect, setDialect] = useState<LetterDialect>(locale === 'ckb' ? 'ckb' : 'kmr');
  const [turn, setTurn] = useState<string>(String(LAST_LETTER_DEFAULT_TURN_SECONDS));
  const [inviting, setInviting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // One round a day covers both ways, so once it is played one notice stands in the place of both.
  const round = useDailyRound('last-letter');

  if (answer === null) return <Loading style={styles.loading} />;
  if (group.length === 0) {
    return (
      <GlassCard>
        <View style={styles.card}>
          <GameArt game="last-letter" size={72} />
          <Text style={[styles.blurb, { color: colors.textSecondary }]}>{t('games.lastLetter.notOffered')}</Text>
          {/* Not a dead end: the way back to the other games, as the website offers. */}
          <ClayButton label={t('games.solo.backToGames')} variant="outline" tone="primary" onPress={onExit} />
        </View>
      </GlassCard>
    );
  }
  const soloDialect = solo.includes(dialect) ? dialect : (solo[0] ?? null);

  const againstHevalo = async (): Promise<void> => {
    if (!soloDialect) return;
    setBusy(true);
    setError(null);
    const res = await client.post<MultiView<LastLetterBoard | null>>('/mp/last-letter/solo', { dialect: soloDialect, turnSeconds: Number(turn) });
    setBusy(false);
    if (res.ok && res.data?.id) onEnter(res.data.id);
    else if (!res.ok && !round.refused(res.error)) setError(describeError(res.error, t));
  };

  return (
    <>
      <GlassCard>
        <View style={styles.card}>
          {/* The game's own cover, as its stamp shows it. */}
          <GameArt game="last-letter" size={72} />
          <Text style={[styles.blurb, { color: colors.textSecondary }]}>{t('games.lastLetter.intro')}</Text>
          <Text style={[styles.note, { color: colors.textSecondary }]}>{t('games.lastLetter.softRule')}</Text>
        </View>
      </GlassCard>
      {round.spent ? (
        <RoundPlayed round={round} />
      ) : (
        <>
          <GlassCard>
            <View style={styles.card}>
              <Text accessibilityRole="header" style={[styles.title, { color: colors.textPrimary }]}>
                {t('games.lastLetter.withFriends')}
              </Text>
              <Text style={[styles.blurb, { color: colors.textSecondary }]}>{t('games.lastLetter.withFriendsBlurb')}</Text>
              <ClayButton label={t('games.lastLetter.withFriends')} icon="people" tone="primary" onPress={() => setInviting(true)} style={styles.stretch} />
            </View>
          </GlassCard>
          {soloDialect ? (
            <GlassCard>
              <View style={styles.card}>
                <Text accessibilityRole="header" style={[styles.title, { color: colors.textPrimary }]}>
                  {t('games.lastLetter.againstHevalo')}
                </Text>
                <Text style={[styles.blurb, { color: colors.textSecondary }]}>{t('games.lastLetter.againstHevaloBlurb')}</Text>
                {solo.length > 1 ? (
                  <View style={styles.stretch}>
                    <Segmented<LetterDialect> groupLabel={t('games.lastLetter.kurdish')} options={solo} value={soloDialect} onChange={setDialect} labelOf={(d) => t(dialectNameKey(d))} />
                  </View>
                ) : (
                  // With one dialect there is nothing to choose, but which one it is is still said.
                  <Text style={[styles.blurb, { color: colors.textSecondary }]}>{t('games.lastLetter.inDialect', { dialect: t(dialectNameKey(soloDialect)) })}</Text>
                )}
                <Text style={[styles.label, { color: colors.textSecondary }]}>{t('games.lastLetter.turnTime')}</Text>
                <View style={styles.stretch}>
                  <Segmented<string>
                    groupLabel={t('games.lastLetter.turnTime')}
                    options={LAST_LETTER_TURN_SECONDS.map(String)}
                    value={turn}
                    onChange={setTurn}
                    labelOf={(s) => t('games.lastLetter.seconds', { count: Number(s) })}
                  />
                </View>
                {error ? <Text style={[styles.error, { color: colors.danger }]}>{error}</Text> : null}
                <ClayButton label={busy ? t('games.starting') : t('games.play')} icon="game" tone="primary" busy={busy} onPress={() => void againstHevalo()} style={styles.stretch} />
                <RoundNote round={round} />
              </View>
            </GlassCard>
          ) : null}
        </>
      )}
      {/* A game somebody else made: its code opens it, whichever game it turns out to be. */}
      <JoinCodeCard />
      <SheetSlot>{inviting ? <InviteSheet target={{ kind: 'new', game: 'last-letter' }} round={round} onClose={() => setInviting(false)} /> : null}</SheetSlot>
    </>
  );
}

/** Whether the viewer found more words in a finished game than they ever had alone. */
function isNewBest(view: MultiView<LastLetterBoard | null>): boolean {
  return beatsBest(view.results?.find((r) => r.seat === view.me?.seat)?.score ?? 0, view.best);
}

/** One game's room. With `child`, a child's profile sits at it on its own routes (Play with a code). */
export function LastLetterRoom({ id, onNew, onOpen, child = false }: { id: string; onNew: () => void; onOpen: (id: string) => void; child?: boolean }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const room = useGameView<LastLetterBoard | null, LastLetterOutcome>('last-letter', id, {
    base: child ? childTableBase(id) : undefined,
    deadlineOf: (v) => v.board?.turn?.endsAt ?? null,
  });
  const view = room.load.state === 'ready' ? room.load.view : null;
  const playing = useRef(false);
  // Heard and felt as the game ends, not when an old result is opened again.
  useEffect(() => {
    if (view?.status === 'active') playing.current = true;
    else if (view?.status === 'finished' && playing.current) {
      playing.current = false;
      if (!isNewBest(view)) return;
      haptic('celebrate');
      playSound('reward');
    }
  }, [view]);
  return (
    <GameRoom
      game="last-letter"
      id={id}
      room={room}
      onNew={onNew}
      onOpen={onOpen}
      child={child}
      newLabel={child ? t('child.codeGames.another') : t('games.newGame')}
      lobbyNote={(v) => {
        const s = v.settings as { turnSeconds?: number };
        return (
          <Text style={[styles.note, { color: colors.textSecondary }]}>
            {t(dialectNameKey(v.dialect))}
            {s.turnSeconds ? ` · ${t('games.lastLetter.seconds', { count: s.turnSeconds })}` : ''}
          </Text>
        );
      }}
      playing={(v) => <LastLetterBoardView view={v} skew={room.skew} move={room.move} />}
      ending={(v) => {
        const name = (seat: number): string => {
          const p = v.players.find((x) => x.seat === seat);
          return p ? multiSeatName(p, t) : t('stories.player', { seat });
        };
        const review = v.board ? <ChainReview board={v.board} name={name} /> : null;
        const winner = v.results?.[0];
        const text =
          v.board?.endedBy === 'chain-full'
            ? t('games.lastLetter.chainFull')
            : v.mode === 'solo' && winner && v.players.find((p) => p.seat === winner.seat)?.bot
              ? t('games.lastLetter.hevaloWon')
              : winner && winner.seat === v.me?.seat
                ? t('games.lastLetter.lastStanding')
                : null;
        const best = isNewBest(v) ? <PersonalBest /> : v.best ? <Text style={[styles.blurb, { color: colors.textSecondary }]}>{t('games.best', { score: v.best })}</Text> : null;
        if (!text && !review && !best) return null;
        return (
          <>
            {text ? <Text style={[styles.blurb, { color: colors.textSecondary }]}>{text}</Text> : null}
            {best}
            {review}
          </>
        );
      }}
      scoreOf={(r) => t('games.lastLetter.words', { count: r.score })}
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.md },
  // Lay out a card's contents on an inner View: a GlassCard's own style only dresses its outside.
  card: { alignItems: 'center', gap: spacing.sm },
  stretch: { alignSelf: 'stretch', marginTop: spacing.sm },
  loading: { marginTop: spacing.xl },
  title: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, textAlign: 'center' },
  blurb: { fontSize: typography.sizes.text, textAlign: 'center', lineHeight: 23 },
  label: { fontSize: typography.sizes.text, marginTop: spacing.sm },
  note: { fontSize: typography.sizes.text, textAlign: 'center' },
  error: { fontSize: typography.sizes.text, textAlign: 'center' },
});
