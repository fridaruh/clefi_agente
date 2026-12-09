"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { limpiarBusqueda, sesionAdmin, SIN_PERMISO, type ResultadoAccion } from "../admin";
import { normalizarSaltos, validarPlantilla, esUrlHttps, type DatosResultado } from "@/lib/plantilla/motor";
import { siguientePasoPrevio } from "@/lib/plantilla/textosRuta";
import { nombrePila } from "@/lib/plantilla/motor";
import type { Aliado, Banda, MatchAliado, OpcionPregunta } from "@/types/db";

const RUTA = "/agente/plantilla";

const esquemaBorrador = z.object({
  cuerpo: z.string().max(20_000),
  incluye_capacidad: z.boolean(),
});

/** Guarda el texto como una versión nueva en borrador (versión = máxima + 1). */
export async function guardarBorrador(entrada: { cuerpo: string; incluye_capacidad: boolean }): Promise<ResultadoAccion<{ id: string; version: number }>> {
  const s = await sesionAdmin();
  if (!s) return SIN_PERMISO;
  const p = esquemaBorrador.safeParse(entrada);
  if (!p.success) return { ok: false, mensaje: "El texto no es válido." };
  const cuerpo = normalizarSaltos(p.data.cuerpo);
  if (!cuerpo.trim()) return { ok: false, mensaje: "La plantilla está vacía." };
  if (Array.from(cuerpo).length > 4096) return { ok: false, mensaje: "El texto supera 4.096 caracteres. Acórtalo antes de guardar." };

  // Dos intentos por si otra persona guardó al mismo tiempo (versión única).
  for (let intento = 0; intento < 2; intento++) {
    const { data: max } = await s.supabase
      .from("plantillas_resultado").select("version").order("version", { ascending: false }).limit(1).maybeSingle();
    const version = (max?.version ?? 0) + 1;
    const { data, error } = await s.supabase
      .from("plantillas_resultado")
      .insert({ version, estado: "borrador", cuerpo_texto: cuerpo, incluye_capacidad: p.data.incluye_capacidad, creada_por: s.userId })
      .select("id, version")
      .single();
    if (!error && data) {
      revalidatePath(RUTA);
      return { ok: true, mensaje: `Guardado como borrador (versión ${data.version}).`, datos: data };
    }
    if (error?.code !== "23505") return { ok: false, mensaje: "No se pudo guardar el borrador. Intenta de nuevo." };
  }
  return { ok: false, mensaje: "Otra persona guardó al mismo tiempo. Intenta de nuevo." };
}

/** Publica un borrador (la publicada actual pasa a archivada). Valida el texto guardado. */
export async function publicarPlantilla(id: string): Promise<ResultadoAccion> {
  const s = await sesionAdmin();
  if (!s) return SIN_PERMISO;
  if (!z.string().uuid().safeParse(id).success) return { ok: false, mensaje: "Versión no válida." };
  const { data: fila } = await s.supabase
    .from("plantillas_resultado").select("id, version, estado, cuerpo_texto").eq("id", id).maybeSingle();
  if (!fila) return { ok: false, mensaje: "No se encontró la versión." };
  if (fila.estado === "publicada") return { ok: false, mensaje: "Esta versión ya está publicada." };
  const errores = validarPlantilla(fila.cuerpo_texto);
  if (errores.length) return { ok: false, mensaje: `No se puede publicar: ${errores.map((e) => e.mensaje).join(" ")}` };

  const { error } = await s.supabase.rpc("publicar_plantilla", { p_id: id });
  if (error) return { ok: false, mensaje: "No se pudo publicar. Intenta de nuevo." };
  revalidatePath(RUTA);
  revalidatePath("/agente/historial");
  return { ok: true, mensaje: `Versión ${fila.version} publicada. El agente la usará en máximo 1 minuto.` };
}

/** Vuelve a una versión archivada: crea un borrador nuevo con su texto. */
export async function restaurarVersion(id: string): Promise<ResultadoAccion<{ id: string; version: number }>> {
  const s = await sesionAdmin();
  if (!s) return SIN_PERMISO;
  if (!z.string().uuid().safeParse(id).success) return { ok: false, mensaje: "Versión no válida." };
  const { data: fila } = await s.supabase
    .from("plantillas_resultado").select("cuerpo_texto, incluye_capacidad, version").eq("id", id).maybeSingle();
  if (!fila) return { ok: false, mensaje: "No se encontró la versión." };
  const r = await guardarBorrador({ cuerpo: fila.cuerpo_texto, incluye_capacidad: fila.incluye_capacidad });
  if (!r.ok) return r;
  return { ...r, mensaje: `Se creó el borrador ${r.datos!.version} con el texto de la versión ${fila.version}.` };
}

// ----------------------------------------------------------------------------- vista previa real

export interface ResultadoBusqueda {
  diagnostico_id: string;
  nombre: string;
  telefono4: string;
  banda: Banda | null;
  version: number;
}

export async function buscarDiagnosticos(q: string): Promise<ResultadoBusqueda[]> {
  const s = await sesionAdmin();
  if (!s) return [];
  const limpio = limpiarBusqueda(String(q ?? ""));
  if (limpio.length < 2) return [];
  const digitos = limpio.replace(/\D/g, "");
  let consulta = s.supabase
    .from("v_beneficiarios")
    .select("diagnostico_id, nombre, telefono, banda, version")
    .not("banda", "is", null)
    .order("completado_en", { ascending: false })
    .limit(10);
  consulta = /^\d{3,}$/.test(limpio)
    ? consulta.like("telefono", `%${digitos}`)
    : consulta.ilike("nombre", `%${limpio}%`);
  const { data } = await consulta;
  return (data ?? []).map((d) => ({
    diagnostico_id: d.diagnostico_id,
    nombre: d.nombre ?? "Sin nombre",
    telefono4: String(d.telefono ?? "").slice(-4),
    banda: d.banda,
    version: d.version,
  }));
}

/** Arma los datos de la plantilla desde resultados, respuestas_vigentes y match_aliados. */
export async function datosDiagnostico(diagnosticoId: string): Promise<ResultadoAccion<DatosResultado>> {
  const s = await sesionAdmin();
  if (!s) return SIN_PERMISO;
  if (!z.string().uuid().safeParse(diagnosticoId).success) return { ok: false, mensaje: "Diagnóstico no válido." };
  const sb = s.supabase;

  const [{ data: b }, { data: matches }, { data: aliados }, { data: preguntas }, { data: contenidos }] = await Promise.all([
    sb.from("v_beneficiarios").select("*").eq("diagnostico_id", diagnosticoId).maybeSingle(),
    sb.from("match_aliados").select("*").eq("diagnostico_id", diagnosticoId),
    sb.from("aliados").select("*"),
    sb.from("preguntas").select("id, opciones").in("id", ["3045", "3047"]),
    sb.from("contenidos_detalle").select("detalle_id, nombre_persona"),
  ]);
  if (!b) return { ok: false, mensaje: "No se encontró el diagnóstico o no tiene resultado." };
  if (!b.banda) return { ok: false, mensaje: "Este diagnóstico todavía no tiene resultado." };

  const textoOpcion = (pid: string, op: string | null) => {
    if (!op || op === "NA") return null;
    const opciones = (preguntas?.find((p) => p.id === pid)?.opciones ?? []) as OpcionPregunta[];
    return opciones.find((o) => o.id === op)?.texto ?? op;
  };
  const nombres = new Map((contenidos ?? []).map((c) => [c.detalle_id as string, c.nombre_persona as string]));
  const nombreDetalle = (id: string) => nombres.get(id) ?? id;

  const listaAliados = (aliados ?? []) as Aliado[];
  const prioridad = new Map(listaAliados.map((a) => [a.id, a.prioridad ?? 99]));
  const activos = new Set(listaAliados.filter((a) => a.activo).map((a) => a.id));
  const ordenados = ((matches ?? []) as MatchAliado[])
    .filter((m) => activos.has(m.aliado_id))
    .sort((x, y) => x.n_faltantes - y.n_faltantes || (prioridad.get(x.aliado_id)! - prioridad.get(y.aliado_id)!));
  const nombreAliado = (id: string) => listaAliados.find((a) => a.id === id)?.nombre ?? id;
  const mejorM = ordenados[0];
  const mejorA = mejorM ? listaAliados.find((a) => a.id === mejorM.aliado_id) : undefined;

  // Puntaje de la versión completa anterior
  let puntajeAnterior: number | null = null;
  if (b.version > 1) {
    const { data: previo } = await sb
      .from("diagnosticos")
      .select("id, version, resultados(puntaje_final)")
      .eq("participante_id", b.participante_id)
      .eq("estado", "completo")
      .lt("version", b.version)
      .order("version", { ascending: false })
      .limit(1)
      .maybeSingle();
    const r = previo ? (Array.isArray(previo.resultados) ? previo.resultados[0] : previo.resultados) : null;
    puntajeAnterior = r?.puntaje_final != null ? Number(r.puntaje_final) : null;
  }

  const detalles: string[] = Array.isArray(b.detalles) ? b.detalles : [];
  const edad = b.edad == null ? null : Number(b.edad);
  const datos: DatosResultado = {
    nombreCompleto: b.nombre,
    actividad: textoOpcion("3045", b.actividad),
    proposito: textoOpcion("3047", b.proposito),
    detalleInversion: b.detalle_inversion,
    banda: b.banda,
    puntaje: Number(b.puntaje_final),
    dimensiones: {
      costos: b.p_costos, historial: b.p_historial, estabilidad: b.p_estabilidad,
      ingresos: b.p_ingresos, documentacion: b.p_documentacion, mora: b.p_mora,
    },
    detalles: detalles.map(nombreDetalle),
    capacidad: b.capacidad_mensual == null ? null : Number(b.capacidad_mensual),
    aliadosAplica: ordenados.filter((m) => m.n_faltantes === 0).map((m) => nombreAliado(m.aliado_id)),
    siguientePaso: siguientePasoPrevio({
      banda: b.banda,
      edad,
      nombrePila: nombrePila(b.nombre),
      detalles,
      mejor: mejorM && mejorA ? { id: mejorA.id, nombre: mejorA.nombre, url: mejorA.url, faltantes: mejorM.faltantes ?? [] } : null,
      nombreDetalle,
    }),
    puntajeAnterior,
    fecha: b.completado_en ?? new Date().toISOString(),
    // Solo si llegó por QR (taller_id); si declaró el taller o lo hizo por su cuenta, vacíos.
    taller: b.taller_id ? b.taller_codigo : null,
    formador: b.taller_id && b.formador !== "Sin formador" ? b.formador : null,
  };
  return { ok: true, mensaje: "", datos };
}

// ----------------------------------------------------------------------------- contenidos por detalle

const esquemaContenido = z.object({
  detalle_id: z.string().min(1).max(60),
  nombre_persona: z.string().trim().min(1, "Escribe el nombre que verá la persona.").max(120),
  que_es: z.string().trim().max(1500),
  por_que_importa: z.string().trim().max(1500),
  como_conseguirlo: z.string().trim().min(1, "Escribe al menos el paso a paso (cómo conseguirlo).").max(2500),
  enlace: z.string().trim().max(500).refine((v) => v === "" || esUrlHttps(v), "El enlace debe empezar por https:// y ser una dirección completa."),
  activo: z.boolean(),
});

export async function guardarContenido(entrada: z.input<typeof esquemaContenido>): Promise<ResultadoAccion> {
  const s = await sesionAdmin();
  if (!s) return SIN_PERMISO;
  const p = esquemaContenido.safeParse(entrada);
  if (!p.success) return { ok: false, mensaje: p.error.issues[0]?.message ?? "Revisa los datos." };
  const d = p.data;
  const { error, count } = await s.supabase
    .from("contenidos_detalle")
    .update(
      {
        nombre_persona: d.nombre_persona,
        que_es: d.que_es,
        por_que_importa: d.por_que_importa,
        como_conseguirlo: d.como_conseguirlo,
        enlace: d.enlace || null,
        activo: d.activo,
      },
      { count: "exact" },
    )
    .eq("detalle_id", d.detalle_id);
  if (error) return { ok: false, mensaje: "No se pudo guardar. Intenta de nuevo." };
  if (!count) return { ok: false, mensaje: "No se encontró el contenido." };
  revalidatePath(RUTA);
  return { ok: true, mensaje: "Contenido guardado. El agente lo usará en máximo 1 minuto." };
}
