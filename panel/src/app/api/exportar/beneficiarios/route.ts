import { NextResponse, type NextRequest } from "next/server";
import { ETAPAS, BANDAS } from "@/lib/catalogo";
import { aplicarFiltros, leerFiltros } from "@/lib/filtros";
import { decimal, hoyBogota } from "@/lib/formato";
import { sesionApi } from "@/lib/sesion";
import type { Beneficiario } from "@/types/db";

export const dynamic = "force-dynamic";

const TAMANO_LOTE = 1000; // tope de filas por consulta en Supabase
const MAXIMO_FILAS = 50_000;

/** Escapa un valor para CSV con ";" y evita que Excel lo interprete como fórmula. */
function celda(v: string | number | boolean | null | undefined): string {
  if (v === null || v === undefined) return "";
  let t = typeof v === "boolean" ? (v ? "Sí" : "No") : String(v);
  t = t.replace(/\r?\n/g, " ");
  if (/^[=+\-@\t]/.test(t) && !/^-?\d+([.,]\d+)?$/.test(t)) t = `'${t}`;
  return /[";]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
}

const diaBogota = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/Bogota" }) : "");

export async function GET(req: NextRequest) {
  const sesion = await sesionApi();
  if (!sesion) return NextResponse.json({ error: "Sin acceso" }, { status: 401 });
  const { supabase, rol } = sesion;
  const filtros = leerFiltros(Object.fromEntries(req.nextUrl.searchParams));
  const conContacto = rol === "admin"; // teléfono y correo solo para admin; el documento nunca sale

  const filas: Beneficiario[] = [];
  for (let desde = 0; desde < MAXIMO_FILAS; desde += TAMANO_LOTE) {
    const { data, error } = await aplicarFiltros(supabase.from("v_beneficiarios").select("*"), filtros)
      .order("ultimo_movimiento", { ascending: false, nullsFirst: false })
      .order("participante_id")
      .range(desde, desde + TAMANO_LOTE - 1);
    if (error) return NextResponse.json({ error: "No se pudo generar el archivo" }, { status: 500 });
    filas.push(...((data ?? []) as Beneficiario[]));
    if (!data || data.length < TAMANO_LOTE) break;
  }

  const { data: aliados } = await supabase.from("aliados").select("id, nombre");
  const nombreAliado = (id: string | null) => (aliados ?? []).find((a: { id: string; nombre: string }) => a.id === id)?.nombre ?? id ?? "";

  const encabezado = [
    "Nombre", "Edad", "Departamento", "Municipio", "Taller", "Formador", "Semáforo", "Puntaje final",
    "Costos", "Historial", "Estabilidad", "Ingresos", "Documentación", "Mora",
    "Etapa", "Aliado con más match", "Rechazado", "Asesoría 1:1", "Enlace pendiente",
    "Diagnóstico completado", "Último movimiento", "Versión",
    ...(conContacto ? ["Teléfono", "Correo"] : []),
  ];
  const lineas = [encabezado.map(celda).join(";")];
  for (const f of filas) {
    const etapa = ETAPAS.find((e) => e.orden === f.etapa_orden);
    lineas.push(
      [
        f.nombre, f.edad, f.departamento, f.municipio, f.taller_codigo, f.formador,
        f.banda ? BANDAS[f.banda].largo : "",
        f.puntaje_final === null ? "" : decimal(f.puntaje_final),
        ...[f.p_costos, f.p_historial, f.p_estabilidad, f.p_ingresos, f.p_documentacion, f.p_mora].map((n) => (n === null ? "" : decimal(n))),
        etapa ? `${etapa.orden}. ${etapa.nombre}` : "",
        nombreAliado(f.aliado_top), f.rechazado, f.requiere_asesoria, f.enlace_pendiente,
        diaBogota(f.completado_en), diaBogota(f.ultimo_movimiento), f.version,
        ...(conContacto ? [f.telefono, f.correo] : []),
      ].map(celda).join(";"),
    );
  }

  // BOM UTF-8 para que Excel en español reconozca las tildes.
  const cuerpo = "﻿" + lineas.join("\r\n") + "\r\n";
  return new NextResponse(cuerpo, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="beneficiarios-${hoyBogota()}.csv"`,
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
