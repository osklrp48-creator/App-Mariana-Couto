import { Sheet } from "./Sheet";
import type { Appointment, Patient } from "../db/types";
import { buildRouteOptions, buildWhatsAppTemplates, geocodeAddress, uberAppUrl, uberUrl, whatsappUrl } from "../lib/contact";
import { useState } from "react";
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
  const [busy, setBusy] = useState(false);
  if (!patient.address.trim()) {
    return (
      <Sheet title="Abrir rota" onClose={onClose}>
        <p style={{ color: "var(--ink-soft)" }}>Esta paciente não tem endereço cadastrado. Adicione em Pacientes.</p>
      </Sheet>
    );
  }
  const options = buildRouteOptions(patient.address, patient.name);
  const copy = async (msg: string) => {
    try {
      await navigator.clipboard.writeText(patient.address);
      show(msg);
    } catch {
      /* sem permissão de área de transferência: segue sem copiar */
    }
  };
  const go = async (o: (typeof options)[number]) => {
    if (busy) return;
    let url = o.url;
    if (o.id === "uber") {
      setBusy(true);
      const coords = await geocodeAddress(patient.address);
      url = uberUrl(patient.address, patient.name, coords);
      await copy(coords ? "Endereço copiado também, por garantia." : "Não achei no mapa. Endereço copiado: cole em Para onde?");
      setBusy(false);
      if (coords) {
        // Tenta abrir direto no app; se o app não abrir, cai no link da web.
        onClose();
        window.location.href = uberAppUrl(patient.address, patient.name, coords);
        setTimeout(() => {
          if (document.visibilityState === "visible") window.location.href = url;
        }, 1500);
        return;
      }
    } else if (o.copyAddress) {
      // O 99 não tem link público para abrir o app com destino. Copia e avisa.
      await copy("Endereço copiado. Abra o 99 e cole em Para onde?");
      onClose();
      return;
    }
    onClose();
    // location.href evita o bloqueio de pop-up do iPhone depois de uma espera
    window.location.href = url;
  };
  return (
    <Sheet title="Abrir rota" onClose={onClose}>
      <p style={{ fontSize: 13, color: "var(--ink-soft)", marginBottom: 12 }}>{patient.address}</p>
      <div className="stack" style={{ gap: 10 }}>
        {options.map((o, i) => (
          <button key={o.id} className={`opt-btn ${i === 0 ? "primary" : ""}`} disabled={busy} onClick={() => go(o)}>
            <span className="ico">
              <CarIcon />
            </span>
            <span>
              <span className="tt">{o.name}</span>
              <span className="sub">{busy && o.id === "uber" ? "Localizando o endereço…" : o.sub}</span>
            </span>
          </button>
        ))}
      </div>
    </Sheet>
  );
}
