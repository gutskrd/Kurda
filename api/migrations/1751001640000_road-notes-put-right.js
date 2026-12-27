/**
 * Ten paragraphs of the notes in the first five chapters, put right: "am" and "is" are small words of their own, the name of a
 * thing is a "she" or a "he" word (not every word), *vî* always brings *-î*, *hatin* keeps a *t-* of its *di-*, the days are
 * counted from Saturday, and *saet* is said beside *demjimêr*. The files say so already; a published skill never follows its
 * file again (content/road-seed.ts), so each paragraph is set here.
 *
 * A paragraph changes only where it still stands as it was, so an editor's own change is kept and a second run changes
 * nothing.
 */

// [unit, skill, the paragraph before, the paragraph now]
const NOTES = [
  [
    1,
    1,
    '**Hevalo:** Good news: Kurdish has no word for “am”. It’s a little ending after the word!',
    '**Hevalo:** Good news: “am” is tiny in Kurdish. It’s a little *im* after the word!',
  ],
  [
    1,
    2,
    '**Hevalo:** “Is” is an ending too: *e*, or *ye* after a vowel. Point at anything and name it!',
    '**Hevalo:** “Is” is just as small: *e*, or *ye* after a vowel. Point at anything and name it!',
  ],
  [
    1,
    2,
    '**Hamo:** Every word is a “she” word or a “he” word. As the thing you drink or eat, a “she” word like *av* or *çay* takes *-ê*; a “he” word like *nan* stays the same.',
    '**Hamo:** The name of a thing is a “she” word or a “he” word. As the thing you drink or eat, a “she” word like *av* or *çay* takes *-ê*; a “he” word like *nan* stays the same.',
  ],
  [
    2,
    1,
    '**Hamo:** With *em*, *hûn* and *ew*, “are” is *in*, or *ne* after a vowel. Perfect for asking after a whole family, which takes a while!',
    '**Hamo:** With *em*, we, *hûn*, you all, and *ew* when it means “they”, “are” is *in*, or *ne* after a vowel. Perfect for asking after a whole family, which takes a while!',
  ],
  [
    3,
    1,
    '**Xezo:** With a “he” word, *ev* turns into *vî*, and the word can take *-î* instead of *-ê*.',
    '**Xezo:** With a “he” word, *ev* turns into *vî*, and the word takes *-î*: *li vî gundî*, in this village. *Ban*, roof, takes it even without *vî*:',
  ],
  [
    3,
    4,
    '**Xezo:** Before another word, more than one takes *-ên*. When you do something to them, or after a place word, it takes *-an*.',
    '**Xezo:** Tied to another word, more than one takes *-ên*. When you do something to them, or after a place word, it takes *-an*.',
  ],
  [
    4,
    1,
    '**Hamo:** *Hatin*, to come, skips the *di-*: *ez têm*, *tu têyî*, *ew tê*. And yes, I’m coming. Five minutes.',
    '**Hamo:** *Hatin*, to come, squeezes *di-* down to *t-*: *ez têm*, *tu têyî*, *ew tê*. And yes, I’m coming. Five minutes.',
  ],
  [
    4,
    4,
    '**Hevalo:** For “don’t”, swap *di-* for *na-*. Here’s a true story about me:',
    '**Hevalo:** For “I don’t” or “he doesn’t”, swap *di-* for *na-*. Here’s a true story about me:',
  ],
  [
    5,
    1,
    '**Xezo:** The Kurdish week starts on Saturday: *Şemî*, then *Yekşem*, *Duşem*, *Sêşem*, *Çarşem*, *Pêncşem*, and *În*, Friday.',
    '**Xezo:** Kurdish counts the days from Saturday: *Şemî*, then *Yekşem*, *Duşem*, *Sêşem*, *Çarşem*, *Pêncşem*, and *În*, Friday.',
  ],
  [
    5,
    3,
    '**Hamo:** Ask *Demjimêr çend e?*, what time is it? Then say the hour. And if someone says you’re late, here’s your answer:',
    '**Hamo:** Ask *Demjimêr çend e?*, what time is it? Many people say *Saet çend e?* too. Then say the hour. And if someone says you’re late, here’s your answer:',
  ],
];

export const up = async (pgm) => {
  for (const [unit, skill, before, now] of NOTES) {
    await pgm.db.query(
      `UPDATE skills s SET grammar_md = replace(s.grammar_md, $3::text, $4::text)
         FROM units u JOIN courses c ON c.id = u.course_id
        WHERE s.unit_id = u.id AND c.slug = 'kurmanji-road' AND u.position = $1 AND s.position = $2 AND strpos(s.grammar_md, $3::text) > 0`,
      [unit, skill, before, now],
    );
  }
};

// The earlier notes were wrong or unclear, so there is nothing to put back.
export const down = () => {};
