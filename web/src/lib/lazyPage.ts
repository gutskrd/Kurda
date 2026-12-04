import { lazy, type ComponentType } from 'react';

/**
 * A page kept out of the first download that still draws in the same frame once its code is here: `lazy` is handed an
 * answer that calls back at once, so a page fetched before the first render (main.tsx) never shows the route's
 * placeholder. `load` fetches it, once; a failed fetch is forgotten, so opening the page later tries again.
 */
export type LazyPage<P> = React.LazyExoticComponent<ComponentType<P>> & { load: () => Promise<unknown> };

export function lazyPage<P extends object>(fetch: () => Promise<ComponentType<P>>): LazyPage<P> {
  type Module = { default: ComponentType<P> };
  let loaded: Module | null = null;
  let pending: Promise<Module> | null = null;
  const load = (): Promise<Module> => {
    pending ??= fetch().then(
      (component) => (loaded = { default: component }),
      (error: unknown) => {
        pending = null;
        throw error;
      },
    );
    return pending;
  };
  // React reads a module from a thenable that calls back during `then` without suspending; a promise always waits a turn.
  const now = (module: Module): Promise<Module> => ({ then: (done: (m: Module) => void) => done(module) }) as unknown as Promise<Module>;
  const page = lazy(() => (loaded ? now(loaded) : load())) as LazyPage<P>;
  page.load = load;
  return page;
}
