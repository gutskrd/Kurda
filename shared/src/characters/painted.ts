import type { CharacterBox, CharacterId } from './types.js';

/**
 * Where each part of a character is painted, in the drawing's own units, whatever state it is in. A phone keeps a drawing
 * in memory as large as its box, so a part laid over the others, such as a mouth, is given this box and not the whole
 * figure's. characters.test.ts holds the boxes to the art.
 */
export type CharacterPart =
  | 'body' | 'head' | 'eyes' | 'brows' | 'cheeks' | 'hair' | 'mouth' | 'overlay'
  | 'face' | 'crown' | 'earLeft' | 'earRight' | 'pupilLeft' | 'pupilRight';

const box = (x: number, y: number, w: number, h: number): CharacterBox => ({ x, y, w, h });

export const CHARACTER_PAINTED: Readonly<Record<CharacterId, Readonly<Partial<Record<CharacterPart, CharacterBox>>>>> = {
  hevalo: {
    body: box(66, 395, 387, 1128),
    head: box(0, -1, 510, 475),
    eyes: box(124, 213, 259, 136),
    brows: box(125, 219, 257, 50),
    mouth: box(197, 406, 116, 87),
    overlay: box(210, 361, 90, 62),
    face: box(95, 136, 322, 339),
    crown: box(65, -1, 381, 162),
    earLeft: box(0, 106, 144, 135),
    earRight: box(366, 106, 144, 135),
    pupilLeft: box(170, 247, 48, 70),
    pupilRight: box(290, 247, 47, 70),
  },
  hamo: {
    body: box(43, 115, 260, 585),
    head: box(136, 49, 84, 143),
    eyes: box(167, 103, 47, 12),
    brows: box(164, 93, 54, 11),
    mouth: box(179, 136, 27, 17),
    overlay: box(171, 129, 42, 10),
  },
  xezo: {
    body: box(36, 201, 217, 568),
    head: box(78, 106, 134, 138),
    eyes: box(114, 167, 58, 15),
    brows: box(116, 156, 55, 12),
    cheeks: box(109, 180, 68, 18),
    hair: box(111, 150, 7, 28),
    mouth: box(131, 198, 25, 16),
  },
};
