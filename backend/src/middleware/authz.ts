import { FastifyRequest, FastifyReply } from 'fastify';
import { TypedValues } from 'ydb-sdk';
import { getDriver } from '../db/client';
import { queryRows } from '../db/helpers';
import { requireAuth, JwtPayload } from './auth';

export type Role = 'admin' | 'trainer' | 'athlete';

const ROLES: readonly string[] = ['admin', 'trainer', 'athlete'];

export interface Actor {
  userId: string;
  jwtRole: string;
  role: Role;
  trainerIds: string[];
  activeTrainerIds: string[];
  primaryTrainerId: string | null;
}

declare module 'fastify' {
  interface FastifyRequest {
    actor: Actor | null;
  }
}

function toRole(value: unknown): Role {
  const raw = String(value);
  return ROLES.includes(raw) ? (raw as Role) : 'athlete';
}

export async function loadActor(userId: string, jwtRole: string): Promise<Actor | null> {
  const driver = await getDriver();
  const [userRows, trainerRows] = await Promise.all([
    queryRows(driver, 'SELECT id, role FROM users WHERE id = $uid LIMIT 1;', {
      $uid: TypedValues.utf8(userId),
    }),
    queryRows(driver, 'SELECT id, is_active, created_at FROM trainers WHERE user_id = $uid LIMIT 10;', {
      $uid: TypedValues.utf8(userId),
    }),
  ]);

  if (!userRows.length) return null;

  const sorted = [...trainerRows].sort((a, b) => Number(a.created_at) - Number(b.created_at));
  const trainerIds = sorted.map((row) => String(row.id));
  const activeTrainerIds = sorted.filter((row) => row.is_active === true).map((row) => String(row.id));

  return {
    userId,
    jwtRole,
    role: toRole(userRows[0].role),
    trainerIds,
    activeTrainerIds,
    primaryTrainerId: activeTrainerIds.length > 0 ? activeTrainerIds[0] : null,
  };
}

export function requireActor(allowed: Role[]) {
  return async function actorGuard(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    await requireAuth(request, reply);
    if (reply.sent) return;

    const jwt = request.user as JwtPayload;
    const route = request.routeOptions?.url ?? request.url;
    const actor = await loadActor(jwt.id, String(jwt.role));

    if (!actor) {
      request.log.warn(
        { event: 'auth_user_missing', caller_user_id: jwt.id, jwt_role: jwt.role, route },
        'stale token: user no longer exists'
      );
      reply.status(401).send({
        success: false,
        code: 'AUTH_USER_NOT_FOUND',
        error: 'Сессия устарела. Войдите снова.',
      });
      return;
    }

    request.actor = actor;

    if (!allowed.includes(actor.role)) {
      const stale = actor.role !== actor.jwtRole;
      request.log.warn(
        {
          event: 'role_denied',
          caller_user_id: actor.userId,
          jwt_role: actor.jwtRole,
          db_role: actor.role,
          allowed,
          route,
        },
        'role denied'
      );
      reply.status(403).send({
        success: false,
        code: stale ? 'ROLE_STALE_TOKEN' : 'ROLE_INSUFFICIENT',
        error: stale
          ? 'Ваша роль изменилась. Обновите страницу или войдите снова.'
          : 'Недостаточно прав: нужна роль тренера или администратора.',
      });
    }
  };
}

export type ManageDecision =
  | { ok: true }
  | {
      ok: false;
      status: 403;
      code: 'TRAINER_PROFILE_NOT_LINKED' | 'SESSION_NOT_OWNED';
      error: string;
    };

export function canManageSession(actor: Actor, sessionTrainerId: string): ManageDecision {
  if (actor.role === 'admin') return { ok: true };
  if (actor.trainerIds.includes(sessionTrainerId)) return { ok: true };
  // legacy-only: старые сессии писали user_id в sessions.trainer_id
  if (sessionTrainerId === actor.userId) return { ok: true };

  if (actor.trainerIds.length === 0) {
    return {
      ok: false,
      status: 403,
      code: 'TRAINER_PROFILE_NOT_LINKED',
      error: 'Ваш аккаунт не привязан к профилю тренера. Обратитесь к администратору.',
    };
  }

  return {
    ok: false,
    status: 403,
    code: 'SESSION_NOT_OWNED',
    error: 'Это занятие ведёт другой тренер. Отменить его может владелец или администратор.',
  };
}
