/**
 * The faces a person may write in, on a post or a letter. Each is a pair, one face for Latin script (Kurmancî and most
 * languages) and one for Arabic script (Soranî), since no one face draws both well; 'clean' is the app's own face. The
 * apps ship the files under `file` and register them under `family`, and a text is set in the face for its own script.
 */

export const WRITING_FONTS = ['clean', 'typewriter', 'hand', 'book'] as const;
export type WritingFont = (typeof WRITING_FONTS)[number];

/** What a text is written in until its writer chooses another face. */
export const DEFAULT_WRITING_FONT: WritingFont = 'clean';

export interface WritingFace {
  /**
   * The family name the apps set it by: its PostScript name, which is also the file's name, since iOS finds a bundled
   * face by the one and Android by the other.
   */
  family: string;
  /** The file's name without its extension: `<file>.ttf` on the phone, `<file>.woff2` on the website. */
  file: string;
  /** How much larger than the app's face it is set, so a line in it reads at the same size. */
  scale: number;
}

/**
 * The faces behind each choice: a typewriter's inked type, a quick hand and a book's serif, each with an Arabic-script
 * face of the same spirit. All are under the SIL Open Font Licence; the
 * typewriter's is made by scripts/writing-face/make.py.
 */
export const WRITING_FACES: Readonly<Record<Exclude<WritingFont, 'clean'>, { latin: WritingFace; arabic: WritingFace }>> = {
  typewriter: {
    latin: { family: 'HevaloType-Regular', file: 'HevaloType-Regular', scale: 0.936 },
    arabic: { family: 'Vazirmatn-Regular', file: 'Vazirmatn-Regular', scale: 1 },
  },
  hand: {
    latin: { family: 'Caveat-Regular', file: 'Caveat-Regular', scale: 1.3 },
    arabic: { family: 'ArefRuqaa-Regular', file: 'ArefRuqaa-Regular', scale: 1.1 },
  },
  book: {
    latin: { family: 'Lora-Regular', file: 'Lora-Regular', scale: 1 },
    arabic: { family: 'NotoNaskhArabic-Regular', file: 'NotoNaskhArabic-Regular', scale: 1 },
  },
};

const ARABIC_LETTER = /[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/u;

/** Whether a text is set in a face's Arabic-script half: as soon as it holds one Arabic letter. */
export const writtenInArabic = (text: string): boolean => ARABIC_LETTER.test(text);

export function isWritingFont(value: unknown): value is WritingFont {
  return typeof value === 'string' && (WRITING_FONTS as readonly string[]).includes(value);
}

/**
 * The face `text` is set in when written in `font`: the Arabic-script face once it holds any Arabic letter, since the
 * phone and the browser fall back for the odd Latin word but an Arabic word in a Latin face loses its joins. Null is the
 * app's own face.
 */
export function writingFace(font: WritingFont | null | undefined, text: string): WritingFace | null {
  if (!font || font === 'clean') return null;
  const pair = WRITING_FACES[font];
  return writtenInArabic(text) ? pair.arabic : pair.latin;
}

/** Every face file the apps ship, once each. */
export function writingFaceFiles(): WritingFace[] {
  const seen = new Map<string, WritingFace>();
  for (const pair of Object.values(WRITING_FACES)) for (const face of [pair.latin, pair.arabic]) seen.set(face.file, face);
  return [...seen.values()];
}
