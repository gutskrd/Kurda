import { useState } from 'react';
import { COUCH_MAX_PLAYERS, IMPOSTOR_MAX_PLAYERS, IMPOSTOR_MIN_PLAYERS } from '@kurda/shared';
import { GameFront } from '../games/GameFront';
import { useI18n } from '../i18n/I18nContext';
import { usePartyOffer } from '../party/offer';
import { InviteSheet } from '../play/InviteSheet';
import { JoinCodeLine } from '../play/JoinByCode';
import { ClayButton } from '../theme/glass';
import { EmptyNote } from '../theme/EmptyState';
import { SheetSlot } from '../theme/SheetSlot';
import { TileButton } from '../theme/Tile';

const STEPS = ['games.impostor.how.card', 'games.impostor.how.clues', 'games.impostor.how.vote'] as const;

/**
 * The start of Impostor on the phone: on this phone first, since most games begin with people already in a room, then
 * with friends on their own screens, and a code somebody else gave. The way to play and the words are chosen on the next
 * page. Nothing is offered where there are no approved word cards, and the page says so.
 */
export function ImpostorStart({ onCouch, onExit }: { onCouch: () => void; onExit: () => void }): React.JSX.Element {
  const { t } = useI18n();
  const offer = usePartyOffer('impostor');
  const [inviting, setInviting] = useState(false);
  const none = offer !== null && offer.length === 0;
  return (
    <GameFront
      game="impostor"
      title={t('games.impostor.name')}
      line={t('games.impostor.hero.tagline')}
      how={[...STEPS.map((key) => t(key)), t('games.impostor.hero.meta', { min: IMPOSTOR_MIN_PLAYERS, max: IMPOSTOR_MAX_PLAYERS, couch: COUCH_MAX_PLAYERS })]}
      onBack={onExit}
      testID="game-front"
      foot={
        none ? (
          <ClayButton label={t('games.solo.backToGames')} tone="neutral" size="large" onPress={onExit} />
        ) : (
          <>
            <TileButton label={t('games.couch.open')} busy={offer === null} onPress={onCouch} />
            <ClayButton label={t('games.party.withFriends')} icon="people" tone="neutral" size="large" disabled={offer === null} onPress={() => setInviting(true)} />
          </>
        )
      }
      sheets={<SheetSlot>{inviting ? <InviteSheet target={{ kind: 'new', game: 'impostor' }} onClose={() => setInviting(false)} /> : null}</SheetSlot>}
    >
      {none ? <EmptyNote scene="hen">{t('games.impostor.notOffered')}</EmptyNote> : <JoinCodeLine />}
    </GameFront>
  );
}
