import type { FastifyInstance, FastifyTypeProvider, RawReplyDefaultExpression, RawRequestDefaultExpression, RawServerDefault, FastifyBaseLogger } from 'fastify';
import type { input, output, ZodType } from 'zod';

/**
 * Route handlers read `req.body`, `req.params` and `req.query` typed from the zod schemas the route declares, which the
 * validator compiler (validation.ts) has already applied, so a handler's types cannot drift from what was checked.
 */
export interface ZodTypeProvider extends FastifyTypeProvider {
  readonly validator: this['schema'] extends ZodType ? output<this['schema']> : unknown;
  readonly serializer: this['schema'] extends ZodType ? input<this['schema']> : unknown;
}

/** The app as route modules use it: the same instance, with request parts typed from their schemas. */
export type ZodApp = FastifyInstance<RawServerDefault, RawRequestDefaultExpression, RawReplyDefaultExpression, FastifyBaseLogger, ZodTypeProvider>;

/** The app with request parts typed from their schemas; a type-level view, the instance is unchanged. */
export function zodRoutes(app: FastifyInstance): ZodApp {
  return app.withTypeProvider<ZodTypeProvider>();
}
