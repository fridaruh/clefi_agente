// Prueba de paridad (PRD 16, criterio 1): con los datos históricos de la hoja "Cruda",
// el motor debe reproducir Datos_limpios (puntajes por dimensión, puntaje final, banda y capacidad).
//
// Uso:
//   1. Exporta 'Cruda' y 'Datos_limpios' como CSV y ponlos en servidor/motor/scripts/
//   2. Copia paridad.config.ejemplo.json como paridad.config.json y ajusta los nombres de columna
//   3. npm run paridad
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { PREGUNTAS, preguntaPorId } from '../src/catalogo/preguntas.js';
import { calcularResultado, NA } from '../src/dominio/puntaje.js';
import { coincidenciaExacta } from '../src/interpretacion/parsers.js';
import { extraerMenorMonto, normalizar } from '../src/interpretacion/texto.js';
import { limpiarTelefono } from '../src/flujo/motor.js';

const aqui = path.dirname(fileURLToPath(import.meta.url));
const rutaConfig = path.join(aqui, 'paridad.config.json');
if (!existsSync(rutaConfig)) {
  console.error('Falta scripts/paridad.config.json. Copia paridad.config.ejemplo.json y ajústalo.');
  process.exit(2);
}
const cfg = JSON.parse(readFileSync(rutaConfig, 'utf8'));

export function leerCsv(texto) {
  const filas = [];
  let fila = [];
  let campo = '';
  let comillas = false;
  for (let i = 0; i < texto.length; i += 1) {
    const c = texto[i];
    if (comillas) {
      if (c === '"' && texto[i + 1] === '"') { campo += '"'; i += 1; } else if (c === '"') comillas = false; else campo += c;
    } else if (c === '"') comillas = true;
    else if (c === ',') { fila.push(campo); campo = ''; } else if (c === '\n' || c === '\r') {
      if (c === '\r' && texto[i + 1] === '\n') i += 1;
      fila.push(campo); filas.push(fila); fila = []; campo = '';
    } else campo += c;
  }
  if (campo || fila.length) { fila.push(campo); filas.push(fila); }
  const [cab, ...resto] = filas.filter((f) => f.some((x) => x.trim()));
  return resto.map((f) => Object.fromEntries(cab.map((h, i) => [h.trim(), (f[i] ?? '').trim()])));
}

const sinEmojis = (s) => normalizar(s).replace(/[^a-z0-9%\s-]/g, ' ').replace(/\s+/g, ' ').trim();

function opcionDesdeTexto(pregunta, texto) {
  if (!texto) return NA;
  const n = sinEmojis(texto);
  const exacta = pregunta.opciones.find((o) => sinEmojis(o.texto) === n);
  if (exacta) return exacta.id;
  const contiene = pregunta.opciones.filter((o) => n.includes(sinEmojis(o.texto)) || sinEmojis(o.texto).includes(n));
  if (contiene.length === 1) return contiene[0].id;
  const c = coincidenciaExacta(pregunta, texto);
  return c?.ids?.length === 1 ? c.ids[0] : NA;
}

const numero = (s) => {
  if (s == null || s === '') return null;
  const limpio = String(s).replace(/[$\s]/g, '');
  const v = /^\d{1,3}(\.\d{3})+(,\d+)?$/.test(limpio) ? Number(limpio.replace(/\./g, '').replace(',', '.')) : Number(limpio.replace(',', '.'));
  return Number.isNaN(v) ? null : v;
};
const banda = (s) => {
  const n = normalizar(s);
  if (n.includes('listo') || s.includes('🟢')) return 'verde';
  if (n.includes('acompan') || s.includes('🟡')) return 'amarillo';
  if (n.includes('no apto') || s.includes('🔴')) return 'rojo';
  return n;
};

const cruda = leerCsv(readFileSync(path.join(aqui, cfg.cruda), 'utf8'));
const esperado = new Map(leerCsv(readFileSync(path.join(aqui, cfg.esperado), 'utf8'))
  .map((f) => [limpiarTelefono(f[cfg.llave.esperado]), f]));

let comparadas = 0;
let diferencias = 0;
const sinPareja = [];
for (const fila of cruda) {
  const tel = limpiarTelefono(fila[cfg.llave.cruda]);
  const esp = esperado.get(tel);
  if (!esp) { sinPareja.push(tel); continue; }
  const respuestas = {};
  for (const [id, col] of Object.entries(cfg.columnasCruda)) {
    const p = preguntaPorId(id, PREGUNTAS);
    const valor = fila[col];
    if (p.tipo === 'dinero' || p.tipo === 'edad') respuestas[id] = { valor_numerico: extraerMenorMonto(valor ?? '') ?? numero(valor) };
    else respuestas[id] = { opcion_id: opcionDesdeTexto(p, valor) };
  }
  const r = calcularResultado(respuestas, PREGUNTAS);
  comparadas += 1;
  const fallas = [];
  for (const [campo, col] of Object.entries(cfg.columnasEsperadas)) {
    const e = esp[col];
    if (campo === 'banda') {
      if (banda(e) !== r.banda) fallas.push(`${campo}: esperado ${e} / motor ${r.banda}`);
    } else {
      const ev = numero(e);
      const mv = r[campo];
      const tolerancia = campo === 'capacidad_mensual' ? 1 : 0.005;
      if (ev == null && mv == null) continue;
      if (ev == null || mv == null || Math.abs(ev - mv) > tolerancia) fallas.push(`${campo}: esperado ${e} / motor ${mv}`);
    }
  }
  if (fallas.length) {
    diferencias += 1;
    console.log(`✗ ${tel}\n   ${fallas.join('\n   ')}`);
  }
}
console.log(`\nFilas comparadas: ${comparadas}. Con diferencias: ${diferencias}. Sin pareja en Datos_limpios: ${sinPareja.length}.`);
process.exit(diferencias ? 1 : 0);
