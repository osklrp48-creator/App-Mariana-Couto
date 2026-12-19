import { useState } from "react";
import { greeting, todayISO } from "../lib/format";
import { getPermissionState, requestNotificationPermission } from "../lib/notifications";
import { usePatients, useTreatments, useAppointments, useRevenues } from "../lib/entityHooks";
import { useMoneyVisibility } from "../lib/moneyVisibility";
import { BellIcon, CalendarIcon, CheckIcon, EyeIcon, EyeOffIcon, PhoneIcon, PlusIcon, RouteIcon, UsersIcon, WhatsAppIcon } from "../components/icons";
import logo from "../assets/logo-mariana.png";
import { Sheet } from "../components/Sheet";
import { RouteSheet, WhatsAppSheet } from "../components/ContactSheets";
import { AppointmentForm } from "./agenda/AppointmentForm";
import { CompleteAppointmentSheet } from "./agenda/CompleteAppointmentSheet";
import { PatientForm } from "./patients/PatientForm";
import { canCompleteAppointment, CANNOT_COMPLETE_REASON } from "../lib/businessLogic";
import { telUrl, whatsappNumber } from "../lib/contact";
import type { Appointment } from "../db/types";
import { useToast } from "../contexts/ToastContext";

export function Dashboard() {
  const { hidden: moneyHidden, toggle: toggleMoney, fmt } = useMoneyVisibility();
  const { show } = useToast();
  const today = todayISO();
  const monthPrefix = today.slice(0, 7);

  const { data: patients, loading: lp } = usePatients();
  const { data: treatments, loading: lt } = useTreatments();
  const { data: appointments, loading: la } = useAppointments();
  const { data: revenues, loading: lr } = useRevenues();

  const [permission, setPermission] = useState(getPermissionState());
  const [dismissedBanner, setDismissedBanner] = useState(false);
  const [chooser, setChooser] = useState(false);
  const [newAppt, setNewAppt] = useState(false);
  const [newPatient, setNewPatient] = useState(false);
  const [waFor, setWaFor] = useState<Appointment | undefined>();
  const [routeFor, setRouteFor] = useState<Appointment | undefined>();
  const [completeFor, setCompleteFor] = useState<Appointment | undefined>();

  if (lp || lt || la || lr) return null;

  const patientById = new Map(patients.map((p) => [p.id, p]));
  const treatmentById = new Map(treatments.map((t) => [t.id, t]));

  const nowHHMM = new Date().toTimeString().slice(0, 5);
  const todayAll = appointments
    .filter((a) => a.date === today && a.status !== "Cancelado")
    .sort((a, b) => a.time.localeCompare(b.time));
  const doneCount = todayAll.filter((a) => a.status === "Concluído").length;

  const open = appointments
    .filter((a) => a.status === "Agendado" && (a.date > today || (a.date === today && a.time >= nowHHMM)))
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const next = open[0];
  const nextPatient = next ? patientById.get(next.patientId) : undefined;
  const nextTreatment = next ? treatmentById.get(next.treatmentId) : undefined;

  const hoursUntil = (a: Appointment) => {
    if (a.date !== today) return null;
    const [h, m] = a.time.split(":").map(Number);
    const now = new Date();
    const mins = h * 60 + m - (now.getHours() * 60 + now.getMinutes());
    if (mins <= 0) return "agora";
    return mins >= 60 ? `em ${Math.floor(mins / 60)}h${mins % 60 ? String(mins % 60).padStart(2, "0") : ""}` : `em ${mins} min`;
  };

  const handleComplete = async (a: Appointment) => {
    if (!(await canCompleteAppointment(a.id))) {
      show(`${CANNOT_COMPLETE_REASON} Abra a Agenda para lançar.`, "error");
      return;
    }
    setCompleteFor(a);
  };

  const receivedThisMonth = revenues
    .filter((r) => r.status === "Pago" && r.date.startsWith(monthPrefix))
    .reduce((sum, r) => sum + r.value, 0);

  const pending = revenues.filter((r) => r.status === "Pendente").reduce((sum, r) => sum + r.value, 0);

  const handleEnable = async () => {
    const result = await requestNotificationPermission();
    setPermission(result);
    if (result === "granted") show("Notificações ativadas!");
    else if (result === "denied") show("Permissão negada pelo navegador.", "error");
  };

  const showBanner = permission !== "granted" && permission !== "unsupported" && !dismissedBanner;

  return (
    <div className="stack">
      <div className="row-between">
        <div>
          <img src={logo} alt="Mariana Couto" className="logo-head" />
          <p style={{ color: "var(--ink-soft)", fontSize: 13, marginTop: 6 }}>
            {greeting()}, Mariana ·{" "}
            {new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" })}
          </p>
        </div>
        <button className="icon-btn" onClick={toggleMoney} aria-label={moneyHidden ? "Mostrar valores" : "Ocultar valores"}>
          {moneyHidden ? <EyeOffIcon /> : <EyeIcon />}
        </button>
      </div>

      {showBanner && (
        <div className="banner">
          <BellIcon />
          <div style={{ flex: 1 }}>
            <p style={{ fontWeight: 600 }}>Ative os lembretes de consulta</p>
            <p style={{ fontSize: 13, opacity: 0.85, marginTop: 2 }}>
              Receba um aviso 1 hora e 30 minutos antes de cada atendimento, mesmo com o app fechado.
            </p>
            <div className="actions">
              <button className="btn btn-sm" style={{ background: "rgba(255,255,255,0.15)", color: "#fff" }} onClick={handleEnable}>
                Ativar notificações
              </button>
              <button className="btn btn-sm" style={{ background: "transparent", color: "rgba(255,255,255,0.85)" }} onClick={() => setDismissedBanner(true)}>
                Agora não
              </button>
            </div>
          </div>
        </div>
      )}

      {next ? (
        <>
          <div className="hero-next">
            <span className="eyebrow">
              Próximo atendimento{hoursUntil(next) ? ` · ${hoursUntil(next)}` : next.date > today ? ` · ${next.date.split("-").reverse().slice(0, 2).join("/")}` : ""}
            </span>
            <p>
              <span className="time">{next.time}</span>
              <span className="who">{nextPatient?.name ?? "Paciente removido"}</span>
            </p>
            <span className="where">
              {nextTreatment?.name}
              {next.price != null ? ` · ${fmt(next.price)}` : ""}
              {nextPatient?.address ? ` · ${nextPatient.address}` : ""}
            </span>
          </div>
          <div className="act-grid">
            {nextPatient && telUrl(nextPatient.phone) ? (
              <a className="act-btn" href={telUrl(nextPatient.phone)!}>
                <PhoneIcon /> Ligar
              </a>
            ) : (
              <button className="act-btn" disabled>
                <PhoneIcon /> Ligar
              </button>
            )}
            <button className="act-btn wa" disabled={!nextPatient || !whatsappNumber(nextPatient.phone)} onClick={() => setWaFor(next)}>
              <WhatsAppIcon /> WhatsApp
            </button>
            <button className="act-btn" disabled={!nextPatient} onClick={() => setRouteFor(next)}>
              <RouteIcon /> Rota
            </button>
            <button className="act-btn primary" onClick={() => handleComplete(next)}>
              <CheckIcon /> Concluir
            </button>
          </div>
        </>
      ) : (
        <div className="card">
          <div className="empty">
            <CalendarIcon />
            <p>Nenhum atendimento à frente. Toque no + para agendar.</p>
          </div>
        </div>
      )}

      <div>
        <div className="row-between">
          <p className="section-title">Atendimentos de hoje</p>
          {todayAll.length > 0 && (
            <span style={{ fontSize: 12, fontWeight: 700, color: "var(--ink-soft)" }}>
              {doneCount} de {todayAll.length} concluídos
            </span>
          )}
        </div>
        <div className="stack" style={{ gap: 8, marginTop: 8 }}>
          {todayAll.length === 0 ? (
            <div className="card">
              <div className="empty">
                <CalendarIcon />
                <p>Nenhuma consulta para hoje.</p>
              </div>
            </div>
          ) : (
            todayAll.map((a) => {
              const done = a.status === "Concluído";
              const late = !done && a.time < nowHHMM;
              return (
                <div key={a.id} className={`day-row ${done ? "ok" : late ? "late" : ""}`}>
                  <span className="t">{a.time}</span>
                  <div>
                    <p className="n">{patientById.get(a.patientId)?.name ?? "Paciente removido"}</p>
                    <p className="s">{treatmentById.get(a.treatmentId)?.name}</p>
                  </div>
                  <span className="st">
                    {done ? (
                      <>
                        <CheckIcon width={14} height={14} /> Concluído
                      </>
                    ) : late ? (
                      "Falta concluir"
                    ) : null}
                  </span>
                </div>
              );
            })
          )}
        </div>
      </div>

      <div className="row" style={{ gap: 10 }}>
        <div className="stat-tile">
          <p className="l">Recebido no mês</p>
          <p className="v" style={{ fontSize: 22, color: "var(--green)" }}>{fmt(receivedThisMonth)}</p>
        </div>
        <div className="stat-tile">
          <p className="l">A receber</p>
          <p className="v" style={{ fontSize: 22 }}>{fmt(pending)}</p>
        </div>
      </div>

      <button className="fab-plus rg" onClick={() => setChooser(true)} aria-label="Novo">
        <PlusIcon width={26} height={26} />
      </button>

      {chooser && (
        <Sheet title="O que deseja criar?" onClose={() => setChooser(false)}>
          <div className="stack" style={{ gap: 10 }}>
            <button className="opt-btn primary" onClick={() => { setChooser(false); setNewAppt(true); }}>
              <span className="ico"><CalendarIcon /></span>
              <span>
                <span className="tt">Novo agendamento</span>
                <span className="sub">Escolha paciente, horário e valor a cobrar</span>
              </span>
            </button>
            <button className="opt-btn" onClick={() => { setChooser(false); setNewPatient(true); }}>
              <span className="ico"><UsersIcon /></span>
              <span>
                <span className="tt">Novo paciente</span>
                <span className="sub">Nome, telefone e endereço</span>
              </span>
            </button>
          </div>
        </Sheet>
      )}
      {newAppt && <AppointmentForm onClose={() => setNewAppt(false)} />}
      {newPatient && <PatientForm onClose={() => setNewPatient(false)} />}
      {waFor && patientById.get(waFor.patientId) && (
        <WhatsAppSheet patient={patientById.get(waFor.patientId)!} appointment={waFor} onClose={() => setWaFor(undefined)} />
      )}
      {routeFor && patientById.get(routeFor.patientId) && (
        <RouteSheet patient={patientById.get(routeFor.patientId)!} onClose={() => setRouteFor(undefined)} />
      )}
      {completeFor && (
        <CompleteAppointmentSheet
          appointment={completeFor}
          treatment={treatmentById.get(completeFor.treatmentId)}
          onClose={() => setCompleteFor(undefined)}
        />
      )}
    </div>
  );
}
