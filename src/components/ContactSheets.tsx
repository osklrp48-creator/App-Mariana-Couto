import { Sheet } from "./Sheet";
import type { Appointment, Patient } from "../db/types";
import { buildRouteOptions, buildWhatsAppTemplates, whatsappUrl } from "../lib/contact";
import { useToast } from "../contexts/ToastContext";
import { BellIcon, CalendarIcon, CarIcon, CheckIcon, RouteIcon, WhatsAppIcon } from "./icons";

const WA_ICONS = { check: CheckIcon, bell: BellIcon, pin: RouteIcon, calendar: CalendarIcon, chat: WhatsAppIcon } as const;

export function WhatsAppSheet({
  patient,
  appointment,
  onClose,
}: {
  patient: Patient;
  appointment: Appointment;
  onClose: () => void;
}) {
  const { show } = useToast();
  const templates = buildWhatsAppTemplates(patient, appointment);
  const open = (text: string) => {
    const url = whatsappUrl(patient.phone, text);
    if (!url) {
      show("Telefone da paciente inválido para WhatsApp.", "error");
      return;
    }
    window.open(url, "_blank", "noopener");
    onClose();
  };
  return (
    <Sheet title={`WhatsApp · ${patient.name.split(" ")[0]}`} onClose={onClose}>
      <p style={{ fontSize: 13, color: "var(--ink-soft)", marginBottom: 12 }}>
        Abre a conversa com a mensagem pronta. É só tocar em enviar.
      </p>
      <div className="stack" style={{ gap: 10 }}>
        {templates.map((t) => {
          const Icon = WA_ICONS[t.icon];
          return (
            <button key={t.id} className={`opt-btn ${t.suggested ? "primary" : ""}`} onClick={() => open(t.text)}>
              <span className="ico">
                <Icon />
              </span>
              <span>
                <span className="tt">
                  {t.title}
                  {t.suggested ? " · sugerida" : ""}
                </span>
                <span className="sub">{t.text ? t.text.slice(0, 70) + (t.text.length > 70 ? "…" : "") : "Abre a conversa vazia"}</span>
              </span>
            </button>
          );
        })}
      </div>
    </Sheet>
  );
}

export function RouteSheet({ patient, onClose }: { patient: Patient; onClose: () => void }) {
  const { show } = useToast();
  if (!patient.address.trim()) {
    return (
      <Sheet title="Abrir rota" onClose={onClose}>
        <p style={{ color: "var(--ink-soft)" }}>Esta paciente não tem endereço cadastrado. Adicione em Pacientes.</p>
      </Sheet>
    );
  }
  const options = buildRouteOptions(patient.address, patient.name);
  const go = async (o: (typeof options)[number]) => {
    if (o.copyAddress) {
      try {
        await navigator.clipboard.writeText(patient.address);
        show("Endereço copiado. Cole no 99.");
      } catch {
        show("Não consegui copiar o endereço.", "error");
      }
    }
    window.open(o.url, "_blank", "noopener");
    onClose();
  };
  return (
    <Sheet title="Abrir rota" onClose={onClose}>
      <p style={{ fontSize: 13, color: "var(--ink-soft)", marginBottom: 12 }}>{patient.address}</p>
      <div className="stack" style={{ gap: 10 }}>
        {options.map((o, i) => (
          <button key={o.id} className={`opt-btn ${i === 0 ? "primary" : ""}`} onClick={() => go(o)}>
            <span className="ico">
              <CarIcon />
            </span>
            <span>
              <span className="tt">{o.name}</span>
              <span className="sub">{o.sub}</span>
            </span>
          </button>
        ))}
      </div>
    </Sheet>
  );
}
