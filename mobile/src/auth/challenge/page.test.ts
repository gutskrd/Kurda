import { describe, expect, it } from 'vitest';
import { CHALLENGE_PAGE, challengeUrl, fromPage, readMessage, saidByPage } from './page';

describe('the check’s page', () => {
  it('is asked for by action, language and scheme', () => {
    expect(challengeUrl('signup', 'ku', true)).toBe(`${CHALLENGE_PAGE}?action=signup&l=ku&theme=dark`);
    expect(challengeUrl('reset', 'de', false)).toBe(`${CHALLENGE_PAGE}?action=reset&l=de&theme=light`);
  });

  it('is the only page listened to', () => {
    expect(fromPage(`${CHALLENGE_PAGE}?action=login`)).toBe(true);
    expect(fromPage(CHALLENGE_PAGE)).toBe(true);
    expect(fromPage(`${CHALLENGE_PAGE}-not?action=login`)).toBe(false);
    expect(fromPage('https://example.com/challenge')).toBe(false);
    expect(fromPage(undefined)).toBe(false);
  });

  it('hears the page by its address, or by its site alone as Android names it', () => {
    expect(saidByPage(`${CHALLENGE_PAGE}?action=signup`)).toBe(true);
    expect(saidByPage('https://hevalo.app')).toBe(true);
    expect(saidByPage('https://hevalo.app/elsewhere')).toBe(false);
    expect(saidByPage('https://hevalo.app.example.com')).toBe(false);
    expect(saidByPage('https://hevalo.ap')).toBe(false);
    expect(saidByPage('https://example.com')).toBe(false);
    expect(saidByPage('null')).toBe(false);
    expect(saidByPage(undefined)).toBe(false);
  });

  it('says only what it may say', () => {
    expect(readMessage('{"kind":"token","token":"abc"}')).toEqual({ kind: 'token', token: 'abc' });
    expect(readMessage('{"kind":"ask"}')).toEqual({ kind: 'ask' });
    expect(readMessage('{"kind":"error","extra":1}')).toEqual({ kind: 'error' });
    expect(readMessage('{"kind":"token","token":""}')).toBeNull();
    expect(readMessage(JSON.stringify({ kind: 'token', token: 'x'.repeat(3001) }))).toBeNull();
    expect(readMessage('{"kind":"navigate"}')).toBeNull();
    expect(readMessage('not json')).toBeNull();
    expect(readMessage('null')).toBeNull();
  });
});
