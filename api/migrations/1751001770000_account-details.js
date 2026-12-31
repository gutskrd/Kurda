/**
 * The team correcting an account's details. An address the team moves an account to is only taken once a link sent there
 * is used, so the link carries it (`new_email`) and it goes when the link does. Correcting anything goes in the decision
 * log as 'details_correct'.
 */

/** The decision log's actions as of migration 1751001530000, and the one this adds. */
const ACTIONS_BEFORE = [
  'warn', 'mute', 'temp_ban', 'perm_ban', 'unban', 'wallet_adjust', 'auto_mute', 'auto_suspend', 'item_grant', 'item_revoke',
  'content_removal', 'post_mute', 'feature_limit', 'unmute', 'lift_chat_mute', 'revoke_sanction', 'approve_ban', 'reject_ban',
  'case_decision', 'case_reopen', 'case_escalate', 'csam', 'caring_message', 'appeal_decision', 'session_revoke', 'role_grant',
  'role_revoke', 'plus_grant', 'possible_return_hold', 'possible_return_cleared', 'possible_return_same', 'linked_ban',
  'trusted_network_add', 'trusted_network_remove', 'permissions_change', 'username_ticket',
];
const actionCheck = (actions) => `action IN (${actions.map((a) => `'${a}'`).join(',')})`;

export const up = (pgm) => {
  pgm.addColumns('email_tokens', { new_email: { type: 'text' } });
  pgm.dropConstraint('email_tokens', 'email_tokens_purpose_check');
  pgm.addConstraint('email_tokens', 'email_tokens_purpose_check', { check: "purpose IN ('verify_email', 'password_reset', 'move_email')" });
  pgm.addConstraint('email_tokens', 'email_tokens_new_email', { check: "(purpose = 'move_email') = (new_email IS NOT NULL)" });
  pgm.dropConstraint('admin_actions', 'admin_actions_action_check');
  pgm.addConstraint('admin_actions', 'admin_actions_action_check', { check: actionCheck([...ACTIONS_BEFORE, 'details_correct']) });
};

export const down = (pgm) => {
  pgm.dropConstraint('admin_actions', 'admin_actions_action_check');
  // The history is append-only: rows already written stay, and only new ones are held to the old list.
  pgm.sql(`ALTER TABLE admin_actions ADD CONSTRAINT admin_actions_action_check CHECK (${actionCheck(ACTIONS_BEFORE)}) NOT VALID`);
  pgm.sql(`DELETE FROM email_tokens WHERE purpose = 'move_email'`);
  pgm.dropConstraint('email_tokens', 'email_tokens_new_email');
  pgm.dropConstraint('email_tokens', 'email_tokens_purpose_check');
  pgm.addConstraint('email_tokens', 'email_tokens_purpose_check', { check: "purpose IN ('verify_email', 'password_reset')" });
  pgm.dropColumns('email_tokens', ['new_email']);
};
