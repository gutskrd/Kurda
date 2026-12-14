/** The worker thread that makes one edition of the book (make.ts) and sends its bytes back. */
import { parentPort, workerData } from 'node:worker_threads';
import type { LessonLang } from '@kurda/shared';
import { makeRoadBook } from './make.js';

const { lang, chapters } = workerData as { lang: LessonLang; chapters: number[] };
const pdf = await makeRoadBook(lang, chapters);
// A copy of its own, so its memory can be handed over rather than copied again.
const bytes = new Uint8Array(pdf);
parentPort?.postMessage(bytes, [bytes.buffer]);
