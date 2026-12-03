// Búsqueda simple en `conocimiento/`: divide los .md por títulos (##) y
// devuelve las secciones con más palabras en común con la duda.

import { readdirSync, readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';
import { normalizar } from './texto.js';

let secciones = null;

const VACIAS = new Set('de la el los las un una y o que en por para con es se mi tu su lo al del como mas qué que cual cuál son esto eso'.split(' '));

function palabras(t) {
  return normalizar(t).replace(/[^a-z0-9\s-]/g, ' ').split(/\s+/).filter((p) => p.length > 2 && !VACIAS.has(p));
}

function cargar() {
  if (secciones) return secciones;
  secciones = [];
  if (!existsSync(config.conocimientoDir)) return secciones;
  for (const archivo of readdirSync(config.conocimientoDir)) {
    if (!archivo.endsWith('.md') || archivo.toLowerCase() === 'readme.md') continue;
    const texto = readFileSync(path.join(config.conocimientoDir, archivo), 'utf8')
      .replace(/\[web:\d+\]/g, ''); // quita marcas de citas
    const partes = texto.split(/\n(?=#{2,3} )/);
    for (const parte of partes) {
      const limpio = parte.trim();
      if (limpio.length < 40) continue;
      secciones.push({ archivo, texto: limpio.slice(0, 2500), claves: new Set(palabras(limpio)) });
    }
  }
  return secciones;
}

export function buscarConocimiento(duda, maximo = 3) {
  const q = palabras(duda);
  const puntuadas = cargar()
    .map((s) => ({ s, p: q.reduce((a, w) => a + (s.claves.has(w) ? 1 : 0), 0) + (s.archivo.includes('diagnostico') ? 0.5 : 0) }))
    .filter((x) => x.p > 0.5)
    .sort((a, b) => b.p - a.p)
    .slice(0, maximo);
  return puntuadas.map((x) => x.s.texto).join('\n\n---\n\n') || '(sin material relacionado)';
}
