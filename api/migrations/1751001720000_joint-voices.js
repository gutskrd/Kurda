/**
 * A recording of each person in a post made together (src/joint). It is kept with their place on the board, so nobody has
 * more than one there, and stays with it beside the post, as everything else they put into it does.
 */
export const up = (pgm) => {
  pgm.addColumns('joint_people', { voice_key: { type: 'text' } });
  pgm.createIndex('joint_people', 'voice_key', { where: 'voice_key IS NOT NULL' });
};

export const down = (pgm) => {
  pgm.dropColumns('joint_people', ['voice_key']);
};
