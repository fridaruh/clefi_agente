import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcularResultado, bandaDe, capacidadMensual, redondear2, NA } from '../src/dominio/puntaje.js';

const base = {
  3052: { opcion_id: 'hasta_49' }, 3049: { opcion_id: 'al_dia' },
  3055: { opcion_id: 'mas_1a' }, 3046: { opcion_id: 'punto_fijo' }, 3064: { opcion_id: 'no_cambio' },
  3058: { opcion_id: 'las_dos' }, 3053: { opcion_id: 'las_3' },
  3056: { opcion_id: 'vigente' }, 3057: { opcion_id: 'lo_tengo' }, 3059: { opcion_id: 'varios' },
  3065: { opcion_id: 'llamar' },
  3050: { valor_numerico: 300000 }, 3051: { valor_numerico: 100000 },
};
const con = (cambios) => ({ ...base, ...cambios });

test('perfil perfecto da 5,00 y banda verde', () => {
  const r = calcularResultado(base);
  assert.equal(r.puntaje_final, 5);
  assert.equal(r.banda, 'verde');
  assert.deepEqual(r.detalles, []);
});

test('pesos 30/30/15/15/5/5 y promedios por dimensión', () => {
  const r = calcularResultado(con({
    3052: { opcion_id: '66_80' },     // costos 3
    3049: { opcion_id: 'no_tengo' },  // historial 4
    3055: { opcion_id: '6m_1a' },     // estabilidad (3+5+3)/3
    3064: { opcion_id: 'cambie_poco' },
    3058: { opcion_id: 'libro' },     // ingresos (4+1)/2
    3053: { opcion_id: 'efectivo' },
    3056: { opcion_id: 'tramite' },   // documentación (3+1+3)/3
    3057: { opcion_id: 'no_se' },
    3059: { opcion_id: 'una_dos' },
    3065: { opcion_id: 'prestado' },  // mora 3
  }));
  const esperado = 3 * 0.3 + 4 * 0.3 + (11 / 3) * 0.15 + 2.5 * 0.15 + (7 / 3) * 0.05 + 3 * 0.05;
  assert.equal(r.puntaje_final, redondear2(esperado));
  assert.equal(r.p_estabilidad, 3.67);
  assert.equal(r.p_ingresos, 2.5);
  assert.equal(r.p_documentacion, 2.33);
  assert.equal(r.banda, 'amarillo');
  assert.deepEqual(r.detalles, ['pagos_digitales', 'rut']);
});

test('N/A cuenta como 1 dentro de la dimensión y no genera detalle', () => {
  const r = calcularResultado(con({ 3055: { opcion_id: NA } }));
  assert.equal(r.p_estabilidad, redondear2((1 + 5 + 5) / 3));
  assert.deepEqual(r.detalles, []);
});

test('dimensión con todas las preguntas en N/A vale 1', () => {
  const r = calcularResultado(con({ 3056: { opcion_id: NA }, 3057: { opcion_id: NA }, 3059: { opcion_id: NA } }));
  assert.equal(r.p_documentacion, 1);
});

test('sin respuesta cuenta como 1', () => {
  const r = calcularResultado({});
  assert.equal(r.puntaje_final, 1);
  assert.equal(r.banda, 'rojo');
  assert.equal(r.capacidad_mensual, null);
});

test('límites de bandas', () => {
  assert.equal(bandaDe(4), 'verde');
  assert.equal(bandaDe(3.99), 'amarillo');
  assert.equal(bandaDe(2.5), 'amarillo');
  assert.equal(bandaDe(2.49), 'rojo');
});

test('capacidad mensual = ((bueno + suave) / 2) × 30 × factor', () => {
  assert.equal(capacidadMensual(300000, 100000, 0.51), 3060000);
  assert.equal(capacidadMensual(150000, 40000, 0.19), 541500);
  assert.equal(capacidadMensual(0, 0, 0.51), 0);
  assert.equal(capacidadMensual(100000, null, 0.51), null);
  const r = calcularResultado(con({ 3052: { opcion_id: '50_65' } }));
  assert.equal(r.factor_margen, 0.425);
  assert.equal(r.capacidad_mensual, 2550000);
});

test('detalles: todas las respuestas que dan 1 punto', () => {
  const r = calcularResultado({
    3052: { opcion_id: '81_mas' }, 3049: { opcion_id: 'colgado' }, 3055: { opcion_id: 'menos_6m' },
    3046: { opcion_id: 'calle' }, 3064: { opcion_id: 'constantemente' }, 3058: { opcion_id: 'no_registro' },
    3053: { opcion_id: 'efectivo' }, 3059: { opcion_id: 'prefiero_no' }, 3057: { opcion_id: 'no_tengo' },
    3056: { opcion_id: 'no_vigente' }, 3065: { opcion_id: 'esperar' },
  });
  assert.equal(r.puntaje_final, 1);
  assert.deepEqual(r.detalles.sort(), ['cambios', 'deuda_atrasada', 'documento', 'lugar', 'margen', 'mora', 'pagos_digitales', 'referencias', 'rut', 'soportes', 'tiempo'].sort());
});

test('redondeo sin errores de punto flotante', () => {
  assert.equal(redondear2(4.675), 4.68);
  assert.equal(redondear2(1.005), 1.01);
});
