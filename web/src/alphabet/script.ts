import { useSearchParams } from 'react-router-dom';
import type { AlphabetScript, AppLocale } from '@kurda/shared';
import { roadDialect } from '../stories/prefs';

/**
 * Which dialect a page teaches: Kurmancî in Latin letters or Soranî in its own script. The choice travels in the link
 * (`?script=ckb`); without one, a learner starts on the Kurdish they chose for their road, and a reader whose interface
 * is Soranî on Soranî.
 */
export function useScript(locale: AppLocale): [AlphabetScript, (s: AlphabetScript) => void] {
  const [params, setParams] = useSearchParams();
  const asked = params.get('script');
  const road = roadDialect();
  const script: AlphabetScript =
    asked === 'ckb' || asked === 'kmr' ? asked : road ? (road === 'sorani' ? 'ckb' : 'kmr') : locale === 'ckb' ? 'ckb' : 'kmr';
  const set = (s: AlphabetScript): void => {
    const next = new URLSearchParams(params);
    next.set('script', s);
    setParams(next, { replace: true });
  };
  return [script, set];
}
