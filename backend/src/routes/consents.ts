import { FastifyInstance } from 'fastify';
import { getDriver } from '../db/client';
import { requireAuth } from '../middleware/auth';
import { contextFromRequest, processGrantWithdraw, verifySubjectOwnership } from '../services/consents';

const consentActionOpts = {
  preHandler: requireAuth,
  config: { rateLimit: { max: 30, timeWindow: '1 minute' } },
  schema: {
    body: {
      type: 'object',
      required: ['code', 'subject_key', 'action'],
      properties: {
        code: { type: 'string', maxLength: 64 },
        subject_key: { type: 'string', maxLength: 64 },
        action: { type: 'string', enum: ['grant', 'withdraw'] },
        version: { type: ['string', 'null'], maxLength: 32 },
      },
    },
  },
};

export async function consentRoutes(app: FastifyInstance): Promise<void> {
  app.post('/', consentActionOpts, async (request, reply) => {
    const { code, subject_key, action, version } = request.body as {
      code: string;
      subject_key: string;
      action: 'grant' | 'withdraw';
      version?: string | null;
    };

    const driver = await getDriver();

    const owns = await verifySubjectOwnership(driver, request.user.id, subject_key);
    if (!owns) {
      return reply.status(403).send({ success: false, error: 'Not authorized for this subject_key' });
    }

    const actorKind = subject_key.startsWith('fm:') ? 'legal_representative' : 'self';
    const context = contextFromRequest(request, request.user.id, actorKind, 'web_profile');
    const result = await processGrantWithdraw(driver, { code, subjectKey: subject_key, action, version }, context, Date.now());
    if (!result.ok) {
      return reply.status(result.error.status).send(result.error.body);
    }

    return reply.send({ success: true, data: { action, skipped: result.skipped } });
  });
}
