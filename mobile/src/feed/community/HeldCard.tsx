import { useState } from 'react';
import { menuPostOf, usePostMenu } from '../../composer/PostExtras';
import { SheetSlot } from '../../theme/SheetSlot';
import { PostWheel } from '../PostWheel';
import { PageComments } from '../page/PageComments';
import type { FeedItem } from '../types';
import { usePostDeeds } from '../usePostDeeds';
import { usePostEngagement, type Mine } from '../usePostEngagement';
import type { Spot } from '../../theme/wheelShape';

/**
 * What the card last held down in Community offers: its round menu, and the sheets, the camera and the comments that
 * open from it. One stands for the whole grid, so its cards stay as light as pictures; it stays when the menu has gone,
 * since what was chosen goes on.
 */
export function HeldCard({
  item,
  at,
  onReact,
  onChanged,
  onClose,
}: {
  item: FeedItem;
  /** Where the finger is, while the menu is up. */
  at: Spot | null;
  /** A reaction was given, for the card to show. */
  onReact: (given: Mine) => void;
  onChanged: (next: FeedItem) => void;
  onClose: () => void;
}): React.JSX.Element {
  const [talking, setTalking] = useState(false);
  const engage = usePostEngagement(item);
  const { deeds, sheets } = usePostDeeds(item, engage, () => setTalking(true));
  const menu = usePostMenu(menuPostOf(item), { onWall: true });
  const react = (given: Mine): void => {
    onReact(given);
    engage.answering.give(null, given.mark);
  };
  return (
    <>
      {at ? <PostWheel item={item} menu={menu} engage={engage} deeds={deeds} onReact={react} at={at} onClose={onClose} /> : null}
      <SheetSlot>{talking ? <PageComments item={item} onChanged={onChanged} onClose={() => setTalking(false)} /> : null}</SheetSlot>
      {sheets}
      {menu.sheet}
    </>
  );
}
