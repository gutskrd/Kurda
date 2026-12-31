import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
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
import { sideBySide } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import { GameGround } from '../games/GameGround';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { HeaderBackScope, useHeaderBack } from '../navigation/headerBack';
import { GameRoom } from '../play/GameRoom';
import { InviteSheet } from '../play/InviteSheet';
import { JoinCodeLine } from '../play/JoinByCode';
import { childTableBase, useGameView } from '../play/useGameView';
import { ClayButton, Segmented } from '../theme/glass';
import { useTheme } from '../theme/ThemeProvider';
import { typography } from '../theme/tokens';
import { ChainReview, LastLetterBoardView } from './LastLetterBoard';
import { offeredDialects, useLastLetterAvailability } from './availability';
import { LAST_LETTER_CARD } from './learnCard';
import { EmptyNote } from '../theme/EmptyState';
import { TileButton } from '../theme/Tile';
import { SheetSlot } from '../theme/SheetSlot';
import { GameFront } from '../games/GameFront';
import { PersonalBest } from '../games/PersonalBest';
import { RoundNote, RoundPlayed, useDailyRound } from '../games/dailyRound';
import { dialectNameKey } from '../i18n/dialectName';
import { useOfflineLine } from '../net/saysOffline';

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
  if (!id) return <Start onEnter={setId} onExit={onExit} />;
  return (
    <GameGround game="last-letter">
      <ScreenHeader title={t('games.lastLetter.name')} onBack={back} />
      <HeaderBackScope value={hold}>
        <LastLetterRoom key={id} id={id} onNew={() => setId(null)} onOpen={setId} />
      </HeaderBackScope>
    </GameGround>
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
  useOfflineLine(error);
  // One round a day covers both ways, so once it is played one notice stands in the place of both.
  const round = useDailyRound('last-letter');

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

  const page = { game: 'last-letter', title: t('games.lastLetter.name'), line: t(LAST_LETTER_CARD.lineKey), onBack: onExit, testID: 'game-front' } as const;
  if (answer !== null && group.length === 0) {
    return (
      <GameFront {...page} foot={<ClayButton label={t('games.solo.backToGames')} tone="neutral" size="large" onPress={onExit} />}>
        <EmptyNote scene="hen">{t('games.lastLetter.notOffered')}</EmptyNote>
      </GameFront>
    );
  }
  return (
    <GameFront
      {...page}
      how={[t('games.lastLetter.intro'), t('games.lastLetter.softRule'), t('games.lastLetter.withFriendsBlurb'), t('games.lastLetter.againstHevaloBlurb')]}
      foot={
        round.spent ? null : (
          <>
            {soloDialect || answer === null ? (
              <TileButton label={t('games.lastLetter.againstHevalo')} busy={busy || answer === null} onPress={() => void againstHevalo()} />
            ) : null}
            {answer !== null && !soloDialect ? (
              <TileButton label={t('games.lastLetter.withFriends')} onPress={() => setInviting(true)} />
            ) : (
              <ClayButton label={t('games.lastLetter.withFriends')} icon="people" tone="neutral" size="large" disabled={answer === null} onPress={() => setInviting(true)} />
            )}
          </>
        )
      }
      sheets={<SheetSlot>{inviting ? <InviteSheet target={{ kind: 'new', game: 'last-letter' }} round={round} onClose={() => setInviting(false)} /> : null}</SheetSlot>}
    >
      {round.spent ? (
        <RoundPlayed round={round} />
      ) : soloDialect ? (
        <>
          {solo.length > 1 ? (
            <Segmented<LetterDialect> groupLabel={t('games.lastLetter.kurdish')} options={solo} value={soloDialect} onChange={setDialect} labelOf={(d) => t(dialectNameKey(d))} />
          ) : null}
          <Segmented<string>
            groupLabel={t('games.lastLetter.turnTime')}
            options={LAST_LETTER_TURN_SECONDS.map(String)}
            value={turn}
            onChange={setTurn}
            labelOf={(s) => t('games.lastLetter.seconds', { count: Number(s) })}
          />
          <RoundNote round={round} />
        </>
      ) : null}
      {error ? <Text style={[styles.error, { color: colors.danger }]}>{error}</Text> : null}
      <JoinCodeLine />
    </GameFront>
  );
}

/** Whether the viewer found more words in a finished game than they ever had alone. */
function isNewBest(view: MultiView<LastLetterBoard | null>): boolean {
  return beatsBest(view.results?.find((r) => r.seat === view.me?.seat)?.score ?? 0, view.best);
}

/** One game's room. With `child`, a child's profile sits at it on its own routes (Play with a code). */
export function LastLetterRoom({ id, onNew, onOpen, child = false }: { id: string; onNew: () => void; onOpen: (id: string) => void; child?: boolean }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const room = useGameView<LastLetterBoard | null, LastLetterOutcome>('last-letter', id, {
    base: child ? childTableBase(id) : undefined,
    deadlineOf: (v) => v.board?.turn?.endsAt ?? null,
  });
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
            {sideBySide([t(dialectNameKey(v.dialect)), !!s.turnSeconds && t('games.lastLetter.seconds', { count: s.turnSeconds })], locale)}
          </Text>
        );
      }}
      best={isNewBest}
      playing={(v) => <LastLetterBoardView view={v} skew={room.skew} move={room.move} />}
      ending={(v) => {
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
        if (!text && !best) return null;
        return (
          <>
            {text ? <Text style={[styles.blurb, { color: colors.textSecondary }]}>{text}</Text> : null}
            {best}
          </>
        );
      }}
      after={(v) => (v.board ? <ChainReview board={v.board} players={v.players} /> : null)}
      scoreOf={(r) => t('games.lastLetter.words', { count: r.score })}
    />
  );
}

const styles = StyleSheet.create({
  blurb: { fontSize: typography.sizes.text, textAlign: 'center', lineHeight: 23 },
  note: { fontSize: typography.sizes.text, textAlign: 'center' },
  error: { fontSize: typography.sizes.text, textAlign: 'center' },
});
