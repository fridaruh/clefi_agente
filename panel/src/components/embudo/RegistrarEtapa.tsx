"use client";
import { useActionState, useId, useState } from "react";
import { registrarEtapa, type ResultadoAccion } from "@/app/(panel)/embudo/acciones";
import { ETAPAS_SEGUIMIENTO } from "@/lib/catalogo";

interface Props {
  participanteId: string;
  aliados: { id: string; nombre: string }[];
  aliadoInicial?: string | null;
  /** Fecha de hoy en Bogotá (AAAA-MM-DD), calculada en el servidor. */
  hoy: string;
  etiqueta?: string;
}

/** Formulario corto para "Registrar etapa" (PRD 7.3). Solo se muestra a admin y analista. */
export function RegistrarEtapa({ participanteId, aliados, aliadoInicial, hoy, etiqueta = "Registrar etapa" }: Props) {
  const [abierto, setAbierto] = useState(false);
  const [estado, accion, enviando] = useActionState<ResultadoAccion | null, FormData>(registrarEtapa, null);
  const id = useId();
  const exito = estado?.ok === true;

  return (
    <div className="flex flex-col gap-2">
      {!abierto || exito ? (
        <button
          type="button"
          className="boton-borde !py-1.5 !px-3 !text-[14px] self-start"
          aria-expanded={abierto && !exito}
          aria-controls={id}
          onClick={() => setAbierto(true)}
        >
          {etiqueta}
        </button>
      ) : null}
      {abierto && !exito && (
        <form id={id} action={accion} className="flex flex-col gap-2 rounded-xl border border-linea p-3 bg-fondo/50">
          <input type="hidden" name="participante_id" value={participanteId} />
          <label className="flex flex-col gap-1">
            <span className="t-pequeno">Aliado</span>
            <select name="aliado_id" className="campo" defaultValue={aliadoInicial ?? aliados[0]?.id} required>
              {aliados.map((a) => (
                <option key={a.id} value={a.id}>{a.nombre}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="t-pequeno">Etapa</span>
            <select name="etapa" className="campo" defaultValue="postulo" required>
              {ETAPAS_SEGUIMIENTO.map((e) => (
                <option key={e.id} value={e.id}>{e.nombre}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="t-pequeno">Fecha</span>
            <input name="fecha" type="date" className="campo" defaultValue={hoy} max={hoy} required />
          </label>
          <label className="flex flex-col gap-1">
            <span className="t-pequeno">Nota (opcional)</span>
            <textarea name="nota" className="campo" rows={2} maxLength={500} />
          </label>
          <div className="flex gap-2">
            <button type="submit" className="boton-primario !py-1.5 !px-3 !text-[14px]" disabled={enviando}>
              {enviando ? "Guardando…" : "Guardar"}
            </button>
            <button type="button" className="boton-borde !py-1.5 !px-3 !text-[14px]" onClick={() => setAbierto(false)}>
              Cancelar
            </button>
          </div>
        </form>
      )}
      <p role="status" aria-live="polite" className="t-pequeno min-h-0">
        {estado ? `${estado.ok ? "✔ " : "⚠ "}${estado.mensaje}` : ""}
      </p>
    </div>
  );
}
