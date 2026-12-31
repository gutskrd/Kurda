/** The pictures notices carry: a badge, a league, a game, a letter or a gift, drawn small on a row or a toast. */
import { useId, useMemo } from 'react';
import { badgeSvg, gameEmblemSvg, leagueEmblemSvg, letterEnvelopeSvg, plusGiftSvg, type FireLevel, type NoticePicture } from '@kurda/shared';
import { Fire } from '../components/Fire';
import { GiftBox } from '../gifts/GiftBox';

/** A streak notice's mark: Hevalo's own small fire, as beside every streak, rather than a generic flame. */
export const NOTE_FIRE: FireLevel = { stage: 'campfire', growth: 0.5 };

/** What a notification is about, drawn small at the end of its row, and on its toast (social/RailToasts.tsx). */
export function NotePicture({ picture }: { picture: NoticePicture }): React.JSX.Element {
  const id = `np${useId().replace(/[^A-Za-z0-9]/g, '')}`;
  const svg = useMemo(() => {
    switch (picture.kind) {
      case 'badge':
        return badgeSvg({ key: picture.key as Parameters<typeof badgeSvg>[0]['key'], tier: picture.tier, size: 88, idPrefix: id });
      case 'league':
        return leagueEmblemSvg({ tier: picture.tier, size: 88, idPrefix: id });
      case 'game':
        return gameEmblemSvg({ game: picture.game, size: 88, idPrefix: id });
      case 'letter':
        return letterEnvelopeSvg({ size: 88, idPrefix: id });
      case 'gift':
        // Hevalo+ shows itself; any other gift stays wrapped until it is opened
        return picture.plus ? plusGiftSvg({ term: picture.plus, size: 88, idPrefix: id, title: '' }) : null;
      default:
        return null;
    }
  }, [picture, id]);
  return (
    <span className={`note-picture note-picture--${picture.kind}`} aria-hidden="true">
      {svg ? (
        <span className="note-picture-art" dangerouslySetInnerHTML={{ __html: svg }} />
      ) : picture.kind === 'gift' ? (
        <GiftBox tier="rare" size={42} />
      ) : (
        <Fire size={32} level={NOTE_FIRE} still />
      )}
    </span>
  );
}
