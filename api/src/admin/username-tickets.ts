import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { usernameChangeWay, type UsernameTicketView } from '@kurda/shared';
import { z } from 'zod';
import { lowerUuid } from '../http/ids.js';
import { inTransaction } from '../moderation/tx.js';
import type { ProgressNotices } from '../notifications/progress-notices.js';
import { requireAuth } from '../plugins/auth.js';
import { zodRoutes } from '../plugins/zod-provider.js';
import { isKnownAdultRow, type BirthColumns } from '../users/age.js';
import { requestAccess, requirePermission } from './permissions.js';

/** What the person is told; the apps and the push say it in their own language from the kind. */
export const USERNAME_TICKET_NOTICE = {
  category: 'events',
  title: 'A free username change',
  body: 'The Hevalo team has given you one. Use it whenever you like.',
  data: { kind: 'username_ticket' },
} as const;

type Given = 'ok' | 'missing' | 'own' | 'not_theirs' | 'has_one';

/**
 * A free username change the team gives somebody, for instance when they are harassed under the name they have or lost
 * the way to pay for one: it pays for one change (users/username-change.ts), whenever they use it. Whoever gives it says
 * why, which the person's history keeps, and the person is told they have it, never the reason.
 */
export class UsernameTickets {
  constructor(
    private readonly pool: pg.Pool,
    private readonly notices: Pick<ProgressNotices, 'push'>,
  ) {}

  async view(userId: string): Promise<UsernameTicketView | null> {
    const found = await this.pool.query<BirthColumns & { username_changed_at: Date | null; at: Date | null; by: string | null; reason: string | null }>(
      `SELECT u.birth_year, u.birth_month, u.username_changed_at, t.created_at AS at, g.username AS by, t.reason
         FROM users u
         LEFT JOIN username_tickets t ON t.user_id = u.id AND t.used_at IS NULL
         LEFT JOIN users g ON g.id = t.given_by
        WHERE u.id = $1 AND u.deleted_at IS NULL`,
      [userId],
    );
    const row = found.rows[0];
    if (!row) return null;
    return {
      nextFree: usernameChangeWay({ changedAt: row.username_changed_at, knownAdult: isKnownAdultRow(row), ticket: false }).way === 'free',
      ticket: row.at ? { at: row.at.toISOString(), by: row.by, reason: row.reason! } : null,
    };
  }

  async give(staff: { id: string; owner: boolean }, userId: string, reason: string): Promise<Given> {
    if (staff.id === userId && !staff.owner) return 'own';
    const given = await inTransaction(this.pool, async (client): Promise<Given> => {
      const found = await client.query<{ kind: string; guest: boolean }>(`SELECT kind, guest FROM users WHERE id = $1 AND deleted_at IS NULL FOR UPDATE`, [userId]);
      const person = found.rows[0];
      if (!person) return 'missing';
      // A guest has a made-up name until they make an account, and a child's name is their parent's to change.
      if (person.guest || person.kind === 'child') return 'not_theirs';
      const made = await client.query(
        `INSERT INTO username_tickets (user_id, given_by, reason) VALUES ($1, $2, $3) ON CONFLICT (user_id) WHERE used_at IS NULL DO NOTHING`,
        [userId, staff.id, reason],
      );
      if (!made.rowCount) return 'has_one';
      await client.query(`INSERT INTO admin_actions (target_user_id, admin_id, action, reason) VALUES ($1, $2, 'username_ticket', $3)`, [userId, staff.id, reason]);
      return 'ok';
    });
    if (given === 'ok') await this.notices.push(userId, { ...USERNAME_TICKET_NOTICE, data: { ...USERNAME_TICKET_NOTICE.data } });
    return given;
  }
}

const byId = z.object({ id: lowerUuid() });

const REFUSED: Readonly<Record<Exclude<Given, 'ok'>, { status: number; code: string; message: string }>> = {
  missing: { status: 404, code: 'NOT_FOUND', message: 'no such user' },
  own: { status: 403, code: 'OWN_ACCOUNT', message: 'nobody gives themselves a free change; another person on the team can' },
  not_theirs: { status: 409, code: 'NOT_THEIR_NAME', message: 'a guest or a child’s profile does not change its own username' },
  has_one: { status: 409, code: 'HAS_TICKET', message: 'they still have a free change they have not used' },
};

/** The console's free username change on a person's page: whether they hold one, and giving one. */
export function registerUsernameTicketRoutes(server: FastifyInstance, tickets: UsernameTickets): void {
  const app = zodRoutes(server);
  const givers = [requireAuth, requirePermission('users.view'), requirePermission('users.rename')];

  app.get('/admin/users/:id/username-ticket', { schema: { params: byId }, preHandler: givers }, async (req, reply) => {
    const view = await tickets.view(req.params.id);
    return view ?? reply.code(404).send({ code: 'NOT_FOUND', message: 'no such user' });
  });

  app.post(
    '/admin/users/:id/username-ticket',
    {
      schema: { params: byId, body: z.object({ reason: z.string().trim().min(1).max(500) }) },
      config: { rateLimit: { max: 20, windowMs: 60_000, per: 'user-or-ip' as const } },
      preHandler: givers,
    },
    async (req, reply) => {
      const given = await tickets.give({ id: req.user!.id, owner: (await requestAccess(req)).owner }, req.params.id, req.body.reason);
      if (given !== 'ok') {
        const { status, code, message } = REFUSED[given];
        return reply.code(status).send({ code, message });
      }
      return reply.code(201).send(await tickets.view(req.params.id));
    },
  );
}
