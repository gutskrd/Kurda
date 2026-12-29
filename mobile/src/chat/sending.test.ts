import { describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
import type { ApiClient } from '../api/client';
import { deliver, restoredDraft, withoutFirst, type Outgoing, type Said, type Saying } from './sending';

const on = (id: string, body: string): Outgoing => ({ id, body, createdAt: '2026-10-20T10:00:00Z' });

describe('messages on their way', () => {
  it('lets one echo answer one send, however many said the same words', () => {
    const list = [on('sending-1', 'ok'), on('sending-2', 'ok'), on('sending-3', 'baş e')];
    expect(withoutFirst(list, { body: 'ok' }).map((m) => m.id)).toEqual(['sending-2', 'sending-3']);
    expect(withoutFirst(list, { body: 'na' }).map((m) => m.id)).toEqual(['sending-1', 'sending-2', 'sending-3']);
  });

  it('answers a sticker with the echo of that sticker, never with another', async () => {
    const list: Outgoing[] = [
      { id: 'sending-1', body: null, sticker: 'bouquetDaisies', createdAt: '2026-10-20T10:00:00Z' },
      { id: 'sending-2', body: null, sticker: 'logo', createdAt: '2026-10-20T10:00:00Z' },
    ];
    expect(withoutFirst(list, { body: null, sticker: 'logo' }).map((m) => m.id)).toEqual(['sending-1']);
    const told: Saying[] = [];
    const say = (said: Said) => deliver({} as ApiClient, said, async (saying) => (told.push(saying), { ok: true, data: null }));
    await say({ body: null, sticker: 'logo' });
    await say({ body: 'Silav' });
    expect(told).toEqual([{ sticker: 'logo' }, { body: 'Silav' }]);
  });

  it('answers a voice with the echo of the same voice', () => {
    const list: Outgoing[] = [
      { id: 'sending-1', body: null, voice: { uri: 'file:///a.m4a', ms: 4000, bars: '0123' }, createdAt: '2026-10-20T10:00:00Z' },
      { id: 'sending-2', body: null, voice: { uri: 'file:///b.m4a', ms: 4000, bars: '3210' }, createdAt: '2026-10-20T10:00:00Z' },
    ];
    expect(withoutFirst(list, { body: null, voice: { bars: '3210' } }).map((m) => m.id)).toEqual(['sending-1']);
    expect(withoutFirst(list, { body: null, sticker: 'logo' })).toHaveLength(2);
  });

  it('puts refused words back before whatever was typed since, and alone into an empty field', () => {
    expect(restoredDraft('Silav', '')).toBe('Silav');
    expect(restoredDraft('Silav', '   ')).toBe('Silav');
    expect(restoredDraft('Silav', 'Çawa yî?')).toBe('Silav\nÇawa yî?');
  });
});
