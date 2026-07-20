import { useState } from "react";
import { Link } from "react-router-dom";
import { Modal } from "@/components/ui/Modal";

interface GuestBookingData {
  name: string;
  phone: string;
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
    if (!name.trim() || !phone.trim()) return;
    onConfirm({ name: name.trim(), phone: phone.trim() });
  };

  const handleClose = () => {
    if (isPending) return;
    setName("");
    setPhone("");
    setRulesAccepted(false);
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
        <label className="flex items-start gap-2.5 mt-1 cursor-pointer">
          <input
            type="checkbox"
            checked={rulesAccepted}
            onChange={(e) => setRulesAccepted(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-surface-border accent-primary shrink-0"
          />
          <span className="text-xs text-ink-dim leading-relaxed">
            С{" "}
            <Link
              to="/rules"
              className="text-primary underline underline-offset-2 hover:brightness-110"
              onClick={(e) => e.stopPropagation()}
            >
              правилами посещения
            </Link>{" "}
            ознакомлен(а)
          </span>
        </label>
        <button
          type="submit"
          disabled={isPending || !name.trim() || !phone.trim() || !rulesAccepted}
          className="btn-success w-full mt-2"
        >
          {isPending ? "Отправляем..." : "Записаться"}
        </button>
      </form>
    </Modal>
  );
}
