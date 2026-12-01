import { lessonLangDir, parseMarkdown, type LessonLang, type Span } from '@kurda/shared';
import type { TextMark } from './map';

/** A note's text; its bold and italics are its Kurdish examples, marked as Kurdish when the note says which that is. */
function Inline({ spans, kurdish }: { spans: Span[]; kurdish?: TextMark }): React.JSX.Element {
  // dir on an inline element isolates it, so a Kurmancî example keeps its order inside an Arabic or Soranî sentence
  const k = kurdish ? { lang: kurdish.lang, dir: kurdish.dir } : {};
  return (
    <>
      {spans.map((s, i) =>
        s.bold ? (
          <strong key={i} {...k}>
            {s.text}
          </strong>
        ) : s.italic ? (
          <em key={i} {...k}>
            {s.text}
          </em>
        ) : s.code ? (
          <code key={i}>{s.text}</code>
        ) : (
          <span key={i}>{s.text}</span>
        ),
      )}
    </>
  );
}

/**
 * A skill's grammar note (its "Tips"), rendered from the editors' markdown with the phone's parser (@kurda/shared) into
 * React elements, never markup, so nothing typed can run. Headings sit one level under the surrounding heading
 * (`headingLevel`). Notes mix languages, so each block gets `dir="auto"` rather than one direction for the whole note,
 * unless the note says which language explains it (`lang`, the lesson language): then every block runs that language's
 * way, as an Arabic note opening on a Kurmancî example still reads right to left.
 */
export function GrammarNote({
  source,
  headingLevel = 3,
  lang,
  kurdish,
}: {
  source: string;
  headingLevel?: 3 | 4;
  lang?: LessonLang;
  /** How the note's Kurdish examples are marked. */
  kurdish?: TextMark;
}): React.JSX.Element {
  const Head = headingLevel === 3 ? 'h3' : 'h4';
  const Sub = headingLevel === 3 ? 'h4' : 'h5';
  const dir = lang ? lessonLangDir(lang) : 'auto';
  return (
    <div className="grammar-note" lang={lang}>
      {parseMarkdown(source).map((block, i) => {
        switch (block.type) {
          case 'heading':
            return block.level === 1 ? (
              <Head key={i} className="grammar-head" dir={dir}>
                <Inline spans={block.spans} kurdish={kurdish} />
              </Head>
            ) : (
              <Sub key={i} className="grammar-subhead" dir={dir}>
                <Inline spans={block.spans} kurdish={kurdish} />
              </Sub>
            );
          case 'paragraph':
            return (
              <p key={i} dir={dir}>
                <Inline spans={block.spans} kurdish={kurdish} />
              </p>
            );
          case 'bullets':
            // The list takes its first item's direction, so bullets sit on the side it starts from.
            return (
              <ul key={i} dir={dir}>
                {block.items.map((item, j) => (
                  <li key={j} dir={dir}>
                    <Inline spans={item} kurdish={kurdish} />
                  </li>
                ))}
              </ul>
            );
          case 'code':
            return (
              <pre key={i} dir="auto">
                <code>{block.text}</code>
              </pre>
            );
        }
      })}
    </div>
  );
}
