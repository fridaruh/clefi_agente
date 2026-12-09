import { Suspense } from "react";
import type { Metadata } from "next";
import { FiltrosBarra } from "@/components/filtros/FiltrosBarra";
import { Encabezado } from "@/components/ui/Encabezado";
import { EstadoVacio } from "@/components/ui/EstadoVacio";
import { SelectorVista } from "@/components/embudo/SelectorVista";
import { Tablero, type ColumnaTablero } from "@/components/embudo/Tablero";
import { COLUMNAS_ORDENABLES, TablaEmbudo } from "@/components/embudo/TablaEmbudo";
import { CAMPOS_EMBUDO, type EnvioPendiente, type FilaEmbudo } from "@/components/embudo/tipos";
import { ETAPAS } from "@/lib/catalogo";
import { aplicarFiltros, cargarOpcionesFiltro, leerFiltros } from "@/lib/filtros";
import { hoyBogota } from "@/lib/formato";
import { exigirEquipo } from "@/lib/sesion";

export const metadata: Metadata = { title: "Embudo" };

const POR_COLUMNA = 50;
const POR_PAGINA = 50;

type Params = Record<string, string | string[] | undefined>;

export default async function PaginaEmbudo({ searchParams }: { searchParams: Promise<Params> }) {
  const sesion = await exigirEquipo();
  const { supabase, rol } = sesion;
  const params = await searchParams;
  const filtros = leerFiltros(params);
  const vista = params.vista === "tabla" ? "tabla" : "tablero";
  const puedeActuar = rol === "admin" || rol === "analista";
  const hoy = hoyBogota();

  const opciones = await cargarOpcionesFiltro(supabase);
  const aliados = opciones.aliados;
  const paramsFiltro: Record<string, string> = Object.fromEntries(Object.entries(filtros).filter(([, v]) => v)) as Record<string, string>;
  const exportar = new URLSearchParams(paramsFiltro).toString();

  let contenido: React.ReactNode;

  if (vista === "tabla") {
    const claveOrden = typeof params.orden === "string" ? params.orden : "-movimiento";
    const clave = claveOrden.replace(/^-/, "");
    const orden = clave in COLUMNAS_ORDENABLES ? claveOrden : "-movimiento";
    const columna = COLUMNAS_ORDENABLES[orden.replace(/^-/, "")];
    const paginaPedida = Number(Array.isArray(params.pagina) ? params.pagina[0] : params.pagina);
    const pagina = Number.isInteger(paginaPedida) && paginaPedida > 0 ? paginaPedida : 1;
    const desde = (pagina - 1) * POR_PAGINA;

    const { data, count, error } = await aplicarFiltros(
      supabase.from("v_beneficiarios").select(CAMPOS_EMBUDO, { count: "exact" }),
      filtros,
    )
      .order(columna, { ascending: !orden.startsWith("-"), nullsFirst: false })
      .order("participante_id")
      .range(desde, desde + POR_PAGINA - 1);

    contenido = error ? (
      <EstadoVacio titulo="No se pudo cargar la tabla" texto="Recarga la página en un momento." />
    ) : (count ?? 0) === 0 ? (
      <EstadoVacio titulo="Sin resultados" texto="Prueba quitando algún filtro." />
    ) : (
      <TablaEmbudo
        filas={(data ?? []) as unknown as FilaEmbudo[]}
        aliados={aliados}
        orden={orden}
        params={{ ...paramsFiltro, ...(typeof params.orden === "string" ? { orden: params.orden } : {}) }}
        pagina={pagina}
        total={count ?? 0}
        porPagina={POR_PAGINA}
      />
    );
  } else {
    const etapas = filtros.etapa ? ETAPAS.filter((e) => String(e.orden) === filtros.etapa) : ETAPAS;
    const resultados = await Promise.all(
      etapas.map((e) =>
        aplicarFiltros(supabase.from("v_beneficiarios").select(CAMPOS_EMBUDO, { count: "exact" }), filtros)
          .eq("etapa_orden", e.orden)
          .order("ultimo_movimiento", { ascending: false, nullsFirst: false })
          .order("participante_id")
          .limit(POR_COLUMNA),
      ),
    );
    const hayError = resultados.some((r) => r.error);
    const columnas: ColumnaTablero[] = etapas.map((e, i) => ({
      orden: e.orden,
      nombre: e.nombre,
      total: resultados[i].count ?? 0,
      filas: (resultados[i].data ?? []) as unknown as FilaEmbudo[],
    }));

    const pendientes: Record<string, EnvioPendiente> = {};
    if (puedeActuar) {
      const { data } = await supabase
        .from("envios_enlace")
        .select("id, participante_id, aliados(nombre, url)")
        .eq("estado", "enlace_pendiente")
        .order("enviado_en", { ascending: false })
        .limit(2000);
      for (const e of (data ?? []) as unknown as { id: string; participante_id: string; aliados: { nombre: string; url: string | null } | { nombre: string; url: string | null }[] | null }[]) {
        const a = Array.isArray(e.aliados) ? e.aliados[0] : e.aliados;
        if (!pendientes[e.participante_id]) {
          pendientes[e.participante_id] = { envio_id: e.id, aliado_nombre: a?.nombre ?? "el aliado", tiene_url: Boolean(a?.url) };
        }
      }
    }

    contenido = hayError ? (
      <EstadoVacio titulo="No se pudo cargar el tablero" texto="Recarga la página en un momento." />
    ) : columnas.every((c) => c.total === 0) ? (
      <EstadoVacio titulo="Sin resultados" texto="Prueba quitando algún filtro." />
    ) : (
      <Tablero
        columnas={columnas}
        aliados={aliados}
        pendientes={pendientes}
        puedeActuar={puedeActuar}
        hoy={hoy}
        limite={POR_COLUMNA}
        params={paramsFiltro}
      />
    );
  }

  return (
    <>
      <Encabezado titulo="Embudo" subtitulo="Cada persona aparece una sola vez, con su diagnóstico vigente.">
        <SelectorVista vista={vista} params={paramsFiltro} />
        <a className="boton-borde" href={`/api/exportar/beneficiarios${exportar ? `?${exportar}` : ""}`}>
          Descargar CSV
        </a>
      </Encabezado>
      <div className="flex flex-col gap-6">
        <Suspense fallback={<div className="tarjeta h-[88px]" aria-hidden />}>
          <FiltrosBarra opciones={opciones} />
        </Suspense>
        {contenido}
      </div>
    </>
  );
}
