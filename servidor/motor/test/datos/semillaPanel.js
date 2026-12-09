// Lee las filas sembradas por la migración del panel (requisitos_aliado y contenidos_detalle)
// directamente del archivo SQL, para probar que con ellas el motor se comporta igual que hoy.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
export const RUTA_MIGRACION = path.join(RAIZ, 'supabase/migrations/20261209174635_panel_seguimiento.sql');

const S = "'((?:[^']|'')*)'";
const NS = "(null|'(?:[^']|'')*')";
const txt = (v) => v.replace(/''/g, "'");
const txtONull = (v) => (v === 'null' ? null : txt(v.slice(1, -1)));

function seccion(sql, tabla) {
  const inicio = sql.indexOf(`insert into public.${tabla}`);
  if (inicio < 0) throw new Error(`No encontré la semilla de ${tabla}`);
  return sql.slice(inicio, sql.indexOf('on conflict', inicio));
}

export function leerSemillaPanel(ruta = RUTA_MIGRACION) {
  const sql = readFileSync(ruta, 'utf8');

  const reReq = new RegExp(`\\(${S}, ${S}, ${S}, ${S}, ${NS}, '(\\[[^\\]]*\\])'::jsonb, ${NS}, (\\d+), (true|false)\\)`, 'g');
  const requisitos = [...seccion(sql, 'requisitos_aliado').matchAll(reReq)].map((m) => ({
    id: txt(m[1]), aliado_id: txt(m[2]), clave: txt(m[3]), nombre_persona: txt(m[4]),
    pregunta_id: txtONull(m[5]), opciones_cumple: JSON.parse(m[6]), regla_especial: txtONull(m[7]),
    orden: Number(m[8]), activo: m[9] === 'true',
  }));

  const reCont = new RegExp(`\\(${S}, ${S}, ${S}, ${S}, ${S}, ${NS}, (true|false)\\)`, 'g');
  const contenidos = [...seccion(sql, 'contenidos_detalle').matchAll(reCont)].map((m) => ({
    detalle_id: txt(m[1]), nombre_persona: txt(m[2]), que_es: txt(m[3]), por_que_importa: txt(m[4]),
    como_conseguirlo: txt(m[5]), enlace: txtONull(m[6]), activo: m[7] === 'true',
  }));

  return { requisitos, contenidos };
}
