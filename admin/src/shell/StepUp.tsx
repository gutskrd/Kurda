/**
 * Asking again before a change the server guards (a role, a sign-in method, the site's switches): the passkey, or the
 * authenticator's code on an account without one. api.ts asks here on STEP_UP_REQUIRED and sends the change once more
 * after a yes; a proof lasts ten minutes, so a run of changes asks once.
 */
import { useEffect, useId, useRef, useState } from 'react';
import { api, ApiError, onStepUp } from '../api';
import { PasskeyProblem, signWithPasskey } from '../passkey';
import { Button, CodeField, Dialog, FormActions, describeError, errorLine } from '../ui';

type Method = 'passkey' | 'code';

interface Ask {
  method: Method;
  answer: (proved: boolean) => void;
}

/** Why a fresh proof did not pass, in words that say what to do. */
function proofProblem(err: unknown): string {
  if (err instanceof PasskeyProblem) return err.message;
  if (err instanceof ApiError && err.code === 'PASSKEY_INVALID') return 'That passkey didn’t work for this account. Try again with a passkey saved for this account.';
  if (err instanceof ApiError && err.code === 'INVALID_CODE') return 'That code didn’t match. Codes change every 30 seconds, so enter the one showing now.';
  if (err instanceof ApiError && err.status === 429) return describeError(err).message;
  return errorLine(err, 'checking it’s you');
}

export function StepUp(): React.JSX.Element | null {
  const [ask, setAsk] = useState<Ask | null>(null);
  // Changes made at once share one question, and every one of them goes on after the one answer.
  const pending = useRef<Promise<boolean> | null>(null);

  useEffect(() => {
    onStepUp((methods) => {
      pending.current ??= new Promise<boolean>((resolve) =>
        setAsk({
          method: methods.includes('passkey') ? 'passkey' : 'code',
          answer: (proved) => {
            pending.current = null;
            setAsk(null);
            resolve(proved);
          },
        }),
      );
      return pending.current;
    });
    return () => onStepUp(null);
  }, []);

  if (!ask) return null;
  return <StepUpDialog key={ask.method} ask={ask} onMethod={(method) => setAsk({ ...ask, method })} />;
}

/** How long "Verified" stands before the question closes. */
const SEEN_MS = 450;

function StepUpDialog({ ask, onMethod }: { ask: Ask; onMethod: (m: Method) => void }): React.JSX.Element {
  const id = useId();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [passed, setPassed] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const sending = useRef(false);

  async function withPasskey(): Promise<void> {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setProblem(null);
    try {
      const options = await api<Record<string, unknown>>('/admin/step-up/options', { method: 'POST' });
      const answer = await signWithPasskey(options);
      await api('/admin/step-up', { method: 'POST', body: { answer } });
      ask.answer(true);
    } catch (err) {
      // The account's last passkey went elsewhere: it proves with its code now.
      if (err instanceof ApiError && err.code === 'USE_CODE') onMethod('code');
      else setProblem(proofProblem(err));
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  async function withCode(value: string): Promise<void> {
    if (sending.current) return;
    if (value.length !== 6) {
      setProblem('Enter all six digits from your authenticator app.');
      return;
    }
    sending.current = true;
    setBusy(true);
    setProblem(null);
    try {
      await api('/admin/step-up', { method: 'POST', body: { code: value } });
      setPassed(true);
      await new Promise((done) => setTimeout(done, SEEN_MS));
      ask.answer(true);
    } catch (err) {
      setProblem(proofProblem(err));
      setCode('');
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  const passkey = ask.method === 'passkey';
  return (
    <Dialog
      open
      alert
      dismissable={false}
      title="Confirm it’s you"
      onClose={() => ask.answer(false)}
      footer={
        <FormActions>
          <Button variant="ghost" onClick={() => ask.answer(false)}>
            Cancel
          </Button>
          {passkey ? (
            <Button variant="primary" icon="fingerprint" busy={busy} onClick={() => void withPasskey()}>
              {busy ? 'Waiting…' : 'Use passkey'}
            </Button>
          ) : (
            <Button variant="primary" type="submit" form={`${id}-form`} busy={busy}>
              Confirm
            </Button>
          )}
        </FormActions>
      }
    >
      {passkey ? (
        <>
          <p className="dialog-text">This change needs a fresh check. Use your passkey, and you won’t be asked again for the next ten minutes.</p>
          {problem && (
            <p className="field-error" role="alert">
              {problem}
            </p>
          )}
          <p className="dialog-text note">
            Lost your passkey? Sign out, sign in with a recovery code, then add a new passkey on My security.
          </p>
        </>
      ) : (
        <form
          id={`${id}-form`}
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void withCode(code);
          }}
        >
          <p className="dialog-text">This change needs a fresh check. Enter the current code from your authenticator app.</p>
          <label className="code-label" htmlFor={`${id}-code`}>
            Six-digit code
          </label>
          <CodeField
            id={`${id}-code`}
            value={code}
            state={passed ? 'done' : busy ? 'checking' : problem ? 'wrong' : 'idle'}
            describedBy={problem ? `${id}-problem` : undefined}
            autoFocus
            onChange={(next) => {
              setCode(next);
              if (problem) setProblem(null);
              if (next.length === 6 && next !== code) void withCode(next);
            }}
          />
          {problem && (
            <p id={`${id}-problem`} className="field-error" role="alert">
              {problem}
            </p>
          )}
        </form>
      )}
    </Dialog>
  );
}
