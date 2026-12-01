/**
 * The book's route by language (routes.ts), on an app with chapter 1 online and no database: the edition asked for is
 * printed in its language and named so, any other language is English, and each edition is made once.
 */
import Fastify, { type FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { setupValidation } from '../plugins/validation.js';
import { registerBookRoutes } from './routes.js';

let app: FastifyInstance;

beforeAll(async () => {
  app = Fastify();
  setupValidation(app);
  registerBookRoutes(app, { online: async () => [1] });
  await app.ready();
});

afterAll(async () => {
  await app.close();
});

/** The language a PDF says it is in. */
const langOf = (pdf: Buffer): string | undefined => /\/Lang \(([^)]*)\)/.exec(pdf.toString('latin1'))?.[1];

describe('the book in a language', () => {
  it('prints the edition asked for, and names the file by its language', async () => {
    const de = await app.inject({ method: 'GET', url: '/books/road.pdf?chapter=1&lang=de' });
    expect(de.statusCode).toBe(200);
    expect(de.headers['content-disposition']).toBe('attachment; filename="Reya-Kurmanci-Bes-1-de.pdf"');
    expect(langOf(de.rawPayload)).toBe('de');
    // the whole book, which is chapter 1 alone while it is the only one online
    const ar = await app.inject({ method: 'GET', url: '/books/road.pdf?lang=ar' });
    expect(ar.headers['content-disposition']).toBe('attachment; filename="Reya-Kurmanci-Bes-1-ar.pdf"');
    expect(langOf(ar.rawPayload)).toBe('ar');
    // a book written right to left asks a reader to show its spreads from the right
    expect(ar.rawPayload.toString('latin1')).toMatch(/\/Direction \/R2L/);
  }, 60_000);

  it('prints English for a language lessons are not taught in, or none, under the name it always had', async () => {
    for (const url of ['/books/road.pdf?chapter=1', '/books/road.pdf?chapter=1&lang=xx', '/books/road.pdf?chapter=1&lang=ku']) {
      const en = await app.inject({ method: 'GET', url });
      expect(en.statusCode, url).toBe(200);
      expect(en.headers['content-disposition'], url).toBe('attachment; filename="Reya-Kurmanci-Bes-1.pdf"');
      expect(langOf(en.rawPayload), url).toBe('en');
    }
  }, 60_000);

  it('makes each edition once, and keeps the languages apart', async () => {
    const [a, b, c] = await Promise.all(['de', 'de', 'en'].map((lang) => app.inject({ method: 'GET', url: `/books/road.pdf?chapter=1&lang=${lang}` })));
    expect(a!.rawPayload.equals(b!.rawPayload)).toBe(true);
    expect(a!.rawPayload.equals(c!.rawPayload)).toBe(false);
  }, 60_000);
});
