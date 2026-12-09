"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { llamarMotor } from "@/lib/motor";
import { esUrlHttps } from "@/lib/plantilla/motor";
import { impactoCambio, perfilDesde, type ImpactoCambio, type ReglaRequisito, type RespuestaVigente } from "@/lib/requisitos";
import { sesionAdmin, SIN_PERMISO, versionBogota, type ResultadoAccion } from "../admin";
import type { Sesion } from "@/lib/sesion";
import type { OpcionPregunta } from "@/types/db";
import { FRASE_PUNTAJES } from "@/components/agente/constantes";

const RUTA = "/agente/configuracion";

function refrescar() {
  revalidatePath(RUTA);
  revalidatePath("/agente/historial");
}

/** Pide al motor que vuelva a leer preguntas y aliados ya (si falla, su caché de 60 s lo hará). */
async function avisarMotor() {
  await llamarMotor("/v1/panel/recargar").catch(() => null);
}

// ----------------------------------------------------------------------------- preguntas

const esquemaTextos = z.object({
  id: z.string().min(1).max(20),
  texto: z.string().trim().min(3, "El texto de la pregunta no puede quedar vacío.").max(3000),
  opciones: z.array(z.object({ id: z.string(), texto: z.string().trim().min(1, "Ninguna opción puede quedar vacía.").max(300) })),
});

export async function guardarTextosPregunta(entrada: z.input<typeof esquemaTextos>): Promise<ResultadoAccion> {
  const s = await sesionAdmin();
  if (!s) return SIN_PERMISO;
  const p = esquemaTextos.safeParse(entrada);
  if (!p.success) return { ok: false, mensaje: p.error.issues[0]?.message ?? "Revisa los textos." };
  const { data: actual } = await s.supabase.from("preguntas").select("id, opciones").eq("id", p.data.id).maybeSingle();
  if (!actual) return { ok: false, mensaje: "No se encontró la pregunta." };
  const opciones = (actual.opciones ?? null) as OpcionPregunta[] | null;

  let nuevas: OpcionPregunta[] | null = opciones;
  if (opciones) {
    // Mismas opciones, mismo orden, mismos ids: solo cambia el texto.
    const mismas = opciones.length === p.data.opciones.length && opciones.every((o, i) => o.id === p.data.opciones[i].id);
    if (!mismas) return { ok: false, mensaje: "Las opciones no se pueden agregar, borrar ni reordenar. Recarga la página e intenta de nuevo." };
    nuevas = opciones.map((o, i) => ({ ...o, texto: p.data.opciones[i].texto }));
  } else if (p.data.opciones.length) {
    return { ok: false, mensaje: "Esta pregunta no tiene opciones." };
  }

  const { error } = await s.supabase.from("preguntas").update({ texto: p.data.texto, opciones: nuevas }).eq("id", p.data.id);
  if (error) return { ok: false, mensaje: "No se pudo guardar. Intenta de nuevo." };
  await avisarMotor();
  refrescar();
  return { ok: true, mensaje: "Textos guardados. El agente los usará en máximo 1 minuto." };
}

// ----------------------------------------------------------------------------- puntajes (cambio protegido)

const esquemaPuntajes = z.object({
  id: z.string().min(1).max(20),
  puntos: z.record(z.string(), z.coerce.number().min(1, "Los puntos van de 1 a 5.").max(5, "Los puntos van de 1 a 5.")),
  frase: z.string(),
});

export async function guardarPuntajes(entrada: z.input<typeof esquemaPuntajes>): Promise<ResultadoAccion<{ reglas_version: string }>> {
  const s = await sesionAdmin();
  if (!s) return SIN_PERMISO;
  const p = esquemaPuntajes.safeParse(entrada);
  if (!p.success) return { ok: false, mensaje: p.error.issues[0]?.message ?? "Revisa los puntos." };
  if (p.data.frase.trim() !== FRASE_PUNTAJES) return { ok: false, mensaje: `Para confirmar escribe exactamente ${FRASE_PUNTAJES}.` };

  const { data: actual } = await s.supabase.from("preguntas").select("id, dimension, opciones").eq("id", p.data.id).maybeSingle();
  if (!actual) return { ok: false, mensaje: "No se encontró la pregunta." };
  if (!actual.dimension) return { ok: false, mensaje: "Esta pregunta no suma puntos al diagnóstico." };
  const opciones = (actual.opciones ?? []) as OpcionPregunta[];
  const ids = Object.keys(p.data.puntos);
  if (ids.length !== opciones.length || !opciones.every((o) => ids.includes(o.id))) {
    return { ok: false, mensaje: "Faltan puntos para alguna opción. Recarga la página e intenta de nuevo." };
  }
  const redondeo = (n: number) => Math.round(n * 100) / 100;
  const nuevas = opciones.map((o) => ({ ...o, puntos: redondeo(p.data.puntos[o.id]) }));
  if (nuevas.every((o, i) => o.puntos === opciones[i].puntos)) return { ok: false, mensaje: "No cambiaste ningún punto." };

  const reglas_version = versionBogota();
  const { error } = await s.supabase
    .from("preguntas")
    .update({ opciones: nuevas, reglas_puntaje: { reglas_version, cambiado_por: s.userId } })
    .eq("id", p.data.id);
  if (error) return { ok: false, mensaje: "No se pudo guardar. Intenta de nuevo." };
  await avisarMotor();
  refrescar();
  return { ok: true, mensaje: `Puntos guardados. Versión de reglas ${reglas_version}.`, datos: { reglas_version } };
}

// ----------------------------------------------------------------------------- requisitos de aliados

const esquemaRequisitos = z.object({
  aliado_id: z.string().min(1).max(40),
  requisitos: z.array(
    z.object({
      id: z.string().min(1).max(80),
      activo: z.boolean(),
      nombre_persona: z.string().trim().min(2, "Escribe el nombre que ve la persona para cada requisito.").max(120),
      opciones_cumple: z.array(z.string().max(60)).max(30),
    }),
  ).min(1),
});
type EntradaRequisitos = z.input<typeof esquemaRequisitos>;

async function reglasPropuestas(s: Sesion, entrada: EntradaRequisitos): Promise<{ error: string } | { reglas: ReglaRequisito[]; cambios: ReglaRequisito[] }> {
  const p = esquemaRequisitos.safeParse(entrada);
  if (!p.success) return { error: p.error.issues[0]?.message ?? "Revisa los requisitos." };
  const [{ data: actuales }, { data: preguntas }] = await Promise.all([
    s.supabase.from("requisitos_aliado").select("*").eq("aliado_id", p.data.aliado_id),
    s.supabase.from("preguntas").select("id, opciones"),
  ]);
  const lista = (actuales ?? []) as (ReglaRequisito & { nombre_persona: string })[];
  if (!lista.length) return { error: "Este aliado no tiene requisitos." };
  const opcionesDe = new Map(((preguntas ?? []) as { id: string; opciones: OpcionPregunta[] | null }[]).map((q) => [q.id, (q.opciones ?? []).map((o) => o.id)]));

  const cambios: (ReglaRequisito & { nombre_persona: string })[] = [];
  const reglas = lista.map((r) => {
    const n = p.data.requisitos.find((x) => x.id === r.id);
    if (!n) return r;
    let opciones_cumple = r.opciones_cumple;
    if (!r.regla_especial && r.pregunta_id) {
      const validas = opcionesDe.get(r.pregunta_id) ?? [];
      opciones_cumple = [...new Set(n.opciones_cumple)].filter((o) => validas.includes(o));
      opciones_cumple.sort((a, b) => validas.indexOf(a) - validas.indexOf(b));
    }
    const nueva = { ...r, activo: n.activo, nombre_persona: n.nombre_persona, opciones_cumple };
    if (nueva.activo !== r.activo || nueva.nombre_persona !== r.nombre_persona || JSON.stringify(nueva.opciones_cumple) !== JSON.stringify(r.opciones_cumple)) {
      cambios.push(nueva);
    }
    return nueva;
  });
  for (const r of reglas) {
    if (r.activo && !r.regla_especial && r.pregunta_id && r.opciones_cumple.length === 0) {
      return { error: `"${r.nombre_persona}" está activo pero no tiene ninguna opción que cumpla: nadie lo cumpliría. Marca al menos una opción o desactívalo.` };
    }
  }
  return { reglas, cambios };
}

/** Trae todas las filas de una consulta paginando de a 1.000 (límite de la API). */
async function todas<T>(consulta: (desde: number, hasta: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const salida: T[] = [];
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await consulta(desde, desde + 999);
    if (error) throw new Error("consulta");
    salida.push(...(data ?? []));
    if (!data || data.length < 1000) return salida;
  }
}

export interface VistaPreviaRequisitos extends ImpactoCambio {
  cambiosGuardables: number;
}

/** Vista previa: cuántas personas con diagnóstico vigente cambiarían de grupo con las reglas nuevas. */
export async function vistaPreviaRequisitos(entrada: EntradaRequisitos): Promise<ResultadoAccion<VistaPreviaRequisitos>> {
  const s = await sesionAdmin();
  if (!s) return SIN_PERMISO;
  const r = await reglasPropuestas(s, entrada);
  if ("error" in r) return { ok: false, mensaje: r.error };
  const aliadoId = entrada.aliado_id;
  try {
    const vigentes = await todas<{ diagnostico_id: string; telefono: string | null; capacidad_mensual: number | null }>((a, b) =>
      s.supabase.from("v_beneficiarios").select("diagnostico_id, telefono, capacidad_mensual").order("diagnostico_id").range(a, b),
    );
    const matches = await todas<{ diagnostico_id: string; n_faltantes: number }>((a, b) =>
      s.supabase.from("match_aliados").select("diagnostico_id, n_faltantes").eq("aliado_id", aliadoId).order("diagnostico_id").range(a, b),
    );
    const nActual = new Map(matches.map((m) => [m.diagnostico_id, Number(m.n_faltantes)]));
    const evaluadas = vigentes.filter((v) => nActual.has(v.diagnostico_id));

    const preguntas = [...new Set(["3010", "3011", "3012", "3050", "3051", ...r.reglas.map((x) => x.pregunta_id).filter((x): x is string => Boolean(x))])];
    const respuestas = new Map<string, RespuestaVigente[]>();
    for (let i = 0; i < evaluadas.length; i += 150) {
      const ids = evaluadas.slice(i, i + 150).map((e) => e.diagnostico_id);
      const filas = await todas<RespuestaVigente & { diagnostico_id: string }>((a, b) =>
        s.supabase
          .from("respuestas_vigentes")
          .select("diagnostico_id, pregunta_id, opcion_id, valor_numerico, valor_texto")
          .in("diagnostico_id", ids)
          .in("pregunta_id", preguntas)
          .order("diagnostico_id")
          .order("pregunta_id")
          .range(a, b),
      );
      for (const f of filas) {
        const l = respuestas.get(f.diagnostico_id) ?? [];
        l.push(f);
        respuestas.set(f.diagnostico_id, l);
      }
    }
    const personas = evaluadas.map((v) => ({
      diagnostico_id: v.diagnostico_id,
      nFaltantesActual: nActual.get(v.diagnostico_id)!,
      perfil: perfilDesde({ telefono: v.telefono, capacidad: v.capacidad_mensual, respuestas: respuestas.get(v.diagnostico_id) ?? [] }),
    }));
    const impacto = impactoCambio(personas, r.reglas);
    return { ok: true, mensaje: "", datos: { ...impacto, cambiosGuardables: r.cambios.length } };
  } catch {
    return { ok: false, mensaje: "No se pudo calcular la vista previa. Intenta de nuevo." };
  }
}

export async function guardarRequisitos(entrada: EntradaRequisitos): Promise<ResultadoAccion> {
  const s = await sesionAdmin();
  if (!s) return SIN_PERMISO;
  const r = await reglasPropuestas(s, entrada);
  if ("error" in r) return { ok: false, mensaje: r.error };
  if (!r.cambios.length) return { ok: false, mensaje: "No hay cambios para guardar." };
  for (const c of r.cambios) {
    const { error } = await s.supabase
      .from("requisitos_aliado")
      .update({ activo: c.activo, nombre_persona: (c as ReglaRequisito & { nombre_persona: string }).nombre_persona, opciones_cumple: c.opciones_cumple })
      .eq("id", c.id);
    if (error) return { ok: false, mensaje: "No se pudieron guardar todos los cambios. Revisa el historial y vuelve a intentar." };
  }
  // Marca la versión de requisitos del aliado para saber con qué reglas se evaluó a cada persona.
  await s.supabase.from("aliados").update({ requisitos_version: versionBogota() }).eq("id", entrada.aliado_id);
  await avisarMotor();
  refrescar();
  return {
    ok: true,
    mensaje: `Requisitos guardados (${r.cambios.length} ${r.cambios.length === 1 ? "cambio" : "cambios"}). Se aplican a los diagnósticos nuevos en máximo 1 minuto; los ya calculados no cambian.`,
  };
}

// ----------------------------------------------------------------------------- aliados

const esquemaAliado = z.object({
  id: z.string().min(1).max(40),
  url: z.string().trim().max(500).refine((v) => v === "" || esUrlHttps(v), "La URL debe empezar por https:// y ser una dirección completa."),
  prioridad: z.coerce.number().int("La prioridad es un número entero.").min(1, "La prioridad va de 1 a 99.").max(99, "La prioridad va de 1 a 99."),
  activo: z.boolean(),
});

export interface EnvioPendiente {
  id: string;
  nombre: string;
  telefono4: string;
  enviado_en: string;
}

export async function guardarAliado(entrada: z.input<typeof esquemaAliado>): Promise<ResultadoAccion<{ urlNueva: boolean; pendientes: EnvioPendiente[] }>> {
  const s = await sesionAdmin();
  if (!s) return SIN_PERMISO;
  const p = esquemaAliado.safeParse(entrada);
  if (!p.success) return { ok: false, mensaje: p.error.issues[0]?.message ?? "Revisa los datos." };
  const { data: antes } = await s.supabase.from("aliados").select("url").eq("id", p.data.id).maybeSingle();
  if (!antes) return { ok: false, mensaje: "No se encontró el aliado." };
  const url = p.data.url || null;
  const { error } = await s.supabase.from("aliados").update({ url, prioridad: p.data.prioridad, activo: p.data.activo }).eq("id", p.data.id);
  if (error) return { ok: false, mensaje: "No se pudo guardar. Intenta de nuevo." };
  await avisarMotor();
  refrescar();
  const urlNueva = Boolean(url) && url !== antes.url;
  const pendientes = urlNueva ? await pendientesDe(s, p.data.id) : [];
  return { ok: true, mensaje: "Aliado guardado.", datos: { urlNueva, pendientes } };
}

async function pendientesDe(s: Sesion, aliadoId: string): Promise<EnvioPendiente[]> {
  const { data: envios } = await s.supabase
    .from("envios_enlace").select("id, participante_id, enviado_en")
    .eq("aliado_id", aliadoId).eq("estado", "enlace_pendiente").order("enviado_en").limit(500);
  const lista = (envios ?? []) as { id: string; participante_id: string; enviado_en: string }[];
  if (!lista.length) return [];
  const { data: personas } = await s.supabase
    .from("v_beneficiarios").select("participante_id, nombre, telefono")
    .in("participante_id", [...new Set(lista.map((e) => e.participante_id))]);
  const por = new Map(((personas ?? []) as { participante_id: string; nombre: string | null; telefono: string | null }[]).map((x) => [x.participante_id, x]));
  return lista.map((e) => ({
    id: e.id,
    nombre: por.get(e.participante_id)?.nombre ?? "Sin nombre",
    telefono4: String(por.get(e.participante_id)?.telefono ?? "").slice(-4),
    enviado_en: e.enviado_en,
  }));
}

export async function listarPendientes(aliadoId: string): Promise<EnvioPendiente[]> {
  const s = await sesionAdmin();
  if (!s) return [];
  return pendientesDe(s, aliadoId);
}

/** Envía un enlace pendiente (uno por llamada; el panel pausa 1,5 s entre envíos). */
export async function enviarPendiente(envioId: string): Promise<ResultadoAccion> {
  const s = await sesionAdmin();
  if (!s) return SIN_PERMISO;
  if (!z.string().uuid().safeParse(envioId).success) return { ok: false, mensaje: "Envío no válido." };
  const { data: envio } = await s.supabase.from("envios_enlace").select("id, estado, aliados(url)").eq("id", envioId).maybeSingle();
  if (!envio) return { ok: false, mensaje: "No se encontró el envío." };
  if (envio.estado !== "enlace_pendiente") return { ok: true, mensaje: "Ya estaba enviado." };
  const aliado = Array.isArray(envio.aliados) ? envio.aliados[0] : envio.aliados;
  if (!aliado?.url) return { ok: false, mensaje: "El aliado todavía no tiene URL." };
  const r = await llamarMotor(`/v1/panel/enlaces/${encodeURIComponent(envioId)}/enviar`);
  if (!r.ok) return { ok: false, mensaje: r.error };
  return { ok: true, mensaje: "Enviado." };
}

/** Refresca la página después de una tanda de envíos (una sola vez, no por cada envío). */
export async function terminarEnvios(): Promise<void> {
  const s = await sesionAdmin();
  if (!s) return;
  refrescar();
  revalidatePath("/embudo");
}
