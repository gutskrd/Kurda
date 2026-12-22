import { describe, expect, it } from 'vitest';
import { en } from '../i18n/en';
import { translator } from '../i18n/I18nProvider';
import type { ApiError } from '../lib/types';
import { composerErrorText, problemText } from './errors';

const t = translator(en);
const refused = (code: string, details?: unknown): ApiError => ({ kind: 'client', status: 422, code, message: 'refused', details });

describe('a refused poll or quote in words', () => {
  it('says each poll problem Post waits on', () => {
    expect(problemText({ code: 'POLL_NEEDS_QUESTION' }, t, 'en')).toBe('Write your question above the choices.');
    expect(problemText({ code: 'POLL_WITH_PICTURES' }, t, 'en')).toBe('A post can have pictures or a poll, not both.');
    expect(problemText({ code: 'POLL_INVALID', problem: 'count' }, t, 'en')).toBe('A poll needs at least two choices.');
    expect(problemText({ code: 'POLL_INVALID', problem: 'too-long' }, t, 'en')).toBe('A choice can be up to 40 characters.');
    expect(problemText({ code: 'POLL_INVALID', problem: 'days' }, t, 'en')).toBe('Choose how long the poll stays open.');
  });

  it('reads the server’s reason beside POLL_INVALID, and falls back without one', () => {
    expect(composerErrorText(refused('POLL_INVALID', { problem: 'repeated' }), t)).toBe('Each choice needs to be different.');
    expect(composerErrorText(refused('POLL_INVALID', { problem: 'empty' }), t)).toBe('Fill in every choice or remove it.');
    expect(composerErrorText(refused('POLL_INVALID'), t)).not.toBe('');
  });

  it('says the server’s poll and quote codes', () => {
    expect(composerErrorText(refused('POLL_NEEDS_QUESTION'), t)).toBe('Write your question above the choices.');
    expect(composerErrorText(refused('POLL_WITH_PICTURES'), t)).toBe('A post can have pictures or a poll, not both.');
    expect(composerErrorText(refused('QUOTE_NOT_FOUND'), t)).toBe('That post is no longer there to quote.');
    expect(composerErrorText({ ...refused('QUOTE_NOT_ALLOWED'), status: 403 }, t)).toBe('Its author has limited who can quote it.');
  });
});
