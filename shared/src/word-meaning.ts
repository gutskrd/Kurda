/**
 * How a question reads a word's meaning: at a glance (`shortMeaning`), and whether it only says the word again
 * (`repeatsWord`). A loan is its own meaning to some readers (çay in Turkish) and a name to all of them (Şahmaran), and a
 * question that shows both sides would then hold its own answer.
 */

const NOTES = /[(（][^)）]*[)）]/gu;

/** A meaning's first sense, without the note in brackets: "orange (the fruit)" is "orange", "friend, comrade" is "friend". */
export function shortMeaning(text: string): string {
  const first = text
    .replace(NOTES, ' ')
    .split(/[,;/،؛]/u)
    .map((sense) => sense.replace(/\s+/gu, ' ').trim())
    .find((sense) => sense !== '');
  return first ?? text.trim();
}

/** Letters the Arabic script writes one way in Kurdish and another in Arabic or Persian. */
const SAME_LETTER: Readonly<Record<string, string>> = { ı: 'i', ي: 'ی', ى: 'ی', ك: 'ک', ة: 'ه', ە: 'ه', ھ: 'ه' };

/** A text as its words, lower case, without marks and punctuation, with a space at each end. */
function wordsOf(text: string): string {
  const plain = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\p{M}\u200c\u200d\u0640]/gu, '')
    .replace(/[ıيىكةەھ]/gu, (ch) => SAME_LETTER[ch] ?? ch)
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
  return ` ${plain} `;
}

/** Whether a meaning says the Kurdish word itself, alone or among others ("the river Dîcle"), whatever its case and marks. */
export function repeatsWord(word: string, meaning: string): boolean {
  const own = wordsOf(word);
  return own.trim() !== '' && wordsOf(shortMeaning(meaning)).includes(own);
}

/**
 * Whether a word is a name or a thing known by its Kurdish name: its English is that name with a note saying what it is
 * ("Şahmaran (the queen of the snakes)"). `latin` is a Soranî word in Latin letters, as its Kurmancî meaning gives it.
 */
export function isOwnMeaning(word: string, meanings: { en?: string; ku?: string }): boolean {
  const en = meanings.en ?? '';
  return en.replace(NOTES, '') !== en && [word, shortMeaning(meanings.ku ?? '')].some((form) => repeatsWord(form, en));
}
