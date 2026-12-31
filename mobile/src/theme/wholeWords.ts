import { lineWidth } from './wordWidth';

/** What stands together up to the end of a line, and on from the start of the next. A line may end after a hyphen or a slash. */
const END = /[^\s\-–—/\u00AD\u200B]+$/u;
const START = /^[^\s\-–—/\u00AD\u200B]+/u;
/** Letters, with the marks round them: not an address, nor a row of emoji. */
const WORD = /^\p{P}*[\p{L}\p{M}\p{N}’']+\p{P}*$/u;
/** Longer than the longest word the app says; what people write longer than this is no word, and must not make the rest of it small. */
const LONGEST = 34;

/**
 * How much smaller a text must stand for no word of it to be torn: 1 where every line ends between words. A phone moves
 * a word that does not fit to a line of its own, and tears it where even that is too narrow, so what stands of it on
 * that line is as wide as it may be. What is cut without a line of its own is part of something longer, such as an
 * address. `lines` are the whole text as the phone broke it, spaces included.
 */
export function wholeWordShare(lines: ReadonlyArray<{ text: string }>): number {
  let share = 1;
  let torn = '';
  lines.forEach(({ text }, i) => {
    const here = END.exec(text)?.[0] ?? '';
    // A word torn more than once runs on through whole lines.
    torn = here === text ? torn + here : here;
    let rest = '';
    for (let next = i + 1; next < lines.length; next++) {
      const more = START.exec(lines[next]!.text)?.[0] ?? '';
      rest += more;
      if (more !== lines[next]!.text) break;
    }
    const word = torn + rest;
    if (here && here === text.trimStart() && rest && word.length <= LONGEST && WORD.test(word)) share = Math.min(share, lineWidth(here) / lineWidth(word));
  });
  return share;
}
