import { useState } from "react";
import { cloudRepo } from "../../lib/cloudRepo";
import type { Appointment, Patient, Revenue, Treatment } from "../../db/types";
import { formatCurrency, formatDateISOToBR, todayISO } from "../../lib/format";
import { CANNOT_COMPLETE_REASON, canCompleteAppointment } from "../../lib/businessLogic";
import { CheckIcon, EditIcon, FileTextIcon, TagIcon, TrashIcon } from "../../components/icons";
import { useToast } from "../../contexts/ToastContext";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { PaymentSheet } from "./PaymentSheet";
import { DiscountSheet } from "./DiscountSheet";
import { CompleteAppointmentSheet } from "./CompleteAppointmentSheet";
import { ExtraListSheet } from "./ExtraListSheet";
import { ContactRow } from "../../components/ContactRow";
import { AtestadoSheet } from "../patients/AtestadoSheet";
import { ReciboSheet } from "./ReciboSheet";
import { useMoneyVisibility } from "../../lib/moneyVisibility";

const STATUS_PILL: Record<string, string> = {
  Agendado: "pill-blue",
  Concluído: "pill-green",
  Cancelado: "pill-red",
};

interface AppointmentCardProps {
  appointment: Appointment;
  patient?: Patient;
  treatment?: Treatment;
  revenue?: Revenue;
  expenseCount: number;
  extraCount: number;
  showDate?: boolean;
  /** Todos os atendimentos da paciente (para o atestado). */
  patientAppointments?: Appointment[];
  /** Soma de tudo que foi lançado como receita neste atendimento (procedimento + extras). */
  totalReceived?: number;
  onEdit: () => void;
  onExpense: () => void;
}

export function AppointmentCard({
  appointment,
  patient,
  treatment,
  revenue,
  expenseCount,
  extraCount,
  showDate,
  patientAppointments,
  totalReceived,
  onEdit,
  onExpense,
}: AppointmentCardProps) {
  const { show } = useToast();
  const { fmt } = useMoneyVisibility();
  const [showAtestado, setShowAtestado] = useState(false);
  const [showRecibo, setShowRecibo] = useState(false);
  const overdue = appointment.status === "Agendado" && appointment.date < todayISO();
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [showPaymentSheet, setShowPaymentSheet] = useState(false);
  const [showDiscountSheet, setShowDiscountSheet] = useState(false);
  const [showCompleteSheet, setShowCompleteSheet] = useState(false);
  const [showExtraSheet, setShowExtraSheet] = useState(false);

  const handleCompleteClick = async () => {
    const ok = await canCompleteAppointment(appointment.id);
    if (!ok) {
      show(CANNOT_COMPLETE_REASON, "error");
      // Já abre a tela de despesas para lançar o deslocamento agora.
      onExpense();
      return;
    }
    setShowCompleteSheet(true);
  };

  const handleCancel = async () => {
    await cloudRepo.appointments.update(appointment.id, { status: "Cancelado", updatedAt: new Date().toISOString() });
    setConfirmingCancel(false);
    show("Consulta cancelada");
  };

  const handleDelete = async () => {
    await cloudRepo.expenses.removeByAppointment(appointment.id);
    await cloudRepo.revenues.removeByAppointment(appointment.id);
    await cloudRepo.appointments.remove(appointment.id);
    setConfirmingDelete(false);
    show("Consulta, despesas e receita vinculadas removidas");
  };

  const togglePayment = async () => {
    if (!revenue) return;
    if (revenue.status === "Pago") {
      await cloudRepo.revenues.update(revenue.id, { status: "Pendente", paymentMethod: null });
      show("Pagamento revertido para pendente");
    } else {
      setShowPaymentSheet(true);
    }
  };

  return (
    <div className={`card ${overdue ? "card-overdue" : ""}`}>
      <div className="row-between" style={{ alignItems: "flex-start" }}>
        <div>
          <div className="row" style={{ gap: 8 }}>
            <span className="mono" style={{ fontWeight: 700, color: "var(--wine)", fontSize: 13.5 }}>
              {appointment.time}
            </span>
            <span className={`pill ${overdue ? "pill-amber" : STATUS_PILL[appointment.status]}`}>{overdue ? "Falta concluir" : appointment.status}</span>
          </div>
          <p style={{ fontWeight: 600, fontSize: 15.5, marginTop: 5 }}>{patient?.name ?? "Paciente removido"}</p>
          <p style={{ fontSize: 12.5, color: "var(--ink-faint)" }}>
            {treatment?.name}
            {appointment.price != null && appointment.status !== "Concluído" && (
              <span style={{ color: "var(--green)", fontWeight: 700 }}> · {fmt(appointment.price)}</span>
            )}
            {showDate ? ` · ${formatDateISOToBR(appointment.date)}` : ""}
          </p>
          {appointment.notes && (
            <p style={{ fontSize: 12.5, color: "var(--ink-soft)", marginTop: 4, fontStyle: "italic" }}>
              {appointment.notes}
            </p>
          )}
        </div>
        <div className="row">
          <button className="icon-btn" onClick={onEdit} aria-label="Editar">
            <EditIcon />
          </button>
          <button className="icon-btn" style={{ color: "var(--red)" }} onClick={() => setConfirmingDelete(true)} aria-label="Excluir">
            <TrashIcon />
          </button>
        </div>
      </div>

      {appointment.status !== "Cancelado" && (
        <div className="row" style={{ flexWrap: "wrap", marginTop: 12, gap: 8 }}>
          <button className="btn btn-sm btn-outline" onClick={onExpense}>
            {expenseCount > 0 ? `Despesas (${expenseCount})` : "+ Despesa"}
          </button>

          {appointment.status === "Agendado" && (
            <>
              <button className="btn btn-sm btn-primary" onClick={handleCompleteClick}>
                <CheckIcon width={14} height={14} /> Concluir
              </button>
              <button className="btn btn-sm" style={{ background: "var(--pine-tint)", color: "var(--pine-dark)" }} onClick={() => setConfirmingCancel(true)}>
                Cancelar
              </button>
            </>
          )}

          {appointment.status === "Concluído" && patient && (
            <button className="btn btn-sm btn-outline" onClick={() => setShowAtestado(true)}>
              <FileTextIcon width={14} height={14} /> Atestado
            </button>
          )}

          {appointment.status === "Concluído" && patient && revenue?.status === "Pago" && (
            <button className="btn btn-sm btn-outline" onClick={() => setShowRecibo(true)}>
              <FileTextIcon width={14} height={14} /> Recibo
            </button>
          )}

          {appointment.status === "Concluído" && revenue && (
            <>
              <button
                className={`btn btn-sm ${revenue.status === "Pago" ? "btn-outline" : "btn-accent"}`}
                onClick={togglePayment}
              >
                {revenue.status === "Pago" ? `✓ Pago (${revenue.paymentMethod})` : `Confirmar pagamento · ${formatCurrency(revenue.value)}`}
              </button>
              {revenue.status === "Pendente" && (
                <button className="btn btn-sm btn-outline" onClick={() => setShowDiscountSheet(true)}>
                  <TagIcon width={14} height={14} /> Ajustar valor
                </button>
              )}
              <button className="btn btn-sm btn-outline" onClick={() => setShowExtraSheet(true)}>
                {extraCount > 0 ? `Extras (${extraCount})` : "+ Extra"}
              </button>
            </>
          )}
        </div>
      )}

      {appointment.status === "Agendado" && appointment.date > todayISO() && (
        <ContactRow patient={patient} appointment={appointment} />
      )}

      {confirmingCancel && (
        <ConfirmDialog
          title="Cancelar consulta"
          message="Deseja marcar esta consulta como cancelada?"
          confirmLabel="Cancelar consulta"
          danger
          onConfirm={handleCancel}
          onCancel={() => setConfirmingCancel(false)}
        />
      )}
      {confirmingDelete && (
        <ConfirmDialog
          title="Excluir consulta"
          message="Isso remove o registro permanentemente, junto com as despesas e a receita vinculadas a este atendimento."
          confirmLabel="Excluir"
          danger
          onConfirm={handleDelete}
          onCancel={() => setConfirmingDelete(false)}
        />
      )}
      {showPaymentSheet && revenue && <PaymentSheet revenue={revenue} onClose={() => setShowPaymentSheet(false)} />}
      {showDiscountSheet && revenue && (
        <DiscountSheet revenue={revenue} onClose={() => setShowDiscountSheet(false)} />
      )}
      {showCompleteSheet && (
        <CompleteAppointmentSheet
          appointment={appointment}
          treatment={treatment}
          onClose={() => setShowCompleteSheet(false)}
        />
      )}
      {showAtestado && patient && (
        <AtestadoSheet
          patientName={patient.name}
          appointments={(patientAppointments ?? [appointment]).slice().sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time))}
          preselectId={appointment.id}
          onClose={() => setShowAtestado(false)}
        />
      )}
      {showRecibo && patient && revenue && (
        <ReciboSheet
          patientName={patient.name}
          serviceDateISO={appointment.date}
          defaultValue={totalReceived ?? revenue.value}
          paymentMethod={revenue.paymentMethod}
          reference={treatment?.name ?? ""}
          onClose={() => setShowRecibo(false)}
        />
      )}
      {showExtraSheet && <ExtraListSheet appointment={appointment} onClose={() => setShowExtraSheet(false)} />}
    </div>
  );
}
