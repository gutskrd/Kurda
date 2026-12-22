/**
 * The `stories:import` command (api/scripts/import-stories.ts), separate from its process so its rules can be tested:
 * flags, who it publishes as, and what it prints.
 *
 *   npm run stories:import --workspace api -- <file.json> [--dry-run] [--force] [--starter]
 *                                                         [--publish --by <editor email>]
 *
 * It validates every story in an import file (`{ stories: [...] }`, as in api/content/stories) with `validateStory` and
 * imports all or none (see `importStories`). --dry-run reports and writes nothing. --starter marks new stories as
 * starter content awaiting a native speaker, as the API's seeding does.
 *
 * --publish also publishes every story it created or that is a draft, after the full check, as the editor --by names
 * (recorded as publisher and in the audit, and who must be allowed to publish). A real publish empties the hub's cached
 * list when Redis is configured.
 *
 * Options go after `--`: before it npm swallows them (`npm run stories:import file.json --dry-run` sets
 * npm_config_dry_run=true and passes only the file), so a dry run would write. The command also reads npm's copies: a
 * dry run there is honoured (it only writes less), and anything that would write more is refused with the right command
 * line.
 */
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import pg from 'pg';
import { Cache } from '../cache/cache.js';
import { createRedis } from '../cache/redis.js';
import { loadConfig, type AppConfig } from '../config/env.js';
import { accessOf } from '../admin/permissions.js';
import { importStories } from './import.js';

export const STORY_IMPORT_USAGE =
  'usage: npm run stories:import --workspace api -- <file.json> [--dry-run] [--force] [--starter] [--publish --by <editor email>]';

export interface StoryImportArgs {
  file: string;
  dryRun: boolean;
  publish: boolean;
  /** the email of the editor who publishes (with --publish) */
  by: string | null;
  starter: boolean;
  force: boolean;
}

const SWITCHES = { '--dry-run': 'dryRun', '--publish': 'publish', '--starter': 'starter', '--force': 'force' } as const;

/** Whether npm took `option` for itself: it then sets npm_config_<option, with underscores> and hides it from argv. */
function keptByNpm(env: Record<string, string | undefined>, option: string): boolean {
  const value = env[`npm_config_${option.slice(2).replace(/-/g, '_')}`];
  return value !== undefined && value !== '' && value !== 'false';
}

/**
 * The command line, or why it cannot run. Unknown options are refused, so a misspelt --dry-run never becomes a write.
 * `env` holds the options npm kept (see the top of the file); `notes` say what was read from there.
 */
export function parseStoryImportArgs(
  argv: readonly string[],
  env: Record<string, string | undefined> = {},
): { ok: true; args: StoryImportArgs; notes: string[] } | { ok: false; message: string } {
  const args: StoryImportArgs = { file: '', dryRun: false, publish: false, by: null, starter: false, force: false };
  const notes: string[] = [];
  const given = new Set(argv.map((arg) => arg.split('=')[0]));
  // first: with --by kept by npm, its address is left behind looking like a second file
  const kept = ['--publish', '--by', '--starter', '--force'].filter((option) => !given.has(option) && keptByNpm(env, option));
  if (kept.length > 0) {
    return {
      ok: false,
      message:
        `npm kept ${kept.join(' ')} for itself (options before "--" are npm's), so nothing was done. ` +
        `Put them after "--": npm run stories:import --workspace api -- <file.json> ${kept.join(' ')} …`,
    };
  }
  if (!given.has('--dry-run') && keptByNpm(env, '--dry-run')) {
    args.dryRun = true;
    notes.push('! npm kept --dry-run for itself (options before "--" are npm\'s); this is a dry run all the same');
  }
  const files: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (Object.hasOwn(SWITCHES, arg)) {
      args[SWITCHES[arg as keyof typeof SWITCHES]] = true;
    } else if (arg === '--by' || arg.startsWith('--by=')) {
      const value = arg === '--by' ? argv[++i] : arg.slice('--by='.length);
      if (!value || value.startsWith('--')) return { ok: false, message: '--by needs the email of the editor who publishes' };
      args.by = value;
    } else if (arg.startsWith('--')) {
      return { ok: false, message: `unknown option ${arg}` };
    } else {
      files.push(arg);
    }
  }
  if (files.length !== 1) {
    return { ok: false, message: files.length === 0 ? 'which file?' : `one file at a time (got ${files.join(', ')})` };
  }
  args.file = files[0]!;
  if (args.publish && !args.by) return { ok: false, message: '--publish needs --by <email>: the editor who publishes' };
  if (args.by && !args.publish) return { ok: false, message: '--by names who publishes, so it goes with --publish' };
  return { ok: true, args, notes };
}

export interface CommandOutput {
  log(line: string): void;
  warn(line: string): void;
  error(line: string): void;
}

/** The hub's cache, when Redis is configured and answers within a few seconds; else null (and a warning). */
async function connectCache(config: AppConfig, out: CommandOutput): Promise<{ cache: Cache; close: () => void } | null> {
  if (!config.REDIS_URL) return null;
  const redis = createRedis(config);
  // the outcome is reported below; an unanswered 'error' event would only add noise
  redis.on('error', () => undefined);
  const ready = await Promise.race([
    new Promise<boolean>((done) => redis.once('ready', () => done(true))),
    new Promise<boolean>((done) => setTimeout(() => done(false), 5_000).unref()),
  ]);
  if (!ready) {
    redis.disconnect();
    out.warn('! Redis could not be reached: the app may show the old list of stories for up to five minutes');
    return null;
  }
  return { cache: new Cache(redis), close: () => redis.disconnect() };
}

/** Run the command; answers the process's exit code (0 done, 1 refused or failed, 2 not understood). */
export async function runStoryImportCommand(
  argv: readonly string[],
  env: Record<string, string | undefined>,
  out: CommandOutput,
): Promise<number> {
  const parsed = parseStoryImportArgs(argv, env);
  if (!parsed.ok) {
    out.error(parsed.message);
    out.error(STORY_IMPORT_USAGE);
    return 2;
  }
  const { args } = parsed;
  for (const note of parsed.notes) out.warn(note);

  let raw: unknown;
  try {
    raw = JSON.parse(await readFile(resolve(args.file), 'utf8'));
  } catch (err) {
    out.error(`${args.file} could not be read: ${(err as Error).message}`);
    return 1;
  }

  const config = loadConfig(env);
  if (!config.DATABASE_URL) {
    out.error('DATABASE_URL is not set.');
    return 1;
  }

  const pool = new pg.Pool({ connectionString: config.DATABASE_URL });
  let connected: { cache: Cache; close: () => void } | null = null;
  try {
    let publishedBy: string | undefined;
    if (args.publish) {
      const editor = await pool.query<{ id: string; roles: string[] }>(
        `SELECT id, roles FROM users WHERE email = $1 AND deleted_at IS NULL AND banned_at IS NULL`,
        [args.by],
      );
      const by = editor.rows[0];
      if (!by || !(await accessOf(pool, by.id, by.roles)).permissions.includes('stories.edit')) {
        out.error(`✗ no editor who may publish stories has the address ${args.by}; nothing imported`);
        return 1;
      }
      publishedBy = by.id;
      if (!args.dryRun) connected = await connectCache(config, out);
    }

    const result = await importStories(pool, raw, {
      dryRun: args.dryRun,
      publish: args.publish,
      publishedBy,
      source: args.starter ? 'starter' : 'admin',
      force: args.force,
      cache: connected?.cache ?? null,
    });

    if (!result.ok) {
      out.error(`✗ ${result.issues.length} problem(s), nothing imported:`);
      for (const issue of result.issues) out.error(`  ${issue.path}: ${issue.message}`);
      return 1;
    }

    for (const warning of result.warnings) out.warn(`! ${warning.path}: ${warning.message}`);
    for (const s of result.stories) {
      out.log(`  ${s.slug}: ${s.outcome}${s.note ? ` (${s.note})` : ''}${s.published ? `, published by ${args.by}` : ''}`);
    }
    const count = (o: string) => result.stories.filter((s) => s.outcome === o).length;
    out.log(
      `✓ ${result.dryRun ? 'would import' : 'imported'}: ${count('created')} new, ${count('updated')} updated, ` +
        `${count('unchanged')} unchanged, ${count('kept')} left as they are` +
        (result.dryRun ? ' (dry run — nothing written)' : ''),
    );
    return 0;
  } finally {
    connected?.close();
    await pool.end();
  }
}
