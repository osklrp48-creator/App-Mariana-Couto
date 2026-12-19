import { useState } from "react";
import { Sheet } from "../../components/Sheet";
import { buildReciboPdf } from "../../lib/recibo";
import { PdfPreview } from "../../components/PdfPreview";
import { todayISO } from "../../lib/format";
import { useToast } from "../../contexts/ToastContext";

interface Props {
  patientName: string;
  /** Data do atendimento (YYYY-MM-DD). */
  serviceDateISO: string;
  defaultValue: number;
  paymentMethod?: string | null;
  reference: string;
  onClose: () => void;
}

export function ReciboSheet({ patientName, serviceDateISO, defaultValue, paymentMethod, reference, onClose }: Props) {
  const { show } = useToast();
  const [value, setValue] = useState(String(defaultValue).replace(".", ","));
  const [ref, setRef] = useState(reference);
  const [payer, setPayer] = useState(patientName);
  const [dateISO, setDateISO] = useState(todayISO());
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<{ blob: Blob; filename: string } | null>(null);

  const numeric = parseFloat(value.replace(",", "."));
  const valid = !Number.isNaN(numeric) && numeric > 0 && payer.trim().length > 0;

  const generate = async () => {
    if (!valid) return;
    setBusy(true);
    try {
      const blob = buildReciboPdf({
        payerName: payer.trim(),
        value: numeric,
        paymentMethod,
        reference: ref,
        serviceDateISO,
        dateISO,
      });
      const safe = payer.replace(/[^\p{L}\p{N} ]/gu, "").trim().replace(/\s+/g, "-");
      setPreview({ blob, filename: `recibo-${safe}.pdf` });
    } catch {
      show("Não foi possível gerar o recibo.", "error");
    } finally {
      setBusy(false);
    }
  };

  if (preview) {
    return <PdfPreview blob={preview.blob} filename={preview.filename} onBack={() => setPreview(null)} onDone={onClose} onClose={onClose} />;
  }

  return (
    <Sheet title="Gerar recibo" onClose={onClose}>
      <div className="stack">
        <div className="field">
          <label>Recebi de</label>
          <input value={payer} onChange={(e) => setPayer(e.target.value)} />
        </div>
        <div className="grid-2">
          <div className="field">
            <label>Valor (R$)</label>
            <input value={value} onChange={(e) => setValue(e.target.value)} inputMode="decimal" />
          </div>
          <div className="field">
            <label>Data do recibo</label>
            <input type="date" value={dateISO} onChange={(e) => setDateISO(e.target.value)} />
          </div>
        </div>
        <div className="field">
          <label>Referente a</label>
          <input value={ref} onChange={(e) => setRef(e.target.value)} />
        </div>
        {paymentMethod && <p style={{ fontSize: 12.5, color: "var(--ink-soft)" }}>Forma de pagamento: {paymentMethod}</p>}
        <button className="btn btn-primary btn-block" disabled={!valid || busy} onClick={generate}>
          {busy ? "Gerando..." : "Ver recibo"}
        </button>
      </div>
    </Sheet>
  );
}
