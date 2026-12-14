/**
 * Reminders beyond a live streak: the first days after sign-up, a gentle week after a lapse, one honest note that the
 * reminders stop, and two "your place is saved" notes. Each send records its wording, so nobody hears the same words
 * twice in a week, and a daily tally keeps how often each wording was followed by learning within two hours.
 */

export const up = (pgm) => {
  pgm.dropConstraint('streak_reminders_sent', 'streak_reminders_sent_kind_check');
  pgm.addConstraint('streak_reminders_sent', 'streak_reminders_sent_kind_check', {
    check: "kind IN ('primary', 'last_chance', 'welcome', 'lapsed', 'stop', 'saved')",
  });
  pgm.addColumns('streak_reminders_sent', {
    template: { type: 'text' },
    counted: { type: 'boolean', notNull: true, default: false },
  });
  pgm.createTable('reminder_templates', {
    template: { type: 'text', primaryKey: true },
    sent: { type: 'integer', notNull: true, default: 0 },
    followed: { type: 'integer', notNull: true, default: 0 },
  });
  pgm.addConstraint('reminder_templates', 'reminder_templates_counts_check', {
    check: 'followed >= 0 AND followed <= sent',
  });
};

export const down = (pgm) => {
  pgm.dropTable('reminder_templates');
  pgm.dropColumns('streak_reminders_sent', ['template', 'counted']);
  pgm.sql(`DELETE FROM streak_reminders_sent WHERE kind NOT IN ('primary', 'last_chance')`);
  pgm.dropConstraint('streak_reminders_sent', 'streak_reminders_sent_kind_check');
  pgm.addConstraint('streak_reminders_sent', 'streak_reminders_sent_kind_check', {
    check: "kind IN ('primary', 'last_chance')",
  });
};
