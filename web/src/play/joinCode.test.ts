import { describe, it, expect } from 'vitest';
import { en, type MessageKey } from '../i18n/en';
import type { ApiError } from '../lib/types';
import { joinCodeError } from './joinCode';

const t = (key: MessageKey): string => en[key];
const refused = (over: Partial<ApiError>): ApiError => ({ kind: 'client', message: 'refused', ...over });

describe('joinCodeError', () => {
  it('says what to do about each refusal', () => {
    expect(joinCodeError(refused({ status: 404, code: 'GAME_NOT_FOUND' }), t)).toBe(en['play.join.notFound']);
    expect(joinCodeError(refused({ status: 409, code: 'GAME_FULL' }), t)).toBe(en['stories.error.full']);
    expect(joinCodeError(refused({ status: 409, code: 'GAME_STARTED' }), t)).toBe(en['stories.error.started']);
    expect(joinCodeError(refused({ status: 409, code: 'BATTLE_FULL' }), t)).toBe(en['stories.error.full']);
    expect(joinCodeError(refused({ status: 409, code: 'MATCH_FULL' }), t)).toBe(en['stories.error.full']);
    expect(joinCodeError(refused({ status: 409, code: 'NOT_OPEN' }), t)).toBe(en['stories.error.started']);
    expect(joinCodeError(refused({ status: 429, kind: 'rate_limited', code: 'RATE_LIMITED' }), t)).toBe(en['play.join.tooMany']);
  });

  it('says an unreachable server the way the app always does, and a server without the route plainly', () => {
    expect(joinCodeError({ kind: 'network', message: 'Failed to fetch' }, t)).toBe(en['error.offline']);
    expect(joinCodeError(refused({ status: 404, code: 'NOT_FOUND', message: 'route not found' }), t)).toBe(en['play.error.notOnServer']);
  });
});
