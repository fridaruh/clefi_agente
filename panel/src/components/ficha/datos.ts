import "server-only";
import type { Sesion } from "@/lib/sesion";
import { dia as diaTexto, hora as horaTexto } from "./formato-chat";
import { PREGUNTA_POR_DETALLE } from "./detalles";
import { interpretada } from "./TabRespuestas";
import type { DetalleResueltoVista } from "./TabEvolucion";
import type { MensajeVista } from "./TabConversacion";
import type { ContenidoFicha, DiagnosticoFicha, ResultadoFicha } from "./tipos";
import type { Aliado, EnvioEnlace, MatchAliado, Pregunta, RequisitoAliado, Respuesta, Ruta2, SeguimientoCredito } from "@/types/db";

type Supabase = Sesion["supabase"];

export async function cargarContenidos(supabase: Supabase): Promise<Record<string, ContenidoFicha>> {
  const { data } = await supabase
    .from("contenidos_detalle")
    .select("detalle_id, nombre_persona, que_es, por_que_importa, como_conseguirlo, enlace");
  return Object.fromEntries(((data ?? []) as ContenidoFicha[]).map((c) => [c.detalle_id, c]));
}

export async function cargarRespuestas(supabase: Supabase, diagnosticoId: string) {
  const [{ data: p }, { data: r }] = await Promise.all([
    supabase.from("preguntas").select("id, orden, bloque, texto, tipo, opciones, activa").order("orden"),
    supabase.from("respuestas_vigentes").select("*").eq("diagnostico_id", diagnosticoId),
  ]);
  const respuestas = Object.fromEntries(((r ?? []) as Respuesta[]).map((x) => [x.pregunta_id, x]));
  // La #3010 (documento) no se muestra aquí: la base ya la excluye, y se descarta también por si acaso.
  const preguntas = ((p ?? []) as (Pregunta & { activa: boolean })[]).filter((q) => q.id !== "3010" && (q.activa || respuestas[q.id]));
  return { preguntas, respuestas };
}

export async function cargarEvolucion(supabase: Supabase, participanteId: string, versiones: DiagnosticoFicha[]) {
  const ids = versiones.map((v) => v.id);
  const [{ data: res }, { data: raw }] = await Promise.all([
    supabase.from("resultados").select("*").in("diagnostico_id", ids),
    supabase.from("v_detalles_resueltos").select("*").eq("participante_id", participanteId).order("version"),
  ]);
  const resultados = Object.fromEntries(((res ?? []) as ResultadoFicha[]).map((r) => [r.diagnostico_id, r]));
  const completas = versiones.filter((v) => v.estado === "completo" && resultados[v.id]);

  let nuevos: string[] = [];
  if (completas.length >= 2) {
    const ultima = resultados[completas[completas.length - 1].id].detalles ?? [];
    const previa = new Set(resultados[completas[completas.length - 2].id].detalles ?? []);
    nuevos = ultima.filter((d) => !previa.has(d));
  }

  const filas = (raw ?? []) as { detalle_id: string; diagnostico_previo: string; diagnostico_id: string; version_previa: number; version: number }[];
  const preguntaIds = [...new Set(filas.map((f) => PREGUNTA_POR_DETALLE[f.detalle_id]).filter(Boolean))];
  let preguntas: Record<string, Pregunta> = {};
  let respuestas: Record<string, Respuesta> = {};
  if (preguntaIds.length > 0) {
    const diagIds = [...new Set(filas.flatMap((f) => [f.diagnostico_previo, f.diagnostico_id]))];
    const [{ data: p }, { data: r }] = await Promise.all([
      supabase.from("preguntas").select("id, orden, texto, tipo, opciones").in("id", preguntaIds),
      supabase.from("respuestas_vigentes").select("*").in("diagnostico_id", diagIds).in("pregunta_id", preguntaIds),
    ]);
    preguntas = Object.fromEntries(((p ?? []) as Pregunta[]).map((x) => [x.id, x]));
    respuestas = Object.fromEntries(((r ?? []) as Respuesta[]).map((x) => [`${x.diagnostico_id}|${x.pregunta_id}`, x]));
  }

  const resueltos: DetalleResueltoVista[] = filas.map((f) => {
    const pid = PREGUNTA_POR_DETALLE[f.detalle_id];
    const q = pid ? preguntas[pid] : undefined;
    const texto = (diag: string) => {
      const r = pid ? respuestas[`${diag}|${pid}`] : undefined;
      return r && q ? interpretada(r, q).texto : null;
    };
    return {
      detalle_id: f.detalle_id,
      version_previa: f.version_previa,
      version: f.version,
      pregunta: q?.texto ?? null,
      antes: texto(f.diagnostico_previo),
      ahora: texto(f.diagnostico_id),
    };
  });

  return { resultados, resueltos, nuevos, hayComparacion: completas.length >= 2 };
}

export async function cargarAliados(supabase: Supabase, participanteId: string, versiones: DiagnosticoFicha[], vigenteId: string) {
  const ids = versiones.map((v) => v.id);
  const [aliados, match, reqs, envios, seg, r2] = await Promise.all([
    supabase.from("aliados").select("*").eq("activo", true).order("prioridad"),
    supabase.from("match_aliados").select("*").eq("diagnostico_id", vigenteId),
    supabase.from("requisitos_aliado").select("id, aliado_id, clave, nombre_persona, orden").eq("activo", true).order("orden"),
    supabase.from("envios_enlace").select("*").eq("participante_id", participanteId).order("enviado_en", { ascending: false }),
    supabase.from("seguimiento_credito").select("*").eq("participante_id", participanteId).order("fecha", { ascending: false }).order("creado_en", { ascending: false }),
    supabase.from("ruta2").select("*").in("diagnostico_id", ids),
  ]);
  const version = Object.fromEntries(versiones.map((v) => [v.id, v.version]));
  return {
    aliados: (aliados.data ?? []) as Aliado[],
    matches: Object.fromEntries(((match.data ?? []) as MatchAliado[]).map((m) => [m.aliado_id, m])),
    requisitos: (reqs.data ?? []) as Pick<RequisitoAliado, "id" | "aliado_id" | "clave" | "nombre_persona" | "orden">[],
    envios: (envios.data ?? []) as EnvioEnlace[],
    seguimiento: (seg.data ?? []) as SeguimientoCredito[],
    ruta2: ((r2.data ?? []) as Ruta2[])
      .map((r) => ({ ...r, version: version[r.diagnostico_id] }))
      .sort((a, b) => a.version - b.version),
  };
}

export async function cargarConversacion(supabase: Supabase, versiones: DiagnosticoFicha[]): Promise<MensajeVista[]> {
  const version = Object.fromEntries(versiones.map((v) => [v.id, v.version]));
  // mensajes_log no se lee directo: mensajes_diagnostico() enmascara la cédula escrita en el chat (PRD 12).
  const lotes = await Promise.all(
    versiones.map(async (v) => {
      const { data: filas } = await supabase.rpc("mensajes_diagnostico", { p_diagnostico: v.id });
      return ((filas ?? []) as { id: number; direccion: "entrada" | "salida"; texto: string | null; creado_en: string }[]).map(
        (m) => ({ ...m, diagnostico_id: v.id }),
      );
    }),
  );
  const data = lotes.flat().sort((a, b) => a.creado_en.localeCompare(b.creado_en) || a.id - b.id);
  return ((data ?? []) as { id: number; diagnostico_id: string; direccion: "entrada" | "salida"; texto: string | null; creado_en: string }[]).map((m) => ({
    id: m.id,
    version: version[m.diagnostico_id],
    direccion: m.direccion,
    texto: m.texto ?? "(mensaje sin texto)",
    dia: diaTexto(m.creado_en),
    hora: horaTexto(m.creado_en),
  }));
}
