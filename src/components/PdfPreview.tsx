import { useEffect, useState } from "react";
import { Sheet } from "./Sheet";
import { shareOrDownloadPdf } from "../lib/pdf";

interface Props {
  blob: Blob;
  filename: string;
  title?: string;
  /** Volta para a edição (não fecha tudo). */
  onBack: () => void;
  /** Chamado depois de compartilhar/baixar. */
  onDone: () => void;
  onClose: () => void;
}

/** Mostra o PDF gerado para conferência antes de compartilhar ou baixar. */
export function PdfPreview({ blob, filename, title = "Conferir antes de enviar", onBack, onDone, onClose }: Props) {
  const [url, setUrl] = useState<string>("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);

  const confirm = async () => {
    setBusy(true);
    try {
      await shareOrDownloadPdf(blob, filename);
      onDone();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet title={title} onClose={onClose}>
      <div className="stack">
        <div style={{ border: "1.5px solid var(--line)", borderRadius: 14, overflow: "hidden", background: "#fff" }}>
          {url && (
            <iframe
              title="Pré-visualização do PDF"
              src={`${url}#toolbar=0&navpanes=0&view=FitH`}
              style={{ width: "100%", height: "58vh", border: 0, display: "block" }}
            />
          )}
        </div>
        {url && (
          <a href={url} target="_blank" rel="noopener" style={{ fontSize: 13, color: "var(--pine-dark)", fontWeight: 600, textAlign: "center" }}>
            Abrir em tela cheia para ler melhor
          </a>
        )}
        <div className="row">
          <button className="btn btn-outline btn-block" onClick={onBack} disabled={busy}>
            Voltar e editar
          </button>
          <button className="btn btn-primary btn-block" onClick={confirm} disabled={busy}>
            {busy ? "Abrindo..." : "Compartilhar / baixar"}
          </button>
        </div>
      </div>
    </Sheet>
  );
}
