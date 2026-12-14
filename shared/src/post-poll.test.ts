import { describe, expect, it } from 'vitest';
import {
  POLL_CHOICE_MAX,
  checkPoll,
  emptyPollDraft,
  parsePollDraft,
  pollDraftProblem,
  pollLeaders,
  pollPercents,
  pollRequest,
  pollTimeLeft,
} from './post-poll.js';
import { canPost, isEmptyDraft, emptyPostDraft, parsePostDraft, toCreatePostRequest } from './post-composer.js';

describe('checkPoll', () => {
  it('keeps two to four cleaned choices and a day by default', () => {
    expect(checkPoll({ choices: [' Erê ', 'Na'] })).toEqual({ ok: true, value: { choices: ['Erê', 'Na'], days: 1 } });
    expect(checkPoll({ choices: ['a', 'b', 'c', 'd'], days: 7 })).toEqual({ ok: true, value: { choices: ['a', 'b', 'c', 'd'], days: 7 } });
  });

  it('refuses the wrong number of choices, blanks, long ones, repeats and odd lengths', () => {
    expect(checkPoll({ choices: ['only'] })).toEqual({ ok: false, problem: 'count' });
    expect(checkPoll({ choices: ['a', 'b', 'c', 'd', 'e'] })).toEqual({ ok: false, problem: 'count' });
    expect(checkPoll(null)).toEqual({ ok: false, problem: 'count' });
    expect(checkPoll({ choices: ['a', '   '] })).toEqual({ ok: false, problem: 'empty' });
    expect(checkPoll({ choices: ['a', 'x'.repeat(POLL_CHOICE_MAX + 1)] })).toEqual({ ok: false, problem: 'too-long' });
    expect(checkPoll({ choices: ['Erê', ' erê'] })).toEqual({ ok: false, problem: 'repeated' });
    expect(checkPoll({ choices: ['a', 'b'], days: 2 })).toEqual({ ok: false, problem: 'days' });
  });
});

describe('a poll being written', () => {
  it('lets an unused third box go, but not a blank among the first two', () => {
    expect(pollRequest({ choices: ['Erê', 'Na', ''], days: 3 })).toEqual({ choices: ['Erê', 'Na'], days: 3 });
    expect(pollDraftProblem({ choices: ['Erê', '', 'Na'], days: 1 })).toBe('empty');
    expect(pollDraftProblem(emptyPollDraft())).toBe('empty');
    expect(pollDraftProblem(null)).toBeNull();
  });

  it('reads back what a device kept, and nothing that is not a poll', () => {
    expect(parsePollDraft({ choices: ['a'], days: 9 })).toEqual({ choices: ['a', ''], days: 1 });
    expect(parsePollDraft('poll')).toBeNull();
  });

  it('asks the post’s words to be its question and keeps it off a post with pictures', () => {
    const poll = { choices: ['Erê', 'Na'] };
    expect(canPost({ body: '', poll })).toEqual({ ok: false, problem: { code: 'POLL_NEEDS_QUESTION' } });
    expect(canPost({ body: 'Çay an qehwe?', poll, pictures: [{}] })).toEqual({ ok: false, problem: { code: 'POLL_WITH_PICTURES' } });
    expect(canPost({ body: 'Çay an qehwe?', poll: { choices: ['Çay'] } })).toEqual({ ok: false, problem: { code: 'POLL_INVALID', problem: 'count' } });
    expect(canPost({ body: 'Çay an qehwe?', poll })).toEqual({ ok: true, type: 'gotin' });
  });

  it('travels with the device draft into the request, with who may reply and the quoted post', () => {
    const draft = { ...emptyPostDraft(1), body: 'Çay an qehwe?', poll: { choices: ['Çay', 'Qehwe', ''], days: 3 as const }, replyRule: 'friends' as const, quoteOf: 'p1' };
    expect(toCreatePostRequest(draft)).toEqual({
      type: 'gotin',
      body: 'Çay an qehwe?',
      poll: { choices: ['Çay', 'Qehwe'], days: 3 },
      replyRule: 'friends',
      quoteOf: 'p1',
    });
    const back = parsePostDraft(JSON.stringify(draft))!;
    expect(back.poll).toEqual({ choices: ['Çay', 'Qehwe', ''], days: 3 });
    expect(back.replyRule).toBe('friends');
    expect(back.quoteOf).toBe('p1');
    expect(isEmptyDraft({ ...emptyPostDraft(1), poll: { choices: ['Çay', ''], days: 1 } })).toBe(false);
    expect(isEmptyDraft({ ...emptyPostDraft(1), poll: emptyPollDraft() })).toBe(true);
  });

  it('leaves anyone out of the request, since it is what a post has without asking', () => {
    expect(toCreatePostRequest({ ...emptyPostDraft(1), body: 'Silav', replyRule: 'anyone' })).toEqual({ type: 'gotin', body: 'Silav' });
  });
});

describe('poll results', () => {
  it('rounds to whole percentages that add up to a hundred', () => {
    expect(pollPercents([1, 1, 1])).toEqual([34, 33, 33]);
    expect(pollPercents([2, 1])).toEqual([67, 33]);
    expect(pollPercents([0, 0])).toEqual([0, 0]);
    expect(pollPercents([5, 0, 0]).reduce((a, b) => a + b)).toBe(100);
  });

  it('names every leading choice, and none before anyone voted', () => {
    expect(pollLeaders([3, 5, 5])).toEqual([1, 2]);
    expect(pollLeaders([0, 0])).toEqual([]);
  });

  it('says what is left in the largest whole unit, and nothing once closed', () => {
    const now = Date.parse('2026-12-13T12:00:00Z');
    expect(pollTimeLeft('2026-12-16T12:00:00Z', now)).toEqual({ unit: 'day', n: 3 });
    expect(pollTimeLeft('2026-12-13T17:30:00Z', now)).toEqual({ unit: 'hour', n: 5 });
    expect(pollTimeLeft('2026-12-13T12:00:20Z', now)).toEqual({ unit: 'minute', n: 1 });
    expect(pollTimeLeft('2026-12-13T11:59:00Z', now)).toBeNull();
  });
});
