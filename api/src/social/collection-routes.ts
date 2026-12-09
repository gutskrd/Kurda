import type { FastifyInstance } from 'fastify';
import { zodRoutes } from '../plugins/zod-provider.js';
import { z } from 'zod';
import { lowerUuid } from '../http/ids.js';
import { CollectionService } from './collection.js';
import type { SocialService } from './service.js';

/** A profile's collection: the icons they own and the gifts they were given (social/collection.ts). */
export function registerCollectionRoutes(server: FastifyInstance, social: Pick<SocialService, 'access'>): void {
  const app = zodRoutes(server);
  const collection = new CollectionService(app.db, social);
  const publicUrl = (key: string): string | null => (app.storage ? app.storage.publicUrl(key) : null);

  /**
   * What the profile's collection sheet shows besides badges. Readable signed out, as the profile is, and gated the
   * same way; each giver is named only as the reader may see them, and what was sent is the owner's alone.
   */
  app.get('/users/:id/collection', { schema: { params: z.object({ id: lowerUuid() }) } }, async (req) =>
    collection.collection(req.user?.id ?? null, req.params.id, publicUrl),
  );
}
