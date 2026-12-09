/** Who Am I?'s own colours: the paper its cards are written on, and the colour of each answer. */
import { learnGame, type WhoAmIAnswer } from '@kurda/shared';

export const WHO_AM_I_TONE = learnGame('who-am-i').tone;

/** A card is paper in both themes, as the table's cards are: the same card whoever looks at it. */
export const PAPER = '#fbf6e9';
export const PAPER_EDGE = '#d8ccb0';
export const PAPER_INK = '#2a2a33';
export const PAPER_SOFT = '#5b5b66';
/**
 * Yes, could be and no as three colours that read at a glance: green, the app's gold and a warm red, each with a darker
 * edge. Green and red carry white (5.0:1 and 5.1:1); gold is too light for white, so it carries the deep brown the app
 * writes on gold (8.6:1).
 */
export const ON_ANSWER = '#ffffff';
const ON_ANSWER_SOFT = 'rgba(255, 255, 255, 0.88)';
const ON_ANSWER_VEIL = 'rgba(255, 255, 255, 0.18)';
const ON_GOLD = '#3a2800';
const ON_GOLD_SOFT = 'rgba(58, 40, 0, 0.82)';
const ON_GOLD_VEIL = 'rgba(58, 40, 0, 0.1)';

/** What the card can say: the fill of its key or card, the edge the key stands on, and the ink on it. */
export const FILL: Record<WhoAmIAnswer, { face: string; edge: string; ink: string; soft: string; veil: string }> = {
  yes: { face: '#1a7f45', edge: '#11592f', ink: ON_ANSWER, soft: ON_ANSWER_SOFT, veil: ON_ANSWER_VEIL },
  sometimes: { face: '#ffbf1f', edge: '#b98500', ink: ON_GOLD, soft: ON_GOLD_SOFT, veil: ON_GOLD_VEIL },
  no: { face: '#c9382a', edge: '#8e2418', ink: ON_ANSWER, soft: ON_ANSWER_SOFT, veil: ON_ANSWER_VEIL },
};

/**
 * The same three as words on the page (the stamps): a step deeper on the light page and lighter on the dark, so each
 * reads at least 6:1 on its ground while keeping its hue.
 */
export const WORD_ON_PAGE: Record<'light' | 'dark', Record<WhoAmIAnswer, string>> = {
  light: { yes: '#17723a', sometimes: '#7a5600', no: '#b42318' },
  dark: { yes: '#86e2a4', sometimes: '#ffcf5c', no: '#ff9c90' },
};
