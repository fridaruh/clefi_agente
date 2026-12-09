// Evaluación de requisitos de aliados con la tabla `requisitos_aliado` (PRD 10.3).
// Replica servidor/motor/src/dominio/aliados.js (perfilDesde y REQUISITOS) para la vista previa
// "cuántas personas cambiarían de grupo". Funciones puras, probadas en scripts/probar-plantilla.ts.

export type ReglaEspecial =
  | "edad_18"
  | "capacidad_mayor_0"
  | "correo_valido"
  | "tipo_documento_cc"
  | "ingresos_mayor_0"
  | "telefono_registrado";

export const REGLAS_ESPECIALES: Record<ReglaEspecial, string> = {
  edad_18: "Tiene 18 años o más (#3011)",
  capacidad_mayor_0: "La capacidad de pago calculada es mayor que 0",
  correo_valido: "Escribió un correo (#3012)",
  tipo_documento_cc: "Su documento es cédula de ciudadanía (#3010)",
  ingresos_mayor_0: "Ventas de día bueno (#3050) o de día suave (#3051) mayores que 0",
  telefono_registrado: "Tiene celular registrado",
};

export interface ReglaRequisito {
  id: string;
  aliado_id: string;
  clave: string;
  pregunta_id: string | null;
  opciones_cumple: string[];
  regla_especial: string | null;
  orden: number;
  activo: boolean;
}

export interface RespuestaVigente {
  pregunta_id: string;
  opcion_id: string | null;
  valor_numerico: number | string | null;
  valor_texto: string | null;
}

export interface PerfilRequisitos {
  telefono: string | null;
  edad: number | null;
  tipo_documento: string | null;
  correo: string | null;
  /** pregunta_id -> opcion_id (sin "NA"). */
  opciones: Record<string, string>;
  bueno: number | null;
  suave: number | null;
  capacidad: number | null;
}

const NA = "NA";
const num = (v: number | string | null | undefined): number | null =>
  v === null || v === undefined || v === "" || Number.isNaN(Number(v)) ? null : Number(v);

/** Igual que perfilDesde() del motor. */
export function perfilDesde(e: {
  telefono: string | null;
  respuestas: RespuestaVigente[];
  capacidad: number | string | null;
}): PerfilRequisitos {
  const por: Record<string, RespuestaVigente> = {};
  for (const r of e.respuestas) por[r.pregunta_id] = r;
  const opciones: Record<string, string> = {};
  for (const [id, r] of Object.entries(por)) if (r.opcion_id && r.opcion_id !== NA) opciones[id] = r.opcion_id;
  const tipo = por["3010"]?.opcion_id;
  return {
    telefono: e.telefono,
    edad: num(por["3011"]?.valor_numerico),
    tipo_documento: tipo && tipo !== NA ? tipo : null,
    correo: por["3012"]?.valor_texto || null,
    opciones,
    bueno: num(por["3050"]?.valor_numerico),
    suave: num(por["3051"]?.valor_numerico),
    capacidad: num(e.capacidad),
  };
}

export function cumpleRequisito(r: Pick<ReglaRequisito, "pregunta_id" | "opciones_cumple" | "regla_especial">, p: PerfilRequisitos): boolean {
  switch (r.regla_especial) {
    case "edad_18":
      return typeof p.edad === "number" && p.edad >= 18;
    case "capacidad_mayor_0":
      return typeof p.capacidad === "number" && p.capacidad > 0;
    case "correo_valido":
      return Boolean(p.correo);
    case "tipo_documento_cc":
      return p.tipo_documento === "CC";
    case "ingresos_mayor_0":
      return (p.bueno ?? 0) > 0 || (p.suave ?? 0) > 0;
    case "telefono_registrado":
      return Boolean(p.telefono);
    case null:
    case undefined:
    case "": {
      if (!r.pregunta_id) return false;
      const op = p.opciones[r.pregunta_id];
      return Boolean(op) && r.opciones_cumple.includes(op);
    }
    default:
      throw new Error(`Regla especial desconocida: ${r.regla_especial}`);
  }
}

/** Claves de los requisitos activos que no cumple, en el orden de la tabla. */
export function faltantesDe(reglas: ReglaRequisito[], perfil: PerfilRequisitos): string[] {
  return [...reglas]
    .filter((r) => r.activo)
    .sort((a, b) => a.orden - b.orden)
    .filter((r) => !cumpleRequisito(r, perfil))
    .map((r) => r.clave);
}

/** Grupo del panel (motor etiquetaDe): 0 aplica, 1 falta 1, 2 faltan 2, 3 faltan 3 o más. */
export function grupoDe(nFaltantes: number): 0 | 1 | 2 | 3 {
  return nFaltantes <= 0 ? 0 : nFaltantes === 1 ? 1 : nFaltantes === 2 ? 2 : 3;
}

export const NOMBRE_GRUPO: Record<0 | 1 | 2 | 3, string> = {
  0: "🟢 Aplica",
  1: "🟡 Falta 1",
  2: "🟡 Faltan 2",
  3: "🟠 Faltan 3 o más",
};

export interface PersonaEvaluada {
  diagnostico_id: string;
  perfil: PerfilRequisitos;
  /** n_faltantes actual en match_aliados para este aliado. */
  nFaltantesActual: number;
}

export interface ImpactoCambio {
  evaluadas: number;
  cambian: number;
  empiezanAAplicar: number;
  dejanDeAplicar: number;
  /** "de->a" -> cantidad, por ejemplo "1->0". */
  movimientos: Record<string, number>;
}

/** Cuántas personas cambiarían de grupo con las reglas nuevas frente a match_aliados actual. */
export function impactoCambio(personas: PersonaEvaluada[], reglasNuevas: ReglaRequisito[]): ImpactoCambio {
  const r: ImpactoCambio = { evaluadas: personas.length, cambian: 0, empiezanAAplicar: 0, dejanDeAplicar: 0, movimientos: {} };
  for (const p of personas) {
    const antes = grupoDe(p.nFaltantesActual);
    const despues = grupoDe(faltantesDe(reglasNuevas, p.perfil).length);
    if (antes === despues) continue;
    r.cambian++;
    if (despues === 0) r.empiezanAAplicar++;
    if (antes === 0) r.dejanDeAplicar++;
    const k = `${antes}->${despues}`;
    r.movimientos[k] = (r.movimientos[k] ?? 0) + 1;
  }
  return r;
}
