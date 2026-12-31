import type { ApiClient } from '../api/client';

/** Asked as the name is given, so nobody answers every other question first and is only then sent back to it. */

/** How long the question waits for the answer; the server decides again when the account is made. */
const WAIT_MS = 2_500;

/** The free names the server offers in place of a taken one; null while nothing says it is taken. */
export async function namesInstead(client: Pick<ApiClient, 'get'>, username: string): Promise<string[] | null> {
  const answer = client.get<{ available: boolean; reason?: string; instead?: string[] }>(`/auth/username-available?username=${encodeURIComponent(username)}`);
  const waited = new Promise<null>((resolve) => setTimeout(() => resolve(null), WAIT_MS));
  const res = await Promise.race([answer, waited]);
  return res?.ok && res.data.reason === 'taken' ? (res.data.instead ?? []) : null;
}
