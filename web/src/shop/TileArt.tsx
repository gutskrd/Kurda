import { itemCategory } from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { useAvatarSrc } from '../art/overrides';
import { TagPill } from '../profile/TagPill';
import { PictureFrame } from '../ranks/art';
import { ItemGlyph } from './ItemGlyph';
import { ItemPicture } from './ItemPicture';

/**
 * An item's picture on a card, or its kind's glyph without one. A word tag is drawn as the pill it is worn as, and a
 * frame round the viewer's own face, as each will look on their profile.
 */
export function TileArt({
  assetUrl,
  category,
  tag,
  frameSize = 104,
  glyphSize = 34,
}: {
  assetUrl: string | null;
  category: string;
  tag?: { label: string; meaning: string | null };
  frameSize?: number;
  glyphSize?: number;
}): React.JSX.Element {
  const { user } = useAuth();
  const face = useAvatarSrc(user?.avatarUrl);
  if (tag) {
    return (
      <span className="shop-tag-art" aria-hidden="true">
        <TagPill tag={tag} />
      </span>
    );
  }
  if (assetUrl && itemCategory(category) === 'frame') {
    return (
      <span className="cosmetic-frame" aria-hidden="true">
        <PictureFrame src={assetUrl} size={frameSize}>
          {face ? <img src={face} alt="" /> : <span className="art-frame-blank" />}
        </PictureFrame>
      </span>
    );
  }
  return assetUrl ? (
    <ItemPicture src={assetUrl} />
  ) : (
    <span className="item-glyph" aria-hidden="true">
      <ItemGlyph category={category} size={glyphSize} />
    </span>
  );
}
