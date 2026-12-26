/** Names as people type them and as the trigram indexes hold them (1751000203000): lowercase, Kurdish letters without their marks. */
import { foldDiacritics, normalizeKurdish } from '@kurda/shared';

/** Folds what was typed the way the folded username index does. */
export function foldForm(input: string): string {
  return foldDiacritics(normalizeKurdish(input)).toLowerCase();
}

/** SQL: the username and the display name of the user behind `u`, folded. */
export const FOLDED_USERNAME = `translate(lower(u.username::text), 'êîûçş', 'eiucs')`;
export const FOLDED_NAME = `translate(lower(u.display_name), 'êîûçş', 'eiucs')`;
