import { NextResponse, type NextRequest } from "next/server";
import { sesionApi } from "@/lib/sesion";
import { leerFiltros } from "@/lib/filtros";
import { bloquesACsv } from "@/lib/metricas";
import { hoyBogota } from "@/lib/formato";
import { cargarDashboard } from "@/app/(panel)/dashboard/datos";
import { BLOQUES_CSV, bloquesCsv, type BloqueId } from "@/app/(panel)/dashboard/csv";

export const dynamic = "force-dynamic";

/**
 * CSV del dashboard (PRD 9.6). Separador ";", BOM UTF-8, decimales con coma.
 * Parámetros: los mismos filtros de la pantalla y `bloque` (movilidad, semaforo, embudo, razones, apoyo; sin él, todos).
 * Solo lleva agregados y el texto libre de la Ruta 2: no incluye teléfonos ni documentos.
 */
export async function GET(req: NextRequest) {
  const sesion = await sesionApi();
  if (!sesion) return NextResponse.json({ error: "Sin sesión o sin acceso" }, { status: 401 });

  const params = Object.fromEntries(req.nextUrl.searchParams.entries());
  const pedido = params.bloque;
  if (pedido && !(BLOQUES_CSV as readonly string[]).includes(pedido)) {
    return NextResponse.json({ error: "Bloque desconocido" }, { status: 400 });
  }
  const bloque = (pedido as BloqueId | undefined) ?? "todo";

  try {
    const datos = await cargarDashboard(sesion, leerFiltros(params));
    const cuerpo = bloquesACsv(bloquesCsv(datos, bloque));
    return new NextResponse(cuerpo, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="dashboard-clefi-${bloque}-${hoyBogota()}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return NextResponse.json({ error: "No se pudo generar el reporte" }, { status: 500 });
  }
}
