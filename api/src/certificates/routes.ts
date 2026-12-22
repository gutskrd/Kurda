/**
 * Road certificates (certificates/service.ts):
 *
 *   GET   /me/certificate                    where the learner stands, and the certificate they hold
 *   POST  /me/certificate                    claim the certificate the road has earned ({ name?, locale? })
 *   PATCH /me/certificate                    correct its name or language ({ name?, locale? }), twice at most
 *   GET   /certificates/:code                anyone: check a number (`HV-…` as printed, or as typed)
 *   GET   /certificates/:code/pdf            anyone holding the number: the certificate to keep or print
 *   GET   /admin/certificates/:code          staff: a certificate with its holder
 *   POST  /admin/certificates/:code/withdraw staff: withdraw a holder's certificates ({ reason })
 *
 * Claiming needs an account of one's own; a guest is asked to make one first. The checking routes are public and
 * limited per address, and a number is far too long to guess; they show a child profile's certificate under its first
 * name and an initial only. A withdrawal is written to the staff audit log like every
 * other staff change (admin/audit-routes.ts), under the certificate's number.
 */
import type { FastifyInstance } from 'fastify';
import { zodRoutes } from '../plugins/zod-provider.js';
import { z } from 'zod';
import { normalizeCertificateCode } from '@kurda/shared';
import { requireAccount } from '../plugins/auth.js';
import { AppError } from '../plugins/errors.js';
import { renderCertificatePdf } from './pdf.js';
import { CertificateService, type CertificateView } from './service.js';
import { requirePermission } from '../admin/permissions.js';

const changeBody = z.object({ name: z.string().max(200).optional(), locale: z.string().max(8).optional() });
const codeParams = z.object({ code: z.string().min(1).max(40) });
const withdrawBody = z.object({ reason: z.string().trim().min(3).max(500) });

/** PDFs made, by number; a certificate never changes, so one made is good until the server restarts. */
const MADE_MAX = 32;

function codeOf(raw: string): string {
  const code = normalizeCertificateCode(raw);
  if (!code) throw new AppError('CERTIFICATE_NOT_FOUND', 404, 'no certificate has that number');
  return code;
}

/** `origin` is the site a certificate's QR code and checking address lead to. */
export function registerCertificateRoutes(server: FastifyInstance, options: { origin: string }): CertificateService {
  const app = zodRoutes(server);
  const certificates = new CertificateService(app.db);
  const made = new Map<string, Promise<Buffer>>();

  app.get('/me/certificate', { preHandler: requireAccount }, async (req) => certificates.standing(req.user!.id));

  app.post(
    '/me/certificate',
    { schema: { body: changeBody }, preHandler: requireAccount, config: { rateLimit: { max: 10, windowMs: 60_000, per: 'user-or-ip' as const } } },
    async (req, reply) => {
      const body = (req.body ?? {}) as z.infer<typeof changeBody>;
      const result = await certificates.claim(req.user!.id, body);
      return reply.code(result.issued ? 201 : 200).send(result);
    },
  );

  app.patch(
    '/me/certificate',
    { schema: { body: changeBody }, preHandler: requireAccount, config: { rateLimit: { max: 10, windowMs: 60_000, per: 'user-or-ip' as const } } },
    async (req) => {
      const body = req.body;
      if (body.name === undefined && body.locale === undefined) throw new AppError('NOTHING_TO_CHANGE', 400, 'send a name or a language');
      return { certificate: await certificates.correct(req.user!.id, body) };
    },
  );

  app.get(
    '/certificates/:code',
    { schema: { params: codeParams }, config: { rateLimit: { max: 30, windowMs: 60_000, per: 'ip' as const } } },
    async (req, reply) => {
      const found = await certificates.check(codeOf(req.params.code));
      if (!found) throw new AppError('CERTIFICATE_NOT_FOUND', 404, 'no certificate has that number');
      // a withdrawal shows at once, and a checking page is never kept by a cache between people
      return reply.header('cache-control', 'no-store').header('x-robots-tag', 'noindex').send(found);
    },
  );

  app.get(
    '/certificates/:code/pdf',
    { schema: { params: codeParams }, config: { rateLimit: { max: 10, windowMs: 60_000, per: 'ip' as const } } },
    async (req, reply) => {
      const found = await certificates.check(codeOf(req.params.code));
      if (!found) throw new AppError('CERTIFICATE_NOT_FOUND', 404, 'no certificate has that number');
      if (found.status === 'withdrawn') throw new AppError('CERTIFICATE_WITHDRAWN', 410, 'this certificate was withdrawn');
      const c = found as CertificateView;
      let pdf = made.get(c.code);
      if (!pdf) {
        pdf = renderCertificatePdf(c, options.origin);
        // a failed PDF is made again next time, not kept
        pdf.catch(() => made.delete(c.code));
        if (made.size >= MADE_MAX) made.delete(made.keys().next().value!);
        made.set(c.code, pdf);
      }
      return reply
        .header('content-type', 'application/pdf')
        .header('content-disposition', `attachment; filename="Bawername-Hevalo-${c.code}.pdf"`)
        .header('cache-control', 'private, max-age=300')
        .header('x-robots-tag', 'noindex')
        .send(await pdf);
    },
  );

  const staff = requirePermission('certificates.manage');

  app.get('/admin/certificates/:code', { schema: { params: codeParams }, preHandler: staff }, async (req) => {
    const found = await certificates.lookup(codeOf(req.params.code));
    if (!found) throw new AppError('CERTIFICATE_NOT_FOUND', 404, 'no certificate has that number');
    return found;
  });

  app.post('/admin/certificates/:code/withdraw', { schema: { params: codeParams, body: withdrawBody }, preHandler: staff }, async (req) => {
    const code = codeOf(req.params.code);
    const { reason } = req.body;
    const withdrawn = await certificates.withdraw(app.db, code, req.user!.id, reason);
    if (withdrawn === 0 && !(await certificates.lookup(code))) throw new AppError('CERTIFICATE_NOT_FOUND', 404, 'no certificate has that number');
    made.clear();
    return { withdrawn };
  });

  return certificates;
}
