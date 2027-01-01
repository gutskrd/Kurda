/**
 * node far.mjs <port> <the server's port> <ms>: hands on what the phone and the practice server say to each other, each
 * word that many ms later. The server stands on the same machine, so without this it answers sooner than any real one.
 */
import { connect, createServer } from 'node:net';

const [port, server, ms] = process.argv.slice(2).map(Number);

function handOn(from, to) {
  from.setNoDelay(true);
  from.on('data', (words) => setTimeout(() => to.writable && to.write(words), ms));
  from.on('end', () => setTimeout(() => to.end(), ms));
  from.on('error', () => to.destroy());
}

createServer({ allowHalfOpen: true }, (phone) => {
  const there = connect({ port: server, host: '127.0.0.1', allowHalfOpen: true });
  handOn(phone, there);
  handOn(there, phone);
}).listen(port, '127.0.0.1');
