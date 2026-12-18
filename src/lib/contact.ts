import type { Appointment, Patient } from "../db/types";
import { addDaysISO, todayISO, weekdayLabel } from "./format";
import { phoneDigits } from "./phone";

/** Número no formato internacional para o WhatsApp (assume Brasil, +55). */
export function whatsappNumber(phone: string): string | null {
  const d = phoneDigits(phone);
  if (d.length < 10) return null;
  return d.startsWith("55") && d.length >= 12 ? d : `55${d}`;
}

export function whatsappUrl(phone: string, text?: string): string | null {
  const n = whatsappNumber(phone);
  if (!n) return null;
  return `https://wa.me/${n}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}

export function telUrl(phone: string): string | null {
  const d = phoneDigits(phone);
  return d.length >= 8 ? `tel:+${whatsappNumber(phone) ?? d}` : null;
}

export function firstName(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] ?? "";
}

/** "hoje", "amanhã" ou "sábado, 19/12". */
export function relativeDayLabel(dateISO: string): string {
  const today = todayISO();
  if (dateISO === today) return "hoje";
  if (dateISO === addDaysISO(today, 1)) return "amanhã";
  const [, m, d] = dateISO.split("-");
  return `${weekdayLabel(dateISO).toLowerCase()}, ${d}/${m}`;
}

export interface WhatsAppTemplate {
  id: string;
  title: string;
  text: string;
  icon: "check" | "bell" | "pin" | "calendar" | "chat";
  suggested?: boolean;
}

export function buildWhatsAppTemplates(patient: Patient, a: Appointment): WhatsAppTemplate[] {
  const nome = firstName(patient.name);
  const dia = relativeDayLabel(a.date);
  const hoje = a.date === todayISO();
  return [
    {
      id: "confirmar",
      title: "Confirmar atendimento",
      icon: "check",
      suggested: !hoje,
      text: `Olá, ${nome}! Aqui é a Mariana Couto, podóloga. Passando para confirmar seu atendimento ${dia}, às ${a.time}. Responda 1 para confirmar ou 2 para reagendar. 🌸`,
    },
    {
      id: "lembrete",
      title: "Lembrete do dia",
      icon: "bell",
      suggested: hoje,
      text: `Bom dia, ${nome}! ${hoje ? "Hoje" : `Em ${dia}`} às ${a.time} estarei aí para o seu atendimento de podologia. Qualquer imprevisto, é só me avisar.`,
    },
    {
      id: "caminho",
      title: "Estou a caminho",
      icon: "pin",
      text: `${nome}, estou a caminho! Chego em breve. 🌸`,
    },
    {
      id: "reagendar",
      title: "Reagendar",
      icon: "calendar",
      text: `Olá, ${nome}! Preciso ajustar o horário do seu atendimento (${dia}, ${a.time}). Podemos marcar para…`,
    },
    {
      id: "livre",
      title: "Mensagem livre",
      icon: "chat",
      text: "",
    },
  ];
}

export interface RouteOption {
  id: "maps" | "waze" | "uber" | "99";
  name: string;
  sub: string;
  url: string;
  /** O 99 não tem link público com destino: copia o endereço antes de abrir. */
  copyAddress?: boolean;
}

export function buildRouteOptions(address: string, patientName: string): RouteOption[] {
  const q = encodeURIComponent(address);
  return [
    {
      id: "uber",
      name: "Uber",
      sub: "Abre o app com o destino preenchido",
      url: `https://m.uber.com/ul/?action=setPickup&pickup=my_location&dropoff[formatted_address]=${q}&dropoff[nickname]=${encodeURIComponent(patientName)}`,
    },
    {
      id: "99",
      name: "99",
      sub: "Copia o endereço e abre o 99",
      url: "https://99app.com/",
      copyAddress: true,
    },
    { id: "maps", name: "Mapas", sub: "Rota de carro ou moto", url: `https://maps.apple.com/?daddr=${q}&dirflg=d` },
    { id: "waze", name: "Waze", sub: "Rota com trânsito em tempo real", url: `https://waze.com/ul?q=${q}&navigate=yes` },
  ];
}
