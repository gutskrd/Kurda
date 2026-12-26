/** Where the tags stand in the picker: rows that fill from the side one reads from, the chosen ones in the field. */
import { describe, expect, it } from 'vitest';
import type { PostTag } from '@kurda/shared';
import { FIELD_ROOM, TAG_GAP, layOutTags } from './tagFlow';

const TAGS: PostTag[] = ['music', 'food', 'family', 'art'];
const at = (over: Partial<Parameters<typeof layOutTags>[0]> = {}) =>
  layOutTags({ tags: TAGS, chosen: [], widthOf: (_, chosen) => (chosen ? 120 : 100), across: 320, tall: 44, ...over });
const EMPTY = 44 + 2 * FIELD_ROOM;
const UNDER = EMPTY + 2 * TAG_GAP;

describe('the tags in their picker', () => {
  it('stand in rows under an empty field', () => {
    const { spots, field, height } = at();
    expect(field).toBe(EMPTY);
    expect(TAGS.map((tag) => spots[tag])).toEqual([{ x: 0, y: UNDER }, { x: 108, y: UNDER }, { x: 216, y: UNDER }, { x: 0, y: UNDER + 44 + TAG_GAP }]);
    expect(height).toBe(UNDER + 2 * 44 + TAG_GAP);
  });

  it('leave the room to the rest of their row when taken, and stand in the field in the order they were taken', () => {
    const { spots, height } = at({ chosen: ['family', 'music'] });
    expect(spots.family).toEqual({ x: FIELD_ROOM, y: FIELD_ROOM });
    expect(spots.music).toEqual({ x: FIELD_ROOM + 120 + TAG_GAP, y: FIELD_ROOM });
    // The one in the next row stays in it, and the list is as tall as before.
    expect([spots.food, spots.art]).toEqual([{ x: 0, y: UNDER }, { x: 0, y: UNDER + 44 + TAG_GAP }]);
    expect(height).toBe(at().height);
  });

  it('make the field a row taller when they need one, and keep it as tall as its words', () => {
    expect(at({ chosen: ['family', 'music', 'food'] }).field).toBe(EMPTY + 44 + TAG_GAP);
    expect(at({ least: 60 }).field).toBe(60 + 2 * FIELD_ROOM);
  });

  it('begin on the right where one reads from there', () => {
    const { spots } = at({ chosen: ['music'], mirrored: true });
    expect(spots.music).toEqual({ x: 320 - FIELD_ROOM - 120, y: FIELD_ROOM });
    expect(spots.food).toEqual({ x: 220, y: UNDER });
    expect(spots.family).toEqual({ x: 112, y: UNDER });
  });
});
