import type { FastifyInstance } from 'fastify';
import type { AppConfig } from '../config/env.js';
import { resolveClientIp } from '../net/client-ip.js';
import { proxyChainLogger } from './proxy-chain.js';

/** Requests whose address was read past a Cloudflare edge, so other headers that edge sets can be believed. */
const viaCloudflare = new WeakSet<object>();

/** Whether the request came through a trusted Cloudflare edge; only then is a header it sets (the visitor's country) its own. */
export function cameThroughCloudflare(req: object): boolean {
  return viaCloudflare.has(req);
}

/** A country as Cloudflare names it, or null; `XX` and `T1` (unknown, Tor) are kept, since they say something too. */
function countryOf(header: unknown): string | null {
  return typeof header === 'string' && /^[A-Z0-9]{2}$/.test(header) ? header : null;
}

/** The visitor's country past a trusted Cloudflare edge, or null: what the security log may record as theirs. */
export function trustedCountry(req: { headers: Record<string, unknown> }): string | null {
  return cameThroughCloudflare(req) ? countryOf(req.headers['cf-ipcountry']) : null;
}

/**
 * The visitor's country as the platform's edge stamped it, or null. Only for where Hevalo is offered (shared/src/regions.ts):
 * a forged value can only shut its sender out, or let them in as a VPN would, so it needs no trusted edge.
 */
export function edgeCountry(req: { headers: Record<string, unknown> }): string | null {
  return countryOf(req.headers['cf-ipcountry']);
}

/**
 * The visitor's state within their country (the ISO 3166-2 part after the country, as in 'TN'), where the platform's
 * edge adds it, or null. Trusted no more than `edgeCountry`, and for the same reason.
 */
export function edgeRegion(req: { headers: Record<string, unknown> }): string | null {
  const header = req.headers['cf-region-code'];
  return typeof header === 'string' && /^[A-Z0-9]{1,3}$/.test(header) ? header : null;
}

/**
 * Resolves the client's address once and makes `req.ip` say it, so the rate limiter, login lockout, captcha check,
 * risk scoring, copyright form limit and network sightings all agree. Must be the first `onRequest` hook, ahead of the
 * rate limiter. The trusted hops are exactly fastify's `TRUST_PROXY` walk (`req.ips`); this only adds reading past a
 * Cloudflare edge (net/client-ip.ts) unless `CLOUDFLARE_CLIENT_IP=off`. `req.ip` and `req.ips` are set together, and
 * headers stay as received. No request log line carries the address (observability/redact.ts).
 */
export function setupClientIp(app: FastifyInstance, config: AppConfig): void {
  const cloudflare = config.CLOUDFLARE_CLIENT_IP !== 'off';
  const logChain = proxyChainLogger(config);
  app.addHook('onRequest', async (req) => {
    const socket = req.socket.remoteAddress;
    if (!socket) return; // the connection is already gone
    // Fastify's walk under TRUST_PROXY: the socket, the trusted hops, then the first untrusted one.
    const walked = req.ips ?? [socket];
    const trustedHops = walked.length - 1;
    const resolved = resolveClientIp({
      socket,
      forwardedFor: req.headers['x-forwarded-for'],
      cfConnectingIp: req.headers['cf-connecting-ip'],
      trusted: (address, hop) => hop < trustedHops && walked[hop]?.trim() === address,
      cloudflare,
    });
    Object.defineProperties(req, {
      ip: { value: resolved.ip, enumerable: true, configurable: true },
      ips: { value: resolved.chain, enumerable: true, configurable: true },
    });
    if (resolved.rule !== 'edge') viaCloudflare.add(req);
    logChain(req, resolved);
  });
}
