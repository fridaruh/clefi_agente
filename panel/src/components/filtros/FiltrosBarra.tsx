"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { ETAPAS } from "@/lib/catalogo";
import type { OpcionesFiltro } from "@/lib/filtros";

interface Props {
  opciones: OpcionesFiltro;
  /** Ocultar filtros que no aplican en una vista (por ejemplo "etapa" en el dashboard). */
  ocultar?: string[];
}

/** Barra de filtros compartida por el embudo y el dashboard. Guarda todo en la URL (PRD 7.2). */
export function FiltrosBarra({ opciones, ocultar = [] }: Props) {
  const router = useRouter();
  const ruta = usePathname();
  const params = useSearchParams();
  const [pendiente, iniciar] = useTransition();

  const valor = (k: string) => params.get(k) ?? "";
  const cambiar = (k: string, v: string) => {
    const p = new URLSearchParams(params.toString());
    if (v) p.set(k, v);
    else p.delete(k);
    p.delete("pagina");
    iniciar(() => router.replace(`${ruta}?${p.toString()}`, { scroll: false }));
  };
  const hay = (k: string) => !ocultar.includes(k);
  const Select = ({ k, etiqueta, items }: { k: string; etiqueta: string; items: { v: string; t: string }[] }) =>
    hay(k) ? (
      <label className="flex flex-col gap-1 min-w-[140px]">
        <span className="t-pequeno">{etiqueta}</span>
        <select className="campo" value={valor(k)} onChange={(e) => cambiar(k, e.target.value)}>
          <option value="">Todos</option>
          {items.map((i) => (
            <option key={i.v} value={i.v}>{i.t}</option>
          ))}
        </select>
      </label>
    ) : null;

  const activos = [...params.keys()].filter((k) => k !== "pagina" && k !== "vista" && k !== "orden" && k !== "agrupar").length;

  return (
    <div className={`tarjeta !p-4 flex flex-wrap items-end gap-3 ${pendiente ? "opacity-70" : ""}`} aria-busy={pendiente}>
      {hay("q") && (
        <label className="flex flex-col gap-1 min-w-[200px] flex-1">
          <span className="t-pequeno">Buscar</span>
          <input
            className="campo"
            type="search"
            placeholder="Nombre o últimos 4 dígitos del teléfono"
            defaultValue={valor("q")}
            onKeyDown={(e) => { if (e.key === "Enter") cambiar("q", (e.target as HTMLInputElement).value); }}
            onBlur={(e) => { if (e.target.value !== valor("q")) cambiar("q", e.target.value); }}
          />
        </label>
      )}
      {hay("desde") && (
        <label className="flex flex-col gap-1">
          <span className="t-pequeno">Desde</span>
          <input className="campo" type="date" value={valor("desde")} onChange={(e) => cambiar("desde", e.target.value)} />
        </label>
      )}
      {hay("hasta") && (
        <label className="flex flex-col gap-1">
          <span className="t-pequeno">Hasta</span>
          <input className="campo" type="date" value={valor("hasta")} onChange={(e) => cambiar("hasta", e.target.value)} />
        </label>
      )}
      <Select k="taller" etiqueta="Taller" items={opciones.talleres.map((t) => ({ v: t.id, t: t.nombre }))} />
      <Select k="formador" etiqueta="Formador" items={opciones.formadores.map((f) => ({ v: f, t: f }))} />
      <Select k="departamento" etiqueta="Departamento" items={opciones.departamentos.map((d) => ({ v: d, t: d }))} />
      <Select k="municipio" etiqueta="Municipio" items={opciones.municipios.map((m) => ({ v: m, t: m }))} />
      <Select
        k="banda"
        etiqueta="Semáforo"
        items={[{ v: "verde", t: "🟢 Listo" }, { v: "amarillo", t: "🟡 Acompañamiento" }, { v: "rojo", t: "🔴 No apto" }]}
      />
      <Select k="aliado" etiqueta="Aliado" items={opciones.aliados.map((a) => ({ v: a.id, t: a.nombre }))} />
      <Select k="etapa" etiqueta="Etapa" items={ETAPAS.map((e) => ({ v: String(e.orden), t: e.nombre }))} />
      {hay("asesoria") && (
        <label className="flex items-center gap-2 h-[42px]">
          <input type="checkbox" checked={valor("asesoria") === "1"} onChange={(e) => cambiar("asesoria", e.target.checked ? "1" : "")} />
          <span>Asesoría 1:1</span>
        </label>
      )}
      {hay("pendiente") && (
        <label className="flex items-center gap-2 h-[42px]">
          <input type="checkbox" checked={valor("pendiente") === "1"} onChange={(e) => cambiar("pendiente", e.target.checked ? "1" : "")} />
          <span>Enlace pendiente</span>
        </label>
      )}
      {activos > 0 && (
        <button
          type="button"
          className="boton-borde"
          onClick={() => {
            const p = new URLSearchParams();
            for (const k of ["vista", "orden", "agrupar"]) { const v = params.get(k); if (v) p.set(k, v); }
            iniciar(() => router.replace(`${ruta}?${p.toString()}`, { scroll: false }));
          }}
        >
          Limpiar filtros ({activos})
        </button>
      )}
    </div>
  );
}
