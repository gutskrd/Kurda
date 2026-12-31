import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { storyCoverPath } from '@kurda/shared';
import { useDigits, useT } from '../i18n/I18nProvider';
import { playsMotion } from '../lib/motion';
import { LEGENDS } from './samples';
import { Ku, useOnScreen } from './parts';

/**
 * The legends the story library tells, bound as books on a shelf: one stands turned out to show its painting as a cover
 * while the rest show their spines, and every few seconds it turns back in as the next turns out. A spine chosen turns
 * out at once. The shelf waits while pointed at, focused in or off screen, and the line under it fills as the next
 * turn nears. Under Reduce Motion nothing turns on its own and a choice swaps at once. The paintings load only as the
 * shelf nears the screen.
 */
export function Legends(): React.JSX.Element {
  const t = useT();
  const digits = useDigits();
  const [moving] = useState(playsMotion);
  const [open, setOpen] = useState(0);
  const [last, setLast] = useState<number | null>(null);
  const [pointed, setPointed] = useState(false);
  const [focused, setFocused] = useState(false);
  const shelf = useRef<HTMLDivElement>(null);
  const seen = useOnScreen(shelf, 0.4);
  const waiting = !seen || pointed || focused;
  const choose = (i: number): void => {
    if (i === open) return;
    setLast(open);
    setOpen(i);
  };
  const name = t(LEGENDS[open]!.name);
  return (
    <section id="legends" className="fp-section fp-legends" aria-labelledby="fp-legends-title">
      <div className="fp-wrap">
        <header className="fp-head fp-head--center fp-reveal">
          <p className="fp-eyebrow">{t('landing.eyebrow.legends')}</p>
          <h2 id="fp-legends-title" className="fp-h2">
            {t('landing.legends.title')}
          </h2>
          <p className="fp-lead">{t('landing.legends.lead')}</p>
        </header>
        <div
          className="fp-shelf fp-reveal"
          // Its state rides on attributes, so the reveal's class on it is never written over.
          data-turning={moving || undefined}
          data-waiting={waiting || undefined}
          ref={shelf}
          onPointerEnter={(e) => e.pointerType === 'mouse' && setPointed(true)}
          onPointerLeave={() => setPointed(false)}
          onFocus={() => setFocused(true)}
          onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setFocused(false)}
        >
          <ul className="fp-books">
            {LEGENDS.map((l, i) => {
              const style = { '--book-spine': l.spine, '--book-focus': `${l.focus}%` } as React.CSSProperties;
              const stamp = l.stamp === 'dark' ? ' is-dark-stamp' : '';
              const state = i === open ? ' is-open' : i === last ? ' is-closing' : '';
              return (
                <li className={`fp-book${state}${stamp}`} key={l.cover} style={style}>
                  <button type="button" className="fp-book-box" aria-pressed={i === open} aria-label={t(l.name)} onClick={() => choose(i)}>
                    <span className="fp-book-spine" aria-hidden="true">
                      <Ku className="fp-book-spine-title">{l.ku}</Ku>
                      <span className="fp-book-spine-mark">{digits(String(i + 1).padStart(2, '0'))}</span>
                    </span>
                    <span className="fp-book-cover" aria-hidden="true">
                      <img src={storyCoverPath(l.cover) ?? undefined} alt="" width={1280} height={720} loading="lazy" decoding="async" draggable={false} />
                      <Ku className="fp-book-cover-title">{l.ku}</Ku>
                    </span>
                    <span className="fp-book-pages" aria-hidden="true" />
                    <span className="fp-book-back" aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
        {/* The open book's name in the reader's language, under the shelf, and how near the next turn is. */}
        <p className="fp-shelf-name fp-reveal" aria-hidden="true">
          {name.toLocaleLowerCase('ku') !== LEGENDS[open]!.ku.toLocaleLowerCase('ku') ? name : '\u00a0'}
        </p>
        <div className="fp-shelf-steps fp-reveal" aria-hidden="true">
          {LEGENDS.map((l, i) => (
            <span className={`fp-shelf-step${i === open ? ' is-on' : ''}`} key={l.cover}>
              {i === open && moving && <span className="fp-shelf-fill" key={open} onAnimationEnd={() => choose((open + 1) % LEGENDS.length)} />}
            </span>
          ))}
        </div>
        <div className="fp-center fp-reveal">
          <Link to="/app/learn/stories" className="btn btn-secondary btn-lg fp-shelf-cta">
            {t('landing.legends.cta')}
          </Link>
        </div>
      </div>
    </section>
  );
}
