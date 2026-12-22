/**
 * Who may record from the studio, and which lines. Listening, recording and removing takes are separate permissions
 * (shared staff-permissions.ts); recording and removing may be limited to some voices, and then only lines of those
 * voices may be stored or removed, never a phrase no lesson uses. Every check is here on the server; the console only
 * hides what it would refuse. One people service per app is shared by the people and upload routes, so the script is
 * built at most once a minute.
 */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { VoicePermission } from '@kurda/shared';
import { requestAccess, voicesFor } from '../admin/permissions.js';
import { AppError } from '../plugins/errors.js';
import type { LineStore } from './script.js';
import { RecordingPeopleService, type RecordingPeopleOptions } from './service.js';

const services = new WeakMap<FastifyInstance, RecordingPeopleService>();

/** The app's people service, made on first use; only the first call's `options` count. */
export function recordingPeople(app: FastifyInstance, options?: RecordingPeopleOptions): RecordingPeopleService {
  let service = services.get(app);
  if (!service) {
    service = new RecordingPeopleService(app.db, options);
    services.set(app, service);
  }
  return service;
}

/** The voices whose lines this request may see in the studio: null for all, which listening to recordings gives. */
export async function visibleVoices(req: FastifyRequest): Promise<readonly string[] | null> {
  if ((await requestAccess(req)).permissions.includes('audio.listen')) return null;
  return voicesFor(req, 'audio.record');
}

/** Refuses a take or a removal outside the voices the request's permission covers, before anything is stored or removed. */
export async function assertMayRecord(req: FastifyRequest, store: LineStore, key: string, permission: VoicePermission = 'audio.record'): Promise<void> {
  const voices = await voicesFor(req, permission);
  if (voices === null) return;
  if (await recordingPeople(req.server).lineOfVoices(store, key, voices)) return;
  const verb = permission === 'audio.remove' ? 'remove' : 'record';
  throw new AppError('NOT_YOUR_LINE', 403, `this line is not one of the voices you may ${verb}`);
}
