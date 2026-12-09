/**
 * The catch for a side effect that must never fail what started it, such as a grant or a moderation record written after
 * the main change, yet must not vanish either: its failure is logged at warn with the error, and the chain goes on.
 */

/** Anything that takes a warning with fields, as the app's logger does. */
export interface WarnLog {
  warn(obj: unknown, msg: string): void;
}

/** A rejection handler that logs the error under `label`, with `fields` beside it, and resolves to undefined. */
export function bestEffort(log: WarnLog | undefined, label: string, fields: Readonly<Record<string, unknown>> = {}): (err: unknown) => undefined {
  return (err) => {
    log?.warn({ ...fields, err }, label);
    return undefined;
  };
}
