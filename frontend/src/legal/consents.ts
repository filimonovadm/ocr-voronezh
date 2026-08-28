import type { ConsentRecord } from "@/types";
import { CONSENT_CODES, currentVersionOf, type ConsentCode } from "./index";

export type ConsentAction = "grant" | "withdraw";

export interface ConsentMutation {
  code: ConsentCode;
  subject_key: string;
  action: ConsentAction;
  version: string;
}

export function userSubjectKey(userId: string): string {
  return `u:${userId}`;
}

export function familyMemberSubjectKey(familyMemberId: string): string {
  return `fm:${familyMemberId}`;
}

export function isConsentGranted(
  consents: ConsentRecord[] | undefined,
  code: ConsentCode,
  subjectKey: string,
): boolean {
  const record = consents?.find((c) => c.code === code && c.subject_key === subjectKey);
  if (!record) return false;
  // Бэкенд может отдавать только активные согласия — тогда флага `granted` в записи нет.
  return record.granted !== false;
}

export function registrationConsents(
  accepted: Record<ConsentCode, boolean>,
): Array<{ code: ConsentCode; version: string; accepted: boolean }> {
  return CONSENT_CODES.map((code) => ({
    code,
    version: currentVersionOf(code),
    accepted: accepted[code],
  }));
}
