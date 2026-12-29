/**
 * The letters of Hevalo's own name (scripts/name-lettering/make.py): app.json's font plugin builds them into the app under their
 * PostScript name, so there is nothing to load. The web preview loads the same file (nameFace.web.ts).
 */
export const NAME_FACE = 'HevaloName-Black';

/** Whether the letters are there to be drawn with. */
export function useNameFace(): boolean {
  return true;
}
