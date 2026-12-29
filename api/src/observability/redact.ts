/**
 * What never reaches log storage: credentials, the email and network addresses that name a person, and what someone is
 * shown. pino matches redaction paths exactly, so `*.email` covers `{ user: { email } }` but not a top-level
 * `{ email }`; each key is listed at the top and one level down. Shared by the request logger and the job worker's.
 */
const SECRET_KEYS = [
  'password',
  'passwordHash',
  'currentPassword',
  'newPassword',
  'token',
  'accessToken',
  'refreshToken',
  'idToken',
  'captchaToken',
  'secret',
  'email',
  // The live connection's one-time ticket and its resume key, both in its address (realtime/gateway.ts).
  'ticket',
  'resume',
  // Home's names the posts its reader was sent and is about to be (feed/homeCursor.ts).
  'cursor',
];

export const LOG_REDACT = {
  paths: ['req.headers.authorization', 'req.headers.cookie', ...SECRET_KEYS, ...SECRET_KEYS.map((k) => `*.${k}`)],
  censor: '[redacted]',
};

/** What somebody looked for, in the searches' addresses: nobody else's business. */
const SEARCHED = ['q', 'words'];

/** A query parameter named like a secret, or holding a search, up to its value's end, in an address or in a query string on its own. */
const SECRET_PARAM = new RegExp(`(^|[?&])((?:${[...SECRET_KEYS, ...SEARCHED].join('|')})=)[^&#]*`, 'gi');

/** An address or query string as a log may keep it: the value of every secret-named parameter and of a search replaced, the rest as it was. */
export function redactUrl(url: string): string {
  return url.replace(SECRET_PARAM, '$1$2[redacted]');
}

interface LoggedRequest {
  method?: string;
  url?: string;
  headers?: Record<string, unknown>;
  host?: string;
}

/**
 * The request logger's serializers: Fastify's own fields for a request, with its address through `redactUrl`, because
 * the stores' notifications (iap/routes.ts) and the live connection (realtime/gateway.ts) carry their secrets in the
 * query string and the request line logs the address.
 * The client's IP address and port are left out: rate limits and the security log keep the address under their own
 * timers, and a request log has no need of it.
 */
export const LOG_SERIALIZERS = {
  req: (req: LoggedRequest) => ({
    method: req.method,
    url: typeof req.url === 'string' ? redactUrl(req.url) : req.url,
    version: typeof req.headers?.['accept-version'] === 'string' ? req.headers['accept-version'] : undefined,
    host: req.host,
  }),
};

/**
 * An address as a log line may show it: enough to tell one provider's bounce from a general problem, not enough to
 * name anyone. `name@example.com` → `n***@example.com`.
 */
export function maskEmail(address: string): string {
  const at = address.lastIndexOf('@');
  if (at <= 0) return '***';
  return `${address[0]}***${address.slice(at)}`;
}
