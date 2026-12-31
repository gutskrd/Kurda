/** A small string hash that is the same in every engine and release, so the server, the phone and the website choose alike. */

/** 32-bit FNV-1a over a string's UTF-16 code units, as an unsigned number. */
export function fnv1a(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}
