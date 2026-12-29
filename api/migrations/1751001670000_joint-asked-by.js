/**
 * Who asked somebody onto a post several people make together (src/joint). Anybody on it may ask a friend, and it is
 * whoever asked that hears the answer. Without it, the one who started the post hears instead.
 */
export const up = (pgm) => {
  pgm.addColumns('joint_people', { asked_by: { type: 'uuid', references: 'users', onDelete: 'SET NULL' } });
  pgm.createIndex('joint_people', 'asked_by', { where: 'asked_by IS NOT NULL' });
};

export const down = (pgm) => {
  pgm.dropColumns('joint_people', ['asked_by']);
};
