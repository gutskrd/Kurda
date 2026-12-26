import { writingFace, type WritingFace, type WritingFont } from '@kurda/shared';

/**
 * The writing faces of letters and posts (shared writing-fonts.ts) on the website. A face is registered with the
 * document the first time something is written in it, and the browser fetches its file only when text in it is laid
 * out, so a page without one costs nothing. Its scale goes to the browser as size-adjust: text in it keeps the page's
 * own size and reads as large as the app's face, and until the file arrives the app's face stands in.
 */

/** The files registered with the document so far. */
const registered = new Set<string>();

/** Where a face is served from; its licence is beside it in public/fonts/LICENSES. */
export const faceUrl = (face: WritingFace): string => `/fonts/${face.file}.woff2`;

/** Registers a face with the document, once per file; a browser that cannot load faces keeps the app's own. */
export function registerWritingFace(face: WritingFace): void {
  if (registered.has(face.file)) return;
  registered.add(face.file);
  if (typeof FontFace === 'undefined' || typeof document === 'undefined' || !document.fonts) return;
  try {
    const descriptors = { display: 'swap', sizeAdjust: `${Math.round(face.scale * 1000) / 10}%` } as FontFaceDescriptors;
    document.fonts.add(new FontFace(face.family, `url(${faceUrl(face)}) format('woff2')`, descriptors));
  } catch {
    // A face the browser refuses leaves the words in the app's face.
  }
}

/**
 * The style that sets `text` in `font`: the face for the text's own script ahead of the app's face, as the custom
 * property the paper and post stylesheets read. Nothing for the app's own face. Registering here, while the page is
 * drawn, lets the very first layout ask for the face rather than a later one.
 */
export function writingFaceStyle(font: WritingFont | null | undefined, text: string): React.CSSProperties | undefined {
  const face = writingFace(font, text);
  if (!face) return undefined;
  registerWritingFace(face);
  return { '--writing-face': `'${face.family}', var(--font-sans)` } as React.CSSProperties;
}
