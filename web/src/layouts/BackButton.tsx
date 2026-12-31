import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ChevronIcon } from '../components/icons';
import type { NavItem } from '../components/TopNav';
import { useT } from '../i18n/I18nProvider';
import { SETTINGS, rootAbove, under } from './roots';
import { justBehind, stepsBack, stepsBackOutOf } from './trail';

/** What the page on screen has asked to be told, in place of being left. */
let asksFirst: (() => void) | null = null;

/**
 * For a page with something to lose by leaving, such as a game on one phone: while `ask` is set, the top bar's back
 * button calls it instead of leaving. Null when there is nothing to lose.
 */
export function useAsksBeforeLeaving(ask: (() => void) | null): void {
  // the page's newest answer, without the bar being told again on every draw
  const latest = useRef(ask);
  latest.current = ask;
  const asks = ask !== null;
  useEffect(() => {
    if (!asks) return;
    const mine = (): void => latest.current?.();
    asksFirst = mine;
    return () => {
      if (asksFirst === mine) asksFirst = null;
    };
  }, [asks]);
}

/** The page above the one on screen, where the top bar's back leads instead of the history (`useParentPage`). */
let parentPage: string | null = null;

/**
 * For a page inside a place with pages of its own, such as a setting inside Settings: the top bar's back leads up to
 * `to`, its parent, every time, as a phone app's back does, however the reader moved about below it. Null to step
 * back through the history as usual.
 */
export function useParentPage(to: string | null): void {
  useEffect(() => {
    if (to === null) return;
    const mine = to;
    parentPage = mine;
    return () => {
      if (parentPage === mine) parentPage = null;
    };
  }, [to]);
}

/** Where back leads when nothing behind is worth returning to: the root above, the owning place’s root, or Home. */
export function rootFor(pathname: string, links: readonly NavItem[]): string {
  return rootAbove(pathname) ?? links.find((l) => l.owns?.(pathname))?.to ?? '/app';
}

/**
 * The phone back button on deeper pages: a chevron disc at the top bar's start, where roots show the brand, matching
 * the phone app (mobile/src/navigation/BackButton.tsx). It steps back through history when the visit came from inside
 * the site, skipping lessons (trail.ts); a page opened cold replaces itself with its root instead. A page with a parent
 * (`useParentPage`) goes up to it: back to it when it is the page behind, otherwise in this page's place, so the
 * history never fills with pages to walk back through. Settings' first page leaves Settings for the page it was opened
 * from. Pages with something to lose are asked first (`useAsksBeforeLeaving`). In Arabic and Soranî the bar and chevron
 * are mirrored.
 */
export function BackButton({ links }: { links: readonly NavItem[] }): React.JSX.Element {
  const t = useT();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();

  const back = (): void => {
    if (asksFirst) {
      asksFirst();
      return;
    }
    if (parentPage !== null) {
      if (justBehind(parentPage)) void navigate(-1);
      else void navigate(parentPage, { replace: true });
      return;
    }
    const steps = under(pathname, SETTINGS) ? stepsBackOutOf(SETTINGS) : stepsBack(pathname + search);
    if (steps !== null) navigate(steps);
    else navigate(rootFor(pathname, links), { replace: true });
  };

  return (
    <button type="button" className="nav-back glass" aria-label={t('report.back')} onClick={back}>
      <ChevronIcon size={22} className="back-chevron" />
    </button>
  );
}
