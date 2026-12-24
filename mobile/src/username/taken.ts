import type { ApiClient } from '../api/client';
import type { StepOutcome } from '../auth/guide/StepFlow';
import type { Translate } from '../api/errors';

/** Asked as the name is given, so nobody answers every other question first and is only then sent back to it. */

/** How long the question waits for the answer; the server decides again when the account is made. */
const WAIT_MS = 2_500;

export async function refuseTakenName(client: Pick<ApiClient, 'get'>, username: string, t: Translate): Promise<StepOutcome> {
  const answer = client.get<{ available: boolean; reason?: string }>(`/auth/username-available?username=${encodeURIComponent(username)}`);
  const waited = new Promise<null>((resolve) => setTimeout(() => resolve(null), WAIT_MS));
  const res = await Promise.race([answer, waited]);
  if (!res?.ok || res.data.reason !== 'taken') return { ok: true };
  return { ok: false, error: t('error.code.usernameTaken'), says: t('guide.register.name.taken') };
}
