import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom';
import { localeDir, type AppLocale } from '@kurda/shared';
import { AppTree } from '../App';
import { greetAgain } from '../components/Brand';
import { LOCALE_STORAGE_KEY, loadCatalogue } from '../i18n/catalogues';
import { Landing } from '../pages/firstPages';

/** The router a page rendered ahead sits in: always at the front page. */
function AtFront({ children }: { children: React.ReactNode }): React.JSX.Element {
  return <StaticRouter location="/">{children}</StaticRouter>;
}

/**
 * The front page as plain HTML in each of these languages, rendered at build time (scripts/prerender.ts): what a first
 * visit sees, signed out. The app draws the page afresh over it when it starts, since what it shows also depends on
 * choices kept in the reader's browser.
 */
export async function renderFronts(locales: readonly AppLocale[]): Promise<string[]> {
  // The page's code and the catalogues arrive apart from the app's code, so all are fetched before drawing.
  await Promise.all([Landing.load(), ...locales.map(loadCatalogue)]);
  // One after the other without a pause: once a scene's own code had come, the later pages would carry its pictures too.
  return locales.map((locale) => {
    // Chosen and set as public/language.js does before the app starts.
    localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    document.documentElement.lang = locale;
    document.documentElement.dir = localeDir(locale);
    greetAgain();
    return renderToString(<AppTree Router={AtFront} />);
  });
}
