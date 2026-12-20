/**
 * Join codes without React Native: explaining refusals, the share message, and the code tiles' colours. Pure, so each
 * rule is tested alone; CodeTicket.tsx and JoinByCode.tsx draw them.
 *
 * A code is six characters from `JOIN_CODE_ALPHABET` (no 0/O, no 1/I/L) for every game; reading one from typed or
 * pasted text is shared with the web (`typedJoinCode`), and the server normalises it (`normalizeJoinCode`).
 */
import type { PlayGame } from '@kurda/shared';
import { describeError, type Translate } from '../api/errors';
import type { ApiError } from '../api/types';
import { AA_NORMAL, contrastRatio } from '../a11y/contrast';
import { ensureContrast } from '../a11y/ensureContrast';
import type { Palette } from '../theme/palette';
import { lipOf, type TileTone } from '../theme/tileTones';

/** "A B C 2 3 4", so a screen reader spells the code rather than reading it as a word. */
export function spelledCode(code: string): string {
  return code.split('').join(' ');
}

/**
 * A join refusal in words that say what to do next. The server says only "no open game has this code" for every
 * game the person may not join, so this does too, naming the likeliest reason: a game for the host's friends.
 */
export function joinCodeError(error: ApiError, t: Translate): string {
  // Ten tries a minute; a seconds countdown would only invite counting down.
  if (error.kind === 'rate_limited' || error.status === 429) return t('play.join.tooMany');
  switch (error.code) {
    case 'GAME_NOT_FOUND':
      return t('play.join.notFound');
    // A word battle and a rhyme match refuse with codes of their own for being full and having started.
    case 'GAME_FULL':
    case 'BATTLE_FULL':
    case 'MATCH_FULL':
      return t('stories.join.full');
    case 'GAME_STARTED':
    case 'NOT_OPEN':
      return t('stories.join.started');
  }
  return describeError(error, t);
}

/** Where a friend finds the code boxes, "Games › Join with a code", in the app's own words; › mirrors itself in right-to-left text. */
export function codePath(t: Translate): string {
  return `${t('learn.view.games')} › ${t('stories.join.open')}`;
}

/**
 * The share sheet's message: the game, where to type the code, and the code spelled out, then on its own last line
 * the code's link (shared join-link.ts) when there is one. The sentence still works where a link cannot go, and the
 * link opens a page that explains and joins the game.
 */
export function shareMessage(
  { game, code, storyTitle, link }: { game: string; code: string; storyTitle?: string; link?: string | null },
  t: Translate,
  format: (code: string) => string,
): string {
  const vars = { code: format(code), path: codePath(t) };
  const said = storyTitle ? t('play.code.shareStory', { ...vars, title: storyTitle }) : t('play.code.shareText', { ...vars, game });
  return link ? `${said}\n${t('play.code.shareTap')} ${link}` : said;
}

/** A code tile, the same for every game: the ink as its face, a lip a step darker, and the page's ink written on it. */
export function codeTone(colors: Palette, _game: PlayGame): TileTone {
  return filledTone(colors, colors.primary);
}

/** Any face in a palette colour, inked the same way: a code tile, or a ticket's stub (Ticket.tsx). */
export function filledTone(colors: Palette, face: string): TileTone {
  const inks = [colors.textOnPrimary, colors.textPrimary];
  const best = inks.reduce((a, b) => (contrastRatio(b, face) > contrastRatio(a, face) ? b : a));
  return { face, edge: face, lip: lipOf(face, colors), ink: ensureContrast(best, face, AA_NORMAL) };
}
