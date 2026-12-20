import type { ReactNode } from 'react';
import { useLocale, usePageMeta, useT } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/en';
import { ZAGROSIAN_URL } from '@kurda/shared/src/brand/zagrosian';
import { dateTag } from '@kurda/shared';

/** A page of plain words (About, the FAQ, How Hevalo teaches, Privacy, Terms): a claim, then short sections. */
export interface DocSection {
  title: MessageKey;
  /** A paragraph by key, or anything else the section needs. */
  body: MessageKey | ReactNode;
  /** An anchor for a section linked to directly. */
  id?: string;
  /** Set apart in a box, for what the law asks to be shown separately (the right to object). */
  callout?: boolean;
}

/** A section's anchor: its own, or one made from its title's key. */
function anchorOf(s: DocSection): string {
  return s.id ?? s.title.replace(/\./g, '-');
}

export function DocPage({
  kicker,
  title,
  lead,
  metaTitle,
  metaDescription,
  sections,
  beforeSections,
  updated,
  contents = false,
  children,
}: {
  kicker: MessageKey;
  title: MessageKey;
  lead: MessageKey;
  metaTitle: MessageKey;
  metaDescription: MessageKey;
  sections: ReadonlyArray<DocSection>;
  /** What comes between the opening and the sections, such as a list of them. */
  beforeSections?: ReactNode;
  /** The day the page last changed in a way that matters (YYYY-MM-DD), shown under its opening. */
  updated?: string;
  /** A list of the sections to jump to, for a long page. */
  contents?: boolean;
  children?: ReactNode;
}): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  usePageMeta(t(metaTitle), t(metaDescription));
  const date = updated ? new Date(`${updated}T12:00:00Z`).toLocaleDateString(dateTag(locale), { dateStyle: 'long', timeZone: 'UTC' }) : null;
  return (
    <article className="container doc">
      <header className="doc-head">
        <p className="lp-kicker">{t(kicker)}</p>
        <h1 className="lp-h2">{t(title)}</h1>
        <p className="lp-lead">{t(lead)}</p>
        {date && (
          <p className="doc-updated">
            <time dateTime={updated}>{t('legal.updated', { date })}</time>
          </p>
        )}
      </header>
      {beforeSections}
      {contents && (
        // Named by a label rather than a heading, so the page's outline starts with its first section.
        <nav className="doc-contents" aria-labelledby="doc-contents">
          <p className="doc-contents-label" id="doc-contents">
            {t('legal.contents')}
          </p>
          <ol>
            {sections.map((s) => (
              <li key={s.title}>
                <a className="reach-line" href={`#${anchorOf(s)}`}>
                  {t(s.title)}
                </a>
              </li>
            ))}
          </ol>
        </nav>
      )}
      <div className="doc-body">
        {sections.map((s) => (
          <section className={s.callout ? 'doc-section doc-section--callout' : 'doc-section'} key={s.title} id={anchorOf(s)}>
            <h2>{t(s.title)}</h2>
            <div>{typeof s.body === 'string' ? <p>{t(s.body as MessageKey)}</p> : s.body}</div>
          </section>
        ))}
        {children}
      </div>
    </article>
  );
}

/** A section of several paragraphs, in order. */
export function DocParagraphs({ keys }: { keys: ReadonlyArray<MessageKey> }): React.JSX.Element {
  const t = useT();
  return (
    <>
      {keys.map((key) => (
        <p key={key}>{t(key)}</p>
      ))}
    </>
  );
}

/** A list, after the line that introduces it, and with what follows it. */
export function DocList({ lead, items, after }: { lead?: MessageKey; items: ReadonlyArray<MessageKey>; after?: MessageKey }): React.JSX.Element {
  const t = useT();
  return (
    <>
      {lead && <p>{t(lead)}</p>}
      <ul className="doc-list">
        {items.map((key) => (
          <li key={key}>{t(key)}</li>
        ))}
      </ul>
      {after && <p>{t(after)}</p>}
    </>
  );
}

/** Who is behind Hevalo, with the company's address; closes all three pages. */
export function MadeBy({ inline = false }: { inline?: boolean }): React.JSX.Element {
  const t = useT();
  return (
    <p className={inline ? undefined : 'doc-foot muted'}>
      {t('about.makerBody')}{' '}
      <a className="doc-link" href={ZAGROSIAN_URL} target="_blank" rel="noreferrer noopener">
        zagrosian.com
      </a>
    </p>
  );
}
