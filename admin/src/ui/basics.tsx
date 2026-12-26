/** The console's small parts: the page heading, a section card, a badge, a number tile, a button that says it is busy. */
import { useId, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Icon, type IconName } from './icons';

/** Up to this many lines, an explanation stands whole on a phone: hiding one line behind a word saves nothing. */
const WHOLE_LINES = 3;

/** What a page or a section is for: all of it on a computer; on a phone a long one shows two lines and opens on a tap. */
export function Explain({ className, children }: { className: string; children: ReactNode }): React.JSX.Element {
  const text = useRef<HTMLParagraphElement>(null);
  const [long, setLong] = useState(false);
  const [open, setOpen] = useState(false);
  useLayoutEffect(() => {
    const p = text.current;
    const line = p ? parseFloat(getComputedStyle(p).lineHeight) : NaN;
    setLong(!!p && line > 0 && p.scrollHeight > line * (WHOLE_LINES + 0.5));
  }, [children]);
  return (
    <div className={`explain${long ? ' is-long' : ''}${open ? ' is-open' : ''}`}>
      <p ref={text} className={className}>
        {children}
      </p>
      {long && !open && (
        <button type="button" className="explain-more" aria-hidden="true" tabIndex={-1} onClick={() => setOpen(true)}>
          More
        </button>
      )}
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
  back,
  meta,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  /** Buttons on the right (under the title on a phone). */
  actions?: ReactNode;
  /** A link up a level: the list a detail page came from. */
  back?: { href: string; label: string };
  /** Badges beside the title: a status, a version. */
  meta?: ReactNode;
}): React.JSX.Element {
  return (
    <header className="page-head">
      <div className="page-head-text">
        {back && (
          <a className="page-back" href={back.href}>
            <Icon name="arrowLeft" size={18} />
            {back.label}
          </a>
        )}
        <div className="page-title-row">
          {/* The shell moves focus here on every new page, so a screen reader starts at the top. */}
          <h1 id="page-title" tabIndex={-1}>
            {title}
          </h1>
          {meta && <div className="page-meta">{meta}</div>}
        </div>
        {subtitle && <Explain className="page-subtitle">{subtitle}</Explain>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </header>
  );
}

export function Section({
  title,
  description,
  actions,
  children,
  className,
  flush = false,
  id,
}: {
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  /** No padding: a table that runs edge to edge. */
  flush?: boolean;
  id?: string;
}): React.JSX.Element {
  // Named by its heading, so a screen reader's list of regions reads "Standing", "Notes"…
  const headingId = useId();
  return (
    <section
      className={`card section${flush ? ' is-flush' : ''}${className ? ` ${className}` : ''}`}
      id={id}
      aria-labelledby={title ? headingId : undefined}
    >
      {(title || actions) && (
        <div className="section-head">
          <div className="section-head-text">
            {title && (
              <h2 className="section-heading" id={headingId}>
                {title}
              </h2>
            )}
            {description && <Explain className="section-description">{description}</Explain>}
          </div>
          {actions && <div className="section-actions">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

export type Tone = 'neutral' | 'ok' | 'warn' | 'bad' | 'info';

const TONE_CLASS: Record<Tone, string> = { neutral: '', ok: ' ok', warn: ' mid', bad: ' danger', info: ' info' };

export function Badge({ tone = 'neutral', children, title }: { tone?: Tone; children: ReactNode; title?: string }): React.JSX.Element {
  return (
    <span className={`badge${TONE_CLASS[tone]}`} title={title}>
      {children}
    </span>
  );
}

/** A number and what it counts; a link when there is a page to act on it. */
export function Stat({
  label,
  value,
  hint,
  tone = 'neutral',
  href,
  icon,
}: {
  label: ReactNode;
  value: ReactNode;
  hint?: ReactNode;
  tone?: Tone;
  href?: string;
  icon?: IconName;
}): React.JSX.Element {
  const inner = (
    <>
      <div className="stat-top">
        {icon && <Icon name={icon} className="stat-icon" />}
        <span className="stat-label">{label}</span>
      </div>
      <div className="stat-value">{value}</div>
      {hint && <div className="stat-hint">{hint}</div>}
      {href && <Icon name="chevronRight" className="stat-go" />}
    </>
  );
  const cls = `card stat tone-${tone}${href ? ' is-link' : ''}`;
  return href ? (
    <a className={cls} href={href}>
      {inner}
    </a>
  ) : (
    <div className={cls}>{inner}</div>
  );
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'default' | 'primary' | 'danger' | 'ghost';
  /** Working on it: disabled, with the label the caller gives (e.g. "Saving…") */
  busy?: boolean;
  icon?: IconName;
};

/** A button that can say it is working, and keeps its size while it does. */
export function Button({ variant = 'default', busy = false, icon, children, className, disabled, type = 'button', ...rest }: ButtonProps): React.JSX.Element {
  const refresh = icon === 'refresh' && typeof children === 'string' && children.startsWith('Refresh');
  const cls = [variant === 'default' ? '' : variant, refresh ? 'is-refresh' : '', className].filter(Boolean).join(' ');
  return (
    <button {...rest} type={type} className={cls || undefined} disabled={disabled || busy} aria-busy={busy || undefined}>
      {busy ? <span className="spinner" aria-hidden="true" /> : icon ? <Icon name={icon} /> : null}
      {refresh ? <span className="button-text">{children}</span> : children}
    </button>
  );
}

/** A long list's filters. A phone keeps them behind one button, so the list itself is what one sees first. */
export function FilterFold({ on, children }: { on: number; children: ReactNode }): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className={`filter-fold${open ? ' is-open' : ''}`}>
      <button type="button" className="chip filter-fold-button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>
        <Icon name="filter" size={18} />
        Filters
        {on > 0 && <span className="tab-count">{on}</span>}
        <Icon name="chevronDown" size={16} />
      </button>
      <div id={id} className="filter-fold-body">
        {children}
      </div>
    </div>
  );
}

/** The round arrow at the end of a row: where the row leads. In a row marked `has-link` the whole row takes the tap. */
export function RoundLink({ href, label }: { href: string; label: string }): React.JSX.Element {
  return (
    <a className="round-link" href={href} aria-label={label}>
      <Icon name="arrowRight" size={18} />
    </a>
  );
}

/** A person's initial in a circle: who is signed in, at a glance, in the top bar and the sidebar. */
export function Avatar({ name, size = 32 }: { name: string | undefined; size?: number }): React.JSX.Element {
  const initial = (name ?? '').replace(/^@/, '').charAt(0).toUpperCase() || '·';
  return (
    <span className="avatar" style={{ width: size, height: size }} aria-hidden="true">
      {initial}
    </span>
  );
}

/** The fine bars a job's progress is drawn with. */
const BARS = 44;

/** How far a job is: what is done as fine bars, with its share beside the name. A job that is not finished never reads 100%. */
export function Progress({ done, total, label }: { done: number; total: number; label: string }): React.JSX.Element {
  const share = total > 0 ? done / total : 0;
  const whole = done >= total;
  const lit = whole ? BARS : done > 0 ? Math.min(BARS - 1, Math.max(1, Math.round(share * BARS))) : 0;
  return (
    <div className="meter" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} aria-valuetext={`${done.toLocaleString()} of ${total.toLocaleString()}`}>
      <div className="meter-head">
        <span>
          {label} <span className="subtle">{done.toLocaleString()} of {total.toLocaleString()}</span>
        </span>
        <strong>{whole ? 100 : Math.floor(share * 100)}%</strong>
      </div>
      <div className="meter-bars" aria-hidden="true">
        {Array.from({ length: BARS }, (_, i) => (
          <span key={i} className={i < lit ? 'is-on' : undefined} />
        ))}
      </div>
    </div>
  );
}

/** A plain-text note under a form or a heading: what this does, what to watch for. */
export function Note({ children, tone = 'neutral' }: { children: ReactNode; tone?: Tone }): React.JSX.Element {
  return <p className={`note tone-${tone}`}>{children}</p>;
}

/** A line across the top of a section: something to know before going on. */
export function Banner({
  tone = 'info',
  title,
  children,
  actions,
}: {
  tone?: Tone;
  title?: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
}): React.JSX.Element {
  return (
    <div className={`banner tone-${tone}`} role={tone === 'bad' ? 'alert' : undefined}>
      <Icon name={tone === 'ok' ? 'check' : tone === 'bad' || tone === 'warn' ? 'alert' : 'info'} className="banner-icon" />
      <div className="banner-text">
        {title && <strong className="banner-title">{title}</strong>}
        {children && <div>{children}</div>}
      </div>
      {actions && <div className="banner-actions">{actions}</div>}
    </div>
  );
}

/** Text only screen readers hear: a table's caption, a button's fuller name. */
export function VisuallyHidden({ children }: { children: ReactNode }): React.JSX.Element {
  return <span className="sr-only">{children}</span>;
}
