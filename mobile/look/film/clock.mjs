/**
 * The film's clock, at port 4571. A flow asks it for `/<ms>/<name>` and gets its answer that much later: the time a page is
 * left to be looked at. When each was asked for and answered goes into the file named, so the film is cut where it says.
 */
import { appendFileSync } from 'node:fs';
import { createServer } from 'node:http';

const file = process.argv[2];
createServer((req, res) => {
  const [, ms, ...name] = decodeURIComponent(req.url).split('/');
  const said = (what) => appendFileSync(file, `${Date.now()} ${what} ${name.join('/')}\n`);
  said('from');
  setTimeout(() => {
    said('to');
    res.end('ok');
  }, Math.min(Number(ms) || 0, 60_000));
}).listen(4571, '127.0.0.1');
