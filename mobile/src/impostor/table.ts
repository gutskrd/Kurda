/**
 * The colours of the games' table: the app's slate deepened for night, with the app's own green for the one thing to
 * press, and the paper a card is printed on. They are the same in both themes, since the table is a place rather than an
 * app surface; everything round it uses the theme's colours. The website uses the same ones (web/src/impostor/start.css).
 */
import { ACCENT } from '@kurda/shared';

export const TABLE = {
  /** The table's cloth, from the light over it down to its far edge. */
  nightLight: '#2a4b55',
  night: '#1f3840',
  nightDeep: '#0e191d',
  /** Writing on the cloth, and its quieter kind. */
  ink: '#eef5f7',
  inkSoft: 'rgba(238, 245, 247, 0.72)',
  /** A quiet shape on the cloth: a chip, a button that is not the one to press. */
  veil: 'rgba(255, 255, 255, 0.12)',
  /** The one thing to press, the edge it stands on, and what is written on it: the accent as it is by night. */
  go: ACCENT.dark.fill,
  goEdge: ACCENT.dark.lip,
  goInk: ACCENT.dark.ink,
  /** A small line above a title, or a count, in a pale green that reads on the cloth. */
  meta: '#7ee2a4',
  /** The impostor's own word on their card. */
  impostor: '#ff9c90',
  /** A card's face, and the ink on it. */
  paper: '#fbf5e9',
  paperInk: '#1d3340',
  paperSoft: '#5b6e76',
  /** A clock running out, on the cloth. */
  low: '#ff9c90',
} as const;

/** The cloth as a gradient's stops, top to bottom. */
export const TABLE_CLOTH = [TABLE.nightLight, TABLE.night, TABLE.nightDeep] as const;
