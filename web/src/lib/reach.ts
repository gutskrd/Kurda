/**
 * The classes that get an enlarged touch area in `styles/reach.css`: a weightless `::before` up to 44px with a mouse
 * and 48px with a finger, never past half the gap to a neighbour. Kept here so `reach.test.ts` can hold the stylesheet
 * to these lists and `pressables.test.ts` can find clickables missing from all of them. Each class is in one list:
 *
 *   - `REACH_CONTROLS`: buttons, chips and the like, on every pointer.
 *   - `STANDALONE_LINKS`: links on a line of their own, enlarged only under a coarse pointer.
 *   - `HAND_TUNED`: areas already cut by hand to the seam with their neighbour.
 *   - `LARGE_ENOUGH`: reviewed and at least 48px each way, or a finger's height by their own rules.
 */

/** Controls that reach to the minimum on every pointer. */
export const REACH_CONTROLS = [
  '.btn',
  // The front page's news pill (38px tall), its answer chips (40 to 44px), the scenes' pause (40px) and the games'
  // stamps' steps (40px), each row setting its own room (landing/landing.css).
  '.fp-pill',
  '.fp-chip-button',
  '.fp-player-hold',
  '.fp-flip-step',
  // The apps-coming-soon card's iOS | Android switch (landing/soon.css).
  '.soon-which-btn',
] as const;

/** Links on a line of their own, enlarged only under a coarse pointer. */
export const STANDALONE_LINKS = ['.auth-alt a', '.by-zagrosian', '.reach-line'] as const;

/** Areas already cut by hand to their seams; they keep their own rules. */
export const HAND_TUNED = [
  // A shelf's books, each spine a book tall and standing a few pixels from the next, the turned one a whole cover (landing/landing.css).
  '.fp-book-box',
  // Links inside sentences and lists of links, each taking its line's leading (styles/documents.css).
  '.doc-link',
  '.doc-contents a',
  // The way past the bar, which only the keyboard brings out (styles/base.css).
  '.skip-link',
  // The foot's links, each line 44px tall for a finger (styles/layout.css).
  '.footer a',
] as const;

/** Reviewed, and at least a finger's size each way already. */
export const LARGE_ENOUGH = [
  // The copyright form's choices and its promise, each a row the form wide and 44px tall (copyright/copyright.css).
  '.cr-choice',
  '.cr-confirm-label',
  // The name in the bar and the foot, 44px tall under a finger, and the bar's links beside it (styles/layout.css).
  '.brand',
  '.nav-link',
  '.faq-q',
  // Hevalo under his apple bough, 90px wide and over 130px tall (landing/apple.css).
  '.fp-apple-hit',
  // The quiz answers, scene tabs and garden steps (each 48px tall or more and wider still), the games' stamp in its hand
  // (172px wide or more), the store buttons, and the dim behind the apps-coming-soon card, the whole screen (landing/*.css).
  '.fp-flip-hit',
  '.fp-answer',
  '.fp-seg',
  '.fp-garden-step-button',
  '.soon-store',
  '.soon-overlay',
] as const;
