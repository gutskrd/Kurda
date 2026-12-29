import { Readable, Writable } from 'node:stream';
import Fastify from 'fastify';
import { describe, expect, it } from 'vitest';
import { LOG_SERIALIZERS } from './redact.js';
import { OneLineLog } from './request-log.js';

interface Line {
  level: number;
  msg: string;
  reqId?: string;
  req?: { method: string; url: string };
  res?: { statusCode: number };
  responseTime?: number;
  err?: { message: string };
}

function served() {
  const lines: Line[] = [];
  const stream = new Writable({
    write(chunk: Buffer, _encoding, done) {
      lines.push(JSON.parse(chunk.toString()) as Line);
      done();
    },
  });
  const app = Fastify({ logger: { level: 'info', stream, serializers: LOG_SERIALIZERS }, logController: new OneLineLog() });
  app.get('/ok', async () => ({ ok: true }));
  app.get('/quiet', { logLevel: 'warn' }, async () => ({ ok: true }));
  app.get('/broken', async () => Readable.from((async function* () { yield 'a'; throw new Error('storage went away'); })()));
  return { app, lines };
}

describe('the request log', () => {
  it('is one line a request, with what was asked, what came of it and how long it took', async () => {
    const { app, lines } = served();
    await app.inject('/ok?ticket=one-time');
    await app.inject('/nowhere');
    const [ok, lost] = lines.filter((line) => line.req);
    expect(ok).toMatchObject({ level: 30, msg: 'request completed', req: { method: 'GET', url: '/ok?ticket=[redacted]' }, res: { statusCode: 200 } });
    expect(ok!.reqId).toBeTruthy();
    expect(Number.isInteger(ok!.responseTime)).toBe(true);
    expect(lost).toMatchObject({ res: { statusCode: 404 } });
    expect(lines.filter((line) => line.msg === 'incoming request')).toEqual([]);
    await app.close();
  });

  it('says nothing of a route that asked to be quiet', async () => {
    const { app, lines } = served();
    await app.inject('/quiet');
    expect(lines).toEqual([]);
    await app.close();
  });

  it('still tells of an answer that broke off', async () => {
    const { app, lines } = served();
    await app.inject('/broken').catch(() => undefined);
    expect(lines.some((line) => line.err?.message === 'storage went away')).toBe(true);
    await app.close();
  });
});
