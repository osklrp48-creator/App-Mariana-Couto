import { useState } from "react";
import { Sheet } from "../../components/Sheet";
import { XIcon } from "../../components/icons";
import { buildAtestadoPdf, type AtestadoParams } from "../../lib/atestado";
import { PdfPreview } from "../../components/PdfPreview";
import { formatDateISOToBR, todayISO } from "../../lib/format";
import type { Appointment } from "../../db/types";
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

const checkStyle: React.CSSProperties = {
  display: "flex",
  gap: 10,
  alignItems: "center",
  fontSize: 14,
  margin: "8px 0",
  textTransform: "none",
  letterSpacing: 0,
  fontWeight: 400,
  color: "var(--ink)",
};

interface Props {
  patientName: string;
  /** Atendimentos da paciente (mais recentes primeiro). */
  appointments: Appointment[];
  /** Visita já marcada ao abrir (ex.: pelo cartão da Agenda). */
  preselectId?: string;
  onClose: () => void;
}

export function AtestadoSheet({ patientName, appointments, preselectId, onClose }: Props) {
  const { show } = useToast();
  const [gender, setGender] = useState<"F" | "M">("F");
  const [placeKind, setPlaceKind] = useState<"" | "trabalha" | "estuda">("");
  const [placeName, setPlaceName] = useState("");
  const [condition, setCondition] = useState(CONDITIONS[0]);
  const [side, setSide] = useState<"" | "direito" | "esquerdo" | "ambos">("");
  const [selected, setSelected] = useState<boolean[]>(PRESET_ADAPTATIONS.map((_, i) => i === 0));
  const [extra, setExtra] = useState("");
  const [period, setPeriod] = useState("");
  const visitable = appointments.filter((a) => a.status !== "Cancelado");
  const [pickedIds, setPickedIds] = useState<string[]>(() => {
    if (preselectId && visitable.some((a) => a.id === preselectId)) return [preselectId];
    const latest = visitable.find((a) => a.status === "Concluído");
    return latest ? [latest.id] : [];
  });
  const [manual, setManual] = useState<{ date: string; time: string }[]>([]);
  const [dateISO, setDateISO] = useState(todayISO());
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<{ blob: Blob; filename: string } | null>(null);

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
        visits: [
          ...visitable.filter((a) => pickedIds.includes(a.id)).map((a) => ({ dateISO: a.date, time: a.time })),
          ...manual.filter((m) => m.date).map((m) => ({ dateISO: m.date, time: m.time || undefined })),
        ],
        dateISO,
      };
      const blob = buildAtestadoPdf(params);
      const safe = patientName.replace(/[^\p{L}\p{N} ]/gu, "").trim().replace(/\s+/g, "-");
      setPreview({ blob, filename: `atestado-${safe}.pdf` });
    } catch {
      show("Não foi possível gerar o atestado.", "error");
    } finally {
      setBusy(false);
    }
  };

  if (preview) {
    return <PdfPreview blob={preview.blob} filename={preview.filename} onBack={() => setPreview(null)} onDone={onClose} onClose={onClose} />;
  }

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
          <label>Atendimentos da paciente (opcional)</label>
          {visitable.length > 0 && (
            <div style={{ background: "var(--white)", border: "1.5px solid var(--line)", borderRadius: 10, padding: "6px 12px" }}>
              {visitable.map((a) => (
                <label key={a.id} style={checkStyle}>
                  <input
                    type="checkbox"
                    checked={pickedIds.includes(a.id)}
                    onChange={(e) =>
                      setPickedIds((ids) => (e.target.checked ? [...ids, a.id] : ids.filter((x) => x !== a.id)))
                    }
                    style={{ width: 18, height: 18, flexShrink: 0 }}
                  />
                  <span>
                    {formatDateISOToBR(a.date)} · {a.status === "Agendado" ? "Agendado" : "Concluído"}
                  </span>
                  <small style={{ marginLeft: "auto", color: "var(--ink-faint)" }}>{a.time}</small>
                </label>
              ))}
            </div>
          )}
          {manual.map((m, i) => (
            <div key={i} className="row" style={{ gap: 8 }}>
              <input
                type="date"
                value={m.date}
                aria-label="Data"
                onChange={(e) => setManual((l) => l.map((x, j) => (j === i ? { ...x, date: e.target.value } : x)))}
              />
              <input
                type="time"
                value={m.time}
                aria-label="Horário"
                onChange={(e) => setManual((l) => l.map((x, j) => (j === i ? { ...x, time: e.target.value } : x)))}
              />
              <button type="button" className="icon-btn" aria-label="Remover" onClick={() => setManual((l) => l.filter((_, j) => j !== i))}>
                <XIcon />
              </button>
            </div>
          ))}
          <button type="button" className="btn btn-ghost" onClick={() => setManual((l) => [...l, { date: "", time: "" }])}>
            + Adicionar outra data
          </button>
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
          {busy ? "Gerando..." : "Ver atestado"}
        </button>
      </div>
    </Sheet>
  );
}
