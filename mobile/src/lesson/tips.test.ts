// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
import { keepToldTips, tipsFor, toldTips } from './tips';
import type { Exercise } from './types';

const item = (over: Partial<Exercise>): Exercise => ({ id: 'a', type: 'multiple_choice', ...over }) as Exercise;
const none = new Set<string>();
const ids = (exercise: Exercise, tiles = true, told: ReadonlySet<string> = none): string[] => tipsFor(exercise, tiles, told).map((tip) => tip.id);

const kurdish = { prompt: 'Roj baş!', promptTokens: [{ text: 'Roj', meanings: ['day'] }, { text: ' ' }, { text: 'baş', meanings: ['good'] }, { text: '!' }] };
const english = { prompt: 'Good day!', promptTokens: [{ text: 'Good', meanings: ['baş'] }, { text: ' ' }, { text: 'day', meanings: ['roj'] }, { text: '!' }] };

describe('tipsFor', () => {
  it('has a tip for every kind of question', () => {
    expect(ids(item({ ask: 'picture' }))).toEqual(['picture']);
    expect(ids(item({ ask: 'reply' }))).toEqual(['reply']);
    expect(ids(item({ ask: 'missing' }))).toEqual(['missing']);
    expect(ids(item({ type: 'speaking' }))).toEqual(['repeat']);
    expect(ids(item({ type: 'match_pairs' }))).toEqual(['pairs']);
    expect(ids(item({ type: 'conversation' }))).toEqual(['talk', 'translate']);
    expect(ids(item({ type: 'translate', ask: 'to-english', bank: ['a', 'b'] }))).toEqual(['order']);
  });

  it('says that words open only where some do', () => {
    expect(ids(item({ ask: 'meaning', ...kurdish }))).toEqual(['words']);
    expect(ids(item({ ask: 'meaning', prompt: 'Roj baş!' }))).toEqual(['meaning']);
    expect(ids(item({ ask: 'choose-kurdish', ...english }))).toEqual(['peek', 'choose-kurdish']);
    expect(ids(item({ ask: 'choose-kurdish', prompt: 'Good day!' }))).toEqual(['choose-kurdish']);
  });

  it('follows whether the answer is built from tiles or typed', () => {
    const write = item({ type: 'writing', ask: 'to-kurdish', bank: ['roj', 'baş'], ...english });
    expect(ids(write)).toEqual(['order', 'peek']);
    expect(ids(write, false)).toEqual(['write', 'peek']);
    expect(ids(item({ type: 'listening', bank: ['roj'] }))).toEqual(['hear', 'order']);
    expect(ids(item({ type: 'writing', ask: 'missing', prompt: 'Roj ___!' }))).toEqual(['write']);
  });

  it('leaves out what this phone has been told', () => {
    expect(ids(item({ type: 'listening', bank: ['roj'] }), true, new Set(['hear']))).toEqual(['order']);
    expect(ids(item({ ask: 'picture' }), true, new Set(['picture']))).toEqual([]);
  });
});

it('keeps the tips given on the phone', async () => {
  const kept = new Map<string, string>();
  const store = { get: async (key: string) => kept.get(key) ?? null, set: async (key: string, value: string) => void kept.set(key, value), remove: async (key: string) => void kept.delete(key) };
  expect(await toldTips(store)).toEqual(new Set());
  keepToldTips(new Set(['hear', 'order']), store);
  expect(await toldTips(store)).toEqual(new Set(['hear', 'order']));
});
