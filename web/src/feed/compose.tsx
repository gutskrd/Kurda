import { createContext, Suspense, useCallback, useContext, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { lazyPart } from '../lib/lazyPart';
import { announcePosted } from './posted';

// Loaded apart from the shell, and fetched before anyone presses a way in (lib/lazyPart.ts).
const Composer = lazyPart(() => import('../composer/Composer').then((m) => m.Composer));

/**
 * What a way into the composer brings: the prompt it showed, carried on as the placeholder, pictures chosen first, or
 * the post to quote (its id).
 */
export interface ComposeRequest {
  prompt?: string;
  files?: File[];
  quoteOf?: string;
}

interface ComposeApi {
  open: (request?: ComposeRequest) => void;
  /** Fetches the composer ahead of a press, on hover or focus. */
  preload: () => void;
}

const ComposeContext = createContext<ComposeApi | null>(null);

/** The wall itself, where a new post shows first. */
const onWall = (pathname: string): boolean => pathname === '/app' || pathname === '/app/' || pathname === '/app/civak';

const NO_FILES: File[] = [];

/**
 * One composer for the whole app, so the bar's "+", the wall's "What’s new?" row and its Post button open the same
 * thing. It is drawn on the page itself, since a glass bar would otherwise hold the full-screen composer inside it. A
 * post made on the wall reloads it; one made elsewhere leads there, where it shows first.
 */
export function ComposeProvider({ children }: { children: React.ReactNode }): React.JSX.Element {
  const [request, setRequest] = useState<ComposeRequest | null>(null);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const open = useCallback((next: ComposeRequest = {}) => setRequest(next), []);
  const api = useMemo<ComposeApi>(() => ({ open, preload: Composer.preload }), [open]);
  return (
    <ComposeContext.Provider value={api}>
      {children}
      {request &&
        createPortal(
          <Suspense fallback={null}>
            <Composer
              startFiles={request.files ?? NO_FILES}
              prompt={request.prompt}
              quoteOf={request.quoteOf}
              onClose={() => setRequest(null)}
              onPosted={() => {
                setRequest(null);
                if (onWall(pathname)) announcePosted();
                else navigate('/app');
              }}
            />
          </Suspense>,
          document.body,
        )}
    </ComposeContext.Provider>
  );
}

/** The way to open the composer; outside the shell (a part drawn alone) it does nothing. */
export function useCompose(): ComposeApi {
  return useContext(ComposeContext) ?? NOOP;
}

const NOOP: ComposeApi = { open: () => undefined, preload: () => undefined };
