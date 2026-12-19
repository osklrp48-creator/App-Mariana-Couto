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
      url: uberUrl(address, patientName),
    },
    {
      id: "99",
      name: "99",
      sub: "Copia o endereço. Depois é só abrir o 99 e colar",
      url: "https://99app.com/",
      copyAddress: true,
    },
    { id: "maps", name: "Mapas", sub: "Rota de carro ou moto", url: `https://maps.apple.com/?daddr=${q}&dirflg=d` },
    { id: "waze", name: "Waze", sub: "Rota com trânsito em tempo real", url: `https://waze.com/ul?q=${q}&navigate=yes` },
  ];
}

/**
 * Converte o endereço em latitude/longitude (OpenStreetMap/Nominatim).
 * Tenta o endereço completo e, se não achar, versões mais curtas
 * (complemento como "Torre 01, Ap 1304" costuma atrapalhar). Falha em silêncio.
 */
export async function geocodeAddress(address: string): Promise<{ lat: number; lng: number } | null> {
  const parts = address.split(",").map((x) => x.trim()).filter(Boolean);
  const attempts = [...new Set([address, parts.slice(0, 3).join(", "), parts.slice(0, 2).join(", ")])].filter(Boolean);
  for (const q of attempts) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 4000);
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=br&q=${encodeURIComponent(q)}`,
        { signal: ctrl.signal, headers: { "Accept-Language": "pt-BR" } },
      );
      clearTimeout(timer);
      if (!res.ok) continue;
      const data = (await res.json()) as { lat: string; lon: string }[];
      if (data[0]) return { lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon) };
    } catch {
      /* tenta a próxima versão */
    }
  }
  return null;
}

export function uberUrl(address: string, patientName: string, coords?: { lat: number; lng: number } | null): string {
  const base = "https://m.uber.com/ul/?action=setPickup&pickup=my_location";
  const name = `&dropoff[nickname]=${encodeURIComponent(patientName)}`;
  const addr = `&dropoff[formatted_address]=${encodeURIComponent(address)}`;
  const geo = coords ? `&dropoff[latitude]=${coords.lat}&dropoff[longitude]=${coords.lng}` : "";
  return base + geo + addr + name;
}

export function collectionText(patientName: string, value: string, dateBR: string): string {
  return `Olá, ${firstName(patientName)}! Aqui é a Mariana Couto. Passando para lembrar do pagamento do atendimento de ${dateBR} (${value}). Pode ser Pix ou outra forma. Obrigada! 🌸`;
}

export function reviewText(patientName: string, url: string): string {
  return `Olá, ${firstName(patientName)}! Foi um prazer te atender. 🌸 Sua opinião é muito importante para mim. Se puder, deixe uma avaliação sobre o atendimento neste link: ${url} Muito obrigada!`;
}
