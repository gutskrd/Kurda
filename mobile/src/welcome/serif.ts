/**
 * The welcome's italic serif, for the one word a heading leans on: app.json's font plugin builds it into the app under
 * its PostScript name, so there is nothing to load. The web preview loads the same file (serif.web.ts).
 */

export const SERIF = 'InstrumentSerif-Italic';

export function serifLoaded(): boolean {
  return true;
}

export function loadSerif(): Promise<void> {
  return Promise.resolve();
}
