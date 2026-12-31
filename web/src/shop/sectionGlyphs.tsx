/**
 * The glyph on each shop section's tab, from the outline set the bottom tab bar draws with, filled on the chosen tab as
 * the bar's are. The phone's Shop and seed shop use the same mapping.
 */
import type { SeedShopSection, ShopSection } from '@kurda/shared';
import { Basket } from '@phosphor-icons/react/dist/icons/Basket';
import { Flask } from '@phosphor-icons/react/dist/icons/Flask';
import { Flower } from '@phosphor-icons/react/dist/icons/Flower';
import { FrameCorners } from '@phosphor-icons/react/dist/icons/FrameCorners';
import { Gift } from '@phosphor-icons/react/dist/icons/Gift';
import { Image } from '@phosphor-icons/react/dist/icons/Image';
import { Medal } from '@phosphor-icons/react/dist/icons/Medal';
import { Package } from '@phosphor-icons/react/dist/icons/Package';
import { Park } from '@phosphor-icons/react/dist/icons/Park';
import { Plant } from '@phosphor-icons/react/dist/icons/Plant';
import { SquaresFour } from '@phosphor-icons/react/dist/icons/SquaresFour';
import { Star } from '@phosphor-icons/react/dist/icons/Star';
import { Tag } from '@phosphor-icons/react/dist/icons/Tag';
import { Tree } from '@phosphor-icons/react/dist/icons/Tree';
import { named, type P } from '../components/icon-kit';

export type SectionGlyph = (props: P) => React.JSX.Element;

export const SHOP_SECTION_GLYPH: Readonly<Record<ShopSection, SectionGlyph>> = {
  offers: named(Package, 24),
  background: named(Image, 24),
  icon: named(Star, 24),
  frame: named(FrameCorners, 24),
  tag: named(Tag, 24),
  sticker: named(Gift, 24),
  other: named(SquaresFour, 24),
  birdGarden: named(Plant, 24),
};

/** The set has no bench of its own, so the garden's things wear the park bench under its tree. */
export const SEED_SECTION_GLYPH: Readonly<Record<SeedShopSection, SectionGlyph>> = {
  crops: named(Basket, 24),
  flowers: named(Flower, 24),
  trees: named(Tree, 24),
  decor: named(Park, 24),
  keepsakes: named(Medal, 24),
  potions: named(Flask, 24),
};
