/**
 * The pictures a push may show beside its words: the window of the letters screen (scripts/garden-art/mail-window.js) and the
 * streak's fire.
 * An iPhone finds the one named in `data.picture` inside the app (mobile/targets/push-picture), so nothing is downloaded;
 * Android fetches it from the website.
 */
import { EMAIL_ASSET_ORIGIN } from '../email/layout.js';

export const PUSH_PICTURES = ['pigeon-letter', 'tea', 'hen', 'rooster', 'apple', 'village', 'fire'] as const;
export type PushPicture = (typeof PUSH_PICTURES)[number];

/** Notices that always carry the same picture, by the kind their data names. */
const BY_KIND: ReadonlyMap<string, PushPicture> = new Map([
  ['letter', 'pigeon-letter'],
  ['username_ticket', 'pigeon-letter'],
]);

/** The picture for a push's data: the one it names, else its kind's, else none. */
export function pushPicture(data: Readonly<Record<string, string>> | undefined): PushPicture | null {
  const named = PUSH_PICTURES.find((picture) => picture === data?.picture);
  return named ?? BY_KIND.get(data?.kind ?? '') ?? null;
}

export const pushPictureUrl = (picture: PushPicture): string => `${EMAIL_ASSET_ORIGIN}/email/${picture}.jpg`;
