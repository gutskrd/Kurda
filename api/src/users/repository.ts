import type pg from 'pg';
import { normalizeKurdish, normalizeUsername } from '@kurda/shared';
import { SoftDeleteRepository } from '../db/base-repository.js';
import { canonicalUsername } from './username.js';

export interface UserRow {
  id: string;
  /** null for a guest (auth/guest.ts), and only for a guest: the table holds that rule too */
  email: string | null;
  username: string;
  display_name: string | null;
  password_hash: string | null;
  locale: string;
  timezone: string;
  token_version: number;
  roles: string[];
  email_verified_at: Date | null;
  /** both null until given — see migration 1751000140000 */
  birth_year: number | null;
  birth_month: number | null;
  /** a guest account, until claimed (auth/guest.ts); migration 1751000210000 */
  guest: boolean;
  /** 'child' for a child's profile made by their parent (family/); absent on rows read without it */
  kind?: string;
  created_at: Date;
  updated_at: Date;
  deleted_at: Date | null;
}

export interface CreateUserInput {
  email: string;
  username: string;
  passwordHash?: string;
  displayName?: string;
  locale?: string;
  timezone?: string;
}

export class EmailTakenError extends Error {
  constructor() {
    super('email already in use');
  }
}
export class UsernameTakenError extends Error {
  constructor() {
    super('username already in use');
  }
}
export class InvalidUsernameError extends Error {
  constructor() {
    super('username must be 3-30 lowercase letters, digits, dots or underscores (Kurdish letters allowed)');
  }
}

const PG_UNIQUE_VIOLATION = '23505';
const PG_CHECK_VIOLATION = '23514';

interface PgError {
  code?: string;
  constraint?: string;
}

export class UsersRepository extends SoftDeleteRepository {
  constructor(pool: pg.Pool) {
    super(pool, 'users');
  }

  async create(input: CreateUserInput): Promise<UserRow> {
    const username = canonicalUsername(input.username);
    if (!username) throw new InvalidUsernameError();
    const email = normalizeKurdish(input.email);

    try {
      const result = await this.pool.query<UserRow>(
        `INSERT INTO users (email, username, display_name, password_hash, locale, timezone)
         VALUES ($1, $2, $3, $4, COALESCE($5, 'en'), COALESCE($6, 'UTC'))
         RETURNING *`,
        [
          email,
          username,
          input.displayName ?? null,
          input.passwordHash ?? null,
          input.locale ?? null,
          input.timezone ?? null,
        ],
      );
      return result.rows[0] as UserRow;
    } catch (err) {
      const pgErr = err as PgError;
      if (pgErr.code === PG_UNIQUE_VIOLATION) {
        if (pgErr.constraint === 'users_email_active_uniq') throw new EmailTakenError();
        // In use, or held for the account that had it (migration username-history): the same answer.
        if (pgErr.constraint === 'users_username_active_uniq' || pgErr.constraint === 'users_username_held') throw new UsernameTakenError();
      }
      if (pgErr.code === PG_CHECK_VIOLATION && pgErr.constraint === 'users_username_format') {
        throw new InvalidUsernameError();
      }
      throw err;
    }
  }

  /** `db` lets a caller already holding a connection (a transaction) read on it instead of asking the pool for another. */
  async findById(id: string, db: Pick<pg.Pool, 'query'> = this.pool): Promise<UserRow | null> {
    const result = await db.query<UserRow>(
      `SELECT * FROM users WHERE id = $1 AND ${this.activeWhere()}`,
      [id],
    );
    return result.rows[0] ?? null;
  }

  async findByEmail(email: string): Promise<UserRow | null> {
    const result = await this.pool.query<UserRow>(
      `SELECT * FROM users WHERE email = $1 AND ${this.activeWhere()}`,
      [normalizeKurdish(email)],
    );
    return result.rows[0] ?? null;
  }

  async findByUsername(username: string): Promise<UserRow | null> {
    const result = await this.pool.query<UserRow>(
      `SELECT * FROM users WHERE username = $1 AND ${this.activeWhere()}`,
      [normalizeUsername(username)],
    );
    return result.rows[0] ?? null;
  }
}
