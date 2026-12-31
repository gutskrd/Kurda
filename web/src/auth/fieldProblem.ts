import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import type { ApiError } from '../lib/types';

/**
 * Shows a sign-in or sign-up refusal under the field it concerns: the field is marked, shaken once
 * (styles/motion.css) and focused. Refusals about no field stay above the form.
 */

/** The fields a refusal from the server can be about. */
export type AuthField = 'email' | 'username' | 'password';

/**
 * Which field a refusal is about, or null. A wrong email and password pair goes under the password, since the server
 * must not say which was wrong and the password is the one retyped.
 */
export function authErrorField(error: ApiError): AuthField | null {
  switch (error.code) {
    case 'INVALID_USERNAME':
    case 'USERNAME_TAKEN':
      return 'username';
    case 'WEAK_PASSWORD':
    case 'PASSWORD_BREACHED':
    case 'INVALID_CREDENTIALS':
      return 'password';
    case 'VALIDATION_ERROR': {
      // The issues name their field (lib/api.ts reads the same list for its message).
      const issues = Array.isArray(error.details) ? (error.details as Array<{ path?: unknown }>) : [];
      for (const field of ['email', 'username', 'password'] as const) {
        if (issues.some((issue) => Array.isArray(issue.path) && issue.path.includes(field))) return field;
      }
      return null;
    }
    default:
      return null;
  }
}

interface Problems<F extends string> {
  list: Array<{ field: F; message: string }>;
  /** Counts refusals, so the same field refused twice running is shaken twice. */
  turn: number;
}

/**
 * The problems of a form's fields: `show` marks one field, `showAll` every field found wrong at once, and `clear`
 * unmarks a field once the reader edits it. The first field at fault is focused. `ids` are the inputs to focus; a field
 * made of two selects has none and is only marked.
 */
export function useFieldProblem<F extends string>(ids: Partial<Record<F, string>> = {}): {
  /** The message under `field`, or null. */
  of: (field: F) => string | null;
  /** The class for `field`'s wrapper: marked, and shaken once for each refusal. */
  fieldClass: (field: F, base?: string) => string;
  any: boolean;
  show: (field: F, message: string) => void;
  /** Marks every field in `list`, in the form's order; nothing happens for an empty list. */
  showAll: (list: ReadonlyArray<readonly [F, string]>) => void;
  clear: (field?: F) => void;
} {
  const [problems, setProblems] = useState<Problems<F> | null>(null);
  const turns = useRef(0);
  const inputs = useRef(ids);
  inputs.current = ids;

  const showAll = useCallback((list: ReadonlyArray<readonly [F, string]>): void => {
    if (list.length === 0) return;
    turns.current += 1;
    setProblems({ list: list.map(([field, message]) => ({ field, message })), turn: turns.current });
  }, []);
  const show = useCallback((field: F, message: string): void => showAll([[field, message]]), [showAll]);
  const clear = useCallback((field?: F): void => {
    setProblems((now) => {
      if (!now || field === undefined) return null;
      const list = now.list.filter((p) => p.field !== field);
      if (list.length === now.list.length) return now;
      return list.length > 0 ? { ...now, list } : null;
    });
  }, []);

  // Focus the first field at fault once per refusal, not on every render that still has the problem.
  const focusFirst = useEffectEvent(() => {
    const first = problems?.list.find((p) => inputs.current[p.field]);
    if (first) document.getElementById(inputs.current[first.field]!)?.focus();
  });
  const turn = problems?.turn;
  useEffect(() => {
    if (turn !== undefined) focusFirst();
  }, [turn]);

  const find = (field: F) => problems?.list.find((p) => p.field === field) ?? null;
  return {
    of: (field) => find(field)?.message ?? null,
    // Two class names for one shake (motion.css), so a second refusal restarts it.
    fieldClass: (field, base = 'field') => (find(field) && problems ? `${base} has-problem is-shake-${problems.turn % 2 === 1 ? 'a' : 'b'}` : base),
    any: problems !== null,
    show,
    showAll,
    clear,
  };
}
