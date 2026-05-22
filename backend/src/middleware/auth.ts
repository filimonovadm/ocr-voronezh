import { FastifyRequest, FastifyReply } from 'fastify';

export interface JwtPayload {
  id: string;
  email: string;
  role: string;
}

declare module '@fastify/jwt' {
  interface FastifyJWT {
    user: JwtPayload;
  }
}

function extractToken(request: FastifyRequest): string | null {
  const xAuthToken = request.headers['x-auth-token'];
  if (xAuthToken && typeof xAuthToken === 'string') return xAuthToken;
  const auth = request.headers['authorization'];
  if (auth && auth.startsWith('Bearer ')) return auth.slice(7);
  return null;
}

export async function requireAuth(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  try {
    const token = extractToken(request);
    if (!token) throw new Error('No token');
    const payload = request.server.jwt.verify<JwtPayload>(token);
    request.user = payload;
  } catch {
    reply.status(401).send({ success: false, error: 'Unauthorized' });
  }
}

export async function requireAdmin(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  await requireAuth(request, reply);
  if (reply.sent) return;
  const payload = request.user as JwtPayload;
  if (payload.role !== 'admin') {
    reply.status(403).send({ success: false, error: 'Forbidden' });
  }
}
