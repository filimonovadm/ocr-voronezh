import { Link, useParams } from "react-router-dom";
import { ArrowLeft, FileText, FileWarning } from "lucide-react";
import { LegalMarkdown } from "@/components/ui/LegalMarkdown";
import {
  LEGAL_DOCUMENTS,
  formatLegalVersion,
  getLegalDocument,
  getLegalMeta,
  getLegalVersion,
  legalPath,
} from "@/legal";

export function LegalDocumentPage() {
  const { code, version } = useParams<{ code: string; version?: string }>();
  const doc = getLegalDocument(code);
  const selected = doc ? getLegalVersion(doc, version) : undefined;

  if (!doc || !selected) return <LegalNotFound />;

  const meta = getLegalMeta(doc.code);
  const [before, accent, after] = meta.heading;
  const isOutdated = selected.version !== doc.current;

  return (
    <div className="page-pad">
      <div className="mx-auto max-w-3xl">
        <div className="mb-5 animate-fade-up">
          <Link
            to="/info"
            className="inline-flex items-center gap-1.5 mb-4 text-xs font-bold uppercase tracking-wider text-ink-muted transition hover:text-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Инфо
          </Link>

          <div className="section-label mb-1">Документы</div>
          <h1 className="h-display text-display-md leading-[0.95] text-ink">
            {before}
            <span className="text-primary">{accent}</span>
            {after}
          </h1>
          <p className="mt-2 text-sm text-ink-dim">{meta.subtitle}</p>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-surface-border bg-surface-raised px-3 py-1 text-[11px] font-semibold text-ink-dim">
              <FileText className="h-3 w-3 text-primary" />
              Редакция {formatLegalVersion(selected.version)}
            </span>
            {isOutdated && (
              <Link
                to={legalPath(doc.code)}
                className="inline-flex items-center gap-1.5 rounded-full border border-warning/40 bg-warning/10 px-3 py-1 text-[11px] font-semibold text-warning transition hover:bg-warning/20"
              >
                Архивная редакция · открыть актуальную
              </Link>
            )}
          </div>
        </div>

        <article
          className="card-surface p-5 sm:p-7 md:p-8 animate-fade-up"
          style={{ animationDelay: "80ms" }}
        >
          <LegalMarkdown content={selected.text} className="mx-auto" />
        </article>

        <OtherDocuments currentCode={doc.code} />
      </div>
    </div>
  );
}

function OtherDocuments({ currentCode }: { currentCode: string }) {
  const others = LEGAL_DOCUMENTS.filter((d) => d.code !== currentCode);

  return (
    <div className="mt-8 animate-fade-up" style={{ animationDelay: "200ms" }}>
      <div className="section-label mb-3 px-1">Другие документы</div>
      <div className="space-y-2">
        {others.map((d) => (
          <Link
            key={d.code}
            to={legalPath(d.code)}
            className="card-surface group flex items-center gap-3 p-4 transition hover:border-primary/30"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/15">
              <FileText className="h-4 w-4 text-primary" />
            </div>
            <span className="min-w-0 flex-1 text-sm font-semibold text-ink transition group-hover:text-primary">
              {getLegalMeta(d.code).linkTitle}
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}

function LegalNotFound() {
  return (
    <div className="page-pad">
      <div className="mx-auto max-w-md animate-fade-up">
        <div className="card-surface p-8 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-surface-hover">
            <FileWarning className="h-7 w-7 text-ink-muted" />
          </div>
          <div className="h-display mb-2 text-xl text-ink">Документ не найден</div>
          <p className="mb-6 text-sm leading-relaxed text-ink-dim">
            Такой редакции не существует или ссылка устарела. Ниже — все действующие документы.
          </p>
          <div className="space-y-2 text-left">
            {LEGAL_DOCUMENTS.map((d) => (
              <Link
                key={d.code}
                to={legalPath(d.code)}
                className="card-raised group flex items-center gap-3 p-3.5 transition hover:border-primary/30"
              >
                <FileText className="h-4 w-4 shrink-0 text-primary" />
                <span className="min-w-0 flex-1 text-sm font-semibold text-ink transition group-hover:text-primary">
                  {getLegalMeta(d.code).linkTitle}
                </span>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
