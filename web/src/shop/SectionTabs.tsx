import { useRef, type ReactNode } from 'react';
import { tabStep } from './ItemBrowser';
import type { SectionGlyph } from './sectionGlyphs';
import './sections.css';

/**
 * A shop's sections as a row of folder tabs, one glyph each, sharing the row's width and staying in view while what is
 * under them scrolls: the Shop's (shop/SectionBar.tsx) and the seed shop's (garden/SeedShop.tsx). The chosen tab joins
 * the ground under it. Real ARIA tabs named in words, answering the keyboard as the kind tabs do (shop/ItemBrowser.tsx),
 * with one panel they all control, which opens with the section's name and what it holds (SectionHead).
 */

export const sectionTabId = (prefix: string, section: string): string => `${prefix}-tab-${section}`;
export const sectionPanelId = (prefix: string): string => `${prefix}-panel`;

export function SectionTabs<S extends string>({
  sections,
  value,
  label,
  glyph,
  named,
  dot,
  onChange,
  idPrefix,
  listLabel,
  barRef,
  inSheet = false,
}: {
  sections: readonly S[];
  value: S;
  /** The section's name, which the tab carries in words for a screen reader and as its tooltip. */
  label: (section: S) => string;
  glyph: (section: S) => SectionGlyph;
  /** What a screen reader hears for a tab when its name is not the whole story, such as something new in it. */
  named?: (section: S) => string | undefined;
  /** Whether a tab carries the dot for something new. */
  dot?: (section: S) => boolean;
  onChange: (section: S) => void;
  idPrefix: string;
  /** The tablist's own name. */
  listLabel: string;
  /** The bar itself, so a switch can keep it in place while the section under it changes. */
  barRef?: React.Ref<HTMLDivElement>;
  /** In a sheet the bar stays at the sheet's top, on the sheet's ground, rather than under the page's top bar. */
  inSheet?: boolean;
}): React.JSX.Element {
  const refs = useRef(new Map<S, HTMLButtonElement>());

  function onKeyDown(e: React.KeyboardEvent<HTMLButtonElement>, index: number): void {
    const next = tabStep(e, index, sections.length);
    if (next === null) return;
    const section = sections[next]!;
    refs.current.get(section)?.focus();
    onChange(section);
  }

  return (
    <div className={`shop-sections${inSheet ? ' is-in-sheet' : ''}`} ref={barRef}>
      <div className="shop-section-tabs" role="tablist" aria-label={listLabel}>
        {sections.map((section, i) => {
          const selected = section === value;
          const Glyph = glyph(section);
          return (
            <button
              key={section}
              ref={(el) => {
                if (el) refs.current.set(section, el);
                else refs.current.delete(section);
              }}
              type="button"
              role="tab"
              id={sectionTabId(idPrefix, section)}
              aria-selected={selected}
              aria-controls={sectionPanelId(idPrefix)}
              aria-label={named?.(section) ?? label(section)}
              title={label(section)}
              tabIndex={selected ? 0 : -1}
              className={`shop-section-tab${selected ? ' is-active' : ''}`}
              onClick={() => onChange(section)}
              onKeyDown={(e) => onKeyDown(e, i)}
            >
              <Glyph size={24} weight={selected ? 'fill' : 'regular'} className="shop-section-glyph" />
              {dot?.(section) && <span className="shop-section-dot" aria-hidden="true" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** The one panel the tabs control: the chosen section's content, or its place while what fills it loads. */
export function SectionPanel({
  idPrefix,
  section,
  loading = false,
  panelRef,
  className,
  children,
}: {
  idPrefix: string;
  section: string;
  loading?: boolean;
  panelRef?: React.Ref<HTMLDivElement>;
  className?: string;
  children: ReactNode;
}): React.JSX.Element {
  return (
    <div
      ref={panelRef}
      className={`shop-section-panel${className ? ` ${className}` : ''}`}
      role={loading ? undefined : 'tabpanel'}
      id={loading ? undefined : sectionPanelId(idPrefix)}
      aria-labelledby={loading ? undefined : sectionTabId(idPrefix, section)}
    >
      {children}
    </div>
  );
}

/** A section's name at title size and its one line about what it holds, so nobody has to guess what a tab's glyph means. */
export function SectionHead({ title, about, level = 2 }: { title: string; about?: ReactNode; level?: 2 | 3 }): React.JSX.Element {
  const Heading = level === 2 ? 'h2' : 'h3';
  return (
    <div className="shop-section-head">
      <Heading className="shop-section-title">{title}</Heading>
      {about && <p className="shop-section-about">{about}</p>}
    </div>
  );
}

/**
 * After a switch, brings the new section's top up to just under the bar when the bar is stuck, rather than leaving the
 * reader partway down a different section; a bar not yet stuck stays where it is. The page scrolls, unless the bar
 * lives in something that scrolls on its own, such as a sheet.
 */
export function keepBarInPlace(bar: HTMLElement | null, panel: HTMLElement | null, scroller: HTMLElement | null = null): void {
  if (!bar || !panel) return;
  const under = bar.getBoundingClientRect().bottom;
  const top = panel.getBoundingClientRect().top;
  if (top < under - 1) (scroller ?? window).scrollBy({ top: top - under });
}
