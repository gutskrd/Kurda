/** What an access token says of itself, read without checking it: the server checks. */
function payloadOf(accessToken: string): { exp?: unknown; iat?: unknown; sub?: unknown } | null {
  try {
    const part = accessToken.split('.')[1] ?? '';
    return JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/'))) as { exp?: unknown; iat?: unknown; sub?: unknown };
  } catch {
    return null;
  }
}

/** Whose session a token is, or null when it cannot be read. */
export function sessionOf(accessToken: string): string | null {
  const sub = payloadOf(accessToken)?.sub;
  return typeof sub === 'string' ? sub : null;
}

/** When a token ends, by Hevalo's clock, and how long it lasts from when it is given, both in ms; null when it does not say. */
export function lifeOf(accessToken: string): { ends: number; ms: number } | null {
  const { exp, iat } = payloadOf(accessToken) ?? {};
  return typeof exp === 'number' && typeof iat === 'number' ? { ends: exp * 1000, ms: (exp - iat) * 1000 } : null;
}
