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

/** "hoje", "amanhã", "na quinta-feira, 24/12" ou "no sábado, 26/12" (com a preposição certa). */
export function dayPhrase(dateISO: string): string {
  const label = relativeDayLabel(dateISO);
  if (label === "hoje" || label === "amanhã") return label;
  return /^(sábado|sabado|domingo)/.test(label) ? `no ${label}` : `na ${label}`;
}

/** Saudação conforme a hora de agora: Bom dia (até 11h59), Boa tarde (até 17h59), Boa noite. */
export function greeting(now: Date = new Date()): string {
  const h = now.getHours();
  if (h >= 5 && h < 12) return "Bom dia";
  if (h >= 12 && h < 18) return "Boa tarde";
  return "Boa noite";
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
  const dia = dayPhrase(a.date);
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
      text: `${greeting()}, ${nome}! ${dia.charAt(0).toUpperCase() + dia.slice(1)} às ${a.time} estarei aí para o seu atendimento de podologia. Qualquer imprevisto, é só me avisar.`,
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

// Região de atendimento: Salvador, Lauro de Freitas e região metropolitana.
const METRO_CITIES = [
  "salvador", "lauro de freitas", "camacari", "simoes filho", "candeias", "dias d'avila", "dias davila",
  "madre de deus", "sao francisco do conde", "vera cruz", "itaparica", "mata de sao joao", "pojuca", "sao sebastiao do passe",
];

/** "Estrada de campinas Número 368" -> "Estrada de campinas, 368" (geocodificadores não entendem "Número"). */
export function cleanAddress(address: string): string {
  return address
    .replace(/\s+/g, " ")
    .replace(/[,\s]*\b(?:n[úu]mero|n[ºo°]\.?|num\.?|n\.)\s*(?=\d)/gi, ", ")
    .replace(/^[,\s]+/, "")
    .trim();
}

/** Garante a cidade no endereço (sem ela, mapas e Uber podem escolher outro estado). */
export function withCity(raw: string): string {
  const address = cleanAddress(raw);
  const n = address
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
  if (METRO_CITIES.some((c) => n.includes(c))) return /\bba\b|bahia/.test(n) ? address : `${address}, BA`;
  return `${address}, Salvador - BA`;
}

export function buildRouteOptions(rawAddress: string, patientName: string): RouteOption[] {
  const address = withCity(rawAddress);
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
const METRO_BOX = { minLon: -38.85, minLat: -13.2, maxLon: -38.05, maxLat: -12.45 };
const inMetro = (lat: number, lng: number) =>
  lat >= METRO_BOX.minLat && lat <= METRO_BOX.maxLat && lng >= METRO_BOX.minLon && lng <= METRO_BOX.maxLon;

async function getJson<T>(url: string): Promise<T | null> {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 2500);
    const res = await fetch(url, { signal: ctrl.signal, headers: { "Accept-Language": "pt-BR" } });
    clearTimeout(timer);
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

export async function geocodeAddress(address: string): Promise<{ lat: number; lng: number } | null> {
  const clean = cleanAddress(address);
  const parts = clean.split(",").map((x) => x.trim()).filter(Boolean);
  const attempts = [
    ...new Set([
      withCity(clean),
      withCity(parts.slice(0, 3).join(", ")),
      withCity(parts.slice(0, 2).join(", ")),
      withCity((parts[0] ?? "").replace(/\s+\d{1,4}$/, "")), // sem o número do apto/casa no fim
      withCity(parts[0] ?? ""), // só a rua: aproxima o destino se o número não existir no mapa
    ]),
  ].filter((x) => x && x !== withCity(""));
  const box = `${METRO_BOX.minLon},${METRO_BOX.maxLat},${METRO_BOX.maxLon},${METRO_BOX.minLat}`;

  type Coords = { lat: number; lng: number } | null;
  const nominatim = async (): Promise<Coords> => {
    for (const q of attempts) {
      const data = await getJson<{ lat: string; lon: string }[]>(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=br&viewbox=${box}&bounded=1&q=${encodeURIComponent(q)}`,
      );
      const r = data?.[0];
      if (r && inMetro(parseFloat(r.lat), parseFloat(r.lon))) return { lat: parseFloat(r.lat), lng: parseFloat(r.lon) };
    }
    return null;
  };
  const photon = async (): Promise<Coords> => {
    for (const q of attempts) {
      const data = await getJson<{ features?: { geometry: { coordinates: [number, number] } }[] }>(
        `https://photon.komoot.io/api/?limit=3&lat=-12.97&lon=-38.5&bbox=${METRO_BOX.minLon},${METRO_BOX.minLat},${METRO_BOX.maxLon},${METRO_BOX.maxLat}&q=${encodeURIComponent(q)}`,
      );
      for (const f of data?.features ?? []) {
        const [lng, lat] = f.geometry.coordinates;
        if (inMetro(lat, lng)) return { lat, lng };
      }
    }
    return null;
  };
  // Os dois serviços rodam ao mesmo tempo; vale o primeiro que achar. Teto de 4,5 s no total.
  return new Promise<Coords>((resolve) => {
    let pending = 2;
    const done = (c: Coords) => {
      if (c) resolve(c);
      else if (--pending === 0) resolve(null);
    };
    nominatim().then(done, () => done(null));
    photon().then(done, () => done(null));
    setTimeout(() => resolve(null), 4500);
  });
}

export function uberUrl(address: string, patientName: string, coords?: { lat: number; lng: number } | null): string {
  address = withCity(address);
  const base = "https://m.uber.com/ul/?action=setPickup&pickup=my_location";
  const name = `&dropoff[nickname]=${encodeURIComponent(patientName)}`;
  const addr = `&dropoff[formatted_address]=${encodeURIComponent(address)}`;
  const geo = coords ? `&dropoff[latitude]=${coords.lat}&dropoff[longitude]=${coords.lng}` : "";
  return base + geo + addr + name;
}

/** Link direto do app do Uber (esquema uber://), usado quando já temos as coordenadas. */
export function uberAppUrl(address: string, patientName: string, coords: { lat: number; lng: number }): string {
  return (
    "uber://?action=setPickup&pickup=my_location" +
    `&dropoff[latitude]=${coords.lat}&dropoff[longitude]=${coords.lng}` +
    `&dropoff[nickname]=${encodeURIComponent(patientName)}` +
    `&dropoff[formatted_address]=${encodeURIComponent(withCity(address))}`
  );
}

export function collectionText(patientName: string, value: string, dateBR: string): string {
  return `Olá, ${firstName(patientName)}! Aqui é a Mariana Couto. Passando para lembrar do pagamento do atendimento de ${dateBR} (${value}). Pode ser Pix ou outra forma. Obrigada! 🌸`;
}

export function reviewText(patientName: string, url: string): string {
  return `Olá, ${firstName(patientName)}! Foi um prazer te atender. 🌸 Sua opinião é muito importante para mim. Se puder, deixe uma avaliação sobre o atendimento neste link: ${url} Muito obrigada!`;
}
