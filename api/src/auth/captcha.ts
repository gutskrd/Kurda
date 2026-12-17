import type { AppConfig } from '../config/env.js';
import { corsOrigins } from '../plugins/cors.js';

const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

type FetchLike = typeof fetch;

/**
 * Whether a pass was solved on one of Hevalo's own sites: the site in APP_BASE_URL and its subdomains (the website, the
 * admin console), or another web origin the API serves (CORS_ORIGINS). The phone runs the check on the website's page.
 */
export function isOwnSite(config: AppConfig, hostname: unknown): boolean {
  if (typeof hostname !== 'string' || hostname === '') return false;
  const host = hostname.toLowerCase();
  const base = new URL(config.APP_BASE_URL).hostname.toLowerCase().replace(/^www\./, '');
  if (host === base || host.endsWith(`.${base}`)) return true;
  return corsOrigins(config).some((origin) => {
    try {
      return new URL(origin).hostname.toLowerCase() === host;
    } catch {
      return false;
    }
  });
}

/**
 * CAPTCHA verification.
 * - No TURNSTILE_SECRET: CAPTCHA disabled (dev/test), always passes.
 * - A pass solved on any other site is refused: a look-alike site that relays sign-ins to steal the session can show
 *   the widget, but the pass it gets names its own host.
 * - Provider outage: CAPTCHA_FAIL_OPEN decides; 'true' admits traffic, the default rejects.
 */
export async function verifyCaptcha(
  config: AppConfig,
  token: string | undefined,
  ip: string | undefined,
  fetchFn: FetchLike = fetch,
): Promise<boolean> {
  if (!config.TURNSTILE_SECRET) return true;
  if (!token) return false;

  try {
    const res = await fetchFn(TURNSTILE_VERIFY_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        secret: config.TURNSTILE_SECRET,
        response: token,
        ...(ip ? { remoteip: ip } : {}),
      }).toString(),
    });
    if (!res.ok) throw new Error(`siteverify ${res.status}`);
    const body = (await res.json()) as { success?: boolean; hostname?: string };
    return body.success === true && isOwnSite(config, body.hostname);
  } catch {
    return config.CAPTCHA_FAIL_OPEN === 'true';
  }
}
