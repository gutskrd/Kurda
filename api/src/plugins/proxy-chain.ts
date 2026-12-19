import type { FastifyRequest } from 'fastify';
import type { AppConfig } from '../config/env.js';
import { isCloudflareAddress } from '../net/cloudflare.js';
import { forwardedEntries, type ResolvedClientIp } from '../net/client-ip.js';
import { parseIp } from '../net/ip.js';
import { isPublicAddress } from '../net/outbound.js';

/** Enough of the header to see its shape; a padded one is not worth a long line. */
const MAX_LOGGED_HEADER = 300;

/**
 * An address as this line may show it: a proxy's (private, loopback or Cloudflare's) as it is, any other public
 * address masked, since that may be a visitor's and personal data never reaches log storage.
 */
export function shownAddress(address: string | undefined): string {
  const ip = parseIp(address);
  if (!ip) return '[unreadable]';
  return isCloudflareAddress(ip) || !isPublicAddress(ip.text) ? ip.text : '[public address]';
}

/**
 * Logs once per process, at info, what the proxy chain looks like and how the client's address was read, from the
 * first request carrying X-Forwarded-For (the platform's health check comes from 127.0.0.1 without one). Which
 * proxies to trust is a property of the deployment, and trusting a publicly reachable address is the dangerous
 * mistake, so this shows the real chain, with every address that could be a visitor's masked (`shownAddress`):
 * - `socket`: the address `TRUST_PROXY` must cover (a private one behind the platform's balancer);
 * - `edge`: the first hop no trusted proxy vouches for, a Cloudflare address behind Cloudflare;
 * - `rule`: `cf-connecting-ip` or `xff-left-of-edge` when the edge is Cloudflare's, `edge` otherwise;
 * - `resolvedIsSocket`: whether every rate limit, lockout and risk score keys on the socket's address.
 * `rule` of `edge` with a Cloudflare `edge` means everyone through that edge is one caller; `resolvedIsSocket` with a
 * non-empty `forwardedFor` means the list misses the proxy and every caller is one caller.
 */
export function proxyChainLogger(config: AppConfig): (req: FastifyRequest, resolved: ResolvedClientIp) => void {
  let logged = false;
  return (req, resolved) => {
    if (logged) return;
    const forwardedFor = req.headers['x-forwarded-for'];
    if (!forwardedFor || forwardedFor.length === 0) return;
    logged = true;
    const chain = forwardedEntries(Array.isArray(forwardedFor) ? forwardedFor.join(', ') : forwardedFor)
      .map(shownAddress)
      .join(', ');
    const socket = req.socket.remoteAddress;
    req.log.info(
      {
        trustProxy: config.TRUST_PROXY,
        cloudflare: config.CLOUDFLARE_CLIENT_IP,
        socket: shownAddress(socket),
        // the right-hand end is what the proxies wrote
        forwardedFor: chain.length > MAX_LOGGED_HEADER ? `…${chain.slice(-MAX_LOGGED_HEADER)}` : chain,
        cfConnectingIp: req.headers['cf-connecting-ip'] !== undefined,
        // whether the platform's edge says which country a visitor is in, which closing a country relies on (shared/src/regions.ts)
        cfIpCountry: req.headers['cf-ipcountry'] !== undefined,
        // whether it also says which state, which spares the apps asking the website's edge (shared/src/country-rules.ts)
        cfRegionCode: req.headers['cf-region-code'] !== undefined,
        edge: shownAddress(resolved.edge),
        rule: resolved.rule,
        resolvedIsSocket: parseIp(socket)?.text === resolved.ip,
      },
      'client address on the first proxied request — rule says where it was read from; edge on a Cloudflare address means every caller through that edge is one caller',
    );
  };
}
