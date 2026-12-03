// Cálculo del puntaje de Puntos de Bienestar Financiero (PRD sección 7).
// Implementación de referencia: procesarPerfilamiento() en datos_limpios.gs.
// Todo aquí es determinista: el modelo de lenguaje nunca participa.

import { DIMENSIONES, PREGUNTAS, preguntaPorId, opcionPorId } from '../catalogo/preguntas.js';
import { DETALLE_POR_PREGUNTA } from '../catalogo/detalles.js';

export const NA = 'NA';

export const BANDAS = {
  verde: { emoji: '🟢', nombre: 'Listo para crédito', ruta: 'ruta1' },
  amarillo: { emoji: '🟡', nombre: 'Requiere acompañamiento', ruta: 'ruta2' },
  rojo: { emoji: '🔴', nombre: 'No apto actualmente', ruta: 'cierre' },
};

// Redondeo a 2 decimales sin errores de punto flotante (4,675 -> 4,68).
// Si la prueba de paridad muestra diferencias de 0,01 en casos de borde,
// revisar aquí contra la fórmula exacta de datos_limpios.gs.
export function redondear2(x) {
  return Math.round((x + Number.EPSILON) * 100) / 100;
}

export function bandaDe(puntaje) {
  if (puntaje >= 4) return 'verde';
  if (puntaje >= 2.5) return 'amarillo';
  return 'rojo';
}

/** Puntos de una respuesta. N/A o sin respuesta cuentan como 1 (PRD 7.1). */
export function puntosDe(pregunta, opcionId) {
  if (!opcionId || opcionId === NA) return 1;
  const op = opcionPorId(pregunta, opcionId);
  return op && typeof op.puntos === 'number' ? op.puntos : 1;
}

export function preguntasPorDimension(catalogo = PREGUNTAS) {
  const mapa = {};
  for (const clave of Object.keys(DIMENSIONES)) mapa[clave] = [];
  for (const p of catalogo) if (p.dimension && mapa[p.dimension]) mapa[p.dimension].push(p);
  return mapa;
}

/** Factor de margen según #3052. null si no hay respuesta válida. */
export function factorMargen(opcionCostos, catalogo = PREGUNTAS) {
  const op = opcionPorId(preguntaPorId('3052', catalogo), opcionCostos);
  return op ? op.factor : null;
}

/** Capacidad mensual = ((bueno + suave) / 2) × 30 × factor (PRD 7.3). */
export function capacidadMensual(bueno, suave, factor) {
  if (factor == null) return null;
  if (typeof bueno !== 'number' || typeof suave !== 'number') return null;
  if (Number.isNaN(bueno) || Number.isNaN(suave)) return null;
  return Math.round(((bueno + suave) / 2) * 30 * factor);
}

/**
 * respuestas: { [preguntaId]: { opcion_id?, valor_numerico?, valor_texto? } }
 * Devuelve el resultado completo listo para guardar en la tabla `resultados`.
 */
export function calcularResultado(respuestas, catalogo = PREGUNTAS) {
  const porDim = preguntasPorDimension(catalogo);
  const dimensiones = {};
  let total = 0;

  for (const [clave, { peso }] of Object.entries(DIMENSIONES)) {
    const preguntas = porDim[clave];
    let valor = 1;
    if (preguntas.length) {
      const puntos = preguntas.map((p) => puntosDe(p, respuestas[p.id]?.opcion_id));
      valor = puntos.reduce((a, b) => a + b, 0) / puntos.length;
    }
    dimensiones[clave] = valor;
    total += valor * peso;
  }

  const puntajeFinal = redondear2(total);
  const factor = factorMargen(respuestas['3052']?.opcion_id, catalogo);
  const bueno = respuestas['3050']?.valor_numerico;
  const suave = respuestas['3051']?.valor_numerico;

  return {
    p_costos: redondear2(dimensiones.costos),
    p_historial: redondear2(dimensiones.historial),
    p_estabilidad: redondear2(dimensiones.estabilidad),
    p_ingresos: redondear2(dimensiones.ingresos),
    p_documentacion: redondear2(dimensiones.documentacion),
    p_mora: redondear2(dimensiones.mora),
    puntaje_final: puntajeFinal,
    banda: bandaDe(puntajeFinal),
    factor_margen: factor,
    capacidad_mensual: capacidadMensual(bueno, suave, factor),
    detalles: detallesDe(respuestas, catalogo),
  };
}

/** Preguntas que dieron 1 punto con una respuesta real (N/A no genera detalle). */
export function detallesDe(respuestas, catalogo = PREGUNTAS) {
  const lista = [];
  const ordenadas = [...catalogo].sort((a, b) => a.orden - b.orden);
  for (const p of ordenadas) {
    const clave = DETALLE_POR_PREGUNTA[p.id];
    if (!clave) continue;
    const op = respuestas[p.id]?.opcion_id;
    if (op && op !== NA && puntosDe(p, op) === 1) lista.push(clave);
  }
  return lista;
}
