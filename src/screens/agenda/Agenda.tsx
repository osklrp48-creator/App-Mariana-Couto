import { useState } from "react";
import { PageHeader } from "../../components/PageHeader";
import type { Appointment } from "../../db/types";
import { addDaysISO, longDateLabel, todayISO, weekdayLabel } from "../../lib/format";
import { usePatients, useTreatments, useAppointments, useRevenues, useExpenses } from "../../lib/entityHooks";
import { normalizeSearch } from "../../lib/search";
import { AppointmentCard } from "./AppointmentCard";
import { AppointmentForm } from "./AppointmentForm";
import { ExpenseListSheet } from "./ExpenseListSheet";
import { CalendarIcon, ChevronDownIcon, PlusIcon, SearchIcon } from "../../components/icons";

export function Agenda() {
  const [query, setQuery] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Appointment | undefined>();
  const [expenseFor, setExpenseFor] = useState<Appointment | undefined>();
  const [pastOpen, setPastOpen] = useState(true);
  const [pendingOpen, setPendingOpen] = useState(true);
  const [payOpen, setPayOpen] = useState(true);

  const { data: appointments, loading: la } = useAppointments();
  const { data: patients, loading: lp } = usePatients();
  const { data: treatments, loading: lt } = useTreatments();
  const { data: revenues, loading: lr } = useRevenues();
  const { data: allExpenses, loading: le } = useExpenses();

  if (la || lp || lt || lr || le) return null;

  const patientById = new Map(patients.map((p) => [p.id, p]));
  const treatmentById = new Map(treatments.map((t) => [t.id, t]));
  const revenueByAppointment = new Map(revenues.filter((r) => r.appointmentId).map((r) => [r.appointmentId as string, r]));
  const expenseCountByAppointment = new Map<string, number>();
  for (const e of allExpenses) {
    expenseCountByAppointment.set(e.appointmentId, (expenseCountByAppointment.get(e.appointmentId) ?? 0) + 1);
  }
  const appointmentById = new Map(appointments.map((a) => [a.id, a]));
  const extraCountByAppointment = new Map<string, number>();
  for (const r of revenues) {
    if (!r.appointmentId) continue;
    const owner = appointmentById.get(r.appointmentId);
    if (owner && r.id === owner.revenueId) continue; // procedure revenue, not an extra
    extraCountByAppointment.set(r.appointmentId, (extraCountByAppointment.get(r.appointmentId) ?? 0) + 1);
  }

  const today = todayISO();
  const tomorrow = addDaysISO(today, 1);

  const renderCard = (a: Appointment, showDate: boolean) => (
    <AppointmentCard
      key={a.id}
      appointment={a}
      patient={patientById.get(a.patientId)}
      treatment={treatmentById.get(a.treatmentId)}
      revenue={revenueByAppointment.get(a.id)}
      expenseCount={expenseCountByAppointment.get(a.id) ?? 0}
      extraCount={extraCountByAppointment.get(a.id) ?? 0}
      showDate={showDate}
      totalReceived={revenues.filter((r) => r.appointmentId === a.id && r.status === "Pago").reduce((sum, r) => sum + r.value, 0) || undefined}
      patientAppointments={appointments.filter((x) => x.patientId === a.patientId)}
      onEdit={() => setEditing(a)}
      onExpense={() => setExpenseFor(a)}
    />
  );

  if (query.trim()) {
    const q = normalizeSearch(query);
    const results = appointments
      .filter((a) => {
        const name = normalizeSearch(patientById.get(a.patientId)?.name ?? "");
        const treatmentName = normalizeSearch(treatmentById.get(a.treatmentId)?.name ?? "");
        return name.includes(q) || treatmentName.includes(q);
      })
      .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));

    return (
      <div className="stack">
        <PageHeader title="Agenda" />
        <SearchBar query={query} setQuery={setQuery} />
        <div className="stack" style={{ gap: 10 }}>
          {results.length === 0 ? (
            <div className="empty">
              <SearchIcon />
              <p>Nenhuma consulta encontrada.</p>
            </div>
          ) : (
            results.map((a) => renderCard(a, true))
          )}
        </div>
        <FormsAndFab
          showForm={showForm}
          setShowForm={setShowForm}
          editing={editing}
          setEditing={setEditing}
          expenseFor={expenseFor}
          setExpenseFor={setExpenseFor}
        />
      </div>
    );
  }

  const past = appointments.filter((a) => a.date < today);
  // Consultas que já passaram mas nunca foram marcadas como concluídas ou
  // canceladas — ficaram "abertas" e precisam de confirmação manual.
  const pendingConfirmation = past
    .filter((a) => a.status === "Agendado")
    .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
  // Atendimentos concluídos cujo pagamento ainda não foi confirmado.
  const awaitingPayment = appointments
    .filter((a) => a.status === "Concluído" && revenueByAppointment.get(a.id)?.status === "Pendente")
    .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
  const awaitingIds = new Set(awaitingPayment.map((a) => a.id));
  const pastResolved = past
    .filter((a) => a.status !== "Agendado" && !awaitingIds.has(a.id))
    .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
  const upcoming = appointments.filter((a) => a.date >= today);

  const countHoje = appointments.filter((a) => a.date === today).length;
  const countFuturo = appointments.filter((a) => a.date > today).length;
  const countPendente = pendingConfirmation.length;

  const byDate = new Map<string, Appointment[]>();
  for (const a of upcoming) {
    const list = byDate.get(a.date) ?? [];
    list.push(a);
    byDate.set(a.date, list);
  }
  const orderedDates = [...byDate.keys()].sort();

  const dayLabel = (date: string) => {
    if (date === today) return "Hoje";
    if (date === tomorrow) return "Amanhã";
    return `${weekdayLabel(date)}, ${longDateLabel(date)}`;
  };

  return (
    <div className="stack">
      <PageHeader title="Agenda" />
      <SearchBar query={query} setQuery={setQuery} />

      <div className="card" style={{ padding: "6px 14px" }}>
        <table className="stat-table">
          <tbody>
            <tr>
              <td>Atendimentos hoje</td>
              <td>{countHoje}</td>
            </tr>
            <tr>
              <td>Atendimentos futuros</td>
              <td>{countFuturo}</td>
            </tr>
            <tr>
              <td>Pendentes de confirmação</td>
              <td style={{ color: countPendente > 0 ? "var(--red)" : undefined }}>{countPendente}</td>
            </tr>
          </tbody>
        </table>
      </div>

      {pendingConfirmation.length > 0 && (
        <div className="overdue-box">
          <div className={`collapsible-header ${pendingOpen ? "open" : ""}`} style={{ padding: 0 }} onClick={() => setPendingOpen((v) => !v)}>
            <div>
              <p style={{ fontWeight: 700, color: "#7a5a00" }}>
                {pendingConfirmation.length} atendimento{pendingConfirmation.length === 1 ? "" : "s"} sem concluir
              </p>
              <p style={{ fontSize: 12.5, color: "#7a5a00", opacity: 0.85 }}>Já passaram da data. Conclua ou cancele.</p>
            </div>
            <ChevronDownIcon />
          </div>
          {pendingOpen && (
            <div className="stack" style={{ gap: 10, marginTop: 10 }}>
              {pendingConfirmation.map((a) => renderCard(a, true))}
            </div>
          )}
        </div>
      )}

      {awaitingPayment.length > 0 && (
        <div className="overdue-box">
          <div className={`collapsible-header ${payOpen ? "open" : ""}`} style={{ padding: 0 }} onClick={() => setPayOpen((v) => !v)}>
            <div>
              <p style={{ fontWeight: 700, color: "#7a5a00" }}>
                {awaitingPayment.length} pagamento{awaitingPayment.length === 1 ? "" : "s"} a confirmar
              </p>
              <p style={{ fontSize: 12.5, color: "#7a5a00", opacity: 0.85 }}>Atendimento concluído. Falta confirmar o pagamento.</p>
            </div>
            <ChevronDownIcon />
          </div>
          {payOpen && (
            <div className="stack" style={{ gap: 10, marginTop: 10 }}>
              {awaitingPayment.map((a) => renderCard(a, true))}
            </div>
          )}
        </div>
      )}

      {orderedDates.length === 0 && past.length === 0 && (
        <div className="empty">
          <CalendarIcon />
          <p>Nenhuma consulta agendada ainda.</p>
        </div>
      )}

      {orderedDates.map((date) => {
        const list = [...byDate.get(date)!].sort((a, b) => a.time.localeCompare(b.time));
        const highlighted = date === today || date === tomorrow;
        return (
          <div key={date}>
            <div className="day-group-header">
              <span className="day-title">{dayLabel(date)}</span>
              {highlighted && <span className="day-badge">{list.length} consulta{list.length === 1 ? "" : "s"}</span>}
            </div>
            <div className="stack" style={{ gap: 10 }}>
              {list.map((a) => renderCard(a, false))}
            </div>
          </div>
        );
      })}

      {pastResolved.length > 0 && (
        <div>
          <div className={`collapsible-header ${pastOpen ? "open" : ""}`} onClick={() => setPastOpen((v) => !v)}>
            <span className="section-title" style={{ margin: 0 }}>
              Consultas anteriores ({pastResolved.length})
            </span>
            <ChevronDownIcon />
          </div>
          {pastOpen && (
            <div className="stack" style={{ gap: 10, marginTop: 8 }}>
              {pastResolved.map((a) => renderCard(a, true))}
            </div>
          )}
        </div>
      )}

      <FormsAndFab
        showForm={showForm}
        setShowForm={setShowForm}
        editing={editing}
        setEditing={setEditing}
        expenseFor={expenseFor}
        setExpenseFor={setExpenseFor}
      />
    </div>
  );
}

function SearchBar({ query, setQuery }: { query: string; setQuery: (v: string) => void }) {
  return (
    <div className="search-box">
      <SearchIcon />
      <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar por paciente ou tratamento..." />
    </div>
  );
}

function FormsAndFab({
  showForm,
  setShowForm,
  editing,
  setEditing,
  expenseFor,
  setExpenseFor,
}: {
  showForm: boolean;
  setShowForm: (v: boolean) => void;
  editing?: Appointment;
  setEditing: (v: Appointment | undefined) => void;
  expenseFor?: Appointment;
  setExpenseFor: (v: Appointment | undefined) => void;
}) {
  return (
    <>
      <button className="fab" onClick={() => setShowForm(true)} aria-label="Nova consulta">
        <PlusIcon />
      </button>
      {showForm && <AppointmentForm onClose={() => setShowForm(false)} />}
      {editing && <AppointmentForm appointment={editing} onClose={() => setEditing(undefined)} />}
      {expenseFor && <ExpenseListSheet appointment={expenseFor} onClose={() => setExpenseFor(undefined)} />}
    </>
  );
}
