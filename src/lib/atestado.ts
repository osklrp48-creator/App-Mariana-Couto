import { jsPDF } from "jspdf";
import logoUrl from "../assets/logo-mariana.png?inline";
import assinaturaUrl from "../assets/atestado-assinatura.png?inline";

export interface AtestadoParams {
  patientName: string;
  gender: "F" | "M";
  /** Local de trabalho ou escola (opcional). */
  place?: { kind: "trabalha" | "estuda"; name: string };
  condition: string;
  /** Ex.: "no pé direito". Opcional. */
  side?: "direito" | "esquerdo" | "ambos";
  adaptations: string[];
  /** Ex.: "15 dias". Opcional. */
  period?: string;
  /** Atendimentos que constam no atestado (opcional). */
  visits?: { dateISO: string; time?: string }[];
  /** YYYY-MM-DD */
  dateISO: string;
  city?: string;
}

const WINE = "#A65A50"; // cobre/rosé da logo
const FOOTER = "#4A2723"; // chocolate da logo
const INK = "#3A1F1B";

function longDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" });
}

function sideText(side?: AtestadoParams["side"]): string {
  if (side === "direito") return " no pé direito";
  if (side === "esquerdo") return " no pé esquerdo";
  if (side === "ambos") return " em ambos os pés";
  return "";
}

export function buildAtestadoPdf(p: AtestadoParams): Blob {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const margin = 56;
  const textW = W - margin * 2;
  let y = 36;

  // Logo
  const logoW = 170;
  const logoH = logoW * (201 / 480);
  doc.addImage(logoUrl, "PNG", (W - logoW) / 2, y, logoW, logoH);
  y += logoH + 34;

  // Título
  doc.setFont("helvetica", "bold");
  doc.setFontSize(17);
  doc.setTextColor(WINE);
  doc.text("ATESTADO DE PODOLOGIA", W / 2, y, { align: "center" });
  y += 46;

  doc.setFont("helvetica", "normal");
  // Textos longos (muitas visitas/adaptações) usam letra e espaçamento menores para caber.
  const dense = (p.visits?.length ?? 0) > 3 || p.adaptations.length >= 3;
  doc.setFontSize(dense ? 12 : 13);
  doc.setTextColor(INK);
  const lh = dense ? 17 : 22;

  const paragraph = (text: string, opts: { justify?: boolean; gap?: number } = {}) => {
    const lines = doc.splitTextToSize(text, textW) as string[];
    lines.forEach((line, i) => {
      const last = i === lines.length - 1;
      if (opts.justify && !last) doc.text(line, margin, y, { align: "justify", maxWidth: textW });
      else doc.text(line, margin, y);
      y += lh;
    });
    y += opts.gap ?? (dense ? 8 : 14);
  };

  paragraph(`Assunto: Solicitação de Adequações Temporárias para ${p.patientName} em Tratamento de podologia`, { gap: 14 });
  paragraph("Prezados(as) responsáveis,", { gap: 2 });

  const art = p.gender === "M" ? "O paciente" : "A paciente";
  const placeText = p.place?.name.trim()
    ? p.place.kind === "estuda"
      ? `, que estuda na escola ${p.place.name.trim()}`
      : `, que trabalha na empresa ${p.place.name.trim()}`
    : "";
  const periodText = p.period?.trim() ? ` pelo período de ${p.period.trim()}` : "";
  paragraph(
    `${art} ${p.patientName}${placeText}, encontra-se em tratamento, ocasionado por ${p.condition.trim()}${sideText(p.side)}. ` +
      `E por recomendação profissional, necessita das seguintes adaptações temporárias${periodText}:`,
    { justify: true, gap: 4 }
  );

  const visits = [...(p.visits ?? [])].sort((a, b) =>
    (a.dateISO + (a.time ?? "")).localeCompare(b.dateISO + (b.time ?? ""))
  );
  const fmtVisit = (v: { dateISO: string; time?: string }) => {
    const [vy, vm, vd] = v.dateISO.split("-");
    return `${vd}/${vm}/${vy}${v.time ? `, às ${v.time}` : ""}`;
  };
  if (visits.length === 1) {
    paragraph(`${art} compareceu ao atendimento podológico em ${fmtVisit(visits[0])}.`, { gap: 6 });
  } else if (visits.length >= 2 && visits.length <= 4) {
    const parts = visits.map(fmtVisit);
    const last = parts.pop();
    paragraph(`${art} compareceu aos atendimentos podológicos em ${parts.join("; ")}; e ${last}.`, { gap: 6 });
  } else if (visits.length > 4) {
    paragraph(`${art} compareceu aos atendimentos podológicos nas seguintes datas:`, { gap: 2 });
    visits.forEach((v) => {
      doc.text(`•  ${fmtVisit(v)}`, margin + 12, y);
      y += lh;
    });
    y += 8;
  }

  const items = p.adaptations.map((a) => a.trim()).filter(Boolean);
  items.forEach((item, i) => {
    const prefix = `${i + 1}.`;
    const lines = doc.splitTextToSize(item, textW - 28) as string[];
    doc.text(prefix, margin + 8, y);
    lines.forEach((line) => {
      doc.text(line, margin + 28, y);
      y += lh;
    });
  });
  y += 12;

  paragraph("Agradecemos pela compreensão e ficamos à disposição para fornecer maiores informações, se necessário.", {
    justify: true,
    gap: 18,
  });

  doc.setTextColor("#8A706A");
  doc.text(`${p.city ?? "Salvador"}, ${longDate(p.dateISO)}.`, margin, y);
  y += 20;

  // Assinatura — ancorada acima do rodapé
  const footerH = 44;
  const sigW = 250;
  const sigH = sigW * (87 / 900);
  const sigBlock = sigH + 44;
  const sigY = Math.max(y + 22, Math.min(y + 70, H - footerH - 40 - sigBlock));
  doc.addImage(assinaturaUrl, "PNG", (W - sigW) / 2, sigY, sigW, sigH);
  doc.setTextColor(INK);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(12);
  doc.text("Paula Mariana Couto Santos Silva", W / 2, sigY + sigH + 18, { align: "center" });
  doc.setFont("helvetica", "bold");
  doc.text("PODÓLOGA", W / 2, sigY + sigH + 35, { align: "center" });

  // Rodapé: linha fina cobre + contatos centralizados
  const fy = H - footerH - 14;
  doc.setDrawColor("#C98F80");
  doc.setLineWidth(1);
  doc.line(margin, fy, W - margin, fy);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(FOOTER);
  const wa = "WhatsApp  (71) 99600-5874";
  const ig = "@marianacoutopodologa";
  const gap = 26;
  const wWa = doc.getTextWidth(wa);
  const wIg = doc.getTextWidth(ig);
  const startX = (W - (wWa + gap + wIg)) / 2;
  const ty = fy + 26;
  doc.text(wa, startX, ty);
  doc.setFillColor("#C98F80");
  doc.circle(startX + wWa + gap / 2, ty - 3.5, 2, "F");
  doc.text(ig, startX + wWa + gap, ty);

  return doc.output("blob");
}
