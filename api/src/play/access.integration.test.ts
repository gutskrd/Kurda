/** The join and identity rules every online game shares, against real Postgres. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import pg from 'pg';
import { canJoin, canJoinEach, identities, mayHostOpen, maySitTogether, textApart, type JoinCheck } from './access.js';
import { queriesDuring } from '../test/query-count.js';
import { bornYearsAgo } from '../test/age.js';
import { befriend, block } from '../test/social.js';

const DATABASE_URL = process.env.DATABASE_URL;

/** 'minor' is 15; 'young-teen' (13) and 'minor' close the younger teen band, 'mid-teen' (16) and 'older-teen' (17) the older. */
type Age = 'adult' | 'minor' | 'young-teen' | 'mid-teen' | 'older-teen' | 'unknown' | 'guest' | 'child';

describe.skipIf(!DATABASE_URL)('play join rule (integration)', () => {
  let pool: pg.Pool;
  const suffix = Math.random().toString(36).slice(2, 8);
  const users: string[] = [];
  const groupIds: string[] = [];

  const makeUser = async (age: Age = 'adult'): Promise<string> => {
    const n = users.length;
    const years = { adult: 30, guest: 30, minor: 15, 'young-teen': 13, 'mid-teen': 16, 'older-teen': 17, child: 9, unknown: null }[age];
    const birth = years === null ? null : bornYearsAgo(years);
    const res = await pool.query<{ id: string }>(
      `INSERT INTO users (email, username, display_name, birth_year, birth_month, guest, kind)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      [
        age === 'guest' || age === 'child' ? null : `acc_${n}_${suffix}@it.kurda.app`,
        `acc_${n}_${suffix}`,
        `Player ${n}`,
        birth?.birthYear ?? null,
        birth?.birthMonth ?? null,
        age === 'guest',
        age === 'child' ? 'child' : 'person',
      ],
    );
    users.push(res.rows[0]!.id);
    return res.rows[0]!.id;
  };
  /** A group of these members, the first its owner, seated directly since none is another's friend here. */
  const makeGroup = async (memberIds: string[]): Promise<string> => {
    const g = await pool.query<{ id: string }>(
      `INSERT INTO groups (name, owner_id) VALUES ($1, $2) RETURNING id`,
      [`Play ${suffix} ${groupIds.length}`, memberIds[0]],
    );
    const id = g.rows[0]!.id;
    groupIds.push(id);
    for (const [i, uid] of memberIds.entries()) {
      await pool.query(`INSERT INTO group_members (group_id, user_id, role) VALUES ($1, $2, $3)`, [id, uid, i === 0 ? 'owner' : 'member']);
    }
    return id;
  };
  /** A child's profile under this parent, its code games switched as the parent chose. */
  const childOf = async (parentId: string, codeGames: boolean): Promise<string> => {
    const child = await makeUser('child');
    await pool.query(
      `INSERT INTO child_profiles (user_id, parent_id, consent_version, consented_at, code_games_allowed) VALUES ($1, $2, 'test', now(), $3)`,
      [child, parentId, codeGames],
    );
    return child;
  };
  /** A story game unless said otherwise: its players write to each other, so an open one keeps to one age band. */
  const check = (over: Partial<JoinCheck> & Pick<JoinCheck, 'joinerId' | 'hostId'>): JoinCheck => ({
    game: 'stories',
    access: 'friends',
    memberIds: [over.hostId!],
    chatGroupId: null,
    removed: false,
    ...over,
  });

  beforeAll(async () => {
    pool = new pg.Pool({ connectionString: DATABASE_URL });
  });

  afterAll(async () => {
    if (groupIds.length) await pool.query(`DELETE FROM groups WHERE id = ANY($1)`, [groupIds]);
    if (users.length) await pool.query(`DELETE FROM users WHERE id = ANY($1)`, [users]);
    await pool.end();
  });

  describe("a 'friends' game", () => {
    it("takes the host's friends — of any age — and nobody else", async () => {
      const host = await makeUser();
      const adultFriend = await makeUser();
      const minorFriend = await makeUser('minor');
      const stranger = await makeUser();
      await befriend(pool, host, adultFriend);
      await befriend(pool, host, minorFriend);
      expect(await canJoin(pool, check({ joinerId: adultFriend, hostId: host }))).toBe(true);
      expect(await canJoin(pool, check({ joinerId: minorFriend, hostId: host }))).toBe(true);
      expect(await canJoin(pool, check({ joinerId: stranger, hostId: host }))).toBe(false);
      // a friend of another player is not enough: it is the host's game
      const playersFriend = await makeUser();
      await befriend(pool, adultFriend, playersFriend);
      expect(await canJoin(pool, check({ joinerId: playersFriend, hostId: host, memberIds: [host, adultFriend] }))).toBe(false);
    });

    it('takes the members of a group chat it was shared into, friends of the host or not', async () => {
      const host = await makeUser();
      const groupMate = await makeUser();
      const minorGroupMate = await makeUser('minor');
      const outsider = await makeUser();
      const gid = await makeGroup([host, groupMate, minorGroupMate]);
      expect(await canJoin(pool, check({ joinerId: groupMate, hostId: host, chatGroupId: gid }))).toBe(true);
      expect(await canJoin(pool, check({ joinerId: minorGroupMate, hostId: host, chatGroupId: gid }))).toBe(true);
      expect(await canJoin(pool, check({ joinerId: outsider, hostId: host, chatGroupId: gid }))).toBe(false);
      // Not when the game was not shared there.
      expect(await canJoin(pool, check({ joinerId: groupMate, hostId: host }))).toBe(false);
      // nor once the group is archived
      await pool.query(`UPDATE groups SET archived_at = now() WHERE id = $1`, [gid]);
      expect(await canJoin(pool, check({ joinerId: groupMate, hostId: host, chatGroupId: gid }))).toBe(false);
    });

    it('does not take strangers from a group that was open once (a host who wants them opens the game)', async () => {
      const host = await makeUser();
      const strangerInGroup = await makeUser();
      const gid = await makeGroup([host, strangerInGroup]);
      // as the groups that were open are left: marked, and their members people nobody chose
      await pool.query(`UPDATE groups SET privacy = 'open' WHERE id = $1`, [gid]);
      expect(await canJoin(pool, check({ joinerId: strangerInGroup, hostId: host, chatGroupId: gid }))).toBe(false);
      // the host's friends in it still can, as anywhere
      const friendInGroup = await makeUser();
      await pool.query(`INSERT INTO group_members (group_id, user_id) VALUES ($1, $2)`, [gid, friendInGroup]);
      await befriend(pool, host, friendInGroup);
      expect(await canJoin(pool, check({ joinerId: friendInGroup, hostId: host, chatGroupId: gid }))).toBe(true);
    });

    it('stops taking the group once the group has removed the host', async () => {
      const host = await makeUser();
      const groupMate = await makeUser();
      const minorGroupMate = await makeUser('minor');
      const friend = await makeUser();
      await befriend(pool, host, friend);
      const gid = await makeGroup([groupMate, host, minorGroupMate, friend]);
      expect(await canJoin(pool, check({ joinerId: minorGroupMate, hostId: host, chatGroupId: gid }))).toBe(true);
      // A moderator removes the host (after a report, say), so their games shared there no longer admit the group.
      await pool.query(`DELETE FROM group_members WHERE group_id = $1 AND user_id = $2`, [gid, host]);
      expect(await canJoin(pool, check({ joinerId: groupMate, hostId: host, chatGroupId: gid }))).toBe(false);
      expect(await canJoin(pool, check({ joinerId: minorGroupMate, hostId: host, chatGroupId: gid }))).toBe(false);
      // the host's own friends still can, as anywhere
      expect(await canJoin(pool, check({ joinerId: friend, hostId: host, chatGroupId: gid }))).toBe(true);
    });

  });

  describe("a 'friends' chat-free game", () => {
    /** A family owned by its first member, everyone after joining as `role`. */
    const familyOf = async (owner: string, ...rest: Array<[string, 'adult' | 'teen' | 'child']>): Promise<void> => {
      const fam = await pool.query<{ id: string }>(`INSERT INTO families (owner_id) VALUES ($1) RETURNING id`, [owner]);
      const id = fam.rows[0]!.id;
      await pool.query(`INSERT INTO family_members (user_id, family_id, role) VALUES ($1, $2, 'owner')`, [owner, id]);
      for (const [who, role] of rest) await pool.query(`INSERT INTO family_members (user_id, family_id, role) VALUES ($1, $2, $3)`, [who, id, role]);
    };

    it('takes the host’s family, a child’s profile without its parent’s switch, and nobody’s family into a game with writing', async () => {
      const parent = await makeUser();
      const child = await childOf(parent, false);
      const aunt = await makeUser();
      const teen = await makeUser('minor');
      await familyOf(parent, [child, 'child'], [aunt, 'adult'], [teen, 'teen']);
      for (const game of ['wordle-battle', 'rhyme-match', 'last-letter', 'who-am-i', 'quiz'] as const) {
        for (const who of [child, aunt, teen]) expect(await canJoin(pool, check({ game, joinerId: who, hostId: parent })), game).toBe(true);
        // the family's own child hosting none of them, a relative's game takes the child as well
        expect(await canJoin(pool, check({ game, joinerId: child, hostId: aunt })), game).toBe(true);
      }
      for (const game of ['stories', 'impostor'] as const) {
        for (const who of [child, aunt, teen]) expect(await canJoin(pool, check({ game, joinerId: who, hostId: parent })), game).toBe(false);
      }
    });

    it('takes no other family’s child, and nobody with a block either way against anyone at the table', async () => {
      const parent = await makeUser();
      const child = await childOf(parent, true);
      await familyOf(parent, [child, 'child']);
      const neighbour = await makeUser();
      await familyOf(neighbour);
      expect(await canJoin(pool, check({ game: 'last-letter', joinerId: child, hostId: neighbour }))).toBe(false);
      const friend = await makeUser();
      await befriend(pool, parent, friend);
      await block(pool, friend, child);
      expect(await canJoin(pool, check({ game: 'last-letter', joinerId: child, hostId: parent, memberIds: [parent, friend] }))).toBe(false);
      expect(await canJoin(pool, check({ game: 'last-letter', joinerId: child, hostId: parent }))).toBe(true);
    });
  });

  describe("an 'open' chat-free game", () => {
    it('takes anyone with an account, of any age and either way round, a child’s profile once its parent says yes, never a guest', async () => {
      const adult = await makeUser();
      const teen = await makeUser('minor');
      const parent = await makeUser();
      const child = await childOf(parent, true);
      const keptIn = await childOf(parent, false);
      const unknown = await makeUser('unknown');
      const guest = await makeUser('guest');
      for (const game of ['wordle-battle', 'rhyme-match', 'last-letter', 'who-am-i', 'quiz'] as const) {
        const open = { game, access: 'open' } as const;
        expect(await canJoin(pool, check({ ...open, joinerId: teen, hostId: adult })), game).toBe(true);
        expect(await canJoin(pool, check({ ...open, joinerId: child, hostId: adult })), game).toBe(true);
        expect(await canJoin(pool, check({ ...open, joinerId: keptIn, hostId: adult })), game).toBe(false);
        expect(await canJoin(pool, check({ ...open, joinerId: unknown, hostId: adult })), game).toBe(true);
        expect(await canJoin(pool, check({ ...open, joinerId: adult, hostId: teen })), game).toBe(true);
        expect(await canJoin(pool, check({ ...open, joinerId: adult, hostId: child })), game).toBe(true);
        expect(await canJoin(pool, check({ ...open, joinerId: guest, hostId: adult })), game).toBe(false);
      }
      // the parent changes their mind, and the next join is refused
      await pool.query(`UPDATE child_profiles SET code_games_allowed = false WHERE user_id = $1`, [child]);
      expect(await canJoin(pool, check({ game: 'quiz', access: 'open', joinerId: child, hostId: adult }))).toBe(false);
    });

    it('still refuses a block either way with anyone in it, and keeps a friends game to friends', async () => {
      const host = await makeUser();
      const child = await childOf(await makeUser(), true);
      const teen = await makeUser('minor');
      await block(pool, host, teen);
      expect(await canJoin(pool, check({ game: 'quiz', access: 'open', joinerId: teen, hostId: host }))).toBe(false);
      expect(await canJoin(pool, check({ game: 'quiz', access: 'friends', joinerId: child, hostId: host }))).toBe(false);
    });

    it('can be hosted by every account that may join one, never by a guest or a child kept to the family', async () => {
      const parent = await makeUser();
      for (const age of ['adult', 'minor', 'unknown'] as const) expect(await mayHostOpen(pool, await makeUser(age), 'wordle-battle'), age).toBe(true);
      expect(await mayHostOpen(pool, await childOf(parent, true), 'wordle-battle')).toBe(true);
      expect(await mayHostOpen(pool, await childOf(parent, false), 'wordle-battle')).toBe(false);
      expect(await mayHostOpen(pool, await makeUser('guest'), 'wordle-battle')).toBe(false);
    });
  });

  describe("an 'open' game whose players write to each other", () => {
    it('an adult’s takes any known adult, and never a teen or an account of unknown age — even a friend', async () => {
      const host = await makeUser();
      const adultStranger = await makeUser();
      const minorFriend = await makeUser('minor');
      const unknownFriend = await makeUser('unknown');
      await befriend(pool, host, minorFriend);
      await befriend(pool, host, unknownFriend);
      expect(await canJoin(pool, check({ joinerId: adultStranger, hostId: host, access: 'open' }))).toBe(true);
      expect(await canJoin(pool, check({ joinerId: minorFriend, hostId: host, access: 'open' }))).toBe(false);
      expect(await canJoin(pool, check({ joinerId: unknownFriend, hostId: host, access: 'open' }))).toBe(false);
    });

    it('a teen’s takes any known teen of their band, and never an adult — even a friend — nor a guest or a child’s profile', async () => {
      const host = await makeUser('minor');
      const teenStranger = await makeUser('minor');
      const adultFriend = await makeUser();
      const unknown = await makeUser('unknown');
      const child = await makeUser('child');
      await befriend(pool, host, adultFriend);
      expect(await canJoin(pool, check({ joinerId: teenStranger, hostId: host, access: 'open' }))).toBe(true);
      expect(await canJoin(pool, check({ joinerId: adultFriend, hostId: host, access: 'open' }))).toBe(false);
      expect(await canJoin(pool, check({ joinerId: unknown, hostId: host, access: 'open' }))).toBe(false);
      expect(await canJoin(pool, check({ joinerId: child, hostId: host, access: 'open' }))).toBe(false);
      expect(await canJoin(pool, check({ joinerId: host, hostId: host, access: 'open' }))).toBe(true);
    });

    it('splits teens at 16: 13 meets 15 and 16 meets 17, either way round, and never across the line', async () => {
      const thirteen = await makeUser('young-teen');
      const fifteen = await makeUser('minor');
      const sixteen = await makeUser('mid-teen');
      const seventeen = await makeUser('older-teen');
      for (const [a, b] of [[thirteen, fifteen], [sixteen, seventeen]] as const) {
        expect(await canJoin(pool, check({ joinerId: a, hostId: b, access: 'open' }))).toBe(true);
        expect(await canJoin(pool, check({ joinerId: b, hostId: a, access: 'open' }))).toBe(true);
        expect([...(await textApart(pool, a, [b]))]).toEqual([]);
        expect(await maySitTogether(pool, a, [b])).toBe(true);
      }
      for (const [a, b] of [[thirteen, seventeen], [fifteen, sixteen]] as const) {
        expect(await canJoin(pool, check({ joinerId: a, hostId: b, access: 'open' }))).toBe(false);
        expect(await canJoin(pool, check({ joinerId: b, hostId: a, access: 'open' }))).toBe(false);
        expect([...(await textApart(pool, a, [b]))]).toEqual([b]);
        expect(await maySitTogether(pool, a, [b])).toBe(false);
      }
    });

    it('can be hosted by a known adult or a known teen, never by a guest, a child’s profile or an unknown age', async () => {
      for (const game of ['stories', 'impostor'] as const) {
        expect(await mayHostOpen(pool, await makeUser(), game)).toBe(true);
        expect(await mayHostOpen(pool, await makeUser('minor'), game)).toBe(true);
        expect(await mayHostOpen(pool, await makeUser('older-teen'), game)).toBe(true);
        expect(await mayHostOpen(pool, await makeUser('unknown'), game)).toBe(false);
        expect(await mayHostOpen(pool, await makeUser('guest'), game)).toBe(false);
        expect(await mayHostOpen(pool, await makeUser('child'), game)).toBe(false);
      }
    });
  });

  describe('free text between players', () => {
    it('passes between strangers of one band, and never between a teen and an adult stranger', async () => {
      const teen = await makeUser('minor');
      const teen2 = await makeUser('minor');
      const adult = await makeUser();
      const adult2 = await makeUser();
      const unknown = await makeUser('unknown');
      expect([...(await textApart(pool, teen, [teen2, adult, unknown]))].sort()).toEqual([adult, unknown].sort());
      expect([...(await textApart(pool, adult, [adult2, teen, unknown]))].sort()).toEqual([teen, unknown].sort());
      expect(await maySitTogether(pool, teen, [teen2])).toBe(true);
      expect(await maySitTogether(pool, teen, [teen2, adult])).toBe(false);
    });

    it('passes between friends of any age, and never across a block', async () => {
      const teen = await makeUser('minor');
      const adultFriend = await makeUser();
      const teen2 = await makeUser('minor');
      await befriend(pool, teen, adultFriend);
      await block(pool, teen2, teen);
      expect([...(await textApart(pool, teen, [adultFriend, teen2]))]).toEqual([teen2]);
    });
  });

  describe('in every game', () => {
    it('refuses a block either way with the host or with anyone in it, still there or gone', async () => {
      const host = await makeUser();
      const other = await makeUser();
      const joiner = await makeUser();
      await befriend(pool, host, joiner);
      await befriend(pool, host, other);
      expect(await canJoin(pool, check({ joinerId: joiner, hostId: host, memberIds: [host, other] }))).toBe(true);
      // the joiner blocked another player
      await block(pool, joiner, other);
      expect(await canJoin(pool, check({ joinerId: joiner, hostId: host, memberIds: [host, other] }))).toBe(false);
      // another player blocked the joiner (and in an open game too)
      const blockedJoiner = await makeUser();
      await befriend(pool, host, blockedJoiner);
      await block(pool, other, blockedJoiner);
      expect(await canJoin(pool, check({ joinerId: blockedJoiner, hostId: host, memberIds: [host, other] }))).toBe(false);
      expect(await canJoin(pool, check({ joinerId: blockedJoiner, hostId: host, memberIds: [host, other], access: 'open' }))).toBe(false);
      // the host blocked them: the friendship is gone, and the block holds in an open game too
      const exFriend = await makeUser();
      await befriend(pool, host, exFriend);
      await block(pool, host, exFriend);
      expect(await canJoin(pool, check({ joinerId: exFriend, hostId: host }))).toBe(false);
      expect(await canJoin(pool, check({ joinerId: exFriend, hostId: host, access: 'open' }))).toBe(false);
    });

    it('answers for several people asking at once as for each of them, in one query', async () => {
      const host = await makeUser();
      const other = await makeUser();
      const [friend, minorFriend, stranger, blocked, removed] = [await makeUser(), await makeUser('minor'), await makeUser(), await makeUser(), await makeUser()];
      for (const u of [other, friend, minorFriend, blocked, removed]) await befriend(pool, host, u);
      await block(pool, other, blocked);
      const joiners = [friend, minorFriend, stranger, blocked, removed, host, friend].map((id) => ({ id, removed: id === removed }));
      const expected = {
        friends: [true, true, false, false, false, true, true],
        open: [true, false, true, false, false, true, true],
      };
      for (const access of ['friends', 'open'] as const) {
        const run = await queriesDuring(pool, () => canJoinEach(pool, { hostId: host, game: 'stories', access, memberIds: [host, other], chatGroupId: null }, joiners));
        expect(run.result, access).toEqual(expected[access]);
        expect(run.count).toBe(1);
        for (const [i, j] of joiners.entries()) {
          expect(await canJoin(pool, check({ joinerId: j.id, hostId: host, memberIds: [host, other], access, removed: j.removed }))).toBe(expected[access][i]);
        }
      }
    });

    it('refuses someone the host removed, and any game whose host is gone', async () => {
      const host = await makeUser();
      const friend = await makeUser();
      await befriend(pool, host, friend);
      expect(await canJoin(pool, check({ joinerId: friend, hostId: host, removed: true }))).toBe(false);
      expect(await canJoin(pool, check({ joinerId: friend, hostId: null, memberIds: [] }))).toBe(false);
      // the host coming back to their own game is always fine
      expect(await canJoin(pool, check({ joinerId: host, hostId: host }))).toBe(true);
    });
  });

  describe('the identity rule', () => {
    it('names everyone at a table of adults, but nobody across a block', async () => {
      const [viewer, friend, stranger, blocked] = [await makeUser(), await makeUser(), await makeUser(), await makeUser()];
      await befriend(pool, viewer, friend);
      await block(pool, blocked, viewer);
      const shown = await identities(pool, viewer, [viewer, friend, stranger, blocked]);
      expect([...shown.keys()].sort()).toEqual([friend, stranger].sort());
      expect(shown.get(stranger)!.name).toMatch(/^Player \d+$/);
      expect(shown.get(stranger)!.avatarUrl).toBeTruthy();
    });

    it('names the people of a private group they share, whoever else is at the table, and not across a block', async () => {
      const [viewer, member, enemy, teen] = [await makeUser(), await makeUser(), await makeUser(), await makeUser('minor')];
      const table = [viewer, member, enemy, teen];
      expect([...(await identities(pool, viewer, table)).keys()]).toEqual([]);
      await makeGroup([viewer, member, enemy]);
      await block(pool, enemy, viewer);
      expect([...(await identities(pool, viewer, table)).keys()]).toEqual([member]);
    });

    it('keeps every stranger nameless, adults to adults too, once a young player is at the table', async () => {
      const adult = await makeUser();
      const adult2 = await makeUser();
      const child = await makeUser('child');
      const teen = await makeUser('minor');
      expect([...(await identities(pool, adult, [adult, adult2])).keys()]).toEqual([adult2]);
      for (const young of [child, teen]) {
        const table = [adult, adult2, young];
        expect([...(await identities(pool, adult, table)).keys()]).toEqual([]);
        expect([...(await identities(pool, young, table)).keys()]).toEqual([]);
      }
      // a friend at the table is still named
      await befriend(pool, adult, adult2);
      expect([...(await identities(pool, adult, [adult, adult2, child])).keys()]).toEqual([adult2]);
    });

    it('keeps teens nameless to each other unless they are friends', async () => {
      const viewer = await makeUser('minor');
      const stranger = await makeUser('minor');
      const friend = await makeUser('minor');
      await befriend(pool, viewer, friend);
      expect([...(await identities(pool, viewer, [viewer, stranger, friend])).keys()]).toEqual([friend]);
      expect([...(await identities(pool, stranger, [stranger, viewer])).keys()]).toEqual([]);
    });
  });
});
