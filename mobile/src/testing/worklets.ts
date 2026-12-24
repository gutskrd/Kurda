/** Calls between the app and the phone's motion engine, for tests, where both are the same thread: made at once. */
export function scheduleOnRN<A extends unknown[]>(work: (...args: A) => unknown, ...args: A): void {
  work(...args);
}
export const scheduleOnUI = scheduleOnRN;
