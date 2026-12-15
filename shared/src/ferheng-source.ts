/**
 * Where the Kurdish Wiktionary extraction is published (about 105 letter-bucketed JSON files and an `index.json` manifest)
 * and how to read it, so the command line and the admin read it alike. The data is licensed CC BY-SA 4.0 and GFDL, and
 * needs attribution wherever the dictionary is shown (docs/admin/dictionary-import.md).
 */
import type { Chunk, SourceEntry } from './ferheng.js';

const BASE = 'https://raw.githubusercontent.com/kurdish-tech/ferheng/main/public/data';

/** Their directory to the dialect we store. */
export const FERHENG_LANGS: Record<string, string> = { ku: 'kurmanji', sor: 'sorani', zza: 'zazaki' };

export interface Manifest {
  /** how many words the source says it has, for the progress line */
  totalWords: number | null;
  files: Chunk[];
}

interface RawManifest {
  total_words?: number;
  letters: Record<string, Chunk[]>;
}

/** Reads one file at a time; injectable so tests stay off the network and can run against a handful of words. */
export interface FerhengSource {
  manifest(lang: string): Promise<Manifest>;
  chunk(lang: string, file: string): Promise<SourceEntry[]>;
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** Rate limits and the host's own errors usually pass within seconds; anything else will fail the same way again. */
const passing = (status: number): boolean => status === 429 || status >= 500;

/** The wait the host asks for, when it asks in seconds, kept under a minute so a build cannot stall on it. */
function askedWait(res: Response): number | null {
  const seconds = Number(res.headers.get('retry-after'));
  return Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds, 60) * 1000 : null;
}

/**
 * Reads one file, trying again a few times when the host is briefly unavailable, because a build reads about a hundred
 * of them and one refused request would otherwise fail the whole deploy. Each request has a time limit so a stalled
 * connection fails and retries instead of holding the build.
 */
export async function getJson<T>(url: string, wait: (ms: number) => Promise<void> = sleep, attempts = 4): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    const backoff = 2000 * 2 ** (attempt - 1);
    let res: Response;
    try {
      res = await fetch(url, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(30_000) });
    } catch (err) {
      if (attempt >= attempts) throw err;
      await wait(backoff);
      continue;
    }
    if (res.ok) return (await res.json()) as T;
    await res.body?.cancel();
    if (!passing(res.status) || attempt >= attempts) throw new Error(`${res.status} ${res.statusText} for ${url}`);
    await wait(askedWait(res) ?? backoff);
  }
}

export const publishedFerheng: FerhengSource = {
  async manifest(lang) {
    const raw = await getJson<RawManifest>(`${BASE}/${lang}/index.json`);
    return {
      totalWords: raw.total_words ?? null,
      // The manifest groups files by letter; the import cares only about the order.
      files: Object.values(raw.letters).flat(),
    };
  },
  chunk(lang, file) {
    return getJson<SourceEntry[]>(`${BASE}/${lang}/${file}`);
  },
};
