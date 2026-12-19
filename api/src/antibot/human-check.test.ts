/** The gate in front of new lessons, reviews and downloads, on its own. */
import { describe, expect, it } from 'vitest';
import type { FastifyRequest } from 'fastify';
import { humanCheckGate } from './human-check.js';

const asking = (owed: boolean) => humanCheckGate({ requiresChallenge: async () => owed });
const request = (user: Partial<NonNullable<FastifyRequest['user']>> | undefined) => ({ user: user && { id: 'u1', roles: [], emailVerified: true, ...user } }) as FastifyRequest;

describe('humanCheckGate', () => {
  it('holds back an account the scoring asks to show a person is there', async () => {
    await expect(asking(true)(request({}))).rejects.toMatchObject({ code: 'HUMAN_CHECK_REQUIRED', statusCode: 403 });
  });

  it('lets an account that owes nothing through', async () => {
    await expect(asking(false)(request({}))).resolves.toBeUndefined();
  });

  it('never asks a child’s profile, which no ranking shows', async () => {
    await expect(asking(true)(request({ child: true }))).resolves.toBeUndefined();
  });

  it('leaves a request without a session to the route’s own guard', async () => {
    await expect(asking(true)(request(undefined))).resolves.toBeUndefined();
  });
});
