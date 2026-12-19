import { useState } from "react";
import { Sheet } from "../../components/Sheet";
import type { Appointment, Treatment } from "../../db/types";
import { finalizeAppointment } from "../../lib/businessLogic";
import { useToast } from "../../contexts/ToastContext";
import { usePatients } from "../../lib/entityHooks";
import { GOOGLE_REVIEW_URL } from "../../lib/config";
import { reviewText, whatsappNumber, whatsappUrl, firstName } from "../../lib/contact";
import { WhatsAppIcon } from "../../components/icons";

interface CompleteAppointmentSheetProps {
  appointment: Appointment;
  treatment?: Treatment;
  onClose: () => void;
}

export function CompleteAppointmentSheet({ appointment, treatment, onClose }: CompleteAppointmentSheetProps) {
  const { show } = useToast();
  const [value, setValue] = useState(appointment.price != null ? String(appointment.price).replace(".", ",") : "");
  const [saving, setSaving] = useState(false);
  const [askReview, setAskReview] = useState(false);
  const { data: patients } = usePatients();
  const patient = patients.find((p) => p.id === appointment.patientId);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = parseFloat(value.replace(",", "."));
    if (Number.isNaN(numeric) || numeric < 0) return;
    setSaving(true);
    try {
      await finalizeAppointment(appointment, numeric);
      show("Atendimento concluído");
      if (GOOGLE_REVIEW_URL && patient && whatsappNumber(patient.phone)) {
        setAskReview(true);
      } else {
        onClose();
      }
    } finally {
      setSaving(false);
    }
  };

  if (askReview && patient) {
    const send = () => {
      const url = whatsappUrl(patient.phone, reviewText(patient.name, GOOGLE_REVIEW_URL));
      if (url) window.open(url, "_blank", "noopener");
      onClose();
    };
    return (
      <Sheet title="Atendimento concluído" onClose={onClose}>
        <div className="stack">
          <p style={{ fontSize: 15 }}>
            Deseja encaminhar o link para <strong>{firstName(patient.name)}</strong> avaliar o atendimento no Google?
          </p>
          <p style={{ fontSize: 13, color: "var(--ink-soft)" }}>Abre a conversa no WhatsApp com a mensagem pronta. É só tocar em enviar.</p>
          <button className="btn btn-primary btn-block" onClick={send}>
            <WhatsAppIcon width={16} height={16} /> Enviar pelo WhatsApp
          </button>
          <button className="btn btn-outline btn-block" onClick={onClose}>
            Agora não
          </button>
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet title="Concluir atendimento" onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <div className="field">
          <label>Procedimento</label>
          <input value={treatment?.procedure || treatment?.name || ""} disabled />
        </div>

        <div className="field">
          <label>Valor do procedimento (R$) *</label>
          <input
            value={value}
            onChange={(e) => setValue(e.target.value)}
            inputMode="decimal"
            placeholder="0,00"
            required
            autoFocus={appointment.price == null}
          />
          <p className="hint">{appointment.price != null ? "Valor combinado no agendamento. Altere se mudou." : "Informe o valor real cobrado neste atendimento."}</p>
        </div>

        <button className="btn btn-primary btn-block" type="submit" disabled={saving}>
          {saving ? "Salvando..." : "Confirmar conclusão"}
        </button>
      </form>
    </Sheet>
  );
}
