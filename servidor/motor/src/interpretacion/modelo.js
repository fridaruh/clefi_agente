// Cliente del modelo de lenguaje (Ollama Cloud). Solo dos tareas (PRD 4):
//   (a) interpretar texto libre y mapearlo a una opción o valor;
//   (b) responder dudas breves con base en el material de conocimiento.
// Nunca calcula puntajes ni decide rutas.
// Privacidad (PRD 14): solo se envía la pregunta y la respuesta en curso,
// nunca nombre, documento ni teléfono.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';
import { buscarConocimiento } from './conocimiento.js';

const plantillas = {};
function plantilla(nombre) {
  if (!plantillas[nombre]) plantillas[nombre] = readFileSync(path.join(config.promptsDir, `${nombre}.md`), 'utf8');
  return plantillas[nombre];
}
const rellenar = (t, datos) => t.replace(/\{\{(\w+)\}\}/g, (_, k) => String(datos[k] ?? ''));

// Frases que nunca deben salir en una respuesta a dudas (PRD 5.5 y criterio 7).
const PROHIBIDO = [
  /\bsuma(n|r)?\b.*\bpunt/i, /\bpunt(os|aje)\b.*\b(m[aá]s|mejor|alto|sub)/i, /\bte conviene\b/i,
  /\bresponde (que|con)\b/i, /\bdeber[ií]as responder\b/i, /\btasa\b/i, /\b\d+\s?%/,
  /\bte (van a )?aprob/i, /\baprobado\b/i, /\bte prestan\b/i, /\bmonto\b/i,
];

export function respuestaSegura(texto) {
  if (!texto) return false;
  return !PROHIBIDO.some((re) => re.test(texto));
}

// `registrarUso` recibe { tarea, modelo, tokens_entrada, tokens_salida, duracion_ms, ok } después de
// cada llamada (ver usoModelo.js). Nunca recibe el texto enviado.
export function crearModelo({ fetchFn = globalThis.fetch, opciones = config.modelo, registrarUso = null } = {}) {
  async function chat(prompt, { json = true, tarea = 'otra' } = {}) {
    if (!opciones.llave) throw new Error('Falta OLLAMA_API_KEY');
    const control = new AbortController();
    const reloj = setTimeout(() => control.abort(), opciones.limiteMs);
    const inicio = Date.now();
    let datos = null;
    let exito = false;
    try {
      const res = await fetchFn(opciones.url, {
        method: 'POST',
        signal: control.signal,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${opciones.llave}` },
        body: JSON.stringify({
          model: opciones.nombre,
          stream: false,
          ...(json ? { format: 'json' } : {}),
          options: { temperature: 0 },
          messages: [{ role: 'user', content: prompt }],
        }),
      });
      if (!res.ok) throw new Error(`Modelo respondió ${res.status}`);
      datos = await res.json();
      const contenido = datos?.message?.content ?? '';
      const salida = json ? JSON.parse(contenido.slice(contenido.indexOf('{'), contenido.lastIndexOf('}') + 1)) : contenido.trim();
      exito = true;
      return salida;
    } finally {
      clearTimeout(reloj);
      anotarUso({ tarea, datos, duracion: Date.now() - inicio, exito });
    }
  }

  function anotarUso({ tarea, datos, duracion, exito }) {
    if (!registrarUso) return;
    try {
      registrarUso({
        tarea,
        modelo: opciones.nombre,
        tokens_entrada: datos?.prompt_eval_count ?? 0,
        tokens_salida: datos?.eval_count ?? 0,
        duracion_ms: duracion,
        ok: exito,
      });
    } catch { /* el registro nunca debe romper la conversación */ }
  }

  return {
    /** Devuelve { tipo, opciones[], valor, confianza, interpretacion_breve } o lanza error / tiempo agotado. */
    async interpretar(pregunta, respuesta) {
      const opcionesTxt = (pregunta.opciones || []).map((o) => `${o.id}: ${o.texto}`).join('\n') || '(sin opciones: es un valor)';
      const r = await chat(rellenar(plantilla('interpretar'), {
        tipo: pregunta.tipo, pregunta: pregunta.texto, opciones: opcionesTxt, respuesta,
      }), { tarea: 'interpretar' });
      return {
        tipo: ['respuesta', 'duda', 'otro'].includes(r.tipo) ? r.tipo : 'respuesta',
        opciones: Array.isArray(r.opciones) ? r.opciones.map(String) : [],
        valor: typeof r.valor === 'number' ? r.valor : null,
        confianza: Math.max(0, Math.min(1, Number(r.confianza) || 0)),
        interpretacion_breve: String(r.interpretacion_breve || '').slice(0, 160),
      };
    },

    /** Responde una duda en 1 a 3 frases. Devuelve null si no hay información o la respuesta no es segura. */
    async responderDuda(duda, preguntaPendiente) {
      const conocimiento = buscarConocimiento(duda);
      const texto = await chat(rellenar(plantilla('dudas'), {
        duda, pregunta_pendiente: preguntaPendiente?.texto || '', conocimiento,
      }), { json: false, tarea: 'duda' });
      if (texto.includes('[SIN_INFO]')) return null;
      return respuestaSegura(texto) ? texto.replace(/—/g, ',') : null;
    },

    /** Clasifica texto libre en una de varias opciones { id: texto }. `tarea` solo sirve para el registro de consumo. */
    async clasificar(preguntaTexto, opcionesMapa, respuesta, tarea = 'otra') {
      const opcionesTxt = Object.entries(opcionesMapa).map(([id, t]) => `${id}: ${t}`).join('\n');
      const r = await chat(rellenar(plantilla('clasificar'), { pregunta: preguntaTexto, opciones: opcionesTxt, respuesta }), { tarea });
      return { opcion: opcionesMapa[r.opcion] ? r.opcion : null, confianza: Number(r.confianza) || 0 };
    },
  };
}

/** Modelo nulo: se usa si no hay llave configurada (todo cae a reglas por texto). */
export const modeloNulo = {
  async interpretar() { throw new Error('modelo no configurado'); },
  async responderDuda() { return null; },
  async clasificar() { return { opcion: null, confianza: 0 }; },
};
