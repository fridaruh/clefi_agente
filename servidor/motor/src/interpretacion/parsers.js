// Interpretación determinista (sin modelo de lenguaje).
// Se usa primero para todo y es la única vía para los datos personales
// (nombre, edad, documento, correo): esos textos nunca se envían al modelo.

import { normalizar, mayusculasSinTildes, palabrasANumeros, extraerMontos, extraerMenorMonto } from './texto.js';
import { DEPARTAMENTOS } from '../catalogo/departamentos.js';

const palabraEn = (texto, palabra) =>
  new RegExp(`(^|\\s)${palabra.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|\\s)`).test(texto);

// ---------- Nombre (#3009) ----------
export function parsearNombre(texto) {
  let t = String(texto).trim();
  t = t.replace(/^(hola[,!. ]*)?(me llamo|mi nombre es|mi nombre completo es|soy|yo soy|nombre:?)\s+/i, '');
  const valor = mayusculasSinTildes(t);
  const palabras = valor.split(' ').filter(Boolean);
  if (!palabras.length || palabras.some((p) => p.length > 30)) return null;
  return { valor, palabras: palabras.length };
}

// ---------- Edad (#3011) ----------
export function parsearEdad(texto) {
  const t = palabrasANumeros(normalizar(texto));
  const numeros = (t.match(/\d{1,3}/g) || []).map(Number);
  if (numeros.length !== 1) return numeros.length ? { valor: null, creible: false } : null;
  const edad = numeros[0];
  return { valor: edad, creible: edad >= 14 && edad <= 100 };
}

// ---------- Documento (#3010) ----------
export function parsearDocumento(texto) {
  const n = normalizar(texto).replace(/\./g, '');
  let tipo = null;
  if (/(extranjeria|\bce\b|\bc e\b)/.test(n)) tipo = 'CE';
  else if (/(\bppt\b|\bp p t\b|permiso)/.test(n)) tipo = 'PPT';
  else if (/(ciudadania|\bcc\b|\bc c\b|cedula|\bcedula\b)/.test(n)) tipo = 'CC';
  else if (/(pasaporte|\bpep\b|tarjeta de identidad|\bti\b)/.test(n)) tipo = 'OTRO';
  const digitos = (String(texto).match(/\d[\d.\s-]*\d|\d/g) || [])
    .map((d) => d.replace(/\D/g, ''))
    .sort((a, b) => b.length - a.length)[0] || null;
  const numero = digitos && digitos.length >= 5 && digitos.length <= 15 ? digitos : null;
  if (!tipo && !numero) return null;
  return { tipo, numero };
}

/** Respuesta a "¿Ese número es de cédula de ciudadanía, cédula de extranjería o PPT?" */
export function parsearTipoDocumento(texto) {
  const n = normalizar(texto).replace(/\./g, '');
  if (/^1\b/.test(n)) return 'CC';
  if (/^2\b/.test(n)) return 'CE';
  if (/^3\b/.test(n)) return 'PPT';
  return parsearDocumento(texto)?.tipo || null;
}

// ---------- Correo (#3012) ----------
const SIN_CORREO = /^(no|nop|no tengo|no tengo correo|ninguno|n a|na|n\/a|no uso|sin correo|nada)$/;
export function parsearCorreo(texto) {
  const crudo = String(texto).trim();
  const n = normalizar(crudo).replace(/[.]/g, '');
  if (SIN_CORREO.test(n)) return { sinCorreo: true };
  const m = crudo.match(/[^\s@<>()"]+@[^\s@<>()"]+/);
  if (!m) return null;
  const correo = m[0].replace(/[.,;]+$/, '').toLowerCase();
  const valido = /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(correo);
  const dudoso = valido && /@(gmial|gmal|gamil|hotmal|hotmial|yaho|outlok)\./.test(correo);
  return { correo, valido, dudoso };
}

// ---------- Departamento / municipio (#3006 / #3008) ----------
const CLAVES = DEPARTAMENTOS.flatMap((d) => d.claves.map((c) => ({ clave: c, nombre: d.nombre })))
  .sort((a, b) => b.clave.length - a.clave.length);

export function buscarDepartamento(texto) {
  const n = normalizar(texto).replace(/[.,]/g, ' ').replace(/\b(departamento|depto|dpto)( de(l)?)?\b/g, '').replace(/\s+/g, ' ').trim();
  if (!n) return null;
  for (const { clave, nombre } of CLAVES) {
    if (n === clave || palabraEn(n, clave)) return nombre;
  }
  return null;
}

export function limpiarLugar(texto) {
  return String(texto).trim().replace(/\s+/g, ' ').replace(/^(en|de|vivo en|estoy en)\s+/i, '');
}

// ---------- Dinero (#3050 / #3051) ----------
export function parsearDinero(texto) {
  const valor = extraerMenorMonto(texto);
  if (valor === null) return null;
  return { valor };
}

// ---------- Costos (#3052) ----------
export function rangoPorPorcentaje(pct) {
  if (pct < 50) return 'hasta_49';
  if (pct <= 65) return '50_65';
  if (pct <= 80) return '66_80';
  return '81_mas';
}

export function parsearCostos(texto) {
  const n = normalizar(texto);
  const sel = n.match(/^(?:la |opcion |la opcion )?([1-4])(?:\s*[.)])?$/);
  if (sel) return { opcion_id: ['hasta_49', '50_65', '66_80', '81_mas'][Number(sel[1]) - 1], confianza: 1 };

  const pct = n.match(/(\d{1,3}(?:[.,]\d+)?)\s*(%|por ciento|porciento)/);
  if (pct) {
    const v = Number(pct[1].replace(',', '.'));
    if (v >= 0 && v <= 100) return { opcion_id: rangoPorPorcentaje(v), confianza: 0.95, porcentaje: v };
  }
  if (/\b(la mitad|mitad)\b/.test(n) && !/menos de la mitad|mas de la mitad/.test(n)) {
    return { opcion_id: '50_65', confianza: 0.85, porcentaje: 50 };
  }
  // "vendo 100 y gasto 60": dos montos, el gasto como porcentaje de la venta.
  if (/(vend|entra|ingres)/.test(n) && /(gast|compr|invier|se va|pago)/.test(n)) {
    const montos = extraerMontos(texto);
    if (montos.length >= 2 && montos[0] > 0) {
      const posVenta = n.search(/vend|entra|ingres/);
      const posGasto = n.search(/gast|compr|invier|se va|pago/);
      const [venta, gasto] = posVenta <= posGasto ? [montos[0], montos[1]] : [montos[1], montos[0]];
      if (venta > 0) {
        const v = (gasto / venta) * 100;
        return { opcion_id: rangoPorPorcentaje(v), confianza: 0.9, porcentaje: Math.round(v) };
      }
    }
  }
  const solo = n.match(/^(\d{1,3})$/);
  if (solo && Number(solo[1]) > 4 && Number(solo[1]) <= 100) {
    return { opcion_id: rangoPorPorcentaje(Number(solo[1])), confianza: 0.8, porcentaje: Number(solo[1]) };
  }
  return null;
}

// ---------- Opciones ----------
const sinEmojis = (s) => normalizar(s).replace(/[^a-z0-9%\s-]/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * Coincidencia exacta con la lista: número de la opción ("2", "la 2", "opción 2", "1 y 3")
 * o el texto de la opción. Devuelve { ids, confianza } o null.
 */
export function coincidenciaExacta(pregunta, texto) {
  const n = sinEmojis(texto);
  const opciones = pregunta.opciones || [];
  if (pregunta.tipo === 'calificacion') {
    const m = n.match(/^(?:le doy |un |una |)([1-5])(?:\s*de\s*5)?$/);
    return m ? { ids: [m[1]], confianza: 1 } : null;
  }
  const soloNumeros = n.replace(/\b(la|el|opcion|opciones|numero|y|e|,)\b/g, ' ').replace(/[,.)]/g, ' ').trim();
  if (/^(\d{1,2}\s*)+$/.test(soloNumeros)) {
    const nums = [...new Set(soloNumeros.split(/\s+/).map(Number))];
    if (nums.every((x) => x >= 1 && x <= opciones.length)) {
      return { ids: nums.map((x) => opciones[x - 1].id), confianza: 1 };
    }
    return null;
  }
  const exacta = opciones.find((o) => sinEmojis(o.texto) === n);
  if (exacta) return { ids: [exacta.id], confianza: 1 };
  return null;
}

/**
 * Coincidencia por palabras clave (respaldo cuando el modelo no responde a tiempo).
 * Confianza media: el motor confirma con la persona antes de avanzar.
 */
export function coincidenciaPorPalabras(pregunta, texto) {
  const n = sinEmojis(texto);
  if (!n) return null;
  const encontrados = [];
  for (const o of pregunta.opciones || []) {
    const claves = [sinEmojis(o.texto), ...(o.sinonimos || []).map(sinEmojis)].filter((c) => c.length >= 2);
    if (claves.some((c) => palabraEn(n, c))) encontrados.push(o.id);
  }
  if (!encontrados.length) return null;
  return { ids: encontrados, confianza: encontrados.length === 1 ? 0.6 : 0.5 };
}

// ---------- Sí / No ----------
export function parsearSiNo(texto) {
  const n = normalizar(texto).replace(/[.,]/g, ' ').trim();
  if (/^(1|si|sii+|sip|claro|claro que si|dale|listo|de una|ok|okey|okay|bueno|acepto|si acepto|por supuesto|obvio|me parece|vamos|si senora|si senor|correcto|asi es|eso es|exacto|afirmativo)\b/.test(n)) return 'si';
  if (/^(2|no|nop|nel|todavia no|aun no|no acepto|negativo|para nada|no gracias|incorrecto)\b/.test(n)) return 'no';
  return null;
}

/** Detecta si el mensaje parece una pregunta de la persona (posible duda). */
export function pareceDuda(texto) {
  const t = String(texto).trim();
  if (t.includes('?') || t.includes('¿')) return true;
  return /^(que es|qué es|para que|para qué|por que|por qué|como asi|cómo así|no entiendo|no entendi|explicame|explícame)\b/i.test(t);
}
