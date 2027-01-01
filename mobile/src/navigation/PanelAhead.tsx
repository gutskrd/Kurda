import { startTransition, useEffect, useState, type ReactNode } from 'react';
import { useCurrentRoute } from './currentRoute';
import type { TabParamList } from './rootStack';

/** How long the page has stood when its panel is built, in ms. */
const STOOD_MS = 600;

/**
 * A panel that waits beyond the edge of the screen for a button on one `page`. It is built, in the pauses of whatever else
 * the phone does, once that page has stood for a moment, or at once if it is asked for sooner: then it slides in without
 * being built first, and neither the app's opening nor anybody who stays off that page pays for it.
 */
export function PanelAhead({ page, open, children }: { page: keyof TabParamList; open: boolean; children: ReactNode }): ReactNode {
  const there = useCurrentRoute().name === page;
  const [built, setBuilt] = useState(open);
  if (open && !built) setBuilt(true);
  useEffect(() => {
    if (built || !there) return;
    const timer = setTimeout(() => startTransition(() => setBuilt(true)), STOOD_MS);
    return () => clearTimeout(timer);
  }, [built, there]);
  return built ? children : null;
}
