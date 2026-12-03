import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mezclar, construirPestanas } from '../src/sheets/panel.js';
import { crearEntorno, completarDiagnostico, perfilCon } from './ayudas.js';

test('las columnas manuales conservan lo escrito por el equipo', () => {
  const existentes = [
    ['Teléfono', 'Nombre', 'Líder', 'Formador(a)', 'Comentarios', 'Columna del equipo'],
    ['3001112233', 'VIEJO', 'Luis', '', 'Llamar el lunes', 'x'],
    ['3009998877', 'OTRA PERSONA', '', '', 'Nota', 'y'],
  ];
  const nuevas = {
    encabezados: ['Teléfono', 'Nombre', 'Líder', 'Formador(a)', 'Comentarios', 'Puntaje final'],
    filas: [{ Teléfono: '3001112233', Nombre: 'NUEVO', Líder: 'Ana', 'Formador(a)': 'Marta', Comentarios: '', 'Puntaje final': 4.2 }],
  };
  const [cab, fila, conservada] = mezclar(existentes, nuevas);
  assert.deepEqual(cab, ['Teléfono', 'Nombre', 'Líder', 'Formador(a)', 'Comentarios', 'Columna del equipo', 'Puntaje final']);
  assert.deepEqual(fila, ['3001112233', 'NUEVO', 'Luis', 'Marta', 'Llamar el lunes', 'x', 4.2]);
  assert.deepEqual(conservada, ['3009998877', 'OTRA PERSONA', '', '', 'Nota', 'y', '']);
});

test('hoja vacía: escribe encabezados y filas', () => {
  const m = mezclar([], { encabezados: ['Teléfono', 'Nombre'], filas: [{ Teléfono: '1', Nombre: 'A' }] });
  assert.deepEqual(m, [['Teléfono', 'Nombre'], ['1', 'A']]);
});

test('pestañas Quipu y Plurall: orden aplica, falta 1, faltan 2, faltan 3 o más; quien aplica a ambos aparece en los dos', async () => {
  const env = crearEntorno();
  await completarDiagnostico(env, undefined, '3001000001');                                         // aplica a los dos
  await completarDiagnostico(env, perfilCon({ '3046': '1' }), '3001000002');                       // Quipu falta 1
  await completarDiagnostico(env, perfilCon({ '3046': '1', '3053': '5' }), '3001000003');          // Quipu falta 2
  const datos = await env.almacen.datosPanel();
  const p = construirPestanas(datos);
  assert.deepEqual(p.Quipu.filas.map((f) => f.Teléfono), ['3001000001', '3001000002', '3001000003']);
  assert.match(p.Quipu.filas[2].Estado, /Le faltan 2 requisitos/);
  assert.equal(p.Plurall.filas.length, 3);
  assert.equal(p.Datos_limpios.filas.length, 3);
  assert.equal(p.Quipu.filas[0]['Estado del enlace'], 'Enlace pendiente');
});
