/**
 * Keeps the practice people's pictures in memory, in the shape the server expects of its picture storage. It listens on
 * this machine only and forgets everything when it stops.
 */
import { createServer } from 'node:http';

const kept = new Map();
const HEAD = { 'access-control-allow-origin': '*', etag: '"practice"' };

/** The bytes of an upload, without the lengths and checksums it is wrapped in when it is sent in pieces. */
function unwrapped(body, headers) {
  if (!/aws-chunked|STREAMING/.test(`${headers['content-encoding']} ${headers['x-amz-content-sha256']}`)) return body;
  const pieces = [];
  for (let at = 0; ; ) {
    const end = body.indexOf('\r\n', at);
    const length = parseInt(body.toString('latin1', at, end).split(';')[0], 16);
    if (!length) return Buffer.concat(pieces);
    pieces.push(body.subarray(end + 2, end + 2 + length));
    at = end + 2 + length + 2;
  }
}

async function answer(req, res) {
  const key = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  if (req.method === 'PUT') {
    const from = req.headers['x-amz-copy-source'];
    const parts = [];
    for await (const part of req) parts.push(part);
    if (from) kept.set(key, kept.get(`/${decodeURIComponent(from).replace(/^\//, '')}`));
    else kept.set(key, { body: unwrapped(Buffer.concat(parts), req.headers), type: req.headers['content-type'] ?? 'application/octet-stream' });
    res.writeHead(200, HEAD).end(from ? '<CopyObjectResult><ETag>"practice"</ETag></CopyObjectResult>' : undefined);
    return;
  }
  if (req.method === 'DELETE') {
    kept.delete(key);
    res.writeHead(204, HEAD).end();
    return;
  }
  const file = kept.get(key);
  if (!file) {
    res.writeHead(404, HEAD).end();
    return;
  }
  // An iPhone plays a recording only from a server that hands it out in the parts it asks for.
  const [, from, to] = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '') ?? [];
  const last = Math.min(Number(to || Infinity), file.body.length - 1);
  const part = from === undefined || Number(from) > last ? file.body : file.body.subarray(Number(from), last + 1);
  const cut = part === file.body ? {} : { 'content-range': `bytes ${from}-${last}/${file.body.length}` };
  const status = part === file.body ? 200 : 206;
  res.writeHead(status, { ...HEAD, ...cut, 'accept-ranges': 'bytes', 'content-type': file.type, 'content-length': part.length }).end(req.method === 'HEAD' ? undefined : part);
}

// An app closed in the middle of an upload breaks that upload off, and only that one.
createServer((req, res) => {
  answer(req, res).catch((error) => {
    console.error(req.method, req.url, error.message);
    if (!res.headersSent) res.writeHead(400, HEAD);
    res.end();
  });
}).listen(Number(process.env.LOOK_STORE_PORT ?? 9455), '127.0.0.1');
