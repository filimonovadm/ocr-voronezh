import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

interface RuleSection {
  title: string;
  items: string[];
}

const RULES: RuleSection[] = [
  {
    title: "1. Запись и оплата",
    items: [
      "Запись на тренировки обязательна и осуществляется через сайт (раздел «Расписание»). Лица, не записавшиеся и не оплатившие тренировку, к занятиям не допускаются.",
      "Стоимость разовой тренировки (NINJA-зал №1 в «Лайтфите», NINJA-площадка в СОК «Олимпик») — 400 ₽.",
      "Детская тренировка оплачивается минимум за сутки до начала на расчётный счёт: р/с 40802810100008484903, Банк АО «ТБанк», ИНН банка 7710140679, БИК 044525974, корр. счёт 30101810145250000974, ИП ЭМИНОВ РОМАН ПАЛВАНОВИЧ.",
      "При пропуске тренировки без уважительной причины деньги не возвращаются. При аннулировании брони менее чем за сутки до тренировки деньги не возвращаются. Перерасчёт возможен при наличии справки от врача.",
      "На тренировку «Ниндзя HARD» допускаются только дети из утверждённого списка (пополняется на усмотрение тренера).",
      "Пробная тренировка для ребёнка — бесплатная (плата только за вход).",
      "Взрослая тренировка оплачивается тренеру, на занятие к которому вы записались.",
      "Вход в зал «Лайтфит» (дети, взрослые) оплачивается отдельно — 200 ₽.",
    ],
  },
  {
    title: "2. Возрастные ограничения",
    items: [
      "Лица младше 16 лет на взрослые тренировки не допускаются.",
    ],
  },
  {
    title: "3. Индивидуальные тренировки",
    items: [
      "Индивидуальная тренировка — 1 500 ₽ за занятие (по предварительному согласованию с тренером).",
    ],
  },
  {
    title: "4. Ведение спортсмена",
    items: [
      "Ведение спортсмена тренером — 5 000 ₽ в месяц.",
    ],
  },
];

export function RulesPage() {
  return (
    <div className="page-pad">
      <div className="mb-5 animate-fade-up">
        <div className="section-label mb-1">Документы</div>
        <h1 className="h-display text-display-md text-ink leading-[0.95]">
          ПРА<span className="text-primary">ВИ</span>ЛА
        </h1>
        <p className="text-sm text-ink-dim mt-2">
          Правила посещения тренировок Hero League
        </p>
      </div>

      <div className="space-y-3">
        {RULES.map((section, i) => (
          <Accordion
            key={section.title}
            title={section.title}
            items={section.items}
            defaultOpen={i === 0}
            delay={i * 40}
          />
        ))}
      </div>

      <div className="mt-6 animate-fade-up" style={{ animationDelay: "200ms" }}>
        <a
          href="https://vk.ru/heroleaguetraining_vrn"
          target="_blank"
          rel="noopener noreferrer"
          className="btn-primary w-full flex items-center justify-center gap-2 py-3"
        >
          Чат VK Hero League
        </a>
      </div>
    </div>
  );
}

function Accordion({
  title,
  items,
  defaultOpen = false,
  delay = 0,
}: {
  title: string;
  items: string[];
  defaultOpen?: boolean;
  delay?: number;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div
      className="card-surface overflow-hidden animate-fade-up"
      style={{ animationDelay: `${delay}ms` }}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between gap-3 p-4 text-left"
      >
        <span className="font-bold text-ink text-sm">{title}</span>
        <ChevronDown
          className={cn(
            "h-4 w-4 text-ink-muted shrink-0 transition-transform duration-200",
            open && "rotate-180",
          )}
        />
      </button>
      {open && (
        <div className="px-4 pb-4 space-y-3">
          {items.map((text, i) => (
            <div key={i} className="flex gap-2 text-sm text-ink-dim leading-relaxed">
              <span className="text-primary shrink-0 mt-0.5">•</span>
              <span>{text}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
