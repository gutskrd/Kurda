import { useSearchParams } from 'react-router-dom';
import type { GameDialect, GameDifficulty, ImpostorBoard, ImpostorOutcome } from '@kurda/shared';
import { IMPOSTOR_VERDICT_WON, impostorVerdict, type ImpostorVerdict } from '@kurda/shared';
import { useT } from '../i18n/I18nProvider';
import { GameRoom } from '../play/MultiRoom';
import { useGameView } from '../play/useGameView';
import { PartyLobbyNote, PartyPage } from '../party/PartyPage';
import { ImpostorBoardView, ImpostorReveal } from './Board';
import { categoriesAt, useImpostorCategories } from './categories';
import { Couch } from './Couch';
import { ImpostorStart } from './Start';
import './impostor.css';

const NEW_PATH = '/app/games/impostor';

/**
 * Impostor (/app/games/impostor): one word for all but the impostor, two rounds of Kurdish clues, then a vote.
 * Without an id it shows the start (Start.tsx); with one, the room (play/MultiRoom.tsx), found by id so the word is
 * never in the address; with `couch=1`, the one-phone game (Couch.tsx).
 */
export function Impostor(): React.JSX.Element {
  const [params] = useSearchParams();
  const id = params.get('id');
  if (!id && params.get('couch') === '1') {
    return (
      <PartyPage titleKey="games.couch.title" className="imp-page">
        <Couch />
      </PartyPage>
    );
  }
  return (
    <PartyPage titleKey="games.impostor.name" className="imp-page">
      {id ? (
        <Room key={id} id={id} />
      ) : (
        <ImpostorStart />
      )}
    </PartyPage>
  );
}

type LobbySettings = { difficulty?: string; clueSeconds?: number; category?: string | null };

/** The lobby's settings for those waiting: variety, level, any chosen category by its Kurdish name, and clue time. */
function LobbyNote({ dialect, settings }: { dialect: GameDialect; settings: LobbySettings }): React.JSX.Element {
  const t = useT();
  const offer = useImpostorCategories(settings.category ? dialect : null);
  const category = categoriesAt(offer, settings.difficulty as GameDifficulty | undefined).find((c) => c.slug === settings.category);
  return (
    <PartyLobbyNote
      dialect={dialect}
      difficulty={settings.difficulty}
      topic={category?.ku}
      extra={settings.clueSeconds ? t('games.party.seconds', { count: settings.clueSeconds }) : undefined}
    />
  );
}

/** Each player's own word on the end, so the table and the impostor each hear how it went for them. */
const VERDICT_KEY = {
  caught: 'games.impostor.verdict.caught',
  escaped: 'games.impostor.verdict.escaped',
  fooled: 'games.impostor.verdict.fooled',
  'caught-you': 'games.impostor.verdict.caughtYou',
} as const satisfies Record<ImpostorVerdict, string>;

function Room({ id }: { id: string }): React.JSX.Element {
  const t = useT();
  const room = useGameView<ImpostorBoard | null, ImpostorOutcome>('impostor', id, {
    deadlineOf: (v) => v.board?.turn?.endsAt ?? v.board?.vote?.endsAt ?? v.board?.guess?.endsAt ?? null,
  });
  return (
    <GameRoom
      game="impostor"
      id={id}
      room={room}
      newPath={NEW_PATH}
      newLabel={t('games.impostor.name')}
      lobbyNote={(v) => <LobbyNote dialect={v.dialect} settings={v.settings as LobbySettings} />}
      playing={(v) => <ImpostorBoardView view={v} skew={room.skew} move={room.move} />}
      ending={(v) => <ImpostorReveal view={v} />}
      verdict={(v) => {
        const mine = v.board ? impostorVerdict(v.board, v.me?.seat ?? null) : null;
        return mine ? { won: IMPOSTOR_VERDICT_WON[mine], label: t(VERDICT_KEY[mine]) } : null;
      }}
      scoreOf={(r) => t('games.party.points', { count: r.score })}
    />
  );
}
