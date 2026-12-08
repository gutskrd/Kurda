import { dialectDirection } from '@kurda/shared';
import { useT, type Translate } from '../i18n/I18nProvider';
import { WordMeaningLine, type WordMeanings } from '../components/WordAnswer';

type Dialect = 'kurmanci' | 'sorani';

/** Keeps a word in another script whole and in its own direction inside a sentence in the reader's language. */
function isolated(text: string): string {
  return `⁨${text}⁩`;
}

/**
 * The prompt split at the part a perfect rhyme shares, when the word visibly ends in it; else the whole word. Soranî is
 * never split, since a joined script would break apart at the seam.
 */
function promptParts(prompt: string, ending: string | undefined, dialect: Dialect): [string, string] {
  if (!ending || dialect === 'sorani') return [prompt, ''];
  const word = prompt.normalize('NFC');
  const tail = ending.normalize('NFC');
  if (tail.length >= word.length || !word.toLocaleLowerCase('ku').endsWith(tail.toLocaleLowerCase('ku'))) return [prompt, ''];
  return [word.slice(0, word.length - tail.length), word.slice(word.length - tail.length)];
}

/**
 * The field's hint: the sentence in a left-to-right round; in a Soranî one, where a sentence in the reader's language
 * would clip and read backwards, the ending to match.
 */
export function rhymePlaceholder(game: { prompt: string; promptEnding?: string | null }, dir: 'ltr' | 'rtl', t: Translate): string {
  if (dir === 'rtl') return game.promptEnding ? `…${game.promptEnding}` : '';
  return t('games.rhyme.placeholder', { word: game.prompt });
}

/**
 * The word a rhyme round is about: its label, the word with the ending to match underlined (Kurmancî), its meaning in the
 * reader's language and a line naming that ending. Meaning and ending come from the server and are absent from older
 * ones, when only the word shows.
 */
export function RhymePrompt({
  prompt,
  dialect,
  meanings,
  ending,
}: {
  prompt: string;
  dialect: Dialect;
  meanings?: WordMeanings | null;
  ending?: string | null;
}): React.JSX.Element {
  const t = useT();
  const script = dialectDirection(dialect === 'sorani' ? 'ckb' : 'kmr');
  const [head, tail] = promptParts(prompt, ending ?? undefined, dialect);
  return (
    <div className="rhyme-prompt-box">
      <span className="rhyme-label">{t('games.rhyme.rhymeWith')}</span>
      <span className="rhyme-prompt" lang={script.lang} dir={script.dir}>
        {head}
        {tail && <span className="rhyme-ending-mark">{tail}</span>}
      </span>
      <WordMeaningLine word={prompt} meanings={meanings} />
      {ending && <span className="rhyme-ending-line">{t('games.rhyme.endsIn', { ending: isolated(ending) })}</span>}
    </div>
  );
}
