import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from './AuthProvider';
import { useChallenge } from './useChallenge';
import { Button } from '../components/Button';
import { Sheet } from '../components/Sheet';
import { onHumanCheck } from '../lib/api';
import { useT } from '../i18n/I18nProvider';
import './human-check.css';

/**
 * The short check the bot scoring can ask of an account before its next lesson, review or download (the server's
 * antibot/human-check.ts). The request that met it waits while this sheet runs the sign-up check, tells the server it
 * passed and then goes again (lib/api.ts `onHumanCheck`); closing the sheet lets that request fail with its own words.
 */
export function HumanCheck(): React.JSX.Element {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [round, setRound] = useState(0);
  const [failed, setFailed] = useState(false);
  const answer = useRef<((passed: boolean) => void) | null>(null);

  const finish = useCallback((passed: boolean) => {
    answer.current?.(passed);
    answer.current = null;
    setOpen(false);
  }, []);

  useEffect(() => {
    const stop = onHumanCheck(
      () =>
        new Promise<boolean>((resolve) => {
          answer.current = resolve;
          setFailed(false);
          setRound((n) => n + 1);
          setOpen(true);
        }),
    );
    return () => {
      stop();
      // Signed out meanwhile: the waiting request fails as it would have.
      answer.current?.(false);
      answer.current = null;
    };
  }, []);

  const retry = (): void => {
    setFailed(false);
    setRound((n) => n + 1);
  };

  return (
    <Sheet open={open} onClose={() => finish(false)} label={t('humanCheck.title')} className="human-check">
      <h2 className="report-heading">{t('humanCheck.title')}</h2>
      <p className="report-intro">{t('humanCheck.body')}</p>
      {/* A fresh widget for every try, so one that broke in this browser is loaded again. */}
      {open && <CheckRound key={round} onPassed={() => finish(true)} onFailed={() => setFailed(true)} />}
      {failed ? (
        <div className="msg msg-error" role="alert">
          {t('auth.challenge.failed')}
        </div>
      ) : (
        <p className="human-check-wait" role="status">
          <span className="spinner human-check-spinner" aria-hidden="true" />
          {t('humanCheck.checking')}
        </p>
      )}
      <div className="report-actions">
        <Button type="button" variant="ghost" onClick={() => finish(false)}>
          {t('common.cancel')}
        </Button>
        {failed && (
          <Button type="button" onClick={retry}>
            {t('common.retry')}
          </Button>
        )}
      </div>
    </Sheet>
  );
}

/** One try: the widget out of sight unless it wants a tick, its token as soon as it has one, and the server's answer. */
function CheckRound({ onPassed, onFailed }: { onPassed: () => void; onFailed: () => void }): React.JSX.Element | null {
  const { client } = useAuth();
  const { box, token, spend } = useChallenge('lesson');
  const said = useRef({ onPassed, onFailed, client, token, spend });
  said.current = { onPassed, onFailed, client, token, spend };

  // Once per try: a new round is a new mount (its key), so nothing that re-renders the sheet sends the check again.
  useEffect(() => {
    let gone = false;
    void (async () => {
      const captchaToken = await said.current.token();
      if (gone) return;
      const res = await said.current.client.post<{ required: boolean }>('/antibot/challenge', captchaToken ? { captchaToken } : {});
      said.current.spend();
      if (gone) return;
      if (res.ok && !res.data.required) said.current.onPassed();
      else said.current.onFailed();
    })();
    return () => {
      gone = true;
    };
  }, []);

  return box;
}
