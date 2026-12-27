import { lowercaseAsTyped } from '@kurda/shared';

/**
 * What a username field makes of typed text. Usernames are lowercase (shared/src/username.ts), so capitals are lowered
 * as they are typed; nothing else is changed, so a character a name may not have stays for the screen to explain. The
 * text keeps its length, so the phone's own caret stays put.
 */
export function usernameAsTyped(text: string): string {
  return lowercaseAsTyped(text).text;
}
