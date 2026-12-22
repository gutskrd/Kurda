import type { FastifyInstance } from 'fastify';
import { zodRoutes } from '../plugins/zod-provider.js';
import { z } from 'zod';
import { APP_VERSION_HEADER, UPDATE_REQUIRED_CODE, parseAppVersionHeader, type AppUpdate } from '@kurda/shared';
import { requireAuth } from '../plugins/auth.js';
import { requireStepUp } from '../admin/routes.js';
import type { AdminTotpService } from '../admin/totp-service.js';
import type { AppVersionService } from './service.js';
import { requirePermission } from '../admin/permissions.js';

/**
 * What an app too old to be used can still reach: host and app health checks, the status it asks while showing the
 * update screen, and session upkeep, so updating never signs anyone out. The admin console is never a phone app.
 */
const OPEN = new Set(['/health', '/metrics', '/version', '/status', '/auth/refresh', '/auth/logout']);

function isOpen(path: string): boolean {
  return OPEN.has(path) || path.startsWith('/admin/');
}

/** What the request's phone app is told about updating: undefined when it named no version, so is not the phone app. */
export async function appUpdateOfRequest(versions: AppVersionService, header: unknown): Promise<AppUpdate | null | undefined> {
  const app = parseAppVersionHeader(header);
  return app ? versions.updateFor(app.platform, app.version) : undefined;
}

/**
 * A phone app older than the oldest allowed version gets 426 UPDATE_REQUIRED with the update to show, on every request
 * but the open ones. Requests that name no version (the website, apps from before the header) are never stopped.
 * Installed after the offline gate, so offline is said first.
 */
export function installAppVersionGate(app: FastifyInstance, versions: AppVersionService): void {
  app.addHook('onRequest', async (req, reply) => {
    const header = req.headers[APP_VERSION_HEADER];
    if (header === undefined) return;
    const at = req.url.indexOf('?');
    if (isOpen(at === -1 ? req.url : req.url.slice(0, at))) return;
    const update = await appUpdateOfRequest(versions, header);
    if (!update?.required) return;
    return reply
      .code(426)
      .header('cache-control', 'no-store')
      .send({ code: UPDATE_REQUIRED_CODE, message: 'This version of Hevalo is too old; update it from the store', update, requestId: req.id });
  });
}

const version = z.string().max(20).nullable();
const rule = z.object({ minimum: version, latest: version });
const settingsBody = z.object({ ios: rule, android: rule });

/** The versions are for superadmins only, since raising the oldest allowed one shuts older apps out; changes are audited. */
export function registerAppVersionRoutes(server: FastifyInstance, versions: AppVersionService, totp: AdminTotpService): void {
  const app = zodRoutes(server);
  const superadmins = [requireAuth, requirePermission('appversion.manage')];

  app.get('/admin/app-versions', { config: { skipValidation: true }, preHandler: superadmins }, async () => versions.state());

  // shutting older apps out is asked again of the person, not only of the session (admin/routes.ts requireStepUp)
  app.put('/admin/app-versions', { schema: { body: settingsBody }, preHandler: [...superadmins, requireStepUp(totp)] }, async (req, reply) => {
    const res = await versions.set(req.user!.id, req.body);
    if (!res.ok) return reply.code(res.status).send({ code: res.code, message: res.message, requestId: req.id });
    return res.state;
  });
}
