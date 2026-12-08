/**
 * Pushes for messages, in direct chats and groups (chat/message-push.ts).
 *
 * `notification_prefs.messages` is messages' own notification setting. NULL is "as my people setting (`friends`) is",
 * as for letters, so someone who turned people's news off does not start getting messages pushed.
 *
 * `group_members.notify_muted_until` is how long a member hears nothing pushed from a group's chat: NULL for every
 * message, a moment for a while, and 'infinity' until they turn it back on. The chat itself still shows everything.
 */
export const up = (pgm) => {
  pgm.addColumns('notification_prefs', { messages: { type: 'boolean' } });
  pgm.addColumns('group_members', { notify_muted_until: { type: 'timestamptz' } });
};

export const down = (pgm) => {
  pgm.dropColumns('group_members', ['notify_muted_until']);
  pgm.dropColumns('notification_prefs', ['messages']);
};
