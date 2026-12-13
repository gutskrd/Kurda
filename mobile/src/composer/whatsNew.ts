import type { TranslationKey } from '../i18n/translations';

/** The ideas of what to write that the wall's "What’s new?" row rolls through, the first one also the composer's own. */
export const WHATS_NEW = ['whatsNew.p1', 'whatsNew.p2', 'whatsNew.p3', 'whatsNew.p4', 'whatsNew.p5', 'whatsNew.p6'] as const satisfies readonly TranslationKey[];

export type WhatsNewPrompt = (typeof WHATS_NEW)[number];

/** The prompt a composer was opened with, or the first one for anything else, since route params come from outside the code. */
export function whatsNewPrompt(value: unknown): WhatsNewPrompt {
  return WHATS_NEW.find((key) => key === value) ?? WHATS_NEW[0];
}
