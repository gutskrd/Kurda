import { oneEditApart } from '@kurda/shared';

/** The mail services most addresses belong to, by the name before their first full stop. */
const NAMES = ['gmail', 'googlemail', 'hotmail', 'outlook', 'icloud', 'yahoo'];
/** Real services one letter away from those. */
const REAL = ['mail', 'email', 'ymail', 'cloud'];
/** Those with one ending only. */
const COM_ONLY = ['gmail', 'icloud'];
/** Slips of ".com" that no country or service has as its ending. */
const COM_SLIPS = ['con', 'cmo', 'ocm', 'vom', 'xom', 'cim', 'cpm', 'comm', 'coom', 'ccom'];

/** Whether two words differ by one letter, or by two neighbours that changed places. */
function oneSlipApart(a: string, b: string): boolean {
  if (oneEditApart(a, b)) return true;
  if (a.length !== b.length) return false;
  const at = [...a].findIndex((letter, i) => letter !== b[i]);
  return a[at] === b[at + 1] && a[at + 1] === b[at] && a.slice(at + 2) === b.slice(at + 2);
}

/** The address probably meant, where the one written is a slip of the finger away from a well-known mail service; else null. */
export function emailMeant(address: string): string | null {
  const cut = address.lastIndexOf('@');
  const domain = address.slice(cut + 1).toLowerCase();
  const dot = domain.indexOf('.');
  if (cut < 1 || dot < 1) return null;
  const written = { name: domain.slice(0, dot), ending: domain.slice(dot + 1) };
  const name = NAMES.includes(written.name) || REAL.includes(written.name) ? written.name : (NAMES.find((n) => oneSlipApart(written.name, n)) ?? written.name);
  const slipped = COM_SLIPS.includes(written.ending) || (NAMES.includes(name) && ['co', 'cm', 'om'].includes(written.ending));
  const ending = slipped || COM_ONLY.includes(name) ? 'com' : written.ending;
  const meant = `${name}.${ending}`;
  return meant === domain ? null : `${address.slice(0, cut)}@${meant}`;
}
