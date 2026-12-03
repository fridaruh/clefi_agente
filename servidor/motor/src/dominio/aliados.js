// Ruteo a aliados (PRD sección 9). Reglas fijas: el modelo de lenguaje no participa.
// Cambios frente a quipu.gs / plurall.gs (documentados en el PRD):
//   - "En la calle" ya no es faltante para Plurall.
//   - Nadie se descarta por número de faltantes.
//   - El tipo de documento es el declarado por la persona (no se deduce por dígitos).

import { NOMBRE_REQUISITO } from '../catalogo/aliados.js';

const NA = 'NA';
const esMayor = (edad) => typeof edad === 'number' && edad >= 18;
const capacidadOk = (c) => typeof c === 'number' && c > 0;
const cambioOk = (op) => ['no_cambio', 'remoto', 'cambie_poco'].includes(op);
const antiguedadOk = (op) => ['6m_1a', 'mas_1a'].includes(op);

export const REQUISITOS = {
  quipu: [
    ['edad', (p) => esMayor(p.edad)],
    ['medio_pago', (p) => ['breb', 'billetera', 'las_3', 'todas'].includes(p.opciones['3053'])],
    ['antiguedad', (p) => antiguedadOk(p.opciones['3055'])],
    ['lugar', (p) => ['punto_fijo', 'casa', 'campo'].includes(p.opciones['3046'])],
    ['cambio_ubicacion', (p) => cambioOk(p.opciones['3064'])],
    ['capacidad', (p) => capacidadOk(p.capacidad)],
  ],
  plurall: [
    ['tipo_documento', (p) => p.tipo_documento === 'CC'],
    ['edad', (p) => esMayor(p.edad)],
    ['celular', (p) => Boolean(p.telefono)],
    ['correo', (p) => Boolean(p.correo)],
    ['cuenta_bancaria', (p) => ['cuenta_bancaria', 'los_dos', 'todos'].includes(p.opciones['3040'])],
    ['ingresos', (p) => (p.bueno ?? 0) > 0 || (p.suave ?? 0) > 0],
    ['antiguedad', (p) => antiguedadOk(p.opciones['3055'])],
    ['cambio_ubicacion', (p) => cambioOk(p.opciones['3064'])],
    ['capacidad', (p) => capacidadOk(p.capacidad)],
  ],
};

/**
 * Construye el perfil que usan los requisitos a partir de respuestas y resultado.
 * respuestas: { [preguntaId]: { opcion_id, valor_numerico, valor_texto } }
 */
export function perfilDesde({ telefono, respuestas, resultado }) {
  const opciones = {};
  for (const [id, r] of Object.entries(respuestas)) {
    if (r?.opcion_id && r.opcion_id !== NA) opciones[id] = r.opcion_id;
  }
  const correo = respuestas['3012']?.valor_texto || null;
  return {
    telefono,
    edad: respuestas['3011']?.valor_numerico ?? null,
    tipo_documento: respuestas['3010']?.opcion_id && respuestas['3010'].opcion_id !== NA ? respuestas['3010'].opcion_id : null,
    correo,
    opciones,
    bueno: respuestas['3050']?.valor_numerico ?? null,
    suave: respuestas['3051']?.valor_numerico ?? null,
    capacidad: resultado?.capacidad_mensual ?? null,
  };
}

export function evaluarAliado(aliado, perfil) {
  const reglas = REQUISITOS[aliado.id];
  if (!reglas) throw new Error(`Aliado sin requisitos definidos: ${aliado.id}`);
  const faltantes = reglas.filter(([, cumple]) => !cumple(perfil)).map(([clave]) => clave);
  const { etiqueta, mensaje, grupo } = etiquetaDe(aliado, faltantes);
  return { aliado_id: aliado.id, faltantes, n_faltantes: faltantes.length, etiqueta, mensaje, grupo };
}

function nombres(faltantes) {
  return faltantes.map((f) => NOMBRE_REQUISITO[f] || f).join(', ');
}

/** Etiquetas del panel (PRD 9.3). grupo sirve para ordenar: 0 aplica, 1, 2, 3 = 3 o más. */
export function etiquetaDe(aliado, faltantes) {
  const n = faltantes.length;
  if (n === 0) return { grupo: 0, etiqueta: '🟢', mensaje: `🟢 Aplica para ${aliado.nombre}.` };
  if (n === 1) {
    if (aliado.id === 'plurall' && faltantes[0] === 'cuenta_bancaria') {
      return { grupo: 1, etiqueta: '🟡', mensaje: '🟡 La cuenta bancaria es lo único que le falta para aplicar a Plurall.' };
    }
    return { grupo: 1, etiqueta: '🟡', mensaje: `🟡 Le falta 1 requisito (${nombres(faltantes)}).` };
  }
  if (n === 2) return { grupo: 2, etiqueta: '🟡', mensaje: `🟡 Le faltan 2 requisitos (${nombres(faltantes)}).` };
  return { grupo: 3, etiqueta: '🟠', mensaje: `🟠 Le faltan ${n} requisitos (${nombres(faltantes)}).` };
}

/**
 * Aliado con más match (PRD 9.4): menos faltantes; empate por prioridad.
 * excluidos: ids de aliados cuyo enlace ya se envió en cualquier versión.
 */
export function ordenarPorMatch(matches, aliados, excluidos = []) {
  const prioridad = Object.fromEntries(aliados.map((a) => [a.id, a.prioridad ?? 99]));
  return matches
    .filter((m) => !excluidos.includes(m.aliado_id))
    .sort((a, b) => a.n_faltantes - b.n_faltantes || prioridad[a.aliado_id] - prioridad[b.aliado_id]);
}

export function mejorAliado(matches, aliados, excluidos = []) {
  return ordenarPorMatch(matches, aliados, excluidos)[0] || null;
}

/** ¿Quién se evalúa con aliados? (PRD 9.1) */
export function seEvaluaConAliados({ edad, banda }) {
  if (!esMayor(edad)) return false;
  return banda === 'verde' || banda === 'amarillo';
}
