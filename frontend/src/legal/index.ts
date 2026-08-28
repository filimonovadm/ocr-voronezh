import { LEGAL_DOCUMENTS } from "./documents.generated";

export type LegalDocument = (typeof LEGAL_DOCUMENTS)[number];
export type LegalDocumentVersion = LegalDocument["versions"][number];
export type LegalCode = LegalDocument["code"];

export const CONSENT_CODES = ["consent-pd", "consent-photo", "consent-marketing"] as const;
export type ConsentCode = (typeof CONSENT_CODES)[number];

interface LegalDocumentMeta {
  /** [до акцента, акцент, после акцента] — средний кусок красится в primary. */
  heading: readonly [string, string, string];
  subtitle: string;
  linkTitle: string;
  linkHint: string;
}

const META: Record<LegalCode, LegalDocumentMeta> = {
  "privacy-policy": {
    heading: ["ПОЛИ", "ТИ", "КА"],
    subtitle: "Обработка персональных данных",
    linkTitle: "Политика обработки персональных данных",
    linkHint: "Как мы собираем, храним и защищаем данные",
  },
  "consent-pd": {
    heading: ["СОГЛА", "СИ", "Е"],
    subtitle: "Обработка персональных данных",
    linkTitle: "Согласие на обработку персональных данных",
    linkHint: "Обязательное согласие при регистрации",
  },
  "consent-photo": {
    heading: ["СОГЛА", "СИ", "Е"],
    subtitle: "Фото- и видеосъёмка",
    linkTitle: "Согласие на фото- и видеосъёмку",
    linkHint: "Публикация снимков с тренировок",
  },
  "consent-marketing": {
    heading: ["СОГЛА", "СИ", "Е"],
    subtitle: "Информационные и рекламные рассылки",
    linkTitle: "Согласие на рекламные рассылки",
    linkHint: "Новости, акции и спецпредложения",
  },
};

export function getLegalMeta(code: LegalCode): LegalDocumentMeta {
  return META[code];
}

export function isLegalCode(code: string | undefined): code is LegalCode {
  return LEGAL_DOCUMENTS.some((d) => d.code === code);
}

export function getLegalDocument(code: string | undefined): LegalDocument | undefined {
  return LEGAL_DOCUMENTS.find((d) => d.code === code);
}

export function getLegalVersion(
  doc: LegalDocument,
  version?: string,
): LegalDocumentVersion | undefined {
  const target = version ?? doc.current;
  return doc.versions.find((v) => v.version === target);
}

export function currentVersionOf(code: ConsentCode): string {
  const doc = LEGAL_DOCUMENTS.find((d) => d.code === code);
  // CONSENT_CODES — подмножество кодов из documents.generated.ts, поиск не может вернуть undefined.
  return doc!.current;
}

export function legalPath(code: LegalCode, version?: string): string {
  return version ? `/legal/${code}/${version}` : `/legal/${code}`;
}

/** `2026-08-28.1` → `28.08.2026 · ред. 1` */
export function formatLegalVersion(version: string): string {
  const match = version.match(/^(\d{4})-(\d{2})-(\d{2})\.(\d+)$/);
  if (!match) return version;
  const [, year, month, day, revision] = match;
  return `${day}.${month}.${year} · ред. ${revision}`;
}

export { LEGAL_DOCUMENTS };
