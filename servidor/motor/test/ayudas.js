// Ayudas para las pruebas: motor con almacén en memoria y modelo falso.

import { crearMotor } from '../src/flujo/motor.js';
import { crearAlmacenMemoria } from '../src/almacen/memoria.js';
import { modeloNulo } from '../src/interpretacion/modelo.js';
import { ALIADOS } from '../src/catalogo/aliados.js';

export const LOG_SILENCIOSO = { info: () => {}, error: () => {} };

export const CONFIG_PRUEBA = {
  umbrales: { aceptar: 0.75, confirmar: 0.4, maxRepreguntas: 2 },
  diasAbandono: 7,
  maxMensajesPorRespuesta: 3,
  mostrarCapacidad: false,
};

export function crearEntorno({ modelo = modeloNulo, aliados = ALIADOS, talleres = [], reloj, motorExtra = {}, almacenExtra = {} } = {}) {
  let t = reloj ?? new Date('2026-12-01T15:00:00Z').getTime();
  // El almacén usa el mismo reloj simulado que el motor (antes usaba la hora real y
  // la prueba de "7 días sin actividad" dependía de la fecha del día en que se corría).
  const almacen = crearAlmacenMemoria({ talleres, reloj: () => new Date(t), ...almacenExtra });
  const motor = crearMotor({
    almacen, modelo, config: CONFIG_PRUEBA, aliados, ahora: () => new Date(t), log: LOG_SILENCIOSO, ...motorExtra,
  });
  let n = 0;
  const enviar = async (texto, telefono = '573001234567') => {
    t += 60_000;
    n += 1;
    const r = await motor.procesarMensaje({ telefono, texto, mensaje_id: `m${n}-${telefono}` });
    return r.mensajes.map((m) => m.texto).join('\n---\n');
  };
  const avanzarDias = (d) => { t += d * 864e5; };
  return { almacen, motor, enviar, avanzarDias };
}

/** Respuestas de un perfil 🟢 que cumple Quipu y Plurall. */
export const PERFIL_VERDE = [
  ['3009', 'María Pérez Gómez'],
  ['3011', '34'],
  ['3010', 'C.C. 1012345678'],
  ['3012', 'maria@gmail.com'],
  ['3006', 'Santander'],
  ['3008', 'Bucaramanga'],
  ['3040', '1'],
  ['3041', '1'],
  ['3045', '1'],
  ['3046', '2'],
  ['3055', '3'],
  ['3064', '1'],
  ['3047', '1'],
  ['3048', 'Quiero comprar una nevera para vender más jugos'],
  ['3049', '2'],
  ['3054', '1'],
  ['3050', '300 mil'],
  ['3051', '100.000'],
  ['3052', '1'],
  ['3053', '4'],
  ['3058', '3'],
  ['3056', '1'],
  ['3057', '1'],
  ['3059', '1'],
  ['3065', '1'],
  ['3023', '5'],
  ['3026', 'Nada, todo muy bien'],
];

export function perfilCon(cambios) {
  return PERFIL_VERDE.map(([id, v]) => [id, cambios[id] ?? v]);
}

/** Lleva una conversación desde el saludo hasta el resultado. Devuelve la última salida. */
export async function completarDiagnostico(env, perfil = PERFIL_VERDE, telefono) {
  await env.enviar('Hola', telefono);
  await env.enviar('1', telefono); // acepta
  await env.enviar('Por mi cuenta', telefono);
  let salida = await env.enviar('3', telefono); // ver diagnóstico
  for (const [, respuesta] of perfil) salida = await env.enviar(respuesta, telefono);
  return salida;
}
