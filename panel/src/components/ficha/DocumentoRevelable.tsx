"use client";
import { useState, useTransition } from "react";
import { revelarDocumento } from "@/app/(panel)/beneficiarios/[participante_id]/acciones";

/** Documento enmascarado. Revelarlo lo registra en la auditoría; solo admin y analista ven el botón. */
export function DocumentoRevelable({ participanteId, enmascarado, puedeRevelar }: { participanteId: string; enmascarado: string; puedeRevelar: boolean }) {
  const [completo, setCompleto] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <span className="cifra">{completo ?? enmascarado}</span>
      {puedeRevelar &&
        (completo ? (
          <button type="button" className="boton-borde !py-0.5 !px-2.5 !text-[13px]" onClick={() => setCompleto(null)}>
            Ocultar
          </button>
        ) : (
          <button
            type="button"
            className="boton-borde !py-0.5 !px-2.5 !text-[13px]"
            disabled={pendiente}
            onClick={() =>
              iniciar(async () => {
                setError(null);
                const r = await revelarDocumento(participanteId);
                if (r.ok && r.documento) setCompleto(r.documento);
                else setError(r.mensaje ?? "No se pudo mostrar.");
              })
            }
          >
            {pendiente ? "Mostrando…" : "Revelar"}
          </button>
        ))}
      <span role="status" aria-live="polite" className="t-pequeno">
        {error ? `⚠ ${error}` : completo ? "Quedó registrado que se consultó." : ""}
      </span>
    </span>
  );
}
