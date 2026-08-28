import { Link } from "react-router-dom";
import { BookOpen, ChevronRight, CreditCard, EllipsisVertical, ExternalLink, FileText, MessageCircle, Plus, QrCode, Send, Share, Smartphone } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { PAYMENT_QR_PAYLOAD } from "@/lib/payment";
import { LEGAL_DOCUMENTS, getLegalMeta, legalPath } from "@/legal";

const CONTACTS = [
  {
    label: "VK Гонка Титанов",
    url: "https://vk.ru/titansrace",
    icon: ExternalLink,
  },
  {
    label: "VK Hero League",
    url: "https://vk.ru/heroleaguetraining_vrn",
    icon: MessageCircle,
  },
  {
    label: "Telegram Hero League",
    url: "https://t.me/heroleaguetraining_vrn",
    icon: Send,
  },
  {
    label: "Telegram Гонка Титанов",
    url: "https://t.me/gonka_titanov_vrn",
    icon: Send,
  },
] as const;

export function InfoPage() {
  return (
    <div className="page-pad">
      <div className="mb-5 animate-fade-up">
        <div className="section-label mb-1">Информация</div>
        <h1 className="h-display text-display-md text-ink leading-[0.95]">
          ИН<span className="text-primary">ФО</span>
        </h1>
      </div>

      {/* Контакты */}
      <div className="mb-5 animate-fade-up" style={{ animationDelay: "60ms" }}>
        <div className="section-label mb-3 px-1">КОНТАКТЫ</div>
        <div className="space-y-2">
          {CONTACTS.map((c) => (
            <a
              key={c.url}
              href={c.url}
              target="_blank"
              rel="noopener noreferrer"
              className="card-surface p-4 flex items-center gap-3 hover:border-primary/30 transition group"
            >
              <div className="h-10 w-10 rounded-xl bg-primary/15 flex items-center justify-center shrink-0">
                <c.icon className="h-5 w-5 text-primary" />
              </div>
              <span className="font-semibold text-ink text-sm group-hover:text-primary transition flex-1">
                {c.label}
              </span>
              <ExternalLink className="h-4 w-4 text-ink-muted shrink-0" />
            </a>
          ))}
        </div>
      </div>

      {/* Правила посещения */}
      <div className="mb-5 animate-fade-up" style={{ animationDelay: "120ms" }}>
        <div className="section-label mb-3 px-1">ПРАВИЛА</div>
        <Link
          to="/rules"
          className="card-surface p-5 flex items-center gap-4 hover:border-primary/30 transition group"
        >
          <div className="h-12 w-12 rounded-xl bg-primary/15 flex items-center justify-center shrink-0">
            <BookOpen className="h-6 w-6 text-primary" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="font-bold text-ink text-base group-hover:text-primary transition">
              Правила посещения тренировок
            </div>
            <div className="text-xs text-ink-dim mt-0.5">
              Ознакомьтесь с правилами перед записью
            </div>
          </div>
        </Link>
      </div>

      {/* Правовые документы */}
      <div className="mb-5 animate-fade-up" style={{ animationDelay: "150ms" }}>
        <div className="section-label mb-3 px-1">ДОКУМЕНТЫ</div>
        <div className="card-surface divide-y divide-surface-border">
          {LEGAL_DOCUMENTS.map((doc) => {
            const meta = getLegalMeta(doc.code);
            return (
              <Link
                key={doc.code}
                to={legalPath(doc.code)}
                className="group flex items-center gap-3 p-4 transition hover:bg-surface-hover/40 first:rounded-t-2xl last:rounded-b-2xl"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/15">
                  <FileText className="h-4 w-4 text-primary" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-ink transition group-hover:text-primary">
                    {meta.linkTitle}
                  </div>
                  <div className="mt-0.5 text-xs text-ink-muted">{meta.linkHint}</div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-ink-muted" />
              </Link>
            );
          })}
        </div>
      </div>

      {/* Реквизиты */}
      <div className="mb-5 animate-fade-up" style={{ animationDelay: "180ms" }}>
        <div className="section-label mb-3 px-1">РЕКВИЗИТЫ ДЛЯ ОПЛАТЫ</div>
        <div className="card-surface p-5">
          <div className="flex items-center gap-3 mb-4">
            <div className="h-10 w-10 rounded-xl bg-primary/15 flex items-center justify-center shrink-0">
              <CreditCard className="h-5 w-5 text-primary" />
            </div>
            <div className="font-bold text-ink text-sm">ИП ЭМИНОВ РОМАН ПАЛВАНОВИЧ</div>
          </div>
          <div className="space-y-2.5 text-sm">
            <RequisiteLine label="Р/с" value="40802810100008484903" />
            <RequisiteLine label="Банк" value="АО «ТБанк»" />
            <RequisiteLine label="ИНН банка" value="7710140679" />
            <RequisiteLine label="БИК" value="044525974" />
            <RequisiteLine label="Корр. счёт" value="30101810145250000974" />
          </div>

          <div className="mt-5 pt-5 border-t border-surface-border">
            <div className="flex items-center gap-2 mb-3">
              <QrCode className="h-4 w-4 text-ink-dim" />
              <span className="section-label">QR-КОД ДЛЯ ОПЛАТЫ</span>
            </div>
            <div className="bg-white rounded-2xl p-4 flex items-center justify-center">
              <QRCodeSVG
                value={PAYMENT_QR_PAYLOAD}
                size={180}
                level="M"
                fgColor="#0a0a0a"
                bgColor="#FFFFFF"
              />
            </div>
            <p className="text-xs text-ink-muted text-center mt-3">
              Отсканируй в приложении банка для оплаты
            </p>
          </div>
        </div>
      </div>

      {/* Добавить на главный экран */}
      <div className="mb-5 animate-fade-up" style={{ animationDelay: "240ms" }}>
        <div className="section-label mb-3 px-1">ДОБАВИТЬ НА ГЛАВНЫЙ ЭКРАН</div>
        <div className="card-surface p-5">
          <p className="text-sm text-ink-dim mb-5">
            Сайт можно добавить на главный экран как приложение — для быстрого
            доступа в одно касание. Ярлык будет с логотипом OCR.
          </p>

          {/* iOS Safari */}
          <div className="mb-5">
            <div className="flex items-center gap-3 mb-3.5">
              <div className="h-10 w-10 rounded-xl bg-primary/15 flex items-center justify-center shrink-0">
                <Smartphone className="h-5 w-5 text-primary" />
              </div>
              <div className="font-bold text-ink text-sm">iPhone · Safari</div>
            </div>
            <div className="space-y-3 pl-1">
              <HomeScreenStep index={1} text="Открой сайт в Safari" />
              <HomeScreenStep index={2} text={<>Нажми кнопку «Поделиться» <Share className="inline h-4 w-4 text-ink-dim align-text-bottom" /></>} />
              <HomeScreenStep index={3} text={<>Выбери «На экран &bdquo;Домой&ldquo;» <Plus className="inline h-4 w-4 text-ink-dim align-text-bottom" /></>} />
              <HomeScreenStep index={4} text={<>Нажми «Добавить» &mdash; ярлык с&nbsp;логотипом OCR появится на&nbsp;экране</>} />
            </div>
          </div>

          <div className="border-t border-surface-border my-5" />

          {/* Android Chrome */}
          <div>
            <div className="flex items-center gap-3 mb-3.5">
              <div className="h-10 w-10 rounded-xl bg-primary/15 flex items-center justify-center shrink-0">
                <Smartphone className="h-5 w-5 text-primary" />
              </div>
              <div className="font-bold text-ink text-sm">Android · Chrome</div>
            </div>
            <div className="space-y-3 pl-1">
              <HomeScreenStep index={1} text="Открой сайт в Chrome" />
              <HomeScreenStep index={2} text={<>Нажми меню <EllipsisVertical className="inline h-4 w-4 text-ink-dim align-text-bottom" /> в правом верхнем углу</>} />
              <HomeScreenStep index={3} text="Выбери «Добавить на главный экран»" />
              <HomeScreenStep index={4} text="Подтверди «Добавить»" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function RequisiteLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start gap-2">
      <span className="text-ink-muted shrink-0 w-24">{label}</span>
      <span className="text-ink font-mono text-xs break-all">{value}</span>
    </div>
  );
}

function HomeScreenStep({ index, text }: { index: number; text: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <div className="h-6 w-6 rounded-lg bg-surface-hover text-ink-dim text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
        {index}
      </div>
      <span className="text-ink text-sm">{text}</span>
    </div>
  );
}
