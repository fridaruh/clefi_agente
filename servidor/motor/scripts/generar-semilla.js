// Genera sql/002_semilla.sql desde el catálogo del código (preguntas y aliados).
// Uso: npm run semilla-sql
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { PREGUNTAS } from '../src/catalogo/preguntas.js';
import { ALIADOS } from '../src/catalogo/aliados.js';

const q = (v) => (v == null ? 'null' : `'${String(v).replace(/'/g, "''")}'`);
const j = (v) => (v == null ? 'null' : `${q(JSON.stringify(v))}::jsonb`);

const lineas = [
  '-- Semilla generada con `npm run semilla-sql`. No editar a mano: editar src/catalogo y regenerar,',
  '-- o editar directamente las filas en Supabase (el motor las relee cada 5 minutos).',
  '',
  'insert into preguntas (id, orden, bloque, texto, tipo, opciones, dimension, detalle, multiple, reglas_puntaje, activa) values',
  PREGUNTAS.map((p) => `  (${[q(p.id), p.orden, q(p.bloque), q(p.texto), q(p.tipo), j(p.opciones ?? null), q(p.dimension), q(p.detalle), q(p.multiple),
    j(p.numerada === false ? { numerada: false } : null), 'true'].join(', ')})`).join(',\n'),
  'on conflict (id) do update set orden = excluded.orden, bloque = excluded.bloque, texto = excluded.texto, tipo = excluded.tipo,',
  '  opciones = excluded.opciones, dimension = excluded.dimension, detalle = excluded.detalle, multiple = excluded.multiple,',
  '  reglas_puntaje = excluded.reglas_puntaje, activa = excluded.activa;',
  '',
  'insert into aliados (id, nombre, url, prioridad, activo, requisitos_version) values',
  ALIADOS.map((a) => `  (${[q(a.id), q(a.nombre), q(a.url), a.prioridad, a.activo, q(a.requisitos_version)].join(', ')})`).join(',\n'),
  'on conflict (id) do update set nombre = excluded.nombre, prioridad = excluded.prioridad, activo = excluded.activo,',
  '  requisitos_version = excluded.requisitos_version;  -- la url no se pisa si el equipo ya la cargó',
  '',
  '-- Taller de ejemplo (borrar o cambiar). El QR debe abrir WhatsApp con: "Hola Clefi TALLER-BOG-0412"',
  "insert into talleres (codigo_qr, fecha, municipio, departamento, formador, lider) values",
  "  ('TALLER-BOG-0412', '2026-12-04', 'Bogotá', 'Bogotá D.C.', 'Nombre del formador(a)', 'Nombre del líder')",
  'on conflict (codigo_qr) do nothing;',
  '',
];
const destino = path.join(path.dirname(fileURLToPath(import.meta.url)), '../sql/002_semilla.sql');
writeFileSync(destino, lineas.join('\n'));
console.log(`Semilla escrita en ${destino}`);
