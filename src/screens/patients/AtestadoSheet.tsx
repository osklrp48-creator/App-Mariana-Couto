import { useState } from "react";
import { Sheet } from "../../components/Sheet";
import { buildAtestadoPdf, type AtestadoParams } from "../../lib/atestado";
import { shareOrDownloadPdf } from "../../lib/pdf";
import { todayISO } from "../../lib/format";
import { useToast } from "../../contexts/ToastContext";

const CONDITIONS = [
  "Unha encravada com inflamação",
  "Onicocriptose",
  "Micose de unha (onicomicose)",
  "Calosidade / calo plantar",
  "Fissuras plantares",
  "Verruga plantar",
];

const PRESET_ADAPTATIONS = [
  "Uso de calçados abertos (como sandálias ou sapatos fechados que não pressionem o local afetado).",
  "Evitar o uso de sapatos fechados, para não agravar as dores na região.",
  "Evitar longos períodos em pé, quando possível.",
  "Manter o local limpo e seco.",
];

interface Props {
  patientName: string;
  onClose: () => void;
}

export function AtestadoSheet({ patientName, onClose }: Props) {
  const { show } = useToast();
  const [gender, setGender] = useState<"F" | "M">("F");
  const [placeKind, setPlaceKind] = useState<"" | "trabalha" | "estuda">("");
  const [placeName, setPlaceName] = useState("");
  const [condition, setCondition] = useState(CONDITIONS[0]);
  const [side, setSide] = useState<"" | "direito" | "esquerdo" | "ambos">("");
  const [selected, setSelected] = useState<boolean[]>(PRESET_ADAPTATIONS.map((_, i) => i === 0));
  const [extra, setExtra] = useState("");
  const [period, setPeriod] = useState("");
  const [visitDate, setVisitDate] = useState("");
  const [visitTime, setVisitTime] = useState("");
  const [dateISO, setDateISO] = useState(todayISO());
  const [busy, setBusy] = useState(false);

  const adaptations = [
    ...PRESET_ADAPTATIONS.filter((_, i) => selected[i]),
    ...extra.split("\n").map((l) => l.trim()).filter(Boolean),
  ];
  const canGenerate = condition.trim().length > 0 && adaptations.length > 0;

  const generate = async () => {
    if (!canGenerate) return;
    setBusy(true);
    try {
      const params: AtestadoParams = {
        patientName,
        gender,
        place: placeKind && placeName.trim() ? { kind: placeKind, name: placeName } : undefined,
        condition,
        side: side || undefined,
        adaptations,
        period: period || undefined,
        visit: visitDate ? { dateISO: visitDate, time: visitTime || undefined } : undefined,
        dateISO,
      };
      const blob = buildAtestadoPdf(params);
      const safe = patientName.replace(/[^\p{L}\p{N} ]/gu, "").trim().replace(/\s+/g, "-");
      await shareOrDownloadPdf(blob, `atestado-${safe}.pdf`);
      onClose();
    } catch {
      show("Não foi possível gerar o atestado.", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet title="Gerar atestado" onClose={onClose}>
      <div className="stack">
        <div className="field">
          <label>Paciente</label>
          <input value={patientName} disabled />
        </div>

        <div className="field">
          <label>Tratamento no texto</label>
          <select value={gender} onChange={(e) => setGender(e.target.value as "F" | "M")}>
            <option value="F">A paciente (feminino)</option>
            <option value="M">O paciente (masculino)</option>
          </select>
        </div>

        <div className="field">
          <label>Local de trabalho ou escola (opcional)</label>
          <select value={placeKind} onChange={(e) => setPlaceKind(e.target.value as "" | "trabalha" | "estuda")}>
            <option value="">Não informar</option>
            <option value="trabalha">Trabalha na empresa</option>
            <option value="estuda">Estuda na escola</option>
          </select>
        </div>
        {placeKind && (
          <div className="field">
            <label>{placeKind === "estuda" ? "Nome da escola" : "Nome da empresa"}</label>
            <input value={placeName} onChange={(e) => setPlaceName(e.target.value)} />
          </div>
        )}

        <div className="field">
          <label>Condição tratada *</label>
          <input value={condition} onChange={(e) => setCondition(e.target.value)} list="atestado-conditions" />
          <datalist id="atestado-conditions">
            {CONDITIONS.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </div>

        <div className="field">
          <label>Pé afetado (opcional)</label>
          <select value={side} onChange={(e) => setSide(e.target.value as typeof side)}>
            <option value="">Não informar</option>
            <option value="direito">Direito</option>
            <option value="esquerdo">Esquerdo</option>
            <option value="ambos">Ambos</option>
          </select>
        </div>

        <div className="field">
          <label>Adaptações recomendadas *</label>
          {PRESET_ADAPTATIONS.map((text, i) => (
            <label key={text} style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 14, margin: "6px 0", textTransform: "none", letterSpacing: 0, fontWeight: 400, color: "var(--ink)" }}>
              <input
                type="checkbox"
                checked={selected[i]}
                onChange={(e) => setSelected((s) => s.map((v, j) => (j === i ? e.target.checked : v)))}
                style={{ width: 18, height: 18, marginTop: 2, flexShrink: 0 }}
              />
              <span>{text}</span>
            </label>
          ))}
          <textarea
            value={extra}
            onChange={(e) => setExtra(e.target.value)}
            rows={3}
            placeholder="Outras adaptações (uma por linha)"
            style={{ marginTop: 6 }}
          />
        </div>

        <div className="field">
          <label>Data e horário do atendimento (opcional)</label>
          <div className="row" style={{ gap: 8 }}>
            <input type="date" value={visitDate} onChange={(e) => setVisitDate(e.target.value)} />
            <input type="time" value={visitTime} onChange={(e) => setVisitTime(e.target.value)} disabled={!visitDate} />
          </div>
        </div>

        <div className="field">
          <label>Período (opcional)</label>
          <input value={period} onChange={(e) => setPeriod(e.target.value)} placeholder="Ex.: 15 dias" />
        </div>

        <div className="field">
          <label>Data do atestado</label>
          <input type="date" value={dateISO} onChange={(e) => setDateISO(e.target.value)} />
        </div>

        <button className="btn btn-primary btn-block" onClick={generate} disabled={!canGenerate || busy}>
          {busy ? "Gerando..." : "Gerar e compartilhar PDF"}
        </button>
      </div>
    </Sheet>
  );
}
