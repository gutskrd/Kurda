import { useState } from 'react';
import { ClayButton } from '../theme/glass';
import { PictureButton } from '../theme/PictureButton';
import { useI18n } from '../i18n/I18nContext';
import { InviteSheet } from './InviteSheet';
import { ParentalNote } from '../parental/ParentalNote';
import { useParentalOff } from '../parental/supervision';
import { SheetSlot } from '../theme/SheetSlot';

/**
 * "Play" with a friend (contract §B1): a full button on their profile, a round controller on a friends-list row. Both open the
 * invite sheet with the friend picked.
 */
export function PlayWithButton({ friendId, name, compact = false }: { friendId: string; name: string; compact?: boolean }): React.JSX.Element | null {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  // A parent turned online games off: the icon in a list goes, and the profile's button says so instead.
  const gamesOff = useParentalOff('games');
  if (gamesOff) return compact ? null : <ParentalNote part="games" />;
  return (
    <>
      {compact ? (
        <PictureButton icon="game" label={t('play.withName', { name })} onPress={() => setOpen(true)} accent />
      ) : (
        <ClayButton label={t('games.play')} icon="game" tone="primary" variant="outline" size="large" onPress={() => setOpen(true)} />
      )}
      <SheetSlot>{open ? <InviteSheet target={{ kind: 'new', friendId }} onClose={() => setOpen(false)} /> : null}</SheetSlot>
    </>
  );
}
