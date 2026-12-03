// Interpretación de una respuesta a una pregunta del diagnóstico (PRD 5.4).
// Orden: reglas fijas -> modelo de lenguaje -> respaldo por palabras clave.
//
// Resultado:
//   { accion, valores?, confianza?, interpretacion?, extra? }
//   accion: aceptar | confirmar | repreguntar | duda | elegir_una | pedir_tipo_documento | pedir_nombre_completo

import {
  parsearNombre, parsearEdad, parsearDocumento, parsearCorreo, buscarDepartamento, limpiarLugar,
  parsearDinero, parsearCostos, coincidenciaExacta, coincidenciaPorPalabras, pareceDuda, rangoPorPorcentaje,
} from './parsers.js';
import { combinarOpciones } from './combinar.js';
import { opcionPorId } from '../catalogo/preguntas.js';
import { normalizar } from './texto.js';

const sinEmojis = (s) => String(s).replace(/[\p{Extended_Pictographic}\u{FE0F}]/gu, '').trim();

export async function interpretar({ pregunta, texto, modelo, umbrales }) {
  const crudo = String(texto ?? '').trim();
  const datosPersonales = ['nombre', 'edad', 'documento', 'correo'].includes(pregunta.tipo);

  switch (pregunta.tipo) {
    case 'nombre': {
      if (pareceDuda(crudo)) return { accion: 'duda' };
      const r = parsearNombre(crudo);
      if (!r) return { accion: 'repreguntar' };
      if (r.palabras < 2) return { accion: 'pedir_nombre_completo', valores: { valor_texto: r.valor }, confianza: 1 };
      return { accion: 'aceptar', valores: { valor_texto: r.valor }, confianza: 1 };
    }
    case 'edad': {
      const r = parsearEdad(crudo);
      if (r?.creible) return { accion: 'aceptar', valores: { valor_numerico: r.valor }, confianza: 1 };
      if (!r && pareceDuda(crudo)) return { accion: 'duda' };
      return { accion: 'repreguntar' };
    }
    case 'documento': {
      const r = parsearDocumento(crudo);
      if (!r) return pareceDuda(crudo) ? { accion: 'duda' } : { accion: 'repreguntar' };
      if (r.numero && r.tipo) return { accion: 'aceptar', valores: { opcion_id: r.tipo, valor_texto: r.numero }, confianza: 1 };
      if (r.numero) return { accion: 'pedir_tipo_documento', valores: { valor_texto: r.numero }, confianza: 1 };
      return { accion: 'repreguntar', extra: { tipo: r.tipo } };
    }
    case 'correo': {
      const r = parsearCorreo(crudo);
      if (r?.sinCorreo) return { accion: 'aceptar', valores: { opcion_id: 'sin_correo', valor_texto: null }, confianza: 1 };
      if (!r) return pareceDuda(crudo) ? { accion: 'duda' } : { accion: 'repreguntar' };
      if (r.valido && !r.dudoso) return { accion: 'aceptar', valores: { opcion_id: 'con_correo', valor_texto: r.correo }, confianza: 1 };
      return {
        accion: 'confirmar', confianza: 0.5, interpretacion: `tu correo es ${r.correo}`,
        valores: { opcion_id: r.valido ? 'con_correo' : 'sin_correo', valor_texto: r.valido ? r.correo : null },
      };
    }
    case 'departamento': {
      if (pareceDuda(crudo)) return { accion: 'duda' };
      const dep = buscarDepartamento(crudo);
      return { accion: 'aceptar', valores: { valor_texto: dep || limpiarLugar(crudo), opcion_id: dep ? 'reconocido' : 'no_reconocido' }, confianza: dep ? 1 : 0.8 };
    }
    case 'municipio': {
      if (pareceDuda(crudo)) return { accion: 'duda' };
      if (!crudo) return { accion: 'repreguntar' };
      return { accion: 'aceptar', valores: { valor_texto: limpiarLugar(crudo) }, confianza: 1 };
    }
    case 'texto': {
      if (pareceDuda(crudo) && crudo.length < 60 && /^(que|qué|para|como|cómo|por)/i.test(crudo)) return { accion: 'duda' };
      return { accion: 'aceptar', valores: { valor_texto: crudo }, confianza: 1 };
    }
    default:
      break;
  }
  if (datosPersonales) return { accion: 'repreguntar' };

  // --- Dinero (#3050, #3051) ---
  if (pregunta.tipo === 'dinero') {
    const r = parsearDinero(crudo);
    if (r && !pareceDuda(crudo)) return { accion: 'aceptar', valores: { valor_numerico: r.valor }, confianza: 1 };
    const m = await intentarModelo(modelo, pregunta, crudo);
    if (m?.tipo === 'duda') return { accion: 'duda' };
    if (m && typeof m.valor === 'number' && m.valor >= 0) {
      return decidir(m.confianza, umbrales, { valor_numerico: Math.round(m.valor) }, m.interpretacion_breve || `entran ${formatoPesos(m.valor)}`);
    }
    if (r) return { accion: 'aceptar', valores: { valor_numerico: r.valor }, confianza: 1 };
    return { accion: 'repreguntar' };
  }

  // --- Costos (#3052) ---
  if (pregunta.tipo === 'costos') {
    const r = parsearCostos(crudo);
    if (r && r.confianza >= umbrales.aceptar) {
      return { accion: 'aceptar', valores: { opcion_id: r.opcion_id, valor_numerico: r.porcentaje ?? null }, confianza: r.confianza };
    }
    const m = await intentarModelo(modelo, pregunta, crudo);
    if (m?.tipo === 'duda') return { accion: 'duda' };
    if (m) {
      let opcion = m.opciones.find((id) => opcionPorId(pregunta, id));
      if (!opcion && typeof m.valor === 'number' && m.valor >= 0 && m.valor <= 100) opcion = rangoPorPorcentaje(m.valor);
      if (opcion) return decidir(m.confianza, umbrales, { opcion_id: opcion }, m.interpretacion_breve || textoOpcion(pregunta, opcion));
    }
    if (r) return decidir(r.confianza, umbrales, { opcion_id: r.opcion_id }, textoOpcion(pregunta, r.opcion_id));
    return respaldoPorPalabras(pregunta, crudo, umbrales);
  }

  // --- Opciones y calificación ---
  const exacta = coincidenciaExacta(pregunta, crudo);
  if (exacta) return resolverIds(pregunta, exacta.ids, 1, umbrales);

  const m = await intentarModelo(modelo, pregunta, crudo);
  if (m) {
    if (m.tipo === 'duda') return { accion: 'duda' };
    const validos = m.opciones.filter((id) => opcionPorId(pregunta, id));
    if (validos.length) return resolverIds(pregunta, validos, m.confianza, umbrales, m.interpretacion_breve);
    if (m.tipo === 'otro' || m.confianza < umbrales.confirmar) return { accion: 'repreguntar' };
    return { accion: 'repreguntar' };
  }
  if (pareceDuda(crudo)) return { accion: 'duda' };
  return respaldoPorPalabras(pregunta, crudo, umbrales);
}

function respaldoPorPalabras(pregunta, crudo, umbrales) {
  const p = coincidenciaPorPalabras(pregunta, crudo);
  if (!p) return { accion: 'repreguntar' };
  return resolverIds(pregunta, p.ids, p.confianza, umbrales);
}

function resolverIds(pregunta, ids, confianza, umbrales, interpretacion) {
  const c = combinarOpciones(pregunta, ids);
  if (!c) return { accion: 'repreguntar' };
  if (c.preguntar) return { accion: 'elegir_una', extra: { ids: c.preguntar } };
  const valores = { opcion_id: c.opcion_id, lista: c.lista.length > 1 ? c.lista : undefined };
  return decidir(confianza, umbrales, valores, interpretacion || `tu respuesta es: ${textoOpcion(pregunta, c.opcion_id)}`);
}

function decidir(confianza, umbrales, valores, interpretacion) {
  if (confianza >= umbrales.aceptar) return { accion: 'aceptar', valores, confianza, interpretacion };
  if (confianza >= umbrales.confirmar) return { accion: 'confirmar', valores, confianza, interpretacion };
  return { accion: 'repreguntar', confianza };
}

async function intentarModelo(modelo, pregunta, texto) {
  if (!modelo || !normalizar(texto)) return null;
  try {
    return await modelo.interpretar(pregunta, texto);
  } catch {
    return null; // tiempo agotado o error: se usa la regla por texto (PRD 15)
  }
}

export function textoOpcion(pregunta, opcionId) {
  return sinEmojis(opcionPorId(pregunta, opcionId)?.texto || opcionId);
}

export function formatoPesos(n) {
  return `$${Math.round(n).toLocaleString('es-CO')}`;
}
