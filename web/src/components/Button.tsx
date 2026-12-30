import { Link } from 'react-router-dom';

type Variant = 'primary' | 'secondary';
type Size = 'md' | 'lg';

interface BaseProps {
  variant?: Variant;
  size?: Size;
  block?: boolean;
  children: React.ReactNode;
}

const look = (variant: Variant, size: Size, block?: boolean): string => `btn-${variant}${size === 'lg' ? ' btn-lg' : ''}${block ? ' btn-block' : ''}`;

/** The site's button. While it is `busy` a spinner takes its words' place, it keeps its width, and presses wait. */
export function Button({ variant = 'primary', size = 'md', block, children, busy, onClick, ...rest }: BaseProps & { busy?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>): React.JSX.Element {
  return (
    <button
      {...rest}
      className={`btn ${look(variant, size, block)}${busy ? ' is-busy' : ''}`}
      aria-disabled={busy || undefined}
      aria-busy={busy || undefined}
      onClick={(e) => {
        // Also stops a form being sent twice, as a press on a submit button would.
        if (busy) e.preventDefault();
        else onClick?.(e);
      }}
    >
      {busy === undefined ? (
        children
      ) : (
        <>
          <span className="btn-face">{children}</span>
          {busy && <span className="btn-spinner" aria-hidden="true" />}
        </>
      )}
    </button>
  );
}

/** A link that looks like the button, to another page of the site. */
export function LinkButton({ to, variant = 'primary', size = 'md', block, children }: BaseProps & { to: string }): React.JSX.Element {
  return (
    <Link to={to} className={`btn ${look(variant, size, block)}`}>
      {children}
    </Link>
  );
}
