import type { PostTag } from '@kurda/shared';

/**
 * Where each tag stands in the picker: the chosen ones in the field at the top in the order they were taken, the others
 * under it in the order of the list, both from the side one reads from. A tag has its own row in the list, chosen or not,
 * so taking one closes only its row up and leaves every other where the eye last saw it. Kept apart from the picker,
 * which moves a tag from its old place to its new one.
 */

/** Between two tags, both ways. */
export const TAG_GAP = 8;
/** Round the tags in the field. */
export const FIELD_ROOM = 6;

export interface TagSpot {
  x: number;
  y: number;
}

export interface TagLayout {
  spots: Partial<Record<PostTag, TagSpot>>;
  /** How tall the field is, and all of it. */
  field: number;
  height: number;
}

/** Tags in rows at most `across` wide; one wider than a row has a row to itself. */
function inRows(tags: readonly PostTag[], widthOf: (tag: PostTag) => number, across: number): PostTag[][] {
  const rows: PostTag[][] = [[]];
  let x = 0;
  for (const tag of tags) {
    const width = widthOf(tag);
    if (x > 0 && x + width > across) {
      rows.push([]);
      x = 0;
    }
    rows.at(-1)!.push(tag);
    x += width + TAG_GAP;
  }
  return rows;
}

const heightOf = (rows: number, tall: number): number => rows * tall + (rows - 1) * TAG_GAP;

export function layOutTags({
  tags,
  chosen,
  widthOf,
  across,
  tall,
  least = 0,
  mirrored = false,
}: {
  tags: readonly PostTag[];
  chosen: readonly PostTag[];
  /** A tag's width where it stands: wider in the field, where it carries its ✕. */
  widthOf: (tag: PostTag, chosen: boolean) => number;
  across: number;
  /** One tag's height. */
  tall: number;
  /** The least the field holds, such as the words in it while it is empty. */
  least?: number;
  mirrored?: boolean;
}): TagLayout {
  const spots: TagLayout['spots'] = {};
  const stand = (rows: PostTag[][], on: boolean, left: number, top: number): void =>
    rows.forEach((row, i) => {
      let x = left;
      for (const tag of row) {
        const width = widthOf(tag, on);
        spots[tag] = { x: mirrored ? across - x - width : x, y: top + i * (tall + TAG_GAP) };
        x += width + TAG_GAP;
      }
    });
  const taken = inRows(chosen, (tag) => widthOf(tag, true), across - 2 * FIELD_ROOM);
  const field = Math.max(least, heightOf(taken.length, tall)) + 2 * FIELD_ROOM;
  stand(taken, true, FIELD_ROOM, FIELD_ROOM);
  const list = inRows(tags, (tag) => widthOf(tag, false), across);
  const from = field + 2 * TAG_GAP;
  stand(list.map((row) => row.filter((tag) => !chosen.includes(tag))), false, 0, from);
  return { spots, field, height: from + heightOf(list.length, tall) };
}
