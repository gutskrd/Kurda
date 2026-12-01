/**
 * Exports an edition of the Hevalo book for reading on the web: the PDF, each page as a WebP picture 720 and 1440
 * pixels wide (pages/), each page's words as blocks of Kurmanji or of the edition's language (text.json), and a
 * manifest of the edition, its language, pages, sections and chapters (book.json). Each language's edition is written
 * to a folder of its own under the one given, named by the language, and its PDF is named by the language and the
 * edition's date, so a copy cached under an older name is never served for a newer book.
 *
 *   npm run book:export --workspace api -- --out <dir>                  every chapter written so far, in English
 *   npm run book:export --workspace api -- --out <dir> 1 2 3            chapters 1 to 3
 *   npm run book:export --workspace api -- --out <dir> --lang de        the German edition, in <dir>/de
 *
 * The same chapters make the same edition, so exporting an unchanged book changes nothing on the site; the pictures
 * are byte-identical only with the same PDF renderer and WebP encoder, so export each edition on one machine. Nothing
 * is written unless every word a PDF reader finds on a page is among the words read from the press.
 */
import { mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { isLessonLang, LESSON_LANGS } from '@kurda/shared';
import { bookWording } from '../src/books/editions.js';
import { loadRoadBookSources } from '../src/books/sources.js';
import { roadBookCast, roadBookChapters } from '../src/books/road-book.js';
import { PAGE } from '../src/books/sheet.js';
import { bookText, lexiconOf } from './book-export/blocks.js';
import { captureRoadBook, sha256 } from './book-export/capture.js';
import { editionId, pdfFingerprint, placesOf } from './book-export/manifest.js';
import { RENDITIONS, hasPdftocairo, missingWords, rasterize } from './book-export/raster.js';

/** The edition's PDF, by its language and date. */
const pdfFile = (lang: string, date: string): string => `Reya-Kurmanci-Pirtuka-Hevalo-${lang}-${date}.pdf`;

const mb = (bytes: number): string => `${(bytes / 1e6).toFixed(1)} MB`;

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const option = (name: string): string | undefined => {
    const at = args.indexOf(name);
    return at >= 0 ? args[at + 1] : undefined;
  };
  const out = option('--out');
  const lang = option('--lang') ?? 'en';
  const named = new Set(['--out', '--lang'].flatMap((name) => (args.includes(name) ? [args.indexOf(name), args.indexOf(name) + 1] : [])));
  const wanted = args.filter((_, i) => !named.has(i)).map(Number);
  if (!out || !isLessonLang(lang) || wanted.some((n) => !Number.isInteger(n) || n < 1)) {
    console.error(`usage: npm run book:export --workspace api -- --out <dir> [--lang ${LESSON_LANGS.join('|')}] [chapter …]`);
    process.exit(2);
  }
  if (!hasPdftocairo()) {
    console.error('book:export draws the pages with pdftocairo, which is not installed. On Ubuntu: sudo apt-get install poppler-utils; on macOS: brew install poppler.');
    process.exit(1);
  }

  const sources = await loadRoadBookSources();
  const words = bookWording(lang);
  const chapters = roadBookChapters(sources.plan, sources.docs, sources.stories, wanted.length > 0 ? wanted : [...sources.docs.keys()], words);
  const unwritten = wanted.filter((n) => !chapters.some((c) => c.number === n));
  if (unwritten.length > 0) console.warn(`not written yet, so not in this edition: chapter ${unwritten.join(', ')}`);
  if (chapters.length === 0) {
    console.error('none of those chapters is written yet');
    process.exit(1);
  }
  const people = roadBookCast(sources.plan, chapters, words);
  const book = await captureRoadBook({ chapters, people, words, extras: sources.extras });
  const text = bookText(book.runs, book.pages, lexiconOf(chapters, people, words, sources.extras));
  const empty = text.filter((p) => p.blocks.length === 0).map((p) => p.n);
  if (empty.length > 0) throw new Error(`pages without any text: ${empty.join(', ')}`);
  const places = placesOf(book.runs, text, chapters);
  const missing = await missingWords(book.pdf, book.runs, book.pages);
  if (missing.length > 0) {
    throw new Error(`words a PDF reader finds that the export did not read from the press (${missing.length}): ${missing.slice(0, 20).join('; ')}`);
  }

  const dir = join(resolve(out), lang);
  const pagesDir = join(dir, 'pages');
  // the folder is the edition: nothing of an older one may stay in it, its PDF included
  await rm(pagesDir, { recursive: true, force: true });
  await mkdir(pagesDir, { recursive: true });
  for (const old of (await readdir(dir)).filter((f) => f.endsWith('.pdf'))) await rm(join(dir, old));
  const date = new Date().toISOString().slice(0, 10);
  const file = pdfFile(lang, date);
  await writeFile(join(dir, file), book.pdf);
  const images = await rasterize(book.pdf, pagesDir, 1, book.pages);

  const textJson = `${JSON.stringify({ lang, pages: text })}\n`;
  await writeFile(join(dir, 'text.json'), textJson);
  const manifest = {
    edition: editionId(date, textJson, images.map((i) => i.sha256), pdfFingerprint(book.pdf)),
    date,
    lang,
    dir: words.dir,
    title: { ku: 'Rêya Kurmancî', [lang]: words.say('subtitle') },
    pageCount: book.pages,
    pagePt: { w: PAGE.w, h: PAGE.h },
    renditions: [...RENDITIONS],
    pdf: { file, bytes: book.pdf.length, sha256: sha256(book.pdf) },
    sections: places.sections,
    chapters: places.chapters,
  };
  await writeFile(join(dir, 'book.json'), `${JSON.stringify(manifest, null, 2)}\n`);

  console.log(`${dir}: ${lang}, chapters ${chapters.map((c) => c.number).join(', ')}, ${book.pages} pages`);
  console.log(`  PDF ${mb(book.pdf.length)}`);
  for (const width of RENDITIONS) {
    const set = images.filter((i) => i.width === width);
    console.log(`  ${width} px: ${set.length} pages, ${mb(set.reduce((sum, i) => sum + i.bytes, 0))}`);
  }
  console.log(`  edition ${manifest.edition}`);
}

void main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
