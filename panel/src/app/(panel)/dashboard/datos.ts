import "server-only";
import type { Sesion } from "@/lib/sesion";
import { aplicarFiltros, type Filtros } from "@/lib/filtros";
import { ETAPAS } from "@/lib/catalogo";
import {
  agruparRazonesNo, calcularMovilidad, conversionEnlace, distribucionSemaforo, etiquetaMes, mesBogota, pasoEtapas,
  promedio, rankingConteo, resumenDiagnosticos, tendenciaMensual,
  type BandaM, type ConversionEnlace, type EtapaConteo, type FilaDiagnostico, type FilaEnvio, type FilaMovilidad,
  type GrupoSemaforo, type PuntoTendencia, type ResumenDiagnosticos, type ResumenMovilidad,
} from "@/lib/metricas";
import { ETIQUETA_PASO_FLUJO, ETIQUETA_RAZON_NO } from "@/components/dashboard/etiquetas";

export type Agrupar = "taller" | "formador" | "municipio";
export const AGRUPACIONES: { id: Agrupar; nombre: string }[] = [
  { id: "taller", nombre: "Taller" },
  { id: "formador", nombre: "Formador" },
  { id: "municipio", nombre: "Municipio" },
];

export interface DatosDashboard {
  personas: number;
  movilidad: ResumenMovilidad;
  tendencia: (PuntoTendencia & { etiqueta: string })[];
  detallesResueltos: { id: string; nombre: string; n: number }[];
  semaforo: Record<Agrupar, { grupos: GrupoSemaforo[]; omitidos: number }>;
  embudo: EtapaConteo[];
  conversion: ConversionEnlace;
  razonesNo: { codigo: string; etiqueta: string; n: number }[];
  totalNo: number;
  ruta2: { total: number; recientes: { razon: string; fecha: string | null }[] };
  apoyo: {
    diagnosticos: ResumenDiagnosticos;
    abandono: { pregunta: string; texto: string; n: number }[];
    satisfaccion: { promedio: number | null; respuestas: number };
    detallesFrecuentes: { id: string; nombre: string; n: number; proporcion: number }[];
    sinConsentimiento: number;
  };
  /** Verdadero si hay filtros por persona (formador, municipio, banda...) que se aplican a los indicadores de diagnóstico. */
  filtroPersonaActivo: boolean;
}

const TAMANO_PAGINA = 1000;
const PARALELO = 4;

type Respuesta<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>;

/** Lee todas las filas en bloques de 1000 (PostgREST limita las filas por defecto), varios bloques a la vez. */
async function traerTodo<T>(pedir: (desde: number, hasta: number) => Respuesta<T>, nombre: string): Promise<T[]> {
  const filas: T[] = [];
  let pagina = 0;
  for (;;) {
    const lote = await Promise.all(
      Array.from({ length: PARALELO }, (_, i) => {
        const desde = (pagina + i) * TAMANO_PAGINA;
        return pedir(desde, desde + TAMANO_PAGINA - 1);
      }),
    );
    let corto = false;
    for (const r of lote) {
      if (r.error) throw new Error(`No se pudo leer ${nombre}: ${r.error.message}`);
      const datos = r.data ?? [];
      filas.push(...datos);
      if (datos.length < TAMANO_PAGINA) corto = true;
    }
    if (corto) return filas;
    pagina += PARALELO;
  }
}

interface FilaBeneficiario {
  participante_id: string;
  completado_en: string | null;
  banda: BandaM | null;
  taller_codigo: string | null;
  formador: string | null;
  municipio: string | null;
  etapa_orden: number;
  aplica_a_aliado: boolean;
  detalles: string[] | null;
}

type ConParticipante = { diagnosticos: { participante_id: string } | { participante_id: string }[] | null };
const participanteDe = (f: ConParticipante): string | null => {
  const d = Array.isArray(f.diagnosticos) ? f.diagnosticos[0] : f.diagnosticos;
  return d?.participante_id ?? null;
};

const CLAVES_PERSONA: (keyof Filtros)[] = ["formador", "departamento", "municipio", "banda", "aliado", "asesoria", "pendiente"];

export async function cargarDashboard(sesion: Sesion, filtrosEntrada: Filtros): Promise<DatosDashboard> {
  const { supabase } = sesion;
  // El dashboard no usa etapa ni búsqueda por nombre.
  const filtros: Filtros = { ...filtrosEntrada, etapa: undefined, q: undefined };
  const filtroPersonaActivo = CLAVES_PERSONA.some((k) => filtros[k]);

  const [beneficiarios, movilidad, resueltos, envios, ruta2, satisfaccion, diagnosticos, preguntas, contenidos, sinConsent] =
    await Promise.all([
      traerTodo<FilaBeneficiario>(
        (a, b) =>
          aplicarFiltros(
            supabase
              .from("v_beneficiarios")
              .select("participante_id, completado_en, banda, taller_codigo, formador, municipio, etapa_orden, aplica_a_aliado, detalles"),
            filtros,
          )
            .order("participante_id")
            .range(a, b) as unknown as Respuesta<FilaBeneficiario>,
        "los beneficiarios",
      ),
      traerTodo<FilaMovilidad>(
        (a, b) =>
          supabase
            .from("v_movilidad")
            .select("participante_id, banda_inicial, puntaje_inicial, banda_actual, puntaje_actual, versiones")
            .eq("banda_inicial", "amarillo")
            .order("participante_id")
            .range(a, b) as unknown as Respuesta<FilaMovilidad>,
        "la movilidad",
      ),
      traerTodo<{ participante_id: string; detalle_id: string }>(
        (a, b) =>
          supabase
            .from("v_detalles_resueltos")
            .select("participante_id, detalle_id")
            .order("participante_id")
            .order("version")
            .order("detalle_id")
            .range(a, b) as unknown as Respuesta<{ participante_id: string; detalle_id: string }>,
        "los detalles resueltos",
      ),
      traerTodo<FilaEnvio>(
        (a, b) =>
          supabase
            .from("envios_enlace")
            .select("participante_id, estado, intencion, razon_no")
            .order("id")
            .range(a, b) as unknown as Respuesta<FilaEnvio>,
        "los envíos de enlace",
      ),
      traerTodo<{ razon: string | null; cerrado_en: string | null } & ConParticipante>(
        (a, b) =>
          supabase
            .from("ruta2")
            .select("razon, cerrado_en, diagnosticos!inner(participante_id)")
            .not("razon", "is", null)
            .order("diagnostico_id")
            .range(a, b) as unknown as Respuesta<{ razon: string | null; cerrado_en: string | null } & ConParticipante>,
        "la Ruta 2",
      ),
      traerTodo<{ calificacion_1a5: number | null } & ConParticipante>(
        (a, b) =>
          supabase
            .from("satisfaccion")
            .select("calificacion_1a5, diagnosticos!inner(participante_id)")
            .not("calificacion_1a5", "is", null)
            .order("diagnostico_id")
            .range(a, b) as unknown as Respuesta<{ calificacion_1a5: number | null } & ConParticipante>,
        "la satisfacción",
      ),
      traerTodo<FilaDiagnostico & { id: string; participante_id: string }>(
        (a, b) => {
          let q = supabase
            .from("diagnosticos")
            .select("id, participante_id, estado, consentimiento, pregunta_actual, creado_en, completado_en");
          if (filtros.taller) q = q.eq("taller_id", filtros.taller);
          if (filtros.desde) q = q.gte("creado_en", `${filtros.desde}T00:00:00-05:00`);
          if (filtros.hasta) q = q.lte("creado_en", `${filtros.hasta}T23:59:59-05:00`);
          return q.order("id").range(a, b) as unknown as Respuesta<FilaDiagnostico & { id: string; participante_id: string }>;
        },
        "los diagnósticos",
      ),
      supabase.from("preguntas").select("id, texto"),
      supabase.from("contenidos_detalle").select("detalle_id, nombre_persona"),
      supabase.rpc("conteo_sin_consentimiento"),
    ]);

  const personas = new Set(beneficiarios.map((b) => b.participante_id));
  const nombreDetalle = new Map<string, string>(
    ((contenidos.data ?? []) as { detalle_id: string; nombre_persona: string }[]).map((c) => [c.detalle_id, c.nombre_persona]),
  );
  const textoPregunta = new Map<string, string>(((preguntas.data ?? []) as { id: string; texto: string }[]).map((p) => [p.id, p.texto]));

  // 9.1 Movilidad: solo personas dentro del alcance de los filtros.
  const filasMov = movilidad.filter((m) => personas.has(m.participante_id));
  const mesPorPersona = new Map<string, string>();
  for (const b of beneficiarios) {
    const mes = mesBogota(b.completado_en); // la versión vigente es la más reciente completa
    if (mes) mesPorPersona.set(b.participante_id, mes);
  }

  const conteoResueltos = rankingConteo(resueltos.filter((r) => personas.has(r.participante_id)).map((r) => r.detalle_id), 10);

  // 9.2 Semáforo
  const filasSem = beneficiarios.map((b) => ({ banda: b.banda }));
  const semaforoPor = (grupo: (b: FilaBeneficiario) => string) =>
    distribucionSemaforo(beneficiarios.map((b, i) => ({ banda: filasSem[i].banda, grupo: grupo(b) })));

  // 9.3 Embudo y conversión
  const enviosAlcance = envios.filter((e) => personas.has(e.participante_id));

  // 9.4 Razones
  const razonesNo = agruparRazonesNo(enviosAlcance).map((r) => ({
    ...r,
    etiqueta: ETIQUETA_RAZON_NO[r.codigo] ?? ETIQUETA_RAZON_NO.otra,
  }));
  const ruta2Alcance = ruta2
    .filter((r) => {
      const p = participanteDe(r);
      return p !== null && personas.has(p) && r.razon && r.razon.trim();
    })
    .sort((a, b) => (b.cerrado_en ?? "").localeCompare(a.cerrado_en ?? ""));

  // 9.5 Apoyo
  const diagAlcance = diagnosticos.filter((d) => !filtroPersonaActivo || personas.has(d.participante_id));
  const resumenDiag = resumenDiagnosticos(diagAlcance);
  const calificaciones = satisfaccion
    .filter((s) => {
      const p = participanteDe(s);
      return p !== null && personas.has(p);
    })
    .map((s) => Number(s.calificacion_1a5));
  const frecuentes = rankingConteo(beneficiarios.flatMap((b) => b.detalles ?? []), 10);

  return {
    personas: personas.size,
    movilidad: calcularMovilidad(filasMov),
    tendencia: tendenciaMensual(filasMov, mesPorPersona).map((t) => ({ ...t, etiqueta: etiquetaMes(t.mes) })),
    detallesResueltos: conteoResueltos.map((r) => ({ id: r.clave, nombre: nombreDetalle.get(r.clave) ?? r.clave, n: r.n })),
    semaforo: {
      taller: semaforoPor((b) => b.taller_codigo ?? "Sin taller"),
      formador: semaforoPor((b) => b.formador ?? "Sin formador"),
      municipio: semaforoPor((b) => b.municipio ?? "Sin dato"),
    },
    embudo: pasoEtapas(beneficiarios, ETAPAS),
    conversion: conversionEnlace(enviosAlcance),
    razonesNo,
    totalNo: razonesNo.reduce((s, r) => s + r.n, 0),
    ruta2: {
      total: ruta2Alcance.length,
      recientes: ruta2Alcance.slice(0, 20).map((r) => ({ razon: (r.razon as string).trim(), fecha: r.cerrado_en })),
    },
    apoyo: {
      diagnosticos: resumenDiag,
      abandono: resumenDiag.abandonoPorPregunta.map((a) => ({
        pregunta: a.pregunta,
        texto: textoPregunta.get(a.pregunta) ?? ETIQUETA_PASO_FLUJO[a.pregunta] ?? `Paso ${a.pregunta}`,
        n: a.n,
      })),
      satisfaccion: { promedio: promedio(calificaciones), respuestas: calificaciones.length },
      detallesFrecuentes: frecuentes.map((f) => ({
        id: f.clave,
        nombre: nombreDetalle.get(f.clave) ?? f.clave,
        n: f.n,
        proporcion: personas.size ? f.n / personas.size : 0,
      })),
      sinConsentimiento: Number(sinConsent.data ?? 0),
    },
    filtroPersonaActivo,
  };
}
