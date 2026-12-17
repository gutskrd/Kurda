/**
 * The network a console session entered its second-factor code on (the keyed hash net/network-key.ts's consoleNetworkHashOf gives), so a
 * session key copied off the owner's computer needs the code again before it reaches any staff route elsewhere. Rows
 * written before this have none and simply ask for the code once more.
 */

export const up = (pgm) => {
  pgm.addColumn('admin_totp_verifications', { network_hash: { type: 'text' } });
};

export const down = (pgm) => {
  pgm.dropColumn('admin_totp_verifications', 'network_hash');
};
