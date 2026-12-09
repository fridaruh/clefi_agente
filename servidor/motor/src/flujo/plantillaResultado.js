// Mensaje de resultado (PRD 8). Contenido mínimo mientras llega la plantilla oficial (P1).
// Palabras sencillas, sin fórmulas ni pesos de las dimensiones.

import { DIMENSIONES, preguntaPorId } from '../catalogo/preguntas.js';
import { BANDAS } from '../dominio/puntaje.js';
import { nombreDetalle } from '../catalogo/detalles.js';
import { textoOpcion, formatoPesos } from '../interpretacion/interpretar.js';

const coma = (n) => n.toFixed(2).replace('.', ',');

export function nombrePila(nombreMayus) {
  const primero = String(nombreMayus || '').split(' ')[0] || '';
  return primero.charAt(0) + primero.slice(1).toLowerCase();
}

// `nombreDet` permite usar el nombre que el equipo editó en `contenidos_detalle` (por defecto, el del código).
export function mensajeResultado({ respuestas, resultado, aliadosQueAplican = [], mostrarCapacidad = false, nombreDetalle: nombreDet = nombreDetalle }) {
  const nombre = nombrePila(respuestas['3009']?.valor_texto);
  const banda = BANDAS[resultado.banda];
  const sector = respuestas['3045']?.opcion_id && respuestas['3045'].opcion_id !== 'NA'
    ? textoOpcion(preguntaPorId('3045'), respuestas['3045'].opcion_id) : 'Sin dato';
  const proposito = respuestas['3047']?.opcion_id && respuestas['3047'].opcion_id !== 'NA'
    ? textoOpcion(preguntaPorId('3047'), respuestas['3047'].opcion_id) : 'Sin dato';

  const dims = [
    ['costos', resultado.p_costos], ['historial', resultado.p_historial], ['estabilidad', resultado.p_estabilidad],
    ['ingresos', resultado.p_ingresos], ['documentacion', resultado.p_documentacion], ['mora', resultado.p_mora],
  ].map(([k, v]) => `• ${DIMENSIONES[k].nombre}: ${coma(v)}`).join('\n');

  const detalles = resultado.detalles?.length
    ? `🔴 Detalles por mejorar:\n${resultado.detalles.map((d) => `• ${nombreDet(d)}`).join('\n')}`
    : '✅ No encontramos detalles en rojo.';

  const partes = [
    `📊 *Tu diagnóstico de Bienestar Financiero*${nombre ? `, ${nombre}` : ''}`,
    `🏪 Actividad del negocio: ${sector}\n🎯 Para qué quieres el crédito: ${proposito}`,
    `${banda.emoji} *${banda.nombre}*: ${coma(resultado.puntaje_final)} de 5,00`,
    `Tus puntos por tema (de 1 a 5):\n${dims}`,
    detalles,
  ];
  if (mostrarCapacidad && typeof resultado.capacidad_mensual === 'number') {
    partes.push(`💰 Lo que le queda a tu negocio en el mes (estimado): ${formatoPesos(resultado.capacidad_mensual)}. Compáralo con tus registros y con las obligaciones que ya tienes.`);
  }
  if (aliadosQueAplican.length) {
    partes.push(`🤝 Tu perfil clasifica para crédito con ${aliadosQueAplican.join(' y ')}.`);
  }
  return partes.join('\n\n');
}
