import { randomUUID } from 'node:crypto';
import { FastifyRequest } from 'fastify';
import { Driver, TableSession, TypedValues, Ydb } from 'ydb-sdk';
import { optStr } from '../db/params';
import { execQuery, queryRows } from '../db/helpers';
import { LEGAL_DOCUMENTS } from '../legal/documents.generated';

type IParams = Record<string, Ydb.ITypedValue>;
type LegalDocument = (typeof LEGAL_DOCUMENTS)[number];

export type ActorKind = 'self' | 'legal_representative' | 'guest' | 'operator';
export type Channel =
  | 'web_register'
  | 'web_profile'
  | 'web_guest_booking'
  | 'web_family_add'
  | 'oauth_google'
  | 'email'
  | 'paper';
export type ConsentActionType = 'grant' | 'withdraw';

const FIVE_YEARS_MS = 5 * 365 * 24 * 60 * 60 * 1000;
const USER_AGENT_MAX_LEN = 256;

export interface ConsentAcceptance {
  code: string;
  version: string;
  accepted: boolean;
}

export interface ConsentEventContext {
  actorUserId: string | null;
  actorKind: ActorKind;
  channel: Channel;
  ip: string | null;
  userAgent: string | null;
  sourceRef?: string | null;
}

export interface ConsentRow {
  subjectKey: string;
  consentType: string;
  action: ConsentActionType;
  docCode: string;
  docVersion: string;
  docHash: string;
  eventAt: number;
  eventId: string;
  expiresAt: number;
  context: ConsentEventContext;
}

export interface CurrentConsent {
  subjectKey: string;
  consentType: string;
  action: ConsentActionType;
  docCode: string;
  docVersion: string;
  eventAt: number;
  eventId: string;
  expiresAt: number;
}

export interface RecordConsentsError {
  status: 400 | 409;
  body: { success: false; error: string; code?: string };
}

/** Phone normalization is the single shared implementation — every subject_key derived from a
 *  phone number (guest bookings, future re-registration) MUST go through this so keys don't
 *  drift apart between call sites. */
export function normalizePhone(raw: string): string {
  const digitsOnly = raw.replace(/\D/g, '');
  const withoutLeadingEight =
    digitsOnly.startsWith('8') && digitsOnly.length === 11 ? `7${digitsOnly.slice(1)}` : digitsOnly;
  const withLeadingSeven = withoutLeadingEight.startsWith('7') ? withoutLeadingEight : `7${withoutLeadingEight}`;
  return `+7${withLeadingSeven.slice(-10)}`;
}

export function userSubjectKey(userId: string): string {
  return `u:${userId}`;
}

export function familyMemberSubjectKey(familyMemberId: string): string {
  return `fm:${familyMemberId}`;
}

export function phoneSubjectKey(rawPhone: string): string {
  return `ph:${normalizePhone(rawPhone)}`;
}

export function isConsentEnforced(): boolean {
  return process.env.CONSENT_ENFORCE === 'true';
}

export function getRequiredDocs(): LegalDocument[] {
  return LEGAL_DOCUMENTS.filter((doc) => doc.required);
}

/** Returns the first required doc not present as `{code, accepted:true}` in the acceptance array,
 *  or null if all required docs are satisfied. Caller decides whether to act on this (gated by
 *  CONSENT_ENFORCE at the call site). */
export function findMissingRequiredConsent(acceptances: ConsentAcceptance[] | null | undefined): LegalDocument | null {
  const list = acceptances ?? [];
  for (const doc of getRequiredDocs()) {
    const accepted = list.some((a) => a.code === doc.code && a.accepted === true);
    if (!accepted) return doc;
  }
  return null;
}

function findDocument(code: string): LegalDocument | undefined {
  return LEGAL_DOCUMENTS.find((doc) => doc.code === code);
}

function truncateUserAgent(ua: string | null | undefined): string | null {
  if (!ua) return null;
  return ua.length > USER_AGENT_MAX_LEN ? ua.slice(0, USER_AGENT_MAX_LEN) : ua;
}

export function extractUserAgent(request: FastifyRequest): string | null {
  const header = request.headers['user-agent'];
  if (typeof header === 'string') return header;
  if (Array.isArray(header)) return header[0] ?? null;
  return null;
}

export function contextFromRequest(
  request: FastifyRequest,
  actorUserId: string | null,
  actorKind: ActorKind,
  channel: Channel,
  sourceRef?: string | null
): ConsentEventContext {
  return {
    actorUserId,
    actorKind,
    channel,
    ip: request.ip ?? null,
    userAgent: extractUserAgent(request),
    sourceRef: sourceRef ?? null,
  };
}

/**
 * Validates one client-submitted acceptance against the legal documents registry and produces a
 * fully server-derived row. event_at/event_id/doc_hash/doc_version/expires_at are ALWAYS computed
 * here — the client's `version` is used only to detect a stale bundle (never trusted as the
 * value to store).
 */
function resolveConsentEvent(
  acceptance: ConsentAcceptance,
  resolveSubjectKey: (consentType: string) => string,
  context: ConsentEventContext,
  now: number
): { ok: true; row: ConsentRow } | { ok: false; error: RecordConsentsError } {
  const doc = findDocument(acceptance.code);
  if (!doc || !doc.consentType) {
    return {
      ok: false,
      error: { status: 400, body: { success: false, error: `Unknown consent code: ${acceptance.code}`, code: 'CONSENT_CODE_UNKNOWN' } },
    };
  }
  if (acceptance.version !== doc.current) {
    return {
      ok: false,
      error: {
        status: 409,
        body: { success: false, error: 'Document version is outdated, reload the page', code: 'CONSENT_VERSION_STALE' },
      },
    };
  }
  const versionInfo = doc.versions.find((v) => v.version === doc.current);
  if (!versionInfo) {
    return {
      ok: false,
      error: { status: 400, body: { success: false, error: `No version metadata for ${acceptance.code}`, code: 'CONSENT_VERSION_MISSING' } },
    };
  }

  const action: ConsentActionType = acceptance.accepted ? 'grant' : 'withdraw';
  const eventAt = now;
  const expiresAt = action === 'grant' ? eventAt + FIVE_YEARS_MS : eventAt;

  return {
    ok: true,
    row: {
      subjectKey: resolveSubjectKey(doc.consentType),
      consentType: doc.consentType,
      action,
      docCode: doc.code,
      docVersion: versionInfo.version,
      docHash: versionInfo.hash,
      eventAt,
      eventId: randomUUID(),
      expiresAt,
      context,
    },
  };
}

/** Resolves an entire acceptance array (register / guest booking / family create). Short-circuits
 *  on the first invalid item (400 unknown code / 409 stale version) — these abort the whole
 *  request regardless of CONSENT_ENFORCE, per handoff.md ("409 и перезагрузка SPA"). */
export function resolveConsentEvents(
  acceptances: ConsentAcceptance[] | null | undefined,
  resolveSubjectKey: (consentType: string) => string,
  context: ConsentEventContext,
  now: number
): { ok: true; rows: ConsentRow[] } | { ok: false; error: RecordConsentsError } {
  const rows: ConsentRow[] = [];
  for (const acceptance of acceptances ?? []) {
    const resolved = resolveConsentEvent(acceptance, resolveSubjectKey, context, now);
    if (!resolved.ok) return resolved;
    rows.push(resolved.row);
  }
  return { ok: true, rows };
}

const CONSENT_INSERT_YQL = `
  UPSERT INTO user_consents (
    subject_key, consent_type, event_at, event_id, action, doc_code, doc_version, doc_hash,
    ui_text_hash, actor_user_id, actor_kind, channel, ip, user_agent, expires_at, source_ref, created_at
  ) VALUES (
    $subject_key, $consent_type, $event_at, $event_id, $action, $doc_code, $doc_version, $doc_hash,
    $ui_text_hash, $actor_user_id, $actor_kind, $channel, $ip, $user_agent, $expires_at, $source_ref, $created_at
  );
`;

function toInsertParams(row: ConsentRow): IParams {
  return {
    $subject_key: TypedValues.utf8(row.subjectKey),
    $consent_type: TypedValues.utf8(row.consentType),
    $event_at: TypedValues.uint64(row.eventAt),
    $event_id: TypedValues.utf8(row.eventId),
    $action: TypedValues.utf8(row.action),
    $doc_code: TypedValues.utf8(row.docCode),
    $doc_version: TypedValues.utf8(row.docVersion),
    $doc_hash: TypedValues.utf8(row.docHash),
    $ui_text_hash: optStr(null),
    $actor_user_id: optStr(row.context.actorUserId),
    $actor_kind: TypedValues.utf8(row.context.actorKind),
    $channel: TypedValues.utf8(row.context.channel),
    $ip: optStr(row.context.ip),
    $user_agent: optStr(truncateUserAgent(row.context.userAgent)),
    $expires_at: TypedValues.uint64(row.expiresAt),
    $source_ref: optStr(row.context.sourceRef ?? null),
    $created_at: TypedValues.uint64(row.eventAt),
  };
}

/** Insert within an already-open transaction session (register, family-add). */
export async function insertConsentRow(session: TableSession, row: ConsentRow): Promise<void> {
  await session.executeQuery(CONSENT_INSERT_YQL, toInsertParams(row));
}

/** Standalone insert, own session, no transaction (guest booking — must NOT share the
 *  read-modify-write over spots_taken; profile grant/withdraw). */
export async function insertConsentRowStandalone(driver: Driver, row: ConsentRow): Promise<void> {
  await execQuery(driver, CONSENT_INSERT_YQL, toInsertParams(row));
}

export async function insertConsentRows(driver: Driver, rows: ConsentRow[]): Promise<void> {
  for (const row of rows) {
    await insertConsentRowStandalone(driver, row);
  }
}

/**
 * Reduces the append-only log to current state: per (subject_key, consent_type) the row with the
 * greatest event_at wins (event_id breaks ties). Each subject_key query is a range scan on the PK
 * prefix — no secondary index required.
 */
export async function getCurrentConsents(driver: Driver, subjectKeys: string[]): Promise<CurrentConsent[]> {
  if (subjectKeys.length === 0) return [];

  const perKeyRows = await Promise.all(
    subjectKeys.map((key) =>
      queryRows(
        driver,
        'SELECT subject_key, consent_type, event_at, event_id, action, doc_code, doc_version, expires_at FROM user_consents WHERE subject_key = $key;',
        { $key: TypedValues.utf8(key) }
      )
    )
  );

  const latest = new Map<string, CurrentConsent>();
  for (const rows of perKeyRows) {
    for (const row of rows) {
      const subjectKey = String(row.subject_key);
      const consentType = String(row.consent_type);
      const eventAt = Number(row.event_at);
      const eventId = String(row.event_id);
      const mapKey = `${subjectKey}\u0000${consentType}`;
      const existing = latest.get(mapKey);
      if (!existing || eventAt > existing.eventAt || (eventAt === existing.eventAt && eventId > existing.eventId)) {
        latest.set(mapKey, {
          subjectKey,
          consentType,
          action: row.action === 'grant' ? 'grant' : 'withdraw',
          docCode: String(row.doc_code),
          docVersion: String(row.doc_version),
          eventAt,
          eventId,
          expiresAt: Number(row.expires_at),
        });
      }
    }
  }
  return [...latest.values()];
}

export interface ConsentSummaryItem {
  code: string;
  subject_key: string;
  version: string;
  granted: boolean;
}

/** For GET /api/auth/me `consents[]` — the full current ledger scoped to the given subject keys. */
export function buildConsentsSummary(currentList: CurrentConsent[], now: number): ConsentSummaryItem[] {
  const out: ConsentSummaryItem[] = [];
  for (const c of currentList) {
    const doc = LEGAL_DOCUMENTS.find((d) => d.consentType === c.consentType);
    if (!doc) continue;
    out.push({
      code: doc.code,
      subject_key: c.subjectKey,
      version: c.docVersion,
      granted: c.action === 'grant' && c.expiresAt > now,
    });
  }
  return out;
}

export type ConsentRequiredReason = 'missing' | 'outdated' | 'expired';

export interface ConsentRequiredItem {
  code: string;
  subject_key: string;
  reason: ConsentRequiredReason;
}

function requiredReasonFor(current: CurrentConsent | undefined, doc: LegalDocument, now: number): ConsentRequiredReason | null {
  if (!current || current.action !== 'grant') return 'missing';
  const versions: string[] = doc.versions.map((v) => v.version);
  const grantedIdx = versions.indexOf(current.docVersion);
  const minValidIdx = versions.indexOf(doc.minValid);
  if (grantedIdx === -1 || grantedIdx < minValidIdx) return 'outdated';
  if (current.expiresAt <= now) return 'expired';
  return null;
}

/** For GET /api/auth/me `consents_required[]`. Required docs are always evaluated against the
 *  caller's OWN subject key: pd_processing (the only required doc today) is attributed to the
 *  parent even when collected during family-member creation (see routes/family.ts). */
export function buildConsentsRequired(currentList: CurrentConsent[], userId: string, now: number): ConsentRequiredItem[] {
  const selfKey = userSubjectKey(userId);
  const byKey = new Map(currentList.map((c) => [`${c.subjectKey}\u0000${c.consentType}`, c] as const));
  const out: ConsentRequiredItem[] = [];
  for (const doc of getRequiredDocs()) {
    if (!doc.consentType) continue;
    const current = byKey.get(`${selfKey}\u0000${doc.consentType}`);
    const reason = requiredReasonFor(current, doc, now);
    if (reason) out.push({ code: doc.code, subject_key: selfKey, reason });
  }
  return out;
}

/** IDOR guard for POST /api/consents: caller may target only their own `u:` key or an `fm:` key
 *  belonging to one of their own family members. */
export async function verifySubjectOwnership(driver: Driver, userId: string, subjectKey: string): Promise<boolean> {
  if (subjectKey === userSubjectKey(userId)) return true;
  if (subjectKey.startsWith('fm:')) {
    const familyMemberId = subjectKey.slice(3);
    const rows = await queryRows(
      driver,
      'SELECT id FROM family_members WHERE id = $fmid AND owner_user_id = $uid LIMIT 1;',
      { $fmid: TypedValues.utf8(familyMemberId), $uid: TypedValues.utf8(userId) }
    );
    return rows.length > 0;
  }
  return false;
}

export interface GrantWithdrawRequest {
  code: string;
  subjectKey: string;
  action: ConsentActionType;
  version?: string | null;
}

/**
 * POST /api/consents handler logic. Skips the write (no-op) if the current state already matches
 * the requested action — per handoff.md this dedup belongs on this self-service path only; the
 * bulk register/booking/family flows always write a fresh row and never compare against history.
 */
export async function processGrantWithdraw(
  driver: Driver,
  req: GrantWithdrawRequest,
  context: ConsentEventContext,
  now: number
): Promise<{ ok: true; skipped: boolean } | { ok: false; error: RecordConsentsError }> {
  const doc = findDocument(req.code);
  if (!doc || !doc.consentType) {
    return {
      ok: false,
      error: { status: 400, body: { success: false, error: `Unknown consent code: ${req.code}`, code: 'CONSENT_CODE_UNKNOWN' } },
    };
  }
  if (req.version != null && req.version !== doc.current) {
    return {
      ok: false,
      error: {
        status: 409,
        body: { success: false, error: 'Document version is outdated, reload the page', code: 'CONSENT_VERSION_STALE' },
      },
    };
  }
  const versionInfo = doc.versions.find((v) => v.version === doc.current);
  if (!versionInfo) {
    return {
      ok: false,
      error: { status: 400, body: { success: false, error: `No version metadata for ${req.code}`, code: 'CONSENT_VERSION_MISSING' } },
    };
  }

  const current = await getCurrentConsents(driver, [req.subjectKey]);
  const existing = current.find((c) => c.consentType === doc.consentType);
  if (existing && existing.action === req.action) {
    return { ok: true, skipped: true };
  }

  const eventAt = now;
  const expiresAt = req.action === 'grant' ? eventAt + FIVE_YEARS_MS : eventAt;
  const row: ConsentRow = {
    subjectKey: req.subjectKey,
    consentType: doc.consentType,
    action: req.action,
    docCode: doc.code,
    docVersion: versionInfo.version,
    docHash: versionInfo.hash,
    eventAt,
    eventId: randomUUID(),
    expiresAt,
    context,
  };
  await insertConsentRowStandalone(driver, row);
  return { ok: true, skipped: false };
}
