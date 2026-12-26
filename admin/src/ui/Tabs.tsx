/**
 * Tabs: one row of choices, one chosen. The arrows move and choose, Home and End jump to the ends, Tab leaves. A tab
 * with an `href` is a link, so it can be bookmarked. On a phone no choice is cut at the edge: up to four wrap onto a
 * second line, and more become one field that opens the phone's own list.
 */
import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import { useMediaQuery } from './hooks';

/** The most tabs a phone shows as tabs. */
const PHONE_TABS = 4;

export interface TabItem<K extends string> {
  key: K;
  label: string;
  /** A count beside the label: "Still to record (12)". */
  count?: number;
  href?: string;
}

export function Tabs<K extends string>({
  items,
  value,
  onChange,
  label,
  idBase,
  className,
}: {
  items: ReadonlyArray<TabItem<K>>;
  value: K;
  onChange?: (key: K) => void;
  /** What the row chooses, for screen readers: "Status", "Show". */
  label: string;
  /** With a panel, `${idBase}-panel` labels it and the tabs control it. */
  idBase?: string;
  className?: string;
}): React.JSX.Element {
  const refs = useRef(new Map<K, HTMLElement>());
  const phone = useMediaQuery('(max-width: 760px)', false);

  const go = (item: TabItem<K>): void => {
    if (item.href) location.hash = item.href.replace(/^#/, '');
    else onChange?.(item.key);
  };

  const move = (e: KeyboardEvent, at: number): void => {
    const last = items.length - 1;
    const to =
      e.key === 'ArrowRight' || e.key === 'ArrowDown'
        ? (at + 1) % items.length
        : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
          ? (at - 1 + items.length) % items.length
          : e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? last
              : -1;
    if (to < 0) return;
    e.preventDefault();
    const next = items[to]!;
    refs.current.get(next.key)?.focus();
    go(next);
  };

  if (phone && items.length > PHONE_TABS) {
    return (
      <label className={`tab-pick${className ? ` ${className}` : ''}`}>
        <span className="tab-pick-label">{label}</span>
        <select id={idBase ? `${idBase}-tab-${value}` : undefined} value={value} onChange={(e) => go(items.find((i) => i.key === e.target.value)!)}>
          {items.map((item) => (
            <option key={item.key} value={item.key}>
              {item.count === undefined ? item.label : `${item.label} (${item.count.toLocaleString()})`}
            </option>
          ))}
        </select>
      </label>
    );
  }

  return (
    <div className={`tabs${className ? ` ${className}` : ''}`} role="tablist" aria-label={label}>
      {items.map((item, i) => {
        const selected = item.key === value;
        const props = {
          role: 'tab' as const,
          'aria-selected': selected,
          'aria-controls': idBase && selected ? `${idBase}-panel` : undefined,
          id: idBase ? `${idBase}-tab-${item.key}` : undefined,
          tabIndex: selected ? 0 : -1,
          className: `tab${selected ? ' active' : ''}`,
          onKeyDown: (e: KeyboardEvent) => move(e, i),
          ref: (el: HTMLElement | null) => {
            if (el) refs.current.set(item.key, el);
            else refs.current.delete(item.key);
          },
        };
        const content = (
          <>
            {item.label}
            {item.count !== undefined && <span className="tab-count">{item.count}</span>}
          </>
        );
        return item.href ? (
          <a key={item.key} href={item.href} {...props} onClick={() => onChange?.(item.key)}>
            {content}
          </a>
        ) : (
          <button key={item.key} type="button" {...props} onClick={() => onChange?.(item.key)}>
            {content}
          </button>
        );
      })}
    </div>
  );
}

/** The panel a tab row controls. */
export function TabPanel({ idBase, value, children }: { idBase: string; value: string; children: ReactNode }): React.JSX.Element {
  return (
    <div role="tabpanel" id={`${idBase}-panel`} aria-labelledby={`${idBase}-tab-${value}`}>
      {children}
    </div>
  );
}
