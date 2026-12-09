import Link from "next/link";
import { Suspense } from "react";
import type { Metadata } from "next";
import { FiltrosBarra } from "@/components/filtros/FiltrosBarra";
import { Etiquetas } from "@/components/embudo/Etiquetas";
import { InsigniaSemaforo } from "@/components/ui/InsigniaSemaforo";
import { Encabezado } from "@/components/ui/Encabezado";
import { EstadoVacio } from "@/components/ui/EstadoVacio";
import { ETAPAS } from "@/lib/catalogo";
import { aplicarFiltros, leerFiltros, type OpcionesFiltro } from "@/lib/filtros";
import { nombrePropio } from "@/lib/formato";
import { exigirEquipo } from "@/lib/sesion";
import type { Beneficiario } from "@/types/db";

export const metadata: Metadata = { title: "Beneficiarios" };

const LIMITE = 50;
const SIN_OPCIONES: OpcionesFiltro = { talleres: [], formadores: [], departamentos: [], municipios: [], aliados: [] };
const OCULTAR = ["desde", "hasta", "taller", "formador", "departamento", "municipio", "banda", "aliado", "etapa", "asesoria", "pendiente"];

type Fila = Pick<
  Beneficiario,
  "participante_id" | "nombre" | "telefono" | "municipio" | "departamento" | "banda" | "puntaje_final" | "etapa_orden" | "rechazado" | "requiere_asesoria" | "enlace_pendiente" | "taller_codigo"
>;

export default async function PaginaBeneficiarios({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { supabase } = await exigirEquipo();
  const filtros = leerFiltros(await searchParams);
  // Esta página solo busca por nombre o últimos 4 dígitos; el resto de filtros es del embudo.
  const soloBusqueda = filtros.q ? { q: filtros.q } : {};

  const { data, count, error } = await aplicarFiltros(
    supabase
      .from("v_beneficiarios")
      .select("participante_id, nombre, telefono, municipio, departamento, banda, puntaje_final, etapa_orden, rechazado, requiere_asesoria, enlace_pendiente, taller_codigo", { count: "exact" }),
    soloBusqueda,
  )
    .order("nombre", { ascending: true, nullsFirst: false })
    .order("participante_id")
    .limit(LIMITE);

  const filas = (data ?? []) as unknown as Fila[];

  return (
    <>
      <Encabezado titulo="Beneficiarios" subtitulo="Busca por nombre o por los últimos 4 dígitos del teléfono." />
      <div className="flex flex-col gap-6">
        <Suspense fallback={<div className="tarjeta h-[88px]" aria-hidden />}>
          <FiltrosBarra opciones={SIN_OPCIONES} ocultar={OCULTAR} />
        </Suspense>
        {error ? (
          <EstadoVacio titulo="No se pudo buscar" texto="Recarga la página en un momento." />
        ) : filas.length === 0 ? (
          <EstadoVacio
            titulo={filtros.q ? "No encontramos a nadie con esa búsqueda" : "Todavía no hay beneficiarios"}
            texto={filtros.q ? "Revisa la ortografía o prueba con los últimos 4 dígitos del teléfono." : undefined}
          />
        ) : (
          <section aria-label="Resultados">
            <p className="t-pequeno mb-3" role="status">
              {(count ?? filas.length) > filas.length
                ? `Mostrando ${filas.length} de ${count}. Afina la búsqueda para ver al resto.`
                : `${count ?? filas.length} ${(count ?? filas.length) === 1 ? "persona" : "personas"}`}
            </p>
            <ul className="flex flex-col gap-3">
              {filas.map((f) => {
                const etapa = ETAPAS.find((e) => e.orden === f.etapa_orden);
                return (
                  <li key={f.participante_id} className="tarjeta !p-4">
                    <Link
                      href={`/beneficiarios/${f.participante_id}`}
                      className="flex flex-wrap items-center gap-x-6 gap-y-2 hover:opacity-90"
                    >
                      <span className="t-sub min-w-[200px] flex-1">{nombrePropio(f.nombre)}</span>
                      <InsigniaSemaforo banda={f.banda} puntaje={f.puntaje_final} />
                      <span className="t-pequeno min-w-[160px]">
                        {[f.municipio, f.departamento].filter(Boolean).join(", ") || "Sin ubicación"}
                      </span>
                      <span className="t-pequeno min-w-[150px]">{etapa ? `Etapa ${etapa.orden}: ${etapa.nombre}` : ""}</span>
                      <span className="t-pequeno cifra">Teléfono terminado en {f.telefono.replace(/\D/g, "").slice(-4)}</span>
                      <Etiquetas b={f} />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
    </>
  );
}
