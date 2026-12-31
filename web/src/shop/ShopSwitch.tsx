import { useRef, type ReactNode } from 'react';
import { unreadLabel, type ShopView } from '@kurda/shared';
import { useDigits, useT } from '../i18n/I18nProvider';
import { tabStep } from './ItemBrowser';
import './sections.css';

/**
 * The Shop's two halves, what is for sale and what is yours, as a pill with the chosen half raised. "Yours" counts the
 * gifts waiting to be opened, which showing that half opens. Real ARIA tabs, answering the arrow keys.
 */

const tabId = (prefix: string, view: ShopView): string => `${prefix}-view-${view}`;
const panelId = (prefix: string): string => `${prefix}-view`;

export function ShopSwitch({
  value,
  waiting,
  onChange,
  idPrefix,
}: {
  value: ShopView;
  /** gifts waiting to be opened, shown on "Yours" */
  waiting: number;
  onChange: (view: ShopView) => void;
  idPrefix: string;
}): React.JSX.Element {
  const t = useT();
  const digits = useDigits();
  const refs = useRef(new Map<ShopView, HTMLButtonElement>());
  const halves: ReadonlyArray<{ view: ShopView; label: string; count: number }> = [
    { view: 'shop', label: t('nav.shop'), count: 0 },
    { view: 'yours', label: t('shop.view.yours'), count: waiting },
  ];

  function onKeyDown(e: React.KeyboardEvent<HTMLButtonElement>, index: number): void {
    const next = tabStep(e, index, halves.length);
    if (next === null) return;
    const view = halves[next]!.view;
    refs.current.get(view)?.focus();
    if (view !== value) onChange(view);
  }

  return (
    <div className="shop-switch" role="tablist" aria-label={t('nav.shop')} data-at={value}>
      <span className="shop-switch-thumb" aria-hidden="true" />
      {halves.map((h, i) => {
        const selected = h.view === value;
        return (
          <button
            key={h.view}
            ref={(el) => {
              if (el) refs.current.set(h.view, el);
              else refs.current.delete(h.view);
            }}
            type="button"
            role="tab"
            id={tabId(idPrefix, h.view)}
            aria-selected={selected}
            aria-controls={panelId(idPrefix)}
            tabIndex={selected ? 0 : -1}
            className={`shop-switch-tab${selected ? ' is-on' : ''}`}
            onClick={() => !selected && onChange(h.view)}
            onKeyDown={(e) => onKeyDown(e, i)}
          >
            <span className="shop-switch-label">{h.label}</span>
            {h.count > 0 && (
              <span className="shop-switch-count">
                <span aria-hidden="true">{digits(unreadLabel(h.count))}</span>
                <span className="sr-only">{t('nav.unreadCount', { count: h.count })}</span>
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** The half the switch controls. */
export function ShopSwitchPanel({ idPrefix, view, children }: { idPrefix: string; view: ShopView; children: ReactNode }): React.JSX.Element {
  return (
    <div role="tabpanel" id={panelId(idPrefix)} aria-labelledby={tabId(idPrefix, view)}>
      {children}
    </div>
  );
}
