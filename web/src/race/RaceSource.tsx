/**
 * Where a race's text comes from, said above it: "From the story Pênûsa Şîn", "A Kurdish proverb", or the title alone for
 * a text an admin wrote. The title keeps its own script and direction, whatever the page's language.
 */
import { scriptDialect, type RaceGameView, type RaceTextSource } from '@kurda/shared';
import { useT } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/en';

const LINE: Record<RaceTextSource, MessageKey> = {
  story: 'games.race.from.story',
  lesson: 'games.race.from.lesson',
  proverb: 'games.race.from.proverb',
  riddle: 'games.race.from.riddle',
};

export function RaceSource({ text }: { text: Pick<RaceGameView['text'], 'title' | 'source'> }): React.JSX.Element {
  const t = useT();
  // a road story's Soranî passages go by its Kurmancî name, so the title's own script decides, not the race's
  const sorani = scriptDialect(text.title) === 'sorani';
  const title = (
    <bdi className="race-source-title" lang={sorani ? 'ckb' : 'ku'} dir={sorani ? 'rtl' : 'ltr'}>
      {text.title}
    </bdi>
  );
  if (!text.source) return <p className="race-source">{title}</p>;
  // a proverb's or riddle's line names no title: "Gotinên pêşiyan" would only say "proverbs" again
  const [before = '', after] = t(LINE[text.source]).split('{title}');
  return (
    <p className="race-source">
      {before}
      {after !== undefined && title}
      {after}
    </p>
  );
}
