// Mensaje de resultado desde la plantilla que el equipo publica en el panel
// (tabla `plantillas_resultado`, estado 'publicada'). PRD del panel, sección 10.1.
//
// Contrato (el panel implementa lo mismo en TypeScript para la vista previa):
//   1. Variables con la forma {{variable}}; se permiten espacios dentro ({{ nombre }}).
//      El nombre solo usa letras, números y guion bajo.
//   2. Una variable desconocida se reemplaza por texto vacío y se registra un aviso.
//   3. Después de reemplazar: se pasan los saltos \r\n a \n, se eliminan los párrafos vacíos
//      (bloques separados por una línea en blanco que quedaron sin texto), se colapsan
//      3 o más saltos seguidos a 2 y se quitan espacios al inicio y al final.
//   4. Si el resultado queda vacío, se lanza un error y el motor usa el mensaje del código.

import { preguntaPorId } from '../catalogo/preguntas.js';
import { BANDAS } from '../dominio/puntaje.js';
import { nombreDetalle as nombreDetalleCodigo } from '../catalogo/detalles.js';
import { textoOpcion, formatoPesos } from '../interpretacion/interpretar.js';
import { nombrePila } from './plantillaResultado.js';

export const VARIABLES_PLANTILLA = [
  'nombre', 'actividad', 'proposito', 'detalle_inversion', 'semaforo', 'puntaje',
  'dim_costos', 'dim_historial', 'dim_estabilidad', 'dim_ingresos', 'dim_documentacion', 'dim_mora',
  'detalles', 'n_detalles', 'capacidad', 'aliados_aplica', 'siguiente_paso', 'cambio_vs_anterior',
  'fecha', 'taller', 'formador',
];

const RE_VARIABLE = /\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g;
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

export const coma = (n) => (typeof n === 'number' && !Number.isNaN(n) ? n.toFixed(2).replace('.', ',') : '');

/** Fecha en Bogotá (UTC-5 todo el año), por ejemplo "9 de diciembre de 2026". */
export function fechaBogota(fecha = new Date()) {
  const b = new Date(new Date(fecha).getTime() - 5 * 3600e3);
  return `${b.getUTCDate()} de ${MESES[b.getUTCMonth()]} de ${b.getUTCFullYear()}`;
}

/** Reemplaza las variables y limpia los párrafos vacíos. */
export function renderizarPlantilla(cuerpo, valores, { avisar = () => {} } = {}) {
  if (typeof cuerpo !== 'string') throw new Error('La plantilla no tiene texto');
  const reemplazado = cuerpo.replace(RE_VARIABLE, (_, nombre) => {
    if (Object.prototype.hasOwnProperty.call(valores, nombre)) return String(valores[nombre] ?? '');
    avisar(`[plantilla] variable desconocida {{${nombre}}}: se deja vacía`);
    return '';
  });
  const texto = reemplazado
    .replace(/\r\n?/g, '\n')
    .split(/\n[ \t]*\n/)
    .filter((bloque) => bloque.trim() !== '')
    .join('\n\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (!texto) throw new Error('La plantilla quedó vacía');
  return texto;
}

/** "Subiste de 3,20 a 4,10" / "Bajaste de 4,10 a 3,20" / "Te mantuviste en 3,20" / "" */
export function textoCambio(anterior, actual) {
  if (typeof anterior !== 'number' || typeof actual !== 'number') return '';
  const a = Math.round(anterior * 100);
  const b = Math.round(actual * 100);
  if (b > a) return `Subiste de ${coma(anterior)} a ${coma(actual)}`;
  if (b < a) return `Bajaste de ${coma(anterior)} a ${coma(actual)}`;
  return `Te mantuviste en ${coma(actual)}`;
}

function opcionONada(respuestas, id, catalogo) {
  const op = respuestas[id]?.opcion_id;
  if (!op || op === 'NA') return 'Sin dato';
  return textoOpcion(preguntaPorId(id, catalogo) || preguntaPorId(id), op);
}

/** Valores de todas las variables para un resultado. */
export function variablesResultado({
  respuestas, resultado, catalogo, aliadosQueAplican = [], siguientePaso = '', resultadoAnterior = null,
  fecha = new Date(), taller = null, incluyeCapacidad = false, nombreDetalle = nombreDetalleCodigo,
}) {
  const banda = BANDAS[resultado.banda];
  const detalles = resultado.detalles || [];
  return {
    nombre: nombrePila(respuestas['3009']?.valor_texto),
    actividad: opcionONada(respuestas, '3045', catalogo),
    proposito: opcionONada(respuestas, '3047', catalogo),
    detalle_inversion: respuestas['3048']?.valor_texto || '',
    semaforo: banda ? `${banda.emoji} ${banda.nombre}` : '',
    puntaje: coma(resultado.puntaje_final),
    dim_costos: coma(resultado.p_costos),
    dim_historial: coma(resultado.p_historial),
    dim_estabilidad: coma(resultado.p_estabilidad),
    dim_ingresos: coma(resultado.p_ingresos),
    dim_documentacion: coma(resultado.p_documentacion),
    dim_mora: coma(resultado.p_mora),
    detalles: detalles.length ? detalles.map((d) => `📌 ${nombreDetalle(d)}`).join('\n') : '✅ No encontramos detalles en rojo.',
    n_detalles: String(detalles.length),
    capacidad: incluyeCapacidad && typeof resultado.capacidad_mensual === 'number'
      ? `💰 Lo que le queda a tu negocio en el mes (estimado): ${formatoPesos(resultado.capacidad_mensual)}. Compáralo con tus registros y con las obligaciones que ya tienes.`
      : '',
    aliados_aplica: aliadosQueAplican.length ? `🤝 Tu perfil clasifica para crédito con ${aliadosQueAplican.join(' y ')}.` : '',
    siguiente_paso: siguientePaso || '',
    cambio_vs_anterior: textoCambio(resultadoAnterior?.puntaje_final, resultado.puntaje_final),
    fecha: fechaBogota(fecha),
    taller: taller?.codigo_qr || '',
    formador: taller?.formador || '',
  };
}

/** Mensaje final con la plantilla publicada. Lanza error si algo falla (el motor usa el mensaje del código). */
export function mensajeDesdePlantilla(plantilla, datos, opciones = {}) {
  const valores = variablesResultado({ ...datos, incluyeCapacidad: plantilla.incluye_capacidad === true });
  return renderizarPlantilla(plantilla.cuerpo_texto, valores, opciones);
}
