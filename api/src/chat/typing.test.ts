import { describe, expect, it } from 'vitest';
import type { SessionRow } from '../plugins/auth.js';
import { MemoryRateLimitStore } from '../ratelimit/store.js';
import { DM_TYPING_ROUTE, GROUP_TYPING_ROUTE, TYPING_RATE_LIMIT, typingOverSocket, type TypingSocketDeps } from './typing.js';

const ME = '6f1c1a9e-8d7b-4e43-9a55-2f3c1d0b7e21';
const FRIEND = '0b6a1d2e-3c4f-4a5b-8c6d-7e8f9a0b1c2d';
const GROUP = '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d';
const FAMILY = '9f8e7d6c-5b4a-4321-8fed-cba987654321';

const account = (over: Partial<SessionRow> = {}): SessionRow => ({
  id: ME,
  roles: ['user'],
  token_version: 0,
  deleted_at: null,
  banned_at: null,
  banned_until: null,
  email_verified_at: new Date('2026-01-01T00:00:00Z'),
  birth_month_known: true,
  birth_year: 1990,
  birth_month: 5,
  seen_country: null,
  seen_subdivision: null,
  guest: false,
  held: false,
  supervised: false,
  session_live: true,
  session_key: null,
  kind: 'person',
  ...over,
});

/** Deps whose services record what reached them. */
function rig(over: Partial<TypingSocketDeps> = {}, row: SessionRow | null = account()) {
  const sent: string[] = [];
  const limits = new MemoryRateLimitStore();
  const deps: TypingSocketDeps = {
    db: { query: async () => ({ rows: [] }) } as never,
    chat: { typing: async (from, to) => void sent.push(`dm ${from} ${to}`) },
    groupChat: { typing: async (from, group) => void sent.push(`group ${from} ${group}`) },
    limits,
    offline: async () => false,
    readSession: async () => row,
    ...over,
  };
  return { deps, sent, limits };
}

const session = { userId: ME, familyId: FAMILY };

describe('typing over the live connection', () => {
  it('passes a ping to a person or a group on to the service the route calls', async () => {
    const { deps, sent } = rig();
    await typingOverSocket(deps, session, { type: 'typing', to: FRIEND });
    await typingOverSocket(deps, session, { type: 'typing', group: GROUP.toUpperCase() });
    expect(sent).toEqual([`dm ${ME} ${FRIEND}`, `group ${ME} ${GROUP}`]);
  });

  it('drops a ping that names nobody, both, or something that is not an id', async () => {
    const { deps, sent } = rig();
    for (const payload of [{ type: 'typing' }, { type: 'typing', to: FRIEND, group: GROUP }, { type: 'typing', to: 'everyone' }, { type: 'typing', to: FRIEND, extra: 1 }]) {
      await typingOverSocket(deps, session, payload);
    }
    expect(sent).toEqual([]);
  });

  it('says nothing for a session the route would refuse', async () => {
    const refused: Array<SessionRow | null> = [
      null,
      account({ session_live: false }),
      account({ deleted_at: new Date() }),
      account({ banned_at: new Date(), banned_until: null }),
      account({ banned_at: new Date(), banned_until: new Date(Date.now() + 60_000) }),
      account({ guest: true }),
      account({ email_verified_at: null }),
      account({ kind: 'child' }),
    ];
    for (const row of refused) {
      const { deps, sent } = rig({}, row);
      await typingOverSocket(deps, session, { type: 'typing', to: FRIEND });
      expect(sent, JSON.stringify(row)).toEqual([]);
    }
    // a ban that has run out stops nobody
    const { deps, sent } = rig({}, account({ banned_at: new Date(Date.now() - 120_000), banned_until: new Date(Date.now() - 60_000) }));
    await typingOverSocket(deps, session, { type: 'typing', to: FRIEND });
    expect(sent).toHaveLength(1);
  });

  it('asks for the account behind the socket’s own session', async () => {
    const asked: Array<[string, string | null]> = [];
    const { deps } = rig({ readSession: async (userId, familyId) => (asked.push([userId, familyId]), account()) });
    await typingOverSocket(deps, session, { type: 'typing', to: FRIEND });
    expect(asked).toEqual([[ME, FAMILY]]);
  });

  it('sends nothing while Hevalo is offline, except for staff', async () => {
    const member = rig({ offline: async () => true });
    await typingOverSocket(member.deps, session, { type: 'typing', to: FRIEND });
    expect(member.sent).toEqual([]);
    const staff = rig({ offline: async () => true }, account({ roles: ['user', 'moderator'] }));
    await typingOverSocket(staff.deps, session, { type: 'typing', to: FRIEND });
    expect(staff.sent).toHaveLength(1);
  });

  it('spends the route’s own budget, so pings past it are dropped whichever way they came', async () => {
    const recorded: string[] = [];
    const { deps, sent, limits } = rig({ security: { record: async (kind) => void recorded.push(kind) } });
    // the route has already spent all but one of this minute's pings, under the key its limiter counts
    const key = `ratelimit:POST:${DM_TYPING_ROUTE}:user:${ME}`;
    for (let i = 0; i < TYPING_RATE_LIMIT.max - 1; i++) await limits.hit(key, TYPING_RATE_LIMIT.windowMs, Date.now(), TYPING_RATE_LIMIT.max);
    await typingOverSocket(deps, session, { type: 'typing', to: FRIEND });
    await typingOverSocket(deps, session, { type: 'typing', to: FRIEND });
    expect(sent).toHaveLength(1);
    expect(recorded).toEqual(['request.rate_limited']);
    // a group's pings have the group route's budget
    await typingOverSocket(deps, session, { type: 'typing', group: GROUP });
    expect(sent).toHaveLength(2);
    expect(GROUP_TYPING_ROUTE).toBe('/groups/:id/chat/typing');
  });

  it('lets a ping through when the budget cannot be read, as the route does', async () => {
    const { deps, sent } = rig({ limits: { hit: async () => Promise.reject(new Error('down')) } });
    await typingOverSocket(deps, session, { type: 'typing', to: FRIEND });
    expect(sent).toHaveLength(1);
  });

  it('keeps a service’s refusal to itself', async () => {
    const { deps } = rig({ groupChat: { typing: async () => Promise.reject(new Error('not in this group')) } });
    await expect(typingOverSocket(deps, session, { type: 'typing', group: GROUP })).resolves.toBeUndefined();
  });
});
