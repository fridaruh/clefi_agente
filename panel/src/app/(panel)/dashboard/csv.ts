import type { BloqueCsv } from "@/lib/metricas";
import type { DatosDashboard } from "./datos";

export const BLOQUES_CSV = ["movilidad", "semaforo", "embudo", "razones", "apoyo"] as const;
export type BloqueId = (typeof BLOQUES_CSV)[number];

const pct = (x: number | null | undefined) => (x === null || x === undefined ? null : Math.round(x * 1000) / 10);
const dec = (x: number | null | undefined, d = 2) => (x === null || x === undefined ? null : Math.round(x * 10 ** d) / 10 ** d);

export function bloquesCsv(d: DatosDashboard, bloque: BloqueId | "todo"): BloqueCsv[] {
  const todos: Record<BloqueId, BloqueCsv[]> = {
    movilidad: [
      {
        titulo: "Movilidad amarillo a verde",
        columnas: ["Indicador", "Valor"],
        filas: [
          ["Personas con primera versión en amarillo", d.movilidad.empezaronAmarillo],
          ["Personas que repitieron (2 o más versiones completas)", d.movilidad.repitieron],
          ["De ellas, hoy en verde", d.movilidad.llegaronVerde],
          ["Movilidad amarillo a verde (%)", pct(d.movilidad.movilidad)],
          ["Tasa de repetición (%)", pct(d.movilidad.repeticion)],
          ["Cambio medio de puntaje", dec(d.movilidad.cambioMedioPuntaje)],
        ],
      },
      {
        titulo: "Tendencia mensual de la movilidad (mes de la versión más reciente)",
        columnas: ["Mes", "Personas en la base", "Hoy en verde", "Movilidad (%)"],
        filas: d.tendencia.map((t) => [t.mes, t.base, t.verdes, pct(t.movilidad)]),
      },
      {
        titulo: "Detalles más resueltos",
        columnas: ["Detalle", "Personas que lo resolvieron"],
        filas: d.detallesResueltos.map((r) => [r.nombre, r.n]),
      },
    ],
    semaforo: (["taller", "formador", "municipio"] as const).map((g) => ({
      titulo: `Semáforo por ${g}`,
      columnas: [g[0].toUpperCase() + g.slice(1), "Listo", "Acompañamiento", "No apto", "Total", "% Listo", "% Acompañamiento", "% No apto"],
      filas: d.semaforo[g].grupos.map((x) => [
        x.grupo, x.verde, x.amarillo, x.rojo, x.total,
        pct(x.total ? x.verde / x.total : null), pct(x.total ? x.amarillo / x.total : null), pct(x.total ? x.rojo / x.total : null),
      ]),
    })),
    embudo: [
      {
        titulo: "Embudo de conversión",
        columnas: ["Etapa", "Personas", "% de paso desde la etapa anterior", "% sobre el diagnóstico completo"],
        filas: d.embudo.map((e) => [`${e.orden}. ${e.nombre}`, e.n, pct(e.paso), pct(e.sobreInicio)]),
      },
      {
        titulo: "Conversión enlace a intención",
        columnas: ["Indicador", "Valor"],
        filas: [
          ["Personas con enlace enviado", d.conversion.conEnlace],
          ["Dijeron que sí van a solicitar", d.conversion.dijeronSi],
          ["Dijeron que no", d.conversion.dijeronNo],
          ["Sin respuesta", d.conversion.sinRespuesta],
          ["Conversión enlace a intención (%)", pct(d.conversion.conversion)],
          ["Aviso de enlace pendiente (aparte)", d.conversion.pendientes],
        ],
      },
    ],
    razones: [
      {
        titulo: "Razones del No después del enlace",
        columnas: ["Razón", "Personas", "%"],
        filas: d.razonesNo.map((r) => [r.etiqueta, r.n, pct(d.totalNo ? r.n / d.totalNo : null)]),
      },
      {
        titulo: "Razones de la Ruta 2 (texto libre, las 20 más recientes)",
        columnas: ["Fecha de cierre", "Razón"],
        filas: d.ruta2.recientes.map((r) => [r.fecha ? r.fecha.slice(0, 10) : null, r.razon]),
      },
    ],
    apoyo: [
      {
        titulo: "Indicadores de apoyo",
        columnas: ["Indicador", "Valor"],
        filas: [
          ["Diagnósticos completos", d.apoyo.diagnosticos.completos],
          ["Consentimientos aceptados", d.apoyo.diagnosticos.consentimientos],
          ["Tasa de completado (%)", pct(d.apoyo.diagnosticos.tasaCompletado)],
          ["Tiempo medio para completar (minutos)", dec(d.apoyo.diagnosticos.minutosMedio, 1)],
          ["Tiempo mediano para completar (minutos)", dec(d.apoyo.diagnosticos.minutosMediana, 1)],
          ["Satisfacción promedio (1 a 5)", dec(d.apoyo.satisfaccion.promedio)],
          ["Respuestas de satisfacción", d.apoyo.satisfaccion.respuestas],
          ["Registros sin consentimiento (total)", d.apoyo.sinConsentimiento],
        ],
      },
      {
        titulo: "Abandono por pregunta",
        columnas: ["Pregunta", "Personas que abandonaron"],
        filas: d.apoyo.abandono.map((a) => [a.texto, a.n]),
      },
      {
        titulo: "Detalles más frecuentes en versiones vigentes",
        columnas: ["Detalle", "Personas", "% de las personas"],
        filas: d.apoyo.detallesFrecuentes.map((f) => [f.nombre, f.n, pct(f.proporcion)]),
      },
    ],
  };
  return bloque === "todo" ? BLOQUES_CSV.flatMap((b) => todos[b]) : todos[bloque];
}
