/**
 * The console's second step after the password, and setting one up: a passkey first, an authenticator's code where an
 * account has no passkey, or a one-time recovery code when both are lost; and the recovery codes, shown once when the
 * first way in is made. Each face sits on the sign-in's turning card (SignIn.tsx).
 */
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import qrcode from 'qrcode-generator';
import type { CompanionStatus } from '@kurda/shared';
import { api, ApiError } from '../api';
import { createPasskey, passkeyName, passkeysSupported, PasskeyProblem, signWithPasskey } from '../passkey';
import { copyRecoveryCodes, saveRecoveryCodes } from '../recoveryCodes';
import { Banner, Button, Icon, clockTime, describeError, errorLine, useCountdown } from '../ui';

/** A step's title that takes the focus as it comes, for a step with no box to type in: a screen reader says where it is. */
export function FocusedTitle({ children }: { children: ReactNode }): React.JSX.Element {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus({ preventScroll: true }), []);
  return (
    <h1 ref={title} className="login-title gate-title" tabIndex={-1}>
      {children}
    </h1>
  );
}

export function SignOutFoot({ onSignOut }: { onSignOut: () => void }): React.JSX.Element {
  return (
    <p className="gate-foot">
      Signed in to the wrong account?{' '}
      <button type="button" className="login-forgot" onClick={onSignOut}>
        Sign out
      </button>
    </p>
  );
}

/** A quiet way to another step under a step's button. */
function OtherWay({ children, onClick }: { children: ReactNode; onClick: () => void }): React.JSX.Element {
  return (
    <p className="gate-other">
      <button type="button" className="login-forgot" onClick={onClick}>
        {children}
      </button>
    </p>
  );
}

interface Pause {
  until: number;
  title: string;
  message: string;
}

/** A refusal that asks for a wait (too many tries) as a pause with its countdown; null for any other. */
function pauseFrom(err: unknown): Pause | null {
  if (!(err instanceof ApiError) || err.status !== 429) return null;
  const d = describeError(err);
  return { until: Date.now() + (err.retryAfterSec ?? 60) * 1000, title: d.title, message: d.message };
}

/** The wait after too many tries: its countdown, and the moment it is over. */
function usePause(onOver: () => void): { pause: Pause | null; setPause: (p: Pause | null) => void; left: number; paused: boolean } {
  const [pause, setPause] = useState<Pause | null>(null);
  const left = useCountdown(pause?.until ?? null);
  const paused = left > 0;
  const over = useRef(onOver);
  over.current = onOver;
  useEffect(() => {
    if (!pause || paused) return;
    setPause(null);
    over.current();
  }, [pause, paused]);
  return { pause, setPause, left, paused };
}

/** What a step says under its button: the wait, a problem, or a note. */
function Said({ id, pause, paused, problem, note }: { id: string; pause: Pause | null; paused: boolean; problem: string | null; note: string | null }): React.JSX.Element | null {
  if (pause && paused) {
    return (
      <div id={`${id}-pause`} role="alert">
        <Banner tone="warn" title={pause.title}>
          {pause.message}
        </Banner>
      </div>
    );
  }
  if (problem) {
    return (
      <div id={`${id}-problem`} className="login-field-error" role="alert">
        {problem}
      </div>
    );
  }
  if (note) {
    return (
      <div className="login-msg" role="status">
        {note}
      </div>
    );
  }
  return null;
}

/** Why a passkey did not pass, in words that say what to do. */
function passkeyProblem(err: unknown, doing: string): string {
  if (err instanceof PasskeyProblem) return err.message;
  if (err instanceof ApiError && err.code === 'PASSKEY_INVALID') {
    return 'That passkey didn’t work for this account. Choose a passkey saved for this account, or use a recovery code.';
  }
  if (err instanceof ApiError && err.code === 'PASSKEY_LIMIT') return 'This account already has 10 passkeys. Remove one on My security before adding another.';
  return errorLine(err, doing);
}

/** The second step with a passkey: one press, then the device asks for a face, fingerprint or screen lock. */
export function PasskeyStep({
  onStatus,
  onDone,
  onRecovery,
  onSignOut,
}: {
  onStatus: (s: CompanionStatus) => void;
  onDone: () => Promise<void>;
  onRecovery: () => void;
  onSignOut: () => void;
}): React.JSX.Element {
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [passed, setPassed] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const { pause, setPause, left, paused } = usePause(() => setNote('You can try your passkey again.'));

  useEffect(() => onStatus(passed ? 'success' : busy ? 'busy' : paused ? 'waiting' : problem ? 'error' : 'idle'), [passed, busy, paused, problem, onStatus]);

  async function confirm(): Promise<void> {
    if (busy || paused) return;
    setBusy(true);
    setProblem(null);
    setNote(null);
    try {
      const options = await api<Record<string, unknown>>('/admin/2fa/passkey/options', { method: 'POST' });
      const answer = await signWithPasskey(options);
      await api('/admin/2fa/passkey', { method: 'POST', body: { answer } });
      setPassed(true);
      await onDone();
    } catch (err) {
      const wait = pauseFrom(err);
      if (wait) setPause(wait);
      else setProblem(passkeyProblem(err, 'checking the passkey'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <FocusedTitle>Confirm it’s you</FocusedTitle>
      <p className="gate-text">Use the passkey you saved for the Hevalo console. Your device will ask for your face, fingerprint or screen lock.</p>
      <div className="gate-form">
        <Said id={id} pause={pause} paused={paused} problem={problem} note={note} />
        <Button className="login-submit" icon={paused ? 'lock' : 'fingerprint'} busy={busy} disabled={paused} onClick={() => void confirm()}>
          {paused ? `Try again in ${clockTime(left)}` : busy ? 'Waiting for your passkey…' : 'Use your passkey'}
        </Button>
      </div>
      <OtherWay onClick={onRecovery}>Lost your passkey? Use a recovery code</OtherWay>
      <SignOutFoot onSignOut={onSignOut} />
    </>
  );
}

/** The six-digit code from an authenticator app, for an account that has no passkey yet. */
export function CodeStep({
  onStatus,
  onDone,
  onRecovery,
  onSignOut,
}: {
  onStatus: (s: CompanionStatus) => void;
  onDone: () => Promise<void>;
  onRecovery: () => void;
  onSignOut: () => void;
}): React.JSX.Element {
  return (
    <>
      <h1 className="login-title gate-title">Enter your 2FA code</h1>
      <p className="gate-text">Open your authenticator app and enter the current six-digit code for Hevalo Admin.</p>
      <CodeForm path="/admin/auth/verify" label="Continue" busyLabel="Checking…" ready autoFocus onStatus={onStatus} onDone={() => onDone()} />
      <OtherWay onClick={onRecovery}>No authenticator to hand? Use a recovery code</OtherWay>
      <SignOutFoot onSignOut={onSignOut} />
    </>
  );
}

/** Crockford's letters and digits, as the server reads a recovery code: the rest of what is typed is spacing. */
const recoveryCharacters = (value: string): string => value.replace(/[^0-9a-z]/gi, '');

/** The second step with a recovery code: each works once, and the console then asks for a new passkey. */
export function RecoveryStep({
  onStatus,
  onDone,
  backLabel,
  onBack,
  onSignOut,
}: {
  onStatus: (s: CompanionStatus) => void;
  /** With how many codes are left. */
  onDone: (left: number) => Promise<void>;
  backLabel: string;
  onBack: () => void;
  onSignOut: () => void;
}): React.JSX.Element {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [passed, setPassed] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const { pause, setPause, left, paused } = usePause(() => {
    setNote('You can enter a code again.');
    input.current?.focus();
  });

  useEffect(() => onStatus(passed ? 'success' : busy ? 'busy' : paused ? 'waiting' : problem ? 'error' : 'idle'), [passed, busy, paused, problem, onStatus]);

  async function submit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (busy || paused) return;
    if (recoveryCharacters(code).length !== 16) {
      setProblem('Enter the whole code: 16 letters and numbers, in four groups of four.');
      input.current?.focus();
      return;
    }
    setBusy(true);
    setProblem(null);
    setNote(null);
    try {
      const res = await api<{ left: number }>('/admin/2fa/recovery', { method: 'POST', body: { code: code.trim() } });
      setPassed(true);
      await onDone(res.left);
    } catch (err) {
      const wait = pauseFrom(err);
      if (wait) setPause(wait);
      else if (err instanceof ApiError && err.code === 'INVALID_CODE') setProblem('That code isn’t right or was already used. Check it against your saved list.');
      else setProblem(errorLine(err, 'checking the recovery code'));
      setPassed(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h1 className="login-title gate-title">Use a recovery code</h1>
      <p className="gate-text">Enter one of the recovery codes you saved when you set up your second step. Each code works once.</p>
      <form className="gate-form" noValidate onSubmit={(e) => void submit(e)}>
        <label className="login-label" htmlFor={`${id}-code`}>
          Recovery code
        </label>
        <div className="login-input">
          <input
            ref={input}
            id={`${id}-code`}
            className="recovery-input"
            value={code}
            onChange={(e) => {
              setCode(e.target.value.slice(0, 24));
              if (problem) setProblem(null);
              if (note) setNote(null);
            }}
            autoComplete="off"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            placeholder="XXXX-XXXX-XXXX-XXXX"
            aria-invalid={problem ? true : undefined}
            aria-describedby={problem ? `${id}-problem` : pause ? `${id}-pause` : undefined}
            autoFocus
          />
        </div>
        <Said id={id} pause={pause} paused={paused} problem={problem} note={note} />
        <Button className="login-submit" type="submit" busy={busy} disabled={paused}>
          {paused ? `Try again in ${clockTime(left)}` : busy ? 'Checking…' : 'Continue'}
        </Button>
      </form>
      <OtherWay onClick={onBack}>{backLabel}</OtherWay>
      <SignOutFoot onSignOut={onSignOut} />
    </>
  );
}

/**
 * Setting up the second step for an account that has none: a passkey where the browser can make one, else (or by
 * choice) an authenticator app. Either way hands back the first recovery codes, when the server made them.
 */
export function EnrollStep({
  onStatus,
  onDone,
  onSignOut,
}: {
  onStatus: (s: CompanionStatus) => void;
  onDone: (recoveryCodes?: string[]) => Promise<void>;
  onSignOut: () => void;
}): React.JSX.Element {
  const [canPasskey] = useState(passkeysSupported);
  const [way, setWay] = useState<'passkey' | 'app'>(canPasskey ? 'passkey' : 'app');
  return way === 'passkey' ? (
    <PasskeySetup onStatus={onStatus} onDone={onDone} onApp={() => setWay('app')} onSignOut={onSignOut} />
  ) : (
    <AppSetup onStatus={onStatus} onDone={onDone} onPasskey={canPasskey ? () => setWay('passkey') : undefined} onSignOut={onSignOut} />
  );
}

function PasskeySetup({
  onStatus,
  onDone,
  onApp,
  onSignOut,
}: {
  onStatus: (s: CompanionStatus) => void;
  onDone: (recoveryCodes?: string[]) => Promise<void>;
  onApp: () => void;
  onSignOut: () => void;
}): React.JSX.Element {
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const { pause, setPause, left, paused } = usePause(() => setNote('You can try again.'));

  useEffect(() => onStatus(made ? 'success' : busy ? 'busy' : paused ? 'waiting' : problem ? 'error' : 'idle'), [made, busy, paused, problem, onStatus]);

  async function make(): Promise<void> {
    if (busy || paused) return;
    setBusy(true);
    setProblem(null);
    setNote(null);
    try {
      const options = await api<Record<string, unknown>>('/admin/passkeys/new/options', { method: 'POST' });
      const answer = await createPasskey(options);
      const res = await api<{ recoveryCodes?: string[] }>('/admin/passkeys/new', { method: 'POST', body: { answer, name: passkeyName() } });
      setMade(true);
      await onDone(res.recoveryCodes);
    } catch (err) {
      const wait = pauseFrom(err);
      if (wait) setPause(wait);
      else setProblem(passkeyProblem(err, 'adding the passkey'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <FocusedTitle>Add a passkey</FocusedTitle>
      <p className="gate-text">
        The console asks for a second step after your password. A passkey is the strongest: this device confirms it’s you with your face, fingerprint or
        screen lock, and it works only on the real console, so a look-alike page can’t use it.
      </p>
      <div className="gate-form">
        <Said id={id} pause={pause} paused={paused} problem={problem} note={note} />
        <Button className="login-submit" icon={paused ? 'lock' : 'fingerprint'} busy={busy} disabled={paused} onClick={() => void make()}>
          {paused ? `Try again in ${clockTime(left)}` : busy ? 'Waiting for your device…' : 'Create a passkey'}
        </Button>
      </div>
      <OtherWay onClick={onApp}>Use an authenticator app instead</OtherWay>
      <SignOutFoot onSignOut={onSignOut} />
    </>
  );
}

/** Render an otpauth:// URI as an inline SVG QR, no network involved. */
function QrSvg({ text, size = 190 }: { text: string; size?: number }): React.JSX.Element {
  // Type 0 = pick the smallest version that fits; 'M' is the usual level for
  // otpauth URIs, tolerant enough for a phone camera on a screen.
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const count = qr.getModuleCount();
  const cells: string[] = [];
  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (qr.isDark(r, c)) cells.push(`M${c} ${r}h1v1h-1z`);
    }
  }
  return (
    <svg className="qr" width={size} height={size} viewBox={`-1 -1 ${count + 2} ${count + 2}`} role="img" aria-label="Scan this with your authenticator app">
      <path d={cells.join('')} fill="#000" shapeRendering="crispEdges" />
    </svg>
  );
}

/** Setting up an authenticator app: the secret as a QR, confirmed with a live code. */
function AppSetup({
  onStatus,
  onDone,
  onPasskey,
  onSignOut,
}: {
  onStatus: (s: CompanionStatus) => void;
  onDone: (recoveryCodes?: string[]) => Promise<void>;
  onPasskey?: () => void;
  onSignOut: () => void;
}): React.JSX.Element {
  const [secret, setSecret] = useState<{ secret: string; otpauthUri: string } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  // React's development mode runs an effect twice; two enrollments made two
  // secrets, and the QR on screen could be the one the server had replaced.
  const asked = useRef(false);

  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    void (async () => {
      try {
        setSecret(await api<{ secret: string; otpauthUri: string }>('/admin/2fa/enroll', { method: 'POST' }));
      } catch (err) {
        setProblem(errorLine(err, 'setting up 2FA'));
      }
    })();
  }, []);

  return (
    <>
      <h1 className="login-title gate-title">Set up two-factor authentication</h1>
      <p className="gate-text">Scan this with an authenticator app that makes six-digit codes, then enter the code it shows.</p>
      {secret ? (
        <>
          <div className="gate-qr">
            <QrSvg text={secret.otpauthUri} />
          </div>
          <div className="gate-text">Can’t scan? Enter this key by hand:</div>
          <code className="secret">{secret.secret}</code>
        </>
      ) : problem ? (
        <div className="login-field-error" role="alert">
          {problem}
        </div>
      ) : (
        <p className="gate-text">Preparing…</p>
      )}
      <CodeForm
        path="/admin/2fa/confirm"
        label="Confirm and continue"
        busyLabel="Confirming…"
        ready={!!secret}
        onStatus={onStatus}
        onDone={(res) => onDone(Array.isArray(res?.recoveryCodes) ? (res.recoveryCodes as string[]) : undefined)}
      />
      {onPasskey && <OtherWay onClick={onPasskey}>Use a passkey instead</OtherWay>}
      <SignOutFoot onSignOut={onSignOut} />
    </>
  );
}

/**
 * The code, sent as soon as the sixth digit is in. A wrong code empties the box. After five wrong codes, or at the rate
 * limit, the server answers 429 with how long, and the button counts it down and comes back by itself.
 */
function CodeForm({
  path,
  label,
  busyLabel,
  ready,
  onStatus,
  onDone,
  autoFocus = false,
}: {
  path: string;
  label: string;
  busyLabel: string;
  /** Whether there is anything to confirm yet (the setup's secret has arrived). */
  ready: boolean;
  onStatus: (s: CompanionStatus) => void;
  /** With the server's answer, which for a setup can carry the first recovery codes. */
  onDone: (res: Record<string, unknown> | undefined) => Promise<void>;
  autoFocus?: boolean;
}): React.JSX.Element {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  const [passed, setPassed] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const { pause, setPause, left, paused } = usePause(() => {
    setNote('You can enter a code again.');
    input.current?.focus();
  });

  useEffect(() => onStatus(passed ? 'success' : busy ? 'busy' : paused ? 'waiting' : problem ? 'error' : 'idle'), [passed, busy, paused, problem, onStatus]);

  async function send(value: string): Promise<void> {
    if (paused || !ready || sending.current) return;
    if (value.length !== 6) {
      setProblem('Enter all six digits from your authenticator app.');
      input.current?.focus();
      return;
    }
    sending.current = true;
    setBusy(true);
    setProblem(null);
    setNote(null);
    try {
      const res = await api<Record<string, unknown> | undefined>(path, { method: 'POST', body: { code: value } });
      setPassed(true);
      await onDone(res);
    } catch (err) {
      const wait = pauseFrom(err);
      if (wait) setPause(wait);
      else if (err instanceof ApiError && err.code === 'INVALID_CODE') setProblem('That code didn’t match. Codes change every 30 seconds, so enter the one showing now.');
      else setProblem(errorLine(err, 'checking the code'));
      setCode('');
      setPassed(false);
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void send(code);
      }}
      className="gate-form"
      noValidate
    >
      <label className="login-label" htmlFor={`${id}-code`}>
        Six-digit code
      </label>
      <div className="login-input">
        <input
          id={`${id}-code`}
          ref={input}
          className="code-input"
          value={code}
          onChange={(e) => {
            const next = e.target.value.replace(/\D/g, '').slice(0, 6);
            setCode(next);
            // A problem with the last code is gone once a new one is being typed.
            if (problem) setProblem(null);
            if (note) setNote(null);
            // The sixth digit sends it: nothing more to press.
            if (next.length === 6 && next !== code) void send(next);
          }}
          inputMode="numeric"
          autoComplete="one-time-code"
          placeholder="000000"
          aria-invalid={problem ? true : undefined}
          aria-describedby={problem ? `${id}-problem` : pause ? `${id}-pause` : undefined}
          autoFocus={autoFocus}
        />
      </div>
      <Said id={id} pause={pause} paused={paused} problem={problem} note={note} />
      <Button className="login-submit" type="submit" busy={busy} disabled={paused || !ready}>
        {paused ? (
          <>
            <Icon name="lock" />
            Try again in {clockTime(left)}
          </>
        ) : busy ? (
          busyLabel
        ) : (
          label
        )}
      </Button>
    </form>
  );
}

/**
 * The first recovery codes, shown this once: copy them, save them as a file, and say they are kept before going on.
 * Nothing leaves the browser but what the person does with them.
 */
export function RecoveryCodesStep({ codes, onDone }: { codes: readonly string[]; onDone: () => void }): React.JSX.Element {
  const id = useId();
  const [kept, setKept] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  return (
    <>
      <FocusedTitle>Save your recovery codes</FocusedTitle>
      <p className="gate-text">
        If you lose your passkey or phone, each code lets you in once. Keep them somewhere private, like a password manager or a printed copy at home. They
        won’t be shown again.
      </p>
      <ol className="recovery-codes" aria-label="Recovery codes">
        {codes.map((code) => (
          <li key={code}>
            <code>{code}</code>
          </li>
        ))}
      </ol>
      <div className="recovery-tools">
        <button
          type="button"
          className="wheel-chip"
          onClick={() => void copyRecoveryCodes(codes).then((ok) => setNote(ok ? 'Copied all ten codes.' : 'This browser would not copy them. Save the file instead.'))}
        >
          <Icon name="copy" />
          Copy
        </button>
        <button
          type="button"
          className="wheel-chip"
          onClick={() => {
            saveRecoveryCodes(codes);
            setNote('Saved as a text file. Move it somewhere private.');
          }}
        >
          <Icon name="download" />
          Download
        </button>
      </div>
      {note && (
        <div className="login-msg" role="status">
          {note}
        </div>
      )}
      <label className="login-remember recovery-kept" htmlFor={`${id}-kept`}>
        <input id={`${id}-kept`} type="checkbox" checked={kept} onChange={(e) => setKept(e.target.checked)} />
        <span>I’ve saved these codes somewhere safe</span>
      </label>
      <Button className="login-submit" disabled={!kept} onClick={onDone}>
        Continue
      </Button>
    </>
  );
}
