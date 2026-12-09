"use client";
import { useState, useTransition } from "react";
import { enviarEnlacePendiente } from "@/app/(panel)/embudo/acciones";

interface Props {
  envioId: string;
  participanteId: string;
  aliadoNombre: string;
  /** El aliado ya tiene URL cargada. Sin URL el botón queda deshabilitado (PRD 7.3). */
  habilitado: boolean;
}

export function BotonEnviarEnlace({ envioId, participanteId, aliadoNombre, habilitado }: Props) {
  const [pendiente, iniciar] = useTransition();
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null);

  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        className="boton-secundario !py-1.5 !px-3 !text-[14px] self-start"
        disabled={!habilitado || pendiente || mensaje?.ok === true}
        title={habilitado ? undefined : `${aliadoNombre} todavía no tiene enlace cargado`}
        onClick={() => {
          if (!window.confirm(`Se enviará por WhatsApp el enlace de ${aliadoNombre}. ¿Continuar?`)) return;
          iniciar(async () => {
            const r = await enviarEnlacePendiente(envioId, participanteId);
            setMensaje({ ok: r.ok, texto: r.mensaje });
          });
        }}
      >
        {pendiente ? "Enviando…" : "Enviar enlace pendiente"}
      </button>
      {!habilitado && <span className="t-pequeno">{aliadoNombre} aún no tiene enlace cargado.</span>}
      <p role="status" aria-live="polite" className="t-pequeno">
        {mensaje ? `${mensaje.ok ? "✔ " : "⚠ "}${mensaje.texto}` : ""}
      </p>
    </div>
  );
}
