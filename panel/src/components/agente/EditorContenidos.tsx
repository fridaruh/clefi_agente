"use client";
import { useState, useTransition } from "react";
import type { ContenidoDetalle } from "@/types/db";
import { esUrlHttps, mensajeContenido } from "@/lib/plantilla/motor";
import { guardarContenido } from "@/app/(panel)/agente/plantilla/acciones";
import { fechaHora } from "@/lib/formato";
import { BurbujaWhatsApp } from "./BurbujaWhatsApp";
import { Aviso } from "./Confirmar";

/** Contenidos por detalle (PRD 10.1): una tarjeta por detalle con vista previa del mensaje de la Ruta 2. */
export function EditorContenidos({ contenidos, autores }: { contenidos: ContenidoDetalle[]; autores: Record<string, string> }) {
  return (
    <section aria-labelledby="titulo-contenidos" id="contenidos" className="space-y-4 scroll-mt-6">
      <div>
        <h2 id="titulo-contenidos" className="t-seccion">Contenidos por detalle</h2>
        <p className="t-pequeno mt-1">
          Lo que el agente le explica a la persona sobre cada detalle por mejorar (Ruta 2). El mensaje une qué es, por qué importa y
          cómo conseguirlo; si hay enlace, lo agrega al final.
        </p>
      </div>
      <div className="grid gap-4 2xl:grid-cols-2">
        {contenidos.map((c) => (
          <TarjetaContenido key={c.detalle_id} c={c} autor={c.actualizado_por ? autores[c.actualizado_por] : undefined} />
        ))}
      </div>
    </section>
  );
}

function TarjetaContenido({ c, autor }: { c: ContenidoDetalle; autor?: string }) {
  const [f, setF] = useState({
    nombre_persona: c.nombre_persona,
    que_es: c.que_es ?? "",
    por_que_importa: c.por_que_importa ?? "",
    como_conseguirlo: c.como_conseguirlo ?? "",
    enlace: c.enlace ?? "",
    activo: c.activo,
  });
  const [aviso, setAviso] = useState<{ ok: boolean; mensaje: string } | null>(null);
  const [ocupado, iniciar] = useTransition();
  const enlaceMalo = f.enlace.trim() !== "" && !esUrlHttps(f.enlace.trim());
  const id = (campo: string) => `${c.detalle_id}-${campo}`;
  const cambio = (campo: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setF((x) => ({ ...x, [campo]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value }));

  return (
    <form
      className="tarjeta space-y-3"
      aria-labelledby={id("titulo")}
      onSubmit={(e) => {
        e.preventDefault();
        if (enlaceMalo) return setAviso({ ok: false, mensaje: "El enlace debe empezar por https://" });
        iniciar(async () => setAviso(await guardarContenido({ detalle_id: c.detalle_id, ...f })));
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={id("titulo")} className="t-sub !text-[17px]">📌 {f.nombre_persona || c.detalle_id}</h3>
        <label className="flex items-center gap-2 text-[14px]">
          <input type="checkbox" checked={f.activo} onChange={cambio("activo")} /> Activo
        </label>
      </div>
      <p className="t-pequeno">Código: <code>{c.detalle_id}</code> · Última edición: {fechaHora(c.actualizado_en)}{autor ? ` por ${autor}` : ""}</p>

      <div className="grid gap-3 lg:grid-cols-2">
        <div className="space-y-3">
          <Campo id={id("nombre")} etiqueta="Nombre para la persona">
            <input id={id("nombre")} className="campo" value={f.nombre_persona} onChange={cambio("nombre_persona")} required maxLength={120} />
          </Campo>
          <Campo id={id("que")} etiqueta="Qué es">
            <textarea id={id("que")} className="campo min-h-[72px]" value={f.que_es} onChange={cambio("que_es")} maxLength={1500} />
          </Campo>
          <Campo id={id("porque")} etiqueta="Por qué importa">
            <textarea id={id("porque")} className="campo min-h-[72px]" value={f.por_que_importa} onChange={cambio("por_que_importa")} maxLength={1500} />
          </Campo>
          <Campo id={id("como")} etiqueta="Cómo conseguirlo (paso a paso)">
            <textarea id={id("como")} className="campo min-h-[110px]" value={f.como_conseguirlo} onChange={cambio("como_conseguirlo")} required maxLength={2500} />
          </Campo>
          <Campo id={id("enlace")} etiqueta="Enlace (opcional)">
            <input
              id={id("enlace")}
              className="campo"
              type="url"
              inputMode="url"
              placeholder="https://"
              value={f.enlace}
              onChange={cambio("enlace")}
              aria-invalid={enlaceMalo}
              aria-describedby={enlaceMalo ? id("enlace-error") : undefined}
            />
            {enlaceMalo && <span id={id("enlace-error")} className="t-pequeno !font-normal" style={{ color: "#9B1C1C" }}>Debe empezar por https:// y ser una dirección completa.</span>}
          </Campo>
        </div>
        <div className="space-y-2">
          <p className="t-sub">Vista previa (Ruta 2)</p>
          <BurbujaWhatsApp texto={mensajeContenido(f)} etiqueta={`Vista previa del contenido ${f.nombre_persona}`} />
          {!f.activo && <p className="t-pequeno">Inactivo: el agente no enviará este contenido.</p>}
        </div>
      </div>
      <div className="flex items-center gap-3">
        <button type="submit" className="boton-primario" disabled={ocupado || enlaceMalo}>{ocupado ? "Guardando…" : "Guardar"}</button>
        <Aviso estado={aviso} />
      </div>
    </form>
  );
}

function Campo({ id, etiqueta, children }: { id: string; etiqueta: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="t-sub">{etiqueta}</label>
      {children}
    </div>
  );
}
