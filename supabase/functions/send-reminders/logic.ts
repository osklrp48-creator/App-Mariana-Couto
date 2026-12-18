// Lógica pura (sem rede) para decidir quais lembretes enviar. Testável.

export const SALVADOR_OFFSET = "-03:00"; // Brasil não usa horário de verão desde 2019.

const MIN = 60 * 1000;

export interface ApptRow {
  id: string;
  user_id: string;
  patient_id: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  notified_60: boolean;
  notified_30: boolean;
}

export interface DueReminder {
  appointmentId: string;
  userId: string;
  patientId: string;
  kind: 60 | 30;
  time: string;
}

export function appointmentTimestamp(date: string, time: string): number {
  return Date.parse(`${date}T${time}:00${SALVADOR_OFFSET}`);
}

/**
 * Aviso de 1h: de 60 até 30 min antes. Aviso de 30 min: de 30 min antes até a hora marcada.
 * Faixas largas para que um minuto perdido do agendador não perca o aviso.
 */
export function findDueReminders(rows: ApptRow[], nowMs: number): DueReminder[] {
  const out: DueReminder[] = [];
  for (const r of rows) {
    const diff = appointmentTimestamp(r.date, r.time) - nowMs;
    if (Number.isNaN(diff)) continue;
    if (!r.notified_60 && diff <= 60 * MIN && diff > 30 * MIN) {
      out.push({ appointmentId: r.id, userId: r.user_id, patientId: r.patient_id, kind: 60, time: r.time });
    }
    if (!r.notified_30 && diff <= 30 * MIN && diff > 0) {
      out.push({ appointmentId: r.id, userId: r.user_id, patientId: r.patient_id, kind: 30, time: r.time });
    }
  }
  return out;
}

export function buildMessage(kind: 60 | 30, patientName: string, time: string) {
  if (kind === 60) {
    return { title: "Consulta em 1 hora", body: `${patientName} às ${time}` };
  }
  return { title: `Não esqueça de "${patientName}"!`, body: `Consulta às ${time}` };
}
