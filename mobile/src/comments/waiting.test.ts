import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
import { forgetKept, kept } from '../api/kept';
import { memoryStore } from '../keyboard/deviceStore';
import { fail, fakeClient, ok } from '../reports/testing/auth';
import { goesAgain, keepWaiting, resetWaitingComments, sendWaitingComments, threadOpened, WAITING_KEY, waitingUnder, waitsNoLonger, type WaitingComment } from './waiting';

/* A comment written without a connection: it goes out by itself once, also after the post was left or the app was closed. */

const ME = 'me';
const WRITTEN = new Date().toISOString();
const wrote = (id: string, body: string, more: Partial<WaitingComment> = {}): WaitingComment => ({
  id,
  surface: 'library',
  postId: 'p1',
  parent: null,
  body,
  sticker: null,
  createdAt: WRITTEN,
  ...more,
});
const there = (body: string, authorId = ME) => ({ id: `s-${body}`, authorId, body, createdAt: WRITTEN });
const OFFLINE = fail({ kind: 'network', status: 0, message: 'offline' });
const posts = (client: ReturnType<typeof fakeClient>) => client.calls.filter((c) => c.method === 'POST').map((c) => [c.path, c.body]);
const waits = async () => (await waitingUnder(ME, 'library', 'p1')).map((c) => c.body);

let store: ReturnType<typeof memoryStore>;
beforeEach(() => {
  store = memoryStore();
  resetWaitingComments(store);
  forgetKept();
});
afterEach(() => resetWaitingComments());

describe('a comment written without a connection', () => {
  it('goes out in the order written, to its post and under the comment it answers, also after the app was closed', async () => {
    await keepWaiting(ME, wrote('a', 'Pir xweş e'));
    await keepWaiting(ME, wrote('b', 'Ez jî', { parent: { id: 'c1', name: 'zelal' } }));
    await keepWaiting(ME, wrote('c', 'Çi wêne ye', { surface: 'images', postId: 'i1' }));
    resetWaitingComments(store);
    const client = fakeClient({ 'POST /library/posts/p1/comments': ok({}), 'POST /images/i1/comments': ok({}) });
    await sendWaitingComments(client, ME);
    expect(posts(client)).toEqual([
      ['/library/posts/p1/comments', { body: 'Pir xweş e' }],
      ['/library/posts/p1/comments', { body: 'Ez jî', parentId: 'c1' }],
      ['/images/i1/comments', { body: 'Çi wêne ye' }],
    ]);
    expect(store.data.has(WAITING_KEY)).toBe(false);
  });

  it('is left to its thread while its post is open, and not sent once it was taken back', async () => {
    await keepWaiting(ME, wrote('a', 'Pir xweş e'));
    const client = fakeClient({ 'POST /library/posts/p1/comments': ok({}) });
    const closed = threadOpened('library', 'p1');
    await sendWaitingComments(client, ME);
    expect(posts(client)).toEqual([]);
    closed();
    await waitsNoLonger(ME, 'a');
    await sendWaitingComments(client, ME);
    expect(posts(client)).toEqual([]);
  });

  it('is not said twice where an earlier try arrived and only the answer was lost', async () => {
    await keepWaiting(ME, wrote('a', 'Pir xweş e'));
    await keepWaiting(ME, wrote('b', 'Ez jî'));
    const lost = fakeClient({ 'POST /library/posts/p1/comments': OFFLINE });
    await sendWaitingComments(lost, ME);
    expect(posts(lost)).toHaveLength(1);
    // What may have arrived is not offered to the thread, which would only say it again.
    expect(await waits()).toEqual(['Ez jî']);
    const client = fakeClient({
      'GET /library/posts/p1/comments?sort=newest': ok({ comments: [there('Pir xweş e')] }),
      'POST /library/posts/p1/comments': ok({}),
    });
    await sendWaitingComments(client, ME);
    expect(posts(client)).toEqual([['/library/posts/p1/comments', { body: 'Ez jî' }]]);
  });

  it('is said again where that try did not arrive, a stranger’s same words counting for nothing', async () => {
    await keepWaiting(ME, wrote('a', 'Pir xweş e'));
    await goesAgain(ME, 'a');
    resetWaitingComments(store);
    const client = fakeClient({
      'GET /library/posts/p1/comments?sort=newest': ok({ comments: [there('Pir xweş e', 'u2')] }),
      'POST /library/posts/p1/comments': ok({}),
    });
    await sendWaitingComments(client, ME);
    expect(posts(client)).toHaveLength(1);
  });

  it('goes back in the box where it is refused', async () => {
    await keepWaiting(ME, wrote('a', 'Pir xweş e'));
    await sendWaitingComments(fakeClient({ 'POST /library/posts/p1/comments': fail({ kind: 'client', status: 403, code: 'REPLIES_CLOSED', message: '' }) }), ME);
    expect(kept('comment-draft:library:p1')).toBe('Pir xweş e');
    expect(await waits()).toEqual([]);
  });

  it('is nobody else’s to send', async () => {
    await keepWaiting(ME, wrote('a', 'Pir xweş e'));
    resetWaitingComments(store);
    const client = fakeClient({ 'POST /library/posts/p1/comments': ok({}) });
    await sendWaitingComments(client, 'u2');
    expect(posts(client)).toEqual([]);
  });
});
