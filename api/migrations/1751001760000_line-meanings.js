/** What a spoken line means is read from the item that asks for it, which is found by the line (src/content/line-meanings.ts). */
export const up = (pgm) => {
  pgm.sql(`CREATE INDEX exercises_line_meaning_idx ON exercises ((payload->>'prompt')) WHERE type = 'multiple_choice' AND payload->>'ask' = 'meaning'`);
};

export const down = (pgm) => {
  pgm.dropIndex('exercises', [], { name: 'exercises_line_meaning_idx' });
};
