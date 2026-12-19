import { jsPDF } from "jspdf";
import logoUrl from "../assets/logo-mariana.png?inline";
import assinaturaUrl from "../assets/atestado-assinatura.png?inline";

export interface ReciboParams {
  payerName: string;
  value: number;
  paymentMethod?: string | null;
  /** Ex.: "Podologia Completa". */
  reference: string;
  /** Data do atendimento (YYYY-MM-DD). */
  serviceDateISO: string;
  /** Data do recibo (YYYY-MM-DD). */
  dateISO: string;
  city?: string;
}

const WINE = "#A65A50"; // cobre/rosé da logo
const FOOTER = "#4A2723"; // chocolate da logo
const INK = "#3A1F1B";

const UNITS = ["", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "onze", "doze", "treze", "quatorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove"];
const TENS = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
const HUNDREDS = ["", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos", "setecentos", "oitocentos", "novecentos"];

function below1000(n: number): string {
  if (n === 0) return "";
  if (n === 100) return "cem";
  const h = Math.floor(n / 100);
  const r = n % 100;
  const parts: string[] = [];
  if (h) parts.push(HUNDREDS[h]);
  if (r) {
    if (r < 20) parts.push(UNITS[r]);
    else parts.push(TENS[Math.floor(r / 10)] + (r % 10 ? ` e ${UNITS[r % 10]}` : ""));
  }
  return parts.join(" e ");
}

function integerInWords(n: number): string {
  if (n === 0) return "zero";
  const millions = Math.floor(n / 1_000_000);
  const thousands = Math.floor((n % 1_000_000) / 1000);
  const rest = n % 1000;
  const parts: string[] = [];
  if (millions) parts.push(`${below1000(millions)} ${millions === 1 ? "milhão" : "milhões"}`);
  if (thousands) parts.push(thousands === 1 ? "mil" : `${below1000(thousands)} mil`);
  if (rest) parts.push(below1000(rest));
  // "e" entre grupos quando o último grupo é centena redonda ou menor que 100
  if (parts.length > 1 && (rest < 100 || rest % 100 === 0)) {
    return parts.slice(0, -1).join(", ") + " e " + parts[parts.length - 1];
  }
  return parts.join(", ");
}

/** Ex.: 180 -> "cento e oitenta reais"; 90.5 -> "noventa reais e cinquenta centavos". */
export function valueInWords(value: number): string {
  const cents = Math.round(value * 100);
  const reais = Math.floor(cents / 100);
  const c = cents % 100;
  const reaisText = reais ? `${integerInWords(reais)} ${reais === 1 ? "real" : "reais"}` : "";
  const centsText = c ? `${integerInWords(c)} ${c === 1 ? "centavo" : "centavos"}` : "";
  if (reaisText && centsText) return `${reaisText} e ${centsText}`;
  return reaisText || centsText || "zero real";
}

function longDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" });
}

function brl(v: number): string {
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function buildReciboPdf(p: ReciboParams): Blob {
  // Meia folha (A5 deitada): formato de recibo, sem página vazia.
  const doc = new jsPDF({ unit: "pt", format: "a5", orientation: "landscape" });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const m = 36;

  // Moldura fina
  doc.setDrawColor("#EBD3CA");
  doc.setLineWidth(1);
  doc.roundedRect(18, 18, W - 36, H - 36, 8, 8, "S");

  // Cabeçalho: logo à esquerda, título e valor à direita
  const logoW = 150;
  const logoH = logoW * (201 / 480);
  doc.addImage(logoUrl, "PNG", m, 30, logoW, logoH);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(22);
  doc.setTextColor(WINE);
  doc.text("RECIBO", W - m, 52, { align: "right" });

  const boxW = 170;
  const boxH = 34;
  const boxX = W - m - boxW;
  doc.setDrawColor(WINE);
  doc.setLineWidth(1.4);
  doc.roundedRect(boxX, 64, boxW, boxH, 6, 6, "S");
  doc.setFontSize(18);
  doc.setTextColor(INK);
  doc.text(brl(p.value), boxX + boxW / 2, 64 + 23, { align: "center" });

  doc.setDrawColor(WINE);
  doc.setLineWidth(0.8);
  doc.line(m, 112, W - m, 112);

  // Campos
  const [sy, sm, sd] = p.serviceDateISO.split("-");
  const words = valueInWords(p.value);
  const rows: [string, string][] = [
    ["RECEBI DE", p.payerName],
    ["A IMPORTÂNCIA DE", words.charAt(0).toUpperCase() + words.slice(1)],
    ["REFERENTE A", `${p.reference.trim() || "Atendimento de podologia"} · realizado em ${sd}/${sm}/${sy}`],
  ];
  if (p.paymentMethod) rows.push(["FORMA DE PAGAMENTO", p.paymentMethod]);

  let y = 136;
  const labelW = 130;
  rows.forEach(([label, value]) => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor("#9A7A70");
    doc.text(label, m, y);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(12);
    doc.setTextColor(INK);
    const lines = doc.splitTextToSize(value, W - m * 2 - labelW) as string[];
    doc.text(lines, m + labelW, y);
    y += Math.max(1, lines.length) * 15 + 7;
    doc.setDrawColor("#F1E0D9");
    doc.setLineWidth(0.6);
    doc.line(m, y - 12, W - m, y - 12);
  });

  doc.setFont("helvetica", "italic");
  doc.setFontSize(9.5);
  doc.setTextColor("#8A706A");
  doc.text("Por ser verdade, firmo o presente recibo, dando plena e total quitação.", m, y + 4);

  // Assinatura + data
  const footerH = 30;
  const footerY = H - 18 - footerH - 8;
  const sigW = 170;
  const sigH = sigW * (87 / 900);
  const sigY = footerY - 56;
  doc.addImage(assinaturaUrl, "PNG", W - m - sigW, sigY, sigW, sigH);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(INK);
  doc.text("Paula Mariana Couto Santos Silva", W - m - sigW / 2, sigY + sigH + 14, { align: "center" });
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.text("PODÓLOGA", W - m - sigW / 2, sigY + sigH + 26, { align: "center" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor("#8A706A");
  doc.text(`${p.city ?? "Salvador"}, ${longDate(p.dateISO)}.`, m, sigY + sigH + 14);

  // Rodapé: linha fina cobre + contatos centralizados
  doc.setDrawColor("#C98F80");
  doc.setLineWidth(1);
  doc.line(m, footerY, W - m, footerY);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(FOOTER);
  const wa = "WhatsApp  (71) 99600-5874";
  const ig = "@marianacoutopodologa";
  const gap = 24;
  const wWa = doc.getTextWidth(wa);
  const wIg = doc.getTextWidth(ig);
  const startX = (W - (wWa + gap + wIg)) / 2;
  const ty = footerY + 19;
  doc.text(wa, startX, ty);
  doc.setFillColor("#C98F80");
  doc.circle(startX + wWa + gap / 2, ty - 3.5, 2, "F");
  doc.text(ig, startX + wWa + gap, ty);

  return doc.output("blob");
}
