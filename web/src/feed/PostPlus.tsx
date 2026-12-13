import { Suspense, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { lazyPart } from '../lib/lazyPart';
import { announcePosted } from './posted';

// Loaded apart from the bar, and fetched before anyone presses it (lib/lazyPart.ts).
const Composer = lazyPart(() => import('../composer/Composer').then((m) => m.Composer));

/** The composer opens empty from the bar; pictures are added inside it. */
const NO_FILES: File[] = [];

/** The wall itself, where a new post shows first. */
const onWall = (pathname: string): boolean => pathname === '/app' || pathname === '/app/' || pathname === '/app/civak';

/**
 * The "+" in the middle of the phone's bar of places: it opens the composer straight away from any page, as the phone
 * app's tab bar does. A post made away from the wall leads there, where it is first.
 */
export function PostPlus({ className, label, children }: { className: string; label: string; children: React.ReactNode }): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  return (
    <>
      <button
        type="button"
        className={className}
        aria-label={label}
        aria-haspopup="dialog"
        onPointerEnter={Composer.preload}
        onFocus={Composer.preload}
        onClick={() => setOpen(true)}
      >
        {children}
      </button>
      {/* On the page itself, since the bar's glass would otherwise hold the full-screen composer inside the bar. */}
      {open &&
        createPortal(
          <Suspense fallback={null}>
            <Composer
              startFiles={NO_FILES}
              onClose={() => setOpen(false)}
              onPosted={() => {
                setOpen(false);
                if (onWall(pathname)) announcePosted();
                else navigate('/app');
              }}
            />
          </Suspense>,
          document.body,
        )}
    </>
  );
}
