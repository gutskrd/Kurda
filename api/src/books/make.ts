/**
 * One edition of the book made from its sources, in place or in a worker thread. The server makes it in a worker, since
 * drawing and setting a whole book takes seconds that would otherwise hold up every other request.
 */
import { Worker } from 'node:worker_threads';
import type { LessonLang } from '@kurda/shared';
import { bookWording } from './editions.js';
import { renderRoadBook } from './pdf.js';
import { roadBookCast, roadBookChapters } from './road-book.js';
import { loadRoadBookSources } from './sources.js';

/** Makes a book: the edition in a language holding the chapters given. */
export type MakeRoadBook = (lang: LessonLang, chapters: readonly number[]) => Promise<Buffer>;

/** The edition in `lang` holding `chapters`, made here. */
export const makeRoadBook: MakeRoadBook = async (lang, chapters) => {
  const sources = await loadRoadBookSources();
  const words = bookWording(lang);
  const outline = roadBookChapters(sources.plan, sources.docs, sources.stories, chapters, words);
  return renderRoadBook({ chapters: outline, people: roadBookCast(sources.plan, outline, words), words, extras: sources.extras });
};

/** A worker still busy after this long is stopped, and the book counts as failed. */
const WORKER_MS = 120_000;

/**
 * The same edition made in a worker thread, which ends once the book is sent back. The worker reads this TypeScript
 * through the loader the server runs on; `execArgv` names that loader for a process started without it.
 */
export function makeRoadBookInWorker(lang: LessonLang, chapters: readonly number[], execArgv?: string[]): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./make-worker.ts', import.meta.url), { workerData: { lang, chapters: [...chapters] }, ...(execArgv ? { execArgv } : {}) });
    const timer = setTimeout(() => {
      reject(new Error('the book took too long to make'));
      void worker.terminate();
    }, WORKER_MS);
    worker.once('message', (bytes: Uint8Array) => {
      clearTimeout(timer);
      resolve(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength));
      void worker.terminate();
    });
    worker.once('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    // Ending before it answered is a failure; ending after is the worker being let go.
    worker.once('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`the book's worker ended (${code}) before the book was made`));
    });
  });
}

/** Whether this process runs TypeScript through the loader, as the server does, so a worker can too. */
export const workersReadSource = (): boolean => process.execArgv.some((arg) => arg.includes('tsx'));
