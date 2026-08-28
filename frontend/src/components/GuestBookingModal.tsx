import { useState } from "react";
import { Link } from "react-router-dom";
import { Modal } from "@/components/ui/Modal";
import { Checkbox } from "@/components/ui/Checkbox";
import { legalPath } from "@/legal";
import { guestBookingConsents } from "@/legal/consents";
import type { RegisterConsent } from "@/api/endpoints";

interface GuestBookingData {
  name: string;
  phone: string;
  consents: RegisterConsent[];
}

interface Props {
  open: boolean;
  onClose: () => void;
  onConfirm: (data: GuestBookingData) => void;
  isPending: boolean;
}

export function GuestBookingModal({ open, onClose, onConfirm, isPending }: Props) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [rulesAccepted, setRulesAccepted] = useState(false);
  const [consentPdAccepted, setConsentPdAccepted] = useState(false);

  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    if (raw === "") {
      setPhone("");
      return;
    }
    if (!raw.startsWith("+")) {
      const digits = raw.replace(/\D/g, "").replace(/^[78]/, "");
      setPhone("+7" + digits);
      return;
    }
    setPhone(raw);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim() || !rulesAccepted || !consentPdAccepted) return;
    onConfirm({ name: name.trim(), phone: phone.trim(), consents: guestBookingConsents() });
  };

  const handleClose = () => {
    if (isPending) return;
    setName("");
    setPhone("");
    setRulesAccepted(false);
    setConsentPdAccepted(false);
    onClose();
  };

  return (
    <Modal open={open} onClose={handleClose} title="Запись на тренировку">
      <p className="text-sm text-ink-dim mb-4">
        Оставьте контакты, и тренер свяжется с вами для подтверждения.
      </p>
      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-ink-muted mb-1">
            Имя
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ваше имя"
            required
            autoFocus
            className="w-full bg-surface-hover border border-surface-border rounded-xl px-4 py-3 text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:border-primary transition"
          />
        </div>
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-ink-muted mb-1">
            Телефон
          </label>
          <input
            type="tel"
            value={phone}
            onChange={handlePhoneChange}
            placeholder="+7 (900) 000-00-00"
            required
            className="w-full bg-surface-hover border border-surface-border rounded-xl px-4 py-3 text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:border-primary transition"
          />
        </div>
        <Checkbox
          checked={rulesAccepted}
          onChange={(e) => setRulesAccepted(e.target.checked)}
          containerClassName="mt-1"
          label={
            <>
              С{" "}
              <Link
                to="/rules"
                className="text-primary underline underline-offset-2 hover:brightness-110"
                onClick={(e) => e.stopPropagation()}
              >
                правилами посещения
              </Link>{" "}
              ознакомлен(а)
            </>
          }
        />
        <Checkbox
          checked={consentPdAccepted}
          onChange={(e) => setConsentPdAccepted(e.target.checked)}
          label={
            <>
              Даю{" "}
              <a
                href={`#${legalPath("consent-pd")}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary underline underline-offset-2 hover:brightness-110"
                onClick={(e) => e.stopPropagation()}
              >
                согласие на обработку персональных данных
              </a>{" "}
              — имени и телефона, указанных выше
              <span className="ml-1.5 inline-block whitespace-nowrap rounded-md bg-primary/15 px-1.5 py-px align-middle text-[10px] font-bold uppercase tracking-wider text-primary">
                Обязательно
              </span>
            </>
          }
        />
        <button
          type="submit"
          disabled={
            isPending || !name.trim() || !phone.trim() || !rulesAccepted || !consentPdAccepted
          }
          className="btn-success w-full mt-2"
        >
          {isPending ? "Отправляем..." : "Записаться"}
        </button>
      </form>
    </Modal>
  );
}
