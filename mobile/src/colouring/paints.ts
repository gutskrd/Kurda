import { PAINT_IDS, findWord, type PaintId, type WordColour, type WordDialect } from '@kurda/shared';
import type { WordsAudio } from '../words/audio';

/** The paints as they lie on the paper: the words' own colours, a little softer. */
export const PAINT: Readonly<Record<PaintId, string>> = {
  red: '#f0564a',
  blue: '#4b9fec',
  green: '#58bf6b',
  yellow: '#ffcf3d',
  black: '#453c3d',
  white: '#ffffff',
  brown: '#a86c40',
  orange: '#ff9a3d',
  purple: '#9f78dc',
  pink: '#ff9dbd',
  grey: '#b4bac4',
};

/** The sheet, warm enough that a part painted white can be told from one with nothing poured into it. */
export const PAPER = '#faf3e4';

const WORDS = Object.fromEntries(PAINT_IDS.map((id) => [id, findWord('colours', id) as WordColour])) as Record<PaintId, WordColour>;

export const paintWord = (id: PaintId): WordColour => WORDS[id];

/** A person saying the colour, or null where none has been recorded: the synthesised voice buzzes, so the game only writes the word then. */
export function recordedOf(audio: WordsAudio, id: PaintId, dialect: WordDialect): string | null {
  const src = audio.sounds.of(paintWord(id), dialect);
  return audio.sounds.isSynthesised(src) ? null : src;
}
