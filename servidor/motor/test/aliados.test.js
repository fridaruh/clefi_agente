import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluarAliado, mejorAliado, seEvaluaConAliados } from '../src/dominio/aliados.js';
import { ALIADOS } from '../src/catalogo/aliados.js';

const [QUIPU, PLURALL] = ALIADOS;
const perfil = (cambios = {}) => ({
  telefono: '3001234567', edad: 30, tipo_documento: 'CC', correo: 'a@b.co',
  bueno: 200000, suave: 50000, capacidad: 1000000,
  ...cambios,
  opciones: { 3040: 'cuenta_bancaria', 3046: 'punto_fijo', 3053: 'billetera', 3055: 'mas_1a', 3064: 'no_cambio', ...(cambios.opciones || {}) },
});

test('perfil completo aplica a los dos aliados', () => {
  assert.equal(evaluarAliado(QUIPU, perfil()).mensaje, '🟢 Aplica para Quipu.');
  assert.equal(evaluarAliado(PLURALL, perfil()).mensaje, '🟢 Aplica para Plurall.');
});

test('Quipu: efectivo y datáfono no cumplen medio de pago', () => {
  for (const mp of ['efectivo', 'datafono']) {
    const m = evaluarAliado(QUIPU, perfil({ opciones: { 3053: mp } }));
    assert.deepEqual(m.faltantes, ['medio_pago']);
  }
  for (const mp of ['breb', 'billetera', 'las_3', 'todas']) {
    assert.equal(evaluarAliado(QUIPU, perfil({ opciones: { 3053: mp } })).n_faltantes, 0);
  }
});

test('"En la calle" falta para Quipu pero ya no para Plurall', () => {
  const p = perfil({ opciones: { 3046: 'calle' } });
  assert.deepEqual(evaluarAliado(QUIPU, p).faltantes, ['lugar']);
  assert.equal(evaluarAliado(PLURALL, p).n_faltantes, 0);
});

test('Plurall: CE o PPT falta; cuenta bancaria como único faltante tiene mensaje especial', () => {
  assert.deepEqual(evaluarAliado(PLURALL, perfil({ tipo_documento: 'PPT' })).faltantes, ['tipo_documento']);
  const m = evaluarAliado(PLURALL, perfil({ opciones: { 3040: 'billetera' } }));
  assert.equal(m.mensaje, '🟡 La cuenta bancaria es lo único que le falta para aplicar a Plurall.');
  for (const c of ['cuenta_bancaria', 'los_dos', 'todos']) {
    assert.equal(evaluarAliado(PLURALL, perfil({ opciones: { 3040: c } })).n_faltantes, 0);
  }
});

test('Plurall: sin correo, ingresos en 0 y capacidad 0', () => {
  const m = evaluarAliado(PLURALL, perfil({ correo: null, bueno: 0, suave: 0, capacidad: 0 }));
  assert.deepEqual(m.faltantes, ['correo', 'ingresos', 'capacidad']);
  assert.equal(m.etiqueta, '🟠');
  assert.match(m.mensaje, /^🟠 Le faltan 3 requisitos/);
});

test('cambio de ubicación: solo "constantemente" falta', () => {
  for (const c of ['no_cambio', 'remoto', 'cambie_poco']) assert.equal(evaluarAliado(QUIPU, perfil({ opciones: { 3064: c } })).n_faltantes, 0);
  assert.deepEqual(evaluarAliado(QUIPU, perfil({ opciones: { 3064: 'constantemente' } })).faltantes, ['cambio_ubicacion']);
});

test('etiquetas por número de faltantes, sin descartes', () => {
  const m2 = evaluarAliado(QUIPU, perfil({ opciones: { 3046: 'calle', 3055: 'menos_6m' } }));
  assert.match(m2.mensaje, /^🟡 Le faltan 2 requisitos \(Antigüedad del negocio, Lugar del negocio\)/);
  const m5 = evaluarAliado(QUIPU, perfil({ edad: 16, capacidad: null, opciones: { 3046: 'calle', 3055: 'menos_6m', 3064: 'constantemente', 3053: 'efectivo' } }));
  assert.equal(m5.n_faltantes, 6);
  assert.equal(m5.grupo, 3);
});

test('aliado con más match: menos faltantes, empate por prioridad, excluye enlaces ya enviados', () => {
  const q = { aliado_id: 'quipu', n_faltantes: 1 };
  const p = { aliado_id: 'plurall', n_faltantes: 0 };
  assert.equal(mejorAliado([q, p], ALIADOS).aliado_id, 'plurall');
  assert.equal(mejorAliado([{ ...q, n_faltantes: 0 }, p], ALIADOS).aliado_id, 'quipu');
  assert.equal(mejorAliado([{ ...q, n_faltantes: 0 }, p], ALIADOS, ['quipu']).aliado_id, 'plurall');
  assert.equal(mejorAliado([q, p], ALIADOS, ['quipu', 'plurall']), null);
});

test('quién se evalúa: mayores de edad en 🟢 o 🟡', () => {
  assert.equal(seEvaluaConAliados({ edad: 17, banda: 'verde' }), false);
  assert.equal(seEvaluaConAliados({ edad: 30, banda: 'rojo' }), false);
  assert.equal(seEvaluaConAliados({ edad: null, banda: 'verde' }), false);
  assert.equal(seEvaluaConAliados({ edad: 18, banda: 'amarillo' }), true);
});
