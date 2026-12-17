/** Tournament lifecycle against real Postgres. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { pass2fa } from '../test/admin-2fa.js';
import { TournamentService } from './service.js';
import { WalletService } from '../wallet/service.js';
import { AchievementsService } from '../achievements/service.js';
import { activate } from '../test/activate.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('tournament (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  let svc: TournamentService;
  let wallet: WalletService;
  const suffix = Date.now().toString(36);
  const players: Array<{ id: string; token: string }> = [];
  let adminToken = '';
  /** an admin who is not a superadmin */
  let staffToken = '';

  const register = async (tag: string, ip = '10.60.0.1'): Promise<{ id: string; token: string }> => {
    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: {
        email: `tourn_${tag}_${suffix}@it.kurda.app`,
        username: `tourn_${tag}_${suffix}`.slice(0, 30),
        password: 'a-strong-password1',
        acceptTerms: true,
        birthYear: 1990,
        birthMonth: 6,
      },
      remoteAddress: ip,
    });
    await activate(app, pool, res);
    return { id: res.json().user.id, token: res.json().tokens.accessToken };
  };

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    svc = new TournamentService(pool, new WalletService(pool), undefined, new AchievementsService(pool));
    wallet = new WalletService(pool);

    const admin = await register('admin');
    adminToken = admin.token;
    // a Zêr prize mints Zêr, which is a superadmin's to do, as a balance change is
    await pool.query(`UPDATE users SET roles = '{admin,superadmin}' WHERE id = $1`, [admin.id]);
    // Scheduling a tournament and declaring a winner are staff surface and need the second factor.
    await pass2fa(app, adminToken, '10.60.0.9');
    const staff = await register('staff', '10.60.0.8');
    staffToken = staff.token;
    await pool.query(`UPDATE users SET roles = '{admin}' WHERE id = $1`, [staff.id]);
    await pass2fa(app, staffToken, '10.60.0.9');
    for (const tag of ['p1', 'p2', 'p3', 'p4']) players.push(await register(tag));
    // a prize is Zêr won, which only members are paid
    await pool.query(`UPDATE users SET premium_until = '2030-01-01T00:00:00Z' WHERE id = ANY($1)`, [players.map((p) => p.id)]);
  });

  afterAll(async () => {
    // ledger cascade needs the admin flag (tournament reward writes wallet_ledger)
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SET LOCAL kurda.ledger_admin = 'on'`);
      await client.query(`DELETE FROM users WHERE email LIKE '%_${suffix}@it.kurda.app'`);
      await client.query('COMMIT');
    } finally {
      client.release();
    }
    await pool.end();
    await app.close();
  });

  it('admin-only creation: a normal user is forbidden', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/tournaments',
      headers: { authorization: `Bearer ${players[0]!.token}` },
      payload: { name: 'nope', capacity: 8, startsAt: new Date(Date.now() + 3.6e6).toISOString() },
      remoteAddress: '10.60.0.2',
    });
    expect(res.statusCode).toBe(404);
  });

  it('runs a full 4-player bracket and pays the champion', async () => {
    const create = await app.inject({
      method: 'POST',
      url: '/tournaments',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        name: `Cup ${suffix}`,
        capacity: 8,
        startsAt: new Date(Date.now() + 3.6e6).toISOString(),
        rewardZer: 500,
      },
      remoteAddress: '10.60.0.3',
    });
    expect(create.statusCode).toBe(200);
    const tournamentId = create.json().id as string;

    for (const p of players) {
      const r = await app.inject({
        method: 'POST',
        url: `/tournaments/${tournamentId}/register`,
        headers: { authorization: `Bearer ${p.token}` },
        remoteAddress: '10.60.0.4',
      });
      expect(r.statusCode).toBe(200);
    }

    await svc.start(tournamentId);
    let view = await svc.bracket(tournamentId);
    expect(view.status).toBe('running');
    expect(view.rounds).toBe(2);
    expect(view.participants.every((p) => p.seed !== null)).toBe(true);

    // play every ready match (winner = whichever player is in slot A) until done
    let guard = 0;
    while (view.status === 'running' && guard++ < 10) {
      const ready = view.matches.find((m) => m.status === 'ready' && m.playerA && m.playerB);
      expect(ready).toBeTruthy();
      await svc.reportResult(tournamentId, ready!.id, ready!.playerA!);
      view = await svc.bracket(tournamentId);
    }

    expect(view.status).toBe('completed');
    expect(view.winnerId).toBeTruthy();
    // The champion was paid the configured reward.
    expect((await wallet.balances(view.winnerId!)).zer).toBe(500);
    // everyone but the champion is eliminated
    expect(view.participants.filter((p) => !p.eliminated)).toHaveLength(1);
    // …and only the champion holds tournament-win
    const holders = await pool.query<{ user_id: string }>(
      `SELECT user_id FROM user_achievements WHERE achievement_id = 'tournament-win' AND user_id = ANY($1)`,
      [players.map((p) => p.id)],
    );
    expect(holders.rows.map((r) => r.user_id)).toEqual([view.winnerId]);
  });

  it('leaves a Zêr prize to a superadmin: another admin may schedule a tournament, but not one that pays', async () => {
    const schedule = (rewardZer?: number) =>
      app.inject({
        method: 'POST',
        url: '/tournaments',
        headers: { authorization: `Bearer ${staffToken}` },
        payload: { name: `Staff cup ${suffix}`, capacity: 8, startsAt: new Date(Date.now() + 3.6e6).toISOString(), ...(rewardZer !== undefined ? { rewardZer } : {}) },
        remoteAddress: '10.60.0.9',
      });
    const paying = await schedule(1_000_000);
    expect(paying.statusCode).toBe(403);
    expect(paying.json().code).toBe('PRIZE_NEEDS_SUPERADMIN');
    expect((await schedule(0)).statusCode).toBe(200);
    expect((await schedule()).statusCode).toBe(200);
  });

  it('never pays its prize to the one who scheduled the tournament', async () => {
    const [host, rival] = [players[2]!, players[3]!];
    const { id } = await svc.create(host.id, { name: `Own cup ${suffix}`, capacity: 8, startsAt: new Date(Date.now() + 3.6e6), rewardZer: 700 });
    await svc.register(id, host.id);
    await svc.register(id, rival.id);
    await svc.start(id);
    const before = (await wallet.balances(host.id)).zer;
    const final = (await svc.bracket(id)).matches.find((m) => m.status === 'ready')!;
    expect(await svc.reportResult(id, final.id, host.id)).toEqual({ champion: true });
    expect((await svc.bracket(id)).winnerId).toBe(host.id);
    expect((await wallet.balances(host.id)).zer).toBe(before);
  });

  it('gives the top seed a bye when the field is not a power of two', async () => {
    const create = await svc.create(players[0]!.id, {
      name: `Bye ${suffix}`,
      capacity: 8,
      startsAt: new Date(Date.now() + 3.6e6),
    });
    for (const p of players.slice(0, 3)) await svc.register(create.id, p.id);
    await svc.start(create.id);
    const view = await svc.bracket(create.id);

    const round1 = view.matches.filter((m) => m.round === 1);
    // one of the two first-round matches is an auto-completed bye
    expect(round1.filter((m) => m.status === 'completed')).toHaveLength(1);
    expect(round1.filter((m) => m.status === 'ready')).toHaveLength(1);
  });
});
