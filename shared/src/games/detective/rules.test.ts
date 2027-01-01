import { describe, expect, it } from 'vitest';
import { checkGameContent, type CaseFileContent } from '../content-check.js';
import { accusationEvidence, suspectIcon, suspectPortrait, unusedEvidence } from './rules.js';

const en = (text: string) => ({ en: text });

// a small case made of the course's own lines
const file = {
  title: en('The empty jar'),
  intro: en('A jar of honey is empty in the morning.'),
  suspects: [
    { id: 'hamo', name: 'Hamo', about: en('The uncle.') },
    { id: 'hevalo', name: 'Hevalo', about: en('The deer.') },
    { id: 'baran', name: 'Baran', about: en('A cousin.'), portrait: undefined },
  ],
  evidence: [
    { id: 'advice', kind: 'note', ku: 'Û şîreta sêyem ev e, bi şev hingiv qedexe ye!', meanings: en('Honey at night is forbidden!') },
    { id: 'apples', kind: 'statement', ku: 'Ez bêguneh im! Ez tenê ji sêvan hez dikim.', meanings: en('I only like apples.'), from: 'hevalo' },
    { id: 'away', kind: 'statement', ku: 'Na, Baran îro ne li malê ye.', meanings: en('Baran is not at home today.'), from: 'hamo' },
    { id: 'spare', kind: 'message', ku: 'Spas, xalo.', meanings: en('Thanks, uncle.') },
  ],
  steps: [
    { prompt: en('What is forbidden?'), options: [en('Honey at night'), en('Apples')], correctIndex: 0, evidence: ['advice'] },
    { prompt: en('Who was away?'), options: [en('Hevalo'), en('Baran')], correctIndex: 1, evidence: ['away', 'advice'] },
  ],
  culprit: 'hamo',
  solution: en('Hamo ate the honey.'),
};

describe('a case file', () => {
  it('is stored when its suspects, evidence and steps point at each other', () => {
    expect(checkGameContent('case_file', 'kmr', file).ok).toBe(true);
    const lost = checkGameContent('case_file', 'kmr', { ...file, culprit: 'nobody' });
    expect(lost.ok).toBe(false);
    const portrait = checkGameContent('case_file', 'kmr', { ...file, suspects: [{ ...file.suspects[0], portrait: 'someone' }, file.suspects[1]] });
    expect(portrait.ok).toBe(false);
  });
});

describe('the items of a case', () => {
  const c = checkGameContent('case_file', 'kmr', file);
  if (!c.ok) throw new Error('the case should be valid');
  const kase: CaseFileContent = c.payload;

  it('rest the accusation on every step’s evidence once, and find the card no step uses', () => {
    expect(accusationEvidence(kase)).toEqual(['advice', 'away']);
    expect(unusedEvidence(kase)).toEqual(['apples', 'spare']);
  });

  it('draws a suspect as the character the case names, or the one with its id, or no one', () => {
    expect(suspectPortrait({ id: 'baran' })).toBeNull();
    expect(suspectPortrait({ id: 'hamo' })).toBe('hamo');
    expect(suspectPortrait({ id: 'uncle', portrait: 'hamo' })).toBe('hamo');
  });

  it('draws an animal or a thing as itself: the case’s own icon first, then the word its id is, and a character never', () => {
    expect(suspectIcon({ id: 'sero', icon: 'dog' })).toBe('dog');
    expect(suspectIcon({ id: 'kucik' })).toBe('dog');
    expect(suspectIcon({ id: 'reya-ciye' })).toBe('road');
    expect(suspectIcon({ id: 'meshingiv' })).toBe('bees');
    // mêş alone is a fly, which the board has no picture for: a bee is mêşhingiv
    expect(suspectIcon({ id: 'mes' })).toBeNull();
    // a word that is also a name, such as Baran or Agir, waits for the case to say what it is
    expect(suspectIcon({ id: 'baran' })).toBeNull();
    expect(suspectIcon({ id: 'baran', icon: 'rain' })).toBe('rain');
    expect(suspectIcon({ id: 'agir' })).toBeNull();
    // a person is drawn as themselves, and an icon the apps cannot draw is no icon
    expect(suspectIcon({ id: 'hamo', icon: 'dog' })).toBeNull();
    expect(suspectIcon({ id: 'uncle', portrait: 'hamo', icon: 'dog' })).toBeNull();
    expect(suspectIcon({ id: 'zana', icon: 'dragon' })).toBeNull();
  });

  it('stores a case’s suspect icon only when it is one the apps can draw', () => {
    const iconned = { ...file, suspects: [file.suspects[0], file.suspects[1], { ...file.suspects[2], icon: 'rain' }] };
    expect(checkGameContent('case_file', 'kmr', iconned).ok).toBe(true);
    const unknown = { ...file, suspects: [file.suspects[0], file.suspects[1], { ...file.suspects[2], icon: 'dragon' }] };
    expect(checkGameContent('case_file', 'kmr', unknown).ok).toBe(false);
  });
});
