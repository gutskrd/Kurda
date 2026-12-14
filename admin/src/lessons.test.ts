import { describe, expect, it } from 'vitest';
import { blankPayload, exerciseIssues, forSave, issuesFor, parseExercisesJson, recordHref, recordLine, sameDraft, type Exercise } from './lessons';

const ex = (type: Exercise['type'], payload: Record<string, unknown>): Exercise => ({ position: 1, type, payload });

describe('an exercise’s checks — the server’s limits, in words', () => {
  it('asks for what each kind needs', () => {
    expect(exerciseIssues(ex('translate', blankPayload('translate')))).toEqual([
      { path: 'prompt', message: 'The sentence to translate is needed.' },
      { path: 'accepted', message: 'Add at least one accepted answer.' },
      { path: 'accepted.0', message: 'This accepted answer is empty: fill it in or remove it.' },
    ]);
    expect(exerciseIssues(ex('translate', { prompt: 'Hello', accepted: ['Silav'] }))).toEqual([]);
    expect(exerciseIssues(ex('speaking', { prompt: 'Say it', reference: '' })).map((i) => i.path)).toEqual(['reference']);
    // A listening item needs no prompt, only what it plays.
    expect(exerciseIssues(ex('listening', { accepted: ['Ez baş im'] }))).toEqual([]);
  });

  it('checks a multiple-choice item’s answers and which one is right', () => {
    expect(exerciseIssues(ex('multiple_choice', { prompt: 'Silav means?', options: ['Hello'], correctIndex: 0 })).map((i) => i.path)).toEqual(['options']);
    expect(exerciseIssues(ex('multiple_choice', { prompt: 'Silav means?', options: ['Hello', 'Bye'], correctIndex: 2 })).map((i) => i.path)).toEqual([
      'correctIndex',
    ]);
    expect(exerciseIssues(ex('multiple_choice', { prompt: 'q', options: Array(7).fill('x'), correctIndex: 0 })).map((i) => i.message)).toContain('At most 6 answers.');
  });

  it('checks every pair, both sides', () => {
    const issues = exerciseIssues(ex('match_pairs', { pairs: [{ left: 'ez', right: 'I' }, { left: '', right: 'you' }] }));
    expect(issues).toEqual([{ path: 'pairs.1.left', message: 'Pair 2: the left side is empty.' }]);
    expect(exerciseIssues(ex('match_pairs', { pairs: [{ left: 'ez', right: 'I' }] })).map((i) => i.path)).toEqual(['pairs']);
  });

  it('keeps a new kind’s prompt and “say” when the kind is changed', () => {
    expect(blankPayload('multiple_choice', { prompt: 'Silav?', say: 'Silav', accepted: ['x'] })).toEqual({
      say: 'Silav',
      prompt: 'Silav?',
      options: ['', ''],
      correctIndex: 0,
    });
  });
});

describe('who records an exercise', () => {
  it('carries over to a new kind, and never onto a conversation', () => {
    expect(blankPayload('translate', { prompt: 'Hello', say: 'Silav', voice: 'hamo', options: ['a'] })).toEqual({
      say: 'Silav',
      voice: 'hamo',
      prompt: 'Hello',
      accepted: [''],
    });
    expect(blankPayload('conversation', { prompt: 'x', voice: 'hamo' })).not.toHaveProperty('voice');
    // Only one of the characters is carried.
    expect(blankPayload('speaking', { voice: 'kawa' })).not.toHaveProperty('voice');
  });

  it('is sent when chosen, left out when it is none', () => {
    const [chosen, none] = forSave([
      ex('speaking', { prompt: 'Say: hello', reference: 'Silav', voice: 'xezo' }),
      ex('speaking', { prompt: 'Say: hello', reference: 'Silav', voice: '' }),
    ]);
    expect(chosen!.payload).toEqual({ prompt: 'Say: hello', reference: 'Silav', voice: 'xezo' });
    expect(none!.payload).toEqual({ prompt: 'Say: hello', reference: 'Silav' });
  });

  it('must be one of the characters', () => {
    expect(exerciseIssues(ex('listening', { accepted: ['Silav'], voice: 'hamo' }))).toEqual([]);
    expect(exerciseIssues(ex('listening', { accepted: ['Silav'], voice: 'kawa' }))).toEqual([
      { path: 'voice', message: 'Choose who records it: Hamo, Xezo, Hevalo or none.' },
    ]);
  });
});

describe('what is sent', () => {
  it('numbers the exercises in screen order, trims text, and leaves out empty optional fields', () => {
    const sent = forSave([
      ex('listening', { prompt: '  ', accepted: [' Ez baş im '], audioUrl: '', say: '', strict: false }),
      ex('translate', { prompt: ' Hello ', accepted: ['Silav'], strict: true, say: ' Silav ' }),
      ex('match_pairs', { pairs: [{ left: ' ez ', right: 'I ' }] }),
    ]);
    expect(sent).toEqual([
      { position: 1, type: 'listening', payload: { accepted: ['Ez baş im'] } },
      { position: 2, type: 'translate', payload: { prompt: 'Hello', accepted: ['Silav'], strict: true, say: 'Silav' } },
      { position: 3, type: 'match_pairs', payload: { pairs: [{ left: 'ez', right: 'I' }] } },
    ]);
  });

  it('tells a real change from whitespace', () => {
    const a = { titleKu: 'Silav', titleEn: 'Hello', exercises: [ex('translate', { prompt: 'Hi', accepted: ['Silav'] })] };
    expect(sameDraft(a, { ...a, titleEn: 'Hello ' })).toBe(true);
    expect(sameDraft(a, { ...a, exercises: [ex('translate', { prompt: 'Hi!', accepted: ['Silav'] })] })).toBe(false);
  });

  it('files the server’s issues under the exercise they are about', () => {
    const issues = [
      { path: 'exercises[0].prompt', message: 'Required' },
      { path: 'exercises[1].payload.options.1', message: 'Too short' },
      { path: 'exercises[10].prompt', message: 'Other' },
    ];
    expect(issuesFor(issues, 0)).toEqual([{ path: 'prompt', message: 'Required' }]);
    expect(issuesFor(issues, 1)).toEqual([{ path: 'options.1', message: 'Too short' }]);
    expect(issuesFor(issues, 1).some((i) => i.message === 'Other')).toBe(false);
  });

  it('reads the advanced JSON, and says what is wrong with it', () => {
    expect(parseExercisesJson('[{"type":"translate","payload":{"prompt":"Hi","accepted":["Silav"]}}]')).toEqual({
      ok: true,
      exercises: [{ position: 1, type: 'translate', payload: { prompt: 'Hi', accepted: ['Silav'] } }],
    });
    const bad = parseExercisesJson('[{"type":"essay","payload":{}}]');
    expect(bad.ok).toBe(false);
    expect(!bad.ok && bad.problem).toContain('Exercise 1 has no known type');
    expect(parseExercisesJson('{').ok).toBe(false);
    expect(parseExercisesJson('{}').ok).toBe(false);
  });

  it('points “Record” at the lesson in the audio studio', () => {
    expect(recordHref({ skillId: 's-1', position: 3 })).toBe('#/audio/lessons?lesson=s-1%3A3');
    expect(recordHref({ skillId: 's-1', position: 3 }, true)).toBe('#/audio/lessons?lesson=s-1%3A3&show=missing');
  });
});

describe('a conversation in the editor', () => {
  const conversation = (over: Record<string, unknown> = {}): Exercise => ({
    position: 1,
    type: 'conversation',
    payload: {
      id: 'kmrnasin01',
      title: '',
      speakers: [
        { name: 'Xezo', character: 'xezo' },
        { name: 'Hamo', character: 'hamo' },
      ],
      lines: [
        { speaker: 0, text: 'Silav!', en: 'Hello!' },
        { speaker: 1, text: ' Silav Xezo. ', en: '' },
      ],
      prompt: 'Kî silavê dide?',
      options: ['Xezo', 'Hamo'],
      correctIndex: 0,
      ...over,
    },
  });

  it('starts as Xezo and Hamo with a line each, under an id of its own', () => {
    const p = blankPayload('conversation');
    expect(p.id).toMatch(/^[a-z0-9]{6,32}$/);
    expect(blankPayload('conversation').id).not.toBe(p.id);
    expect(p.speakers).toEqual([
      { name: 'Xezo', character: 'xezo' },
      { name: 'Hamo', character: 'hamo' },
    ]);
    expect(p.lines).toHaveLength(2);
  });

  it('is checked as the server checks it, in words', () => {
    expect(exerciseIssues(conversation())).toEqual([]);
    expect(exerciseIssues(conversation({ speakers: [{ character: 'hamo' }, { character: 'hamo' }] })).map((i) => i.message)).toContain(
      'Hamo already has a part: choose another character.',
    );
    expect(exerciseIssues(conversation({ speakers: [{ name: 'Rojda' }, { character: 'hamo' }] })).map((i) => i.message)).toContain(
      'Person 1: choose who plays the part.',
    );
    expect(exerciseIssues(conversation({ lines: [{ speaker: 0, text: 'Silav' }, { speaker: 0, text: 'Spas' }] })).map((i) => i.message)).toContain(
      'Hamo says nothing: give them a line or remove them.',
    );
    expect(exerciseIssues(conversation({ lines: [{ speaker: 0, text: 'Silav' }, { speaker: 1, text: ' ?' }] })).map((i) => i.path)).toContain('lines.1.text');
  });

  it('is sent with each part called by its character, and without the parts left empty: no title, no meaning', () => {
    expect(forSave([conversation({ speakers: [{ name: 'Rojda', character: 'xezo' }, { character: 'hamo' }] })])[0]!.payload).toEqual({
      id: 'kmrnasin01',
      speakers: [
        { name: 'Xezo', character: 'xezo' },
        { name: 'Hamo', character: 'hamo' },
      ],
      lines: [
        { speaker: 0, text: 'Silav!', en: 'Hello!' },
        { speaker: 1, text: 'Silav Xezo.' },
      ],
      prompt: 'Kî silavê dide?',
      options: ['Xezo', 'Hamo'],
      correctIndex: 0,
    });
  });
});

describe('an item that says what it asks', () => {
  const mc = (payload: Record<string, unknown>): Exercise => ({ position: 1, type: 'multiple_choice', payload: { prompt: 'Silav!', options: ['Hello!', 'Goodbye!'], correctIndex: 0, ...payload } });

  it('takes only an ask its kind can make, a short cue and new words written as word and meaning', () => {
    expect(exerciseIssues(mc({ ask: 'meaning', cue: 'at the gate', new: [{ ku: 'silav', en: 'hello' }] }))).toEqual([]);
    expect(exerciseIssues(mc({ ask: 'hear' })).map((i) => i.path)).toEqual(['ask']);
    expect(exerciseIssues(mc({ ask: 'meaning', cue: 'x'.repeat(61) })).map((i) => i.path)).toEqual(['cue']);
    expect(exerciseIssues(mc({ ask: 'meaning', new: [{ ku: 'silav', en: '' }] })).map((i) => i.path)).toEqual(['new.0']);
  });

  it('holds a missing word to one gap, and a picture item to pictures the apps can draw', () => {
    expect(exerciseIssues(mc({ ask: 'missing', prompt: 'Ez baş im.' })).map((i) => i.path)).toEqual(['prompt']);
    expect(exerciseIssues(mc({ ask: 'missing', prompt: 'Ez ___ im.' }))).toEqual([]);
    expect(exerciseIssues(mc({ ask: 'picture', prompt: 'sêv', options: ['apple', 'unicorn'] })).map((i) => i.path)).toEqual(['options.1']);
  });
});

describe('how an exercise has gone, in one line', () => {
  const rec = { position: 1, type: 'translate' as const, answers: 134, rightFirst: 55, harderThan: 0.8 };
  it('gives the answers, the share right first time and how hard it is against the course', () => {
    expect(recordLine(rec)).toBe('Answered 134 times · 41% right first time · harder than most');
    expect(recordLine({ ...rec, answers: 2400, rightFirst: 2280, harderThan: 0.02 })).toBe('Answered 2,400 times · 95% right first time · one of the easiest in the course');
    expect(recordLine({ ...rec, harderThan: 0.95 })).toMatch(/one of the hardest in the course$/);
    expect(recordLine({ ...rec, harderThan: 0.5 })).toMatch(/about as hard as most$/);
  });

  it('holds back a judgement on too few answers, and names an earlier version’s answers', () => {
    expect(recordLine({ ...rec, answers: 1, rightFirst: 1, harderThan: null })).toBe('Answered once · too few answers to judge yet');
    expect(recordLine({ ...rec, answers: 7, harderThan: null }, 3)).toBe('In version 3, answered 7 times · too few answers to judge yet');
  });
});
