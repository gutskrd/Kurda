import { LogController, type FastifyReply, type FastifyRequest } from 'fastify';

/**
 * One line for each request, once it is answered: what was asked, what came of it and how long it took. Fastify writes one
 * as it arrives and another as it ends. The host drops what a server writes above so many lines a minute, the security
 * log's with the rest, so half the lines leave room for twice the people.
 */
export class OneLineLog extends LogController {
  override incomingRequest(): void {}

  override requestCompleted(err: Error | null | undefined, req: FastifyRequest, reply: FastifyReply): void {
    const line = { req, res: reply, responseTime: Math.round(reply.elapsedTime) };
    if (err) reply.log.error({ ...line, err }, 'request errored');
    else reply.log.info(line, 'request completed');
  }
}
