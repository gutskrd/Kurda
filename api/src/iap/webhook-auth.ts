import { createHash, timingSafeEqual } from 'node:crypto';
import type { IapPlatform } from './verifier.js';

/**
 * Store webhook authentication: refund webhooks are checked against a shared secret in constant time. Store
 * signature verification would plug in behind `WebhookVerifier`, with the shared secret kept as the fallback. See
 * docs/security/payment-security-review.md for the threat model.
 */
export interface WebhookVerifier {
  verify(platform: IapPlatform, headers: Record<string, unknown>): boolean;
}

/**
 * Constant-time string compare. Both sides are hashed to digests of one length first, so the time taken shows neither
 * the secret's length nor how much of it a guess matched.
 */
export function safeEqual(a: string, b: string): boolean {
  const digest = (s: string): Buffer => createHash('sha256').update(s, 'utf8').digest();
  return timingSafeEqual(digest(a), digest(b));
}

/**
 * Shared-secret verifier: the `x-iap-secret` header must match the configured secret in constant time. False when no
 * secret is configured, so the endpoint fails closed.
 */
export class SharedSecretWebhookVerifier implements WebhookVerifier {
  constructor(private readonly secret: string | undefined) {}

  verify(_platform: IapPlatform, headers: Record<string, unknown>): boolean {
    if (!this.secret) return false;
    const provided = headers['x-iap-secret'];
    return typeof provided === 'string' && safeEqual(provided, this.secret);
  }
}
