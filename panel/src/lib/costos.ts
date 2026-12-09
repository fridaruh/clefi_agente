// Cálculo de costos del agente y disponibilidad del canal (PRD 10.2). Funciones puras.
//
// Reglas:
//  - Tarifa vigente de un concepto y tipo en un día = la fila con mayor vigente_desde <= ese día.
//  - Costo variable del día = tokens_entrada / 1e6 × Σ tarifas usd_por_millon_entrada vigentes
//                           + tokens_salida  / 1e6 × Σ tarifas usd_por_millon_salida vigentes.
//  - Fijos prorrateados del mes = Σ por día transcurrido del mes (hasta hoy) de
//    (Σ fijo_mensual vigentes ese día) / días del mes. Un mes cerrado cuenta completo.
//  - Costo por usuario = (variable + fijos prorrateados) / diagnósticos completos del periodo.
//  - Costo por diagnóstico iniciado = (variable + fijos prorrateados) / diagnósticos iniciados.

import type { CostoConfig } from "@/types/db";

export type TipoCosto = CostoConfig["tipo"];

export const TIPOS_COSTO: Record<TipoCosto, string> = {
  fijo_mensual: "Fijo mensual (US$)",
  usd_por_millon_entrada: "US$ por millón de tokens de entrada",
  usd_por_millon_salida: "US$ por millón de tokens de salida",
};

type FilaCosto = Pick<CostoConfig, "concepto" | "tipo" | "valor_usd" | "vigente_desde">;

/** Fila vigente para un concepto y tipo en un día (AAAA-MM-DD). */
export function filaVigente(costos: FilaCosto[], concepto: string, tipo: TipoCosto, dia: string): FilaCosto | null {
  let mejor: FilaCosto | null = null;
  for (const c of costos) {
    if (c.concepto !== concepto || c.tipo !== tipo) continue;
    const desde = String(c.vigente_desde).slice(0, 10);
    if (desde > dia) continue;
    if (!mejor || desde > String(mejor.vigente_desde).slice(0, 10)) mejor = c;
  }
  return mejor;
}

/** Suma de los valores vigentes de un tipo (todos los conceptos) en un día. */
export function valorVigente(costos: FilaCosto[], tipo: TipoCosto, dia: string): number {
  const conceptos = new Set(costos.filter((c) => c.tipo === tipo).map((c) => c.concepto));
  let total = 0;
  for (const concepto of conceptos) total += Number(filaVigente(costos, concepto, tipo, dia)?.valor_usd ?? 0);
  return total;
}

export function diasDelMes(mes: string): number {
  const [a, m] = mes.split("-").map(Number);
  return new Date(Date.UTC(a, m, 0)).getUTCDate();
}

/** Días AAAA-MM-DD del mes, hasta `hoy` inclusive si el mes está en curso. */
export function diasTranscurridos(mes: string, hoy: string): string[] {
  const n = diasDelMes(mes);
  const dias: string[] = [];
  for (let d = 1; d <= n; d++) {
    const dia = `${mes}-${String(d).padStart(2, "0")}`;
    if (dia > hoy) break;
    dias.push(dia);
  }
  return dias;
}

export interface UsoDia {
  dia: string;
  tokens_entrada: number | string | null;
  tokens_salida: number | string | null;
}

export function costoVariableDia(costos: FilaCosto[], u: UsoDia): number {
  const dia = String(u.dia).slice(0, 10);
  return (
    (Number(u.tokens_entrada ?? 0) / 1e6) * valorVigente(costos, "usd_por_millon_entrada", dia) +
    (Number(u.tokens_salida ?? 0) / 1e6) * valorVigente(costos, "usd_por_millon_salida", dia)
  );
}

export function costoVariable(costos: FilaCosto[], uso: UsoDia[]): number {
  return uso.reduce((s, u) => s + costoVariableDia(costos, u), 0);
}

export function fijosProrrateados(costos: FilaCosto[], mes: string, hoy: string): { total: number; porConcepto: Record<string, number> } {
  const n = diasDelMes(mes);
  const porConcepto: Record<string, number> = {};
  const conceptos = new Set(costos.filter((c) => c.tipo === "fijo_mensual").map((c) => c.concepto));
  for (const dia of diasTranscurridos(mes, hoy)) {
    for (const concepto of conceptos) {
      const v = Number(filaVigente(costos, concepto, "fijo_mensual", dia)?.valor_usd ?? 0) / n;
      porConcepto[concepto] = (porConcepto[concepto] ?? 0) + v;
    }
  }
  return { total: Object.values(porConcepto).reduce((a, b) => a + b, 0), porConcepto };
}

export interface ResumenCostos {
  variable: number;
  fijos: number;
  fijosPorConcepto: Record<string, number>;
  total: number;
  porUsuario: number | null;
  porIniciado: number | null;
  completos: number;
  iniciados: number;
}

export function resumenCostos(e: {
  costos: FilaCosto[];
  uso: UsoDia[];
  mes: string;
  hoy: string;
  completos: number;
  iniciados: number;
}): ResumenCostos {
  const variable = costoVariable(e.costos, e.uso);
  const f = fijosProrrateados(e.costos, e.mes, e.hoy);
  const total = variable + f.total;
  return {
    variable,
    fijos: f.total,
    fijosPorConcepto: f.porConcepto,
    total,
    porUsuario: e.completos > 0 ? total / e.completos : null,
    porIniciado: e.iniciados > 0 ? total / e.iniciados : null,
    completos: e.completos,
    iniciados: e.iniciados,
  };
}

/** Primer día del mes siguiente (AAAA-MM-DD). */
export function mesSiguiente(mes: string): string {
  const [a, m] = mes.split("-").map(Number);
  return m === 12 ? `${a + 1}-01-01` : `${a}-${String(m + 1).padStart(2, "0")}-01`;
}

// ----------------------------------------------------------------------------- canal

/** Proporción de revisiones conectadas desde una fecha; null si no hubo revisiones. */
export function proporcionConectado(revisiones: { revisado_en: string; conectado: boolean }[], desde: Date): number | null {
  const enRango = revisiones.filter((r) => new Date(r.revisado_en).getTime() >= desde.getTime());
  if (!enRango.length) return null;
  return enRango.filter((r) => r.conectado).length / enRango.length;
}

/** Minutos desde la última revisión; null si no hay ninguna. */
export function minutosDesde(iso: string | null | undefined, ahora: Date = new Date()): number | null {
  if (!iso) return null;
  return Math.floor((ahora.getTime() - new Date(iso).getTime()) / 60_000);
}
