/** Art slots' names and the lookup of an uploaded picture (art-slots.ts), apart from the art catalogues so the apps can look slots up without loading them. */

export const ART_SLOT_FAMILIES = ['badge', 'rank', 'league', 'frame', 'avatar', 'event'] as const;
export type ArtSlotFamily = (typeof ART_SLOT_FAMILIES)[number];

const KEY = '[a-z0-9][a-z0-9_-]{0,47}';
const SLOT = new RegExp(`^(${ART_SLOT_FAMILIES.join('|')}):(${KEY})(?::(${KEY}))?$`);

export interface ArtSlotParts {
  family: ArtSlotFamily;
  key: string;
  level: string | null;
}

/** A slot's name in parts, or null when it is not a slot's name at all. */
export function parseArtSlot(slot: string): ArtSlotParts | null {
  const m = SLOT.exec(slot);
  return m ? { family: m[1] as ArtSlotFamily, key: m[2]!, level: m[3] ?? null } : null;
}

export function artSlot(family: ArtSlotFamily, key: string, level?: string | null): string {
  return level ? `${family}:${key}:${level}` : `${family}:${key}`;
}

/** A slot to the URL of the picture replacing its art. */
export type ArtOverrides = Readonly<Record<string, string>>;

/** What `GET /art/overrides` answers: the list and a version that changes whenever it does. */
export interface ArtOverridesResponse {
  version: string;
  overrides: ArtOverrides;
}

/** The uploaded picture for a slot, or null for the shipped art: the level's own picture first, then the one for every level. */
export function overrideFor(overrides: ArtOverrides | null | undefined, family: ArtSlotFamily, key: string, level?: string | null): string | null {
  if (!overrides) return null;
  return (level ? overrides[artSlot(family, key, level)] : undefined) ?? overrides[artSlot(family, key)] ?? null;
}
