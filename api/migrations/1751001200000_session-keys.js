/**
 * The key a console session is bound to (src/auth/session-key.ts): the thumbprint of the public half of a key pair whose
 * private half never leaves the browser that signed in. Null for every session that is not bound: the apps', the
 * website's, and a console's in a browser that cannot keep a key.
 */
export const up = (pgm) => {
  pgm.addColumn('refresh_tokens', { key_thumbprint: { type: 'text' } });
};

export const down = (pgm) => {
  pgm.dropColumn('refresh_tokens', 'key_thumbprint');
};
