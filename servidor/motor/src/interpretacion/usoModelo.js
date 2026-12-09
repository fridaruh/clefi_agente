// Registro de consumo del modelo de lenguaje (tabla `uso_modelo`, PRD del panel 6.8).
// Solo se guardan números: tarea, modelo, tokens, duración y si funcionó.
// Nunca se guarda el texto enviado al modelo ni su respuesta.
//
// "Dispara y olvida": la inserción corre en segundo plano y, si falla, solo se anota
// en el log. Nunca bloquea ni rompe la conversación.

import { AsyncLocalStorage } from 'node:async_hooks';

// El motor guarda aquí el diagnóstico del mensaje que está procesando, para que cada
// llamada al modelo sepa a qué diagnóstico pertenece sin pasar el dato por todas las funciones.
export const contextoUso = new AsyncLocalStorage();

export const TAREAS_USO = ['interpretar', 'duda', 'clasificar_razon', 'otra'];

export function crearRegistroUso({ almacen, log = console }) {
  return function registrarUso(registro) {
    try {
      const fila = {
        diagnostico_id: contextoUso.getStore()?.diagnostico_id ?? null,
        tarea: TAREAS_USO.includes(registro.tarea) ? registro.tarea : 'otra',
        modelo: String(registro.modelo || 'desconocido'),
        tokens_entrada: entero(registro.tokens_entrada),
        tokens_salida: entero(registro.tokens_salida),
        duracion_ms: registro.duracion_ms == null ? null : entero(registro.duracion_ms),
        ok: registro.ok !== false,
      };
      Promise.resolve()
        .then(() => almacen.registrarUsoModelo(fila))
        .catch((e) => log.error?.(`[uso_modelo] no se pudo registrar: ${e.message}`));
    } catch (e) {
      log.error?.(`[uso_modelo] no se pudo registrar: ${e.message}`);
    }
  };
}

const entero = (n) => (Number.isFinite(Number(n)) ? Math.max(0, Math.round(Number(n))) : 0);
