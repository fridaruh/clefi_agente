// Funciones puras de cálculo del dashboard (PRD 9). Sin acceso a datos ni a Next, para poder probarlas con tsx.
// El panel no recalcula puntajes ni bandas: solo agrega lo que entregan las vistas.

export type BandaM = "verde" | "amarillo" | "rojo";

/** Fila de v_movilidad. */
export interface FilaMovilidad {
  participante_id: string;
  banda_inicial: BandaM;
  puntaje_inicial: number;
  banda_actual: BandaM;
  puntaje_actual: number;
  versiones: number;
}

export interface ResumenMovilidad {
  /** Personas cuya primera versión completa fue amarilla. */
  empezaronAmarillo: number;
  /** De ellas, las que tienen 2 o más versiones completas. */
  repitieron: number;
  /** De las que repitieron, las que hoy están en verde. */
  llegaronVerde: number;
  /** llegaronVerde / repitieron. Nulo si nadie repitió. */
  movilidad: number | null;
  /** repitieron / empezaronAmarillo. Nulo si nadie empezó en amarillo. */
  repeticion: number | null;
  /** Promedio de puntaje_actual - puntaje_inicial entre quienes repitieron. Nulo si nadie repitió. */
  cambioMedioPuntaje: number | null;
}

const esRepeticion = (f: FilaMovilidad) => f.banda_inicial === "amarillo" && f.versiones >= 2;

export function calcularMovilidad(filas: FilaMovilidad[]): ResumenMovilidad {
  const amarillos = filas.filter((f) => f.banda_inicial === "amarillo");
  const repiten = amarillos.filter(esRepeticion);
  const verdes = repiten.filter((f) => f.banda_actual === "verde");
  const cambios = repiten.map((f) => Number(f.puntaje_actual) - Number(f.puntaje_inicial));
  return {
    empezaronAmarillo: amarillos.length,
    repitieron: repiten.length,
    llegaronVerde: verdes.length,
    movilidad: repiten.length ? verdes.length / repiten.length : null,
    repeticion: amarillos.length ? repiten.length / amarillos.length : null,
    cambioMedioPuntaje: cambios.length ? promedio(cambios) : null,
  };
}

export interface PuntoTendencia {
  mes: string; // AAAA-MM
  base: number; // personas amarillas al inicio con 2+ versiones, cuya versión más reciente cayó en ese mes
  verdes: number;
  movilidad: number;
}

/**
 * Tendencia mensual de la movilidad. Cada persona se ubica en el mes de su versión más reciente
 * (`mesPorParticipante`, AAAA-MM en hora de Bogotá). Solo se listan meses con al menos una persona en la base.
 */
export function tendenciaMensual(filas: FilaMovilidad[], mesPorParticipante: Map<string, string>): PuntoTendencia[] {
  const meses = new Map<string, { base: number; verdes: number }>();
  for (const f of filas) {
    if (!esRepeticion(f)) continue;
    const mes = mesPorParticipante.get(f.participante_id);
    if (!mes) continue;
    const m = meses.get(mes) ?? { base: 0, verdes: 0 };
    m.base += 1;
    if (f.banda_actual === "verde") m.verdes += 1;
    meses.set(mes, m);
  }
  return [...meses.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([mes, m]) => ({ mes, base: m.base, verdes: m.verdes, movilidad: m.verdes / m.base }));
}

/** AAAA-MM en hora de Bogotá (UTC-5, sin horario de verano). */
export function mesBogota(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return null;
  return new Date(t - 5 * 3_600_000).toISOString().slice(0, 7);
}

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
export function etiquetaMes(mes: string): string {
  const [a, m] = mes.split("-");
  return `${MESES[Number(m) - 1] ?? m} ${a.slice(2)}`;
}

export function promedio(xs: number[]): number | null {
  const v = xs.filter((x) => Number.isFinite(x));
  return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null;
}

export function mediana(xs: number[]): number | null {
  const v = xs.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  const mid = Math.floor(v.length / 2);
  return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
}

/** Conteo de ocurrencias, de mayor a menor (desempate alfabético). */
export function rankingConteo(claves: string[], limite?: number): { clave: string; n: number }[] {
  const m = new Map<string, number>();
  for (const c of claves) m.set(c, (m.get(c) ?? 0) + 1);
  const r = [...m.entries()]
    .map(([clave, n]) => ({ clave, n }))
    .sort((a, b) => b.n - a.n || a.clave.localeCompare(b.clave, "es"));
  return limite ? r.slice(0, limite) : r;
}

// ---------------------------------------------------------------------------
// 9.2 Distribución del semáforo
// ---------------------------------------------------------------------------

export interface FilaSemaforo {
  banda: BandaM | null;
  grupo: string;
}
export interface GrupoSemaforo {
  grupo: string;
  verde: number;
  amarillo: number;
  rojo: number;
  total: number;
}

/** Agrupa por `grupo` y cuenta cada banda. Ignora personas sin banda. Ordena por total descendente. */
export function distribucionSemaforo(filas: FilaSemaforo[], limite = 20): { grupos: GrupoSemaforo[]; omitidos: number } {
  const m = new Map<string, GrupoSemaforo>();
  for (const f of filas) {
    if (!f.banda) continue;
    const g = m.get(f.grupo) ?? { grupo: f.grupo, verde: 0, amarillo: 0, rojo: 0, total: 0 };
    g[f.banda] += 1;
    g.total += 1;
    m.set(f.grupo, g);
  }
  const todos = [...m.values()].sort((a, b) => b.total - a.total || a.grupo.localeCompare(b.grupo, "es"));
  if (todos.length <= limite) return { grupos: todos, omitidos: 0 };
  const visibles = todos.slice(0, limite - 1);
  const resto = todos.slice(limite - 1);
  const otros: GrupoSemaforo = { grupo: `Otros (${resto.length})`, verde: 0, amarillo: 0, rojo: 0, total: 0 };
  for (const g of resto) {
    otros.verde += g.verde;
    otros.amarillo += g.amarillo;
    otros.rojo += g.rojo;
    otros.total += g.total;
  }
  return { grupos: [...visibles, otros], omitidos: resto.length };
}

// ---------------------------------------------------------------------------
// 9.3 Embudo
// ---------------------------------------------------------------------------

export interface FilaEmbudo {
  etapa_orden: number;
  aplica_a_aliado: boolean;
}
export interface EtapaConteo {
  orden: number;
  nombre: string;
  n: number;
  /** Proporción respecto de la etapa anterior (ver `pasoEtapas`). Nulo en la primera o si no hay base. */
  paso: number | null;
  /** Proporción respecto de la etapa 1. */
  sobreInicio: number | null;
}

/**
 * Cuenta acumulada por etapa (PRD 7.1): una persona en la etapa N cuenta en todas las etapas <= N,
 * salvo la Ruta 2, que salta la etapa 3. Se detecta así: etapa >= 4 sin match con 0 faltantes (aplica_a_aliado = false).
 */
export function conteoAcumuladoEtapas(filas: FilaEmbudo[]): number[] {
  const c = Array.from({ length: 8 }, () => 0);
  for (const f of filas) {
    for (let n = 1; n <= 8; n++) {
      if (f.etapa_orden < n) break;
      if (n === 3 && !f.aplica_a_aliado) continue; // salto de Ruta 2
      c[n - 1] += 1;
    }
  }
  return c;
}

/**
 * % de paso. Cada etapa se compara con la anterior; la 4 se compara con quienes llegaron a la 3 más quienes la saltaron
 * por la Ruta 2 (así el porcentaje nunca pasa de 100 %).
 */
export function pasoEtapas(filas: FilaEmbudo[], nombres: readonly { orden: number; nombre: string }[]): EtapaConteo[] {
  const c = conteoAcumuladoEtapas(filas);
  const saltaron = filas.filter((f) => f.etapa_orden >= 4 && !f.aplica_a_aliado).length;
  return nombres.map((e, i) => {
    const n = c[i];
    const base = i === 0 ? null : i === 3 ? c[2] + saltaron : c[i - 1];
    return {
      orden: e.orden,
      nombre: e.nombre,
      n,
      paso: base ? n / base : null,
      sobreInicio: c[0] ? n / c[0] : null,
    };
  });
}

export interface FilaEnvio {
  participante_id: string;
  estado: "enviado" | "enlace_pendiente";
  intencion: "si" | "no" | null;
  razon_no: string | null;
}
export interface ConversionEnlace {
  conEnlace: number; // personas con al menos un envío 'enviado'
  dijeronSi: number; // de ellas, con intención 'si'
  dijeronNo: number;
  sinRespuesta: number;
  pendientes: number; // personas con aviso enlace_pendiente
  conversion: number | null;
}

/** Conversión enlace a intención, contada por persona (no por envío). */
export function conversionEnlace(envios: FilaEnvio[]): ConversionEnlace {
  const enviado = new Set<string>();
  const si = new Set<string>();
  const no = new Set<string>();
  const pend = new Set<string>();
  for (const e of envios) {
    if (e.estado === "enlace_pendiente") pend.add(e.participante_id);
    if (e.estado !== "enviado") continue;
    enviado.add(e.participante_id);
    if (e.intencion === "si") si.add(e.participante_id);
    if (e.intencion === "no") no.add(e.participante_id);
  }
  // Quien dijo Sí en algún envío no se cuenta como No.
  for (const p of si) no.delete(p);
  return {
    conEnlace: enviado.size,
    dijeronSi: si.size,
    dijeronNo: no.size,
    sinRespuesta: enviado.size - si.size - no.size,
    pendientes: pend.size,
    conversion: enviado.size ? si.size / enviado.size : null,
  };
}

// ---------------------------------------------------------------------------
// 9.4 Razones del "No"
// ---------------------------------------------------------------------------

export const CODIGOS_RAZON_NO = ["probando", "monto", "plazo", "cuota", "otra_entidad", "otro_tipo", "asesor"] as const;

/** Normaliza `razon_no`: los 7 códigos del motor, "otra" (el motor guarda "otra: texto") y "sin_razon". */
export function codigoRazonNo(raw: string | null | undefined): string {
  const t = (raw ?? "").trim().toLowerCase();
  if (!t) return "sin_razon";
  if ((CODIGOS_RAZON_NO as readonly string[]).includes(t)) return t;
  return "otra";
}

export function agruparRazonesNo(envios: FilaEnvio[]): { codigo: string; n: number }[] {
  const no = envios.filter((e) => e.intencion === "no").map((e) => codigoRazonNo(e.razon_no));
  return rankingConteo(no).map(({ clave, n }) => ({ codigo: clave, n }));
}

// ---------------------------------------------------------------------------
// 9.5 Indicadores de apoyo
// ---------------------------------------------------------------------------

export interface FilaDiagnostico {
  estado: string;
  consentimiento: boolean;
  pregunta_actual: string | null;
  creado_en: string;
  completado_en: string | null;
}

export interface ResumenDiagnosticos {
  completos: number;
  consentimientos: number;
  tasaCompletado: number | null;
  minutosMedio: number | null;
  minutosMediana: number | null;
  abandonados: number;
  abandonoPorPregunta: { pregunta: string; n: number }[];
}

export function resumenDiagnosticos(filas: FilaDiagnostico[]): ResumenDiagnosticos {
  const completos = filas.filter((d) => d.estado === "completo");
  const consent = filas.filter((d) => d.consentimiento);
  const minutos = completos
    .filter((d) => d.completado_en)
    .map((d) => (new Date(d.completado_en as string).getTime() - new Date(d.creado_en).getTime()) / 60_000)
    .filter((m) => Number.isFinite(m) && m >= 0);
  const abandonados = filas.filter((d) => d.estado === "abandonado");
  return {
    completos: completos.length,
    consentimientos: consent.length,
    tasaCompletado: consent.length ? completos.length / consent.length : null,
    minutosMedio: promedio(minutos),
    minutosMediana: mediana(minutos),
    abandonados: abandonados.length,
    abandonoPorPregunta: rankingConteo(abandonados.map((d) => d.pregunta_actual ?? "sin_dato")).map(({ clave, n }) => ({
      pregunta: clave,
      n,
    })),
  };
}

// ---------------------------------------------------------------------------
// 9.6 CSV (separador ;, BOM UTF-8, decimales con coma)
// ---------------------------------------------------------------------------

export type CeldaCsv = string | number | null | undefined;

function celdaCsv(v: CeldaCsv): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "number") return Number.isFinite(v) ? String(v).replace(".", ",") : "";
  let s = v;
  // Evita que Excel interprete texto libre como fórmula.
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export interface BloqueCsv {
  titulo: string;
  columnas: string[];
  filas: CeldaCsv[][];
}

export const BOM = "﻿";

export function bloquesACsv(bloques: BloqueCsv[]): string {
  const lineas: string[] = [];
  bloques.forEach((b, i) => {
    if (i > 0) lineas.push("");
    lineas.push(celdaCsv(b.titulo));
    lineas.push(b.columnas.map(celdaCsv).join(";"));
    for (const f of b.filas) lineas.push(f.map(celdaCsv).join(";"));
  });
  return BOM + lineas.join("\r\n") + "\r\n";
}
