/**
 * The writing faces on a phone: app.json's font plugin builds them into the app under their PostScript names, so
 * there is nothing to load and they are there from the first frame. The web preview loads the same files
 * (faceFiles.web.ts).
 */

export function facesLoaded(): boolean {
  return true;
}

export function loadWritingFaces(): Promise<void> {
  return Promise.resolve();
}
