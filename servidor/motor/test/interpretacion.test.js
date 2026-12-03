import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extraerMenorMonto, palabrasANumeros, normalizar } from '../src/interpretacion/texto.js';
import {
  parsearNombre, parsearEdad, parsearDocumento, parsearCorreo, buscarDepartamento, parsearCostos, parsearSiNo, coincidenciaExacta,
} from '../src/interpretacion/parsers.js';
import { combinarOpciones } from '../src/interpretacion/combinar.js';
import { interpretar } from '../src/interpretacion/interpretar.js';
import { preguntaPorId } from '../src/catalogo/preguntas.js';
import { respuestaSegura } from '../src/interpretacion/modelo.js';

const U = { aceptar: 0.75, confirmar: 0.4, maxRepreguntas: 2 };
const P = (id) => preguntaPorId(id);

test('montos de dinero en formatos comunes', () => {
  const casos = {
    '150000': 150000, '150.000': 150000, '150 mil': 150000, '$150k': 150000, 'ciento cincuenta mil': 150000,
    'pues como 150 mil': 150000, '1.500.000': 1500000, '1,5 millones': 1500000, 'un millón doscientos mil': 1200000,
    '2 palos': 2000000, '200 lucas': 200000, 'entre 100 y 200 mil': 100000, 'de 80 a 120 mil': 80000,
    'cero': 0, 'nada': 0, '0': 0, 'cuarenta mil pesos': 40000, 'trescientos cincuenta mil': 350000,
  };
  for (const [texto, esperado] of Object.entries(casos)) assert.equal(extraerMenorMonto(texto), esperado, texto);
  assert.equal(extraerMenorMonto('no sé'), null);
});

test('números en palabras', () => {
  assert.equal(palabrasANumeros(normalizar('treinta y cuatro años')), '34 anos');
  assert.equal(palabrasANumeros('ciento cincuenta y cinco mil'), '155000');
});

test('nombre: mayúsculas y sin tildes', () => {
  assert.deepEqual(parsearNombre('me llamo María José Peña'), { valor: 'MARIA JOSE PENA', palabras: 3 });
  assert.equal(parsearNombre('Rosa').palabras, 1);
});

test('edad', () => {
  assert.deepEqual(parsearEdad('tengo 34 años'), { valor: 34, creible: true });
  assert.deepEqual(parsearEdad('treinta y cuatro'), { valor: 34, creible: true });
  assert.equal(parsearEdad('5').creible, false);
  assert.equal(parsearEdad('150').creible, false);
  assert.equal(parsearEdad('hola'), null);
});

test('documento: tipo declarado y número', () => {
  assert.deepEqual(parsearDocumento('C.C. 1.012.345.678'), { tipo: 'CC', numero: '1012345678' });
  assert.deepEqual(parsearDocumento('cédula de extranjería 123456'), { tipo: 'CE', numero: '123456' });
  assert.deepEqual(parsearDocumento('PPT 5432198'), { tipo: 'PPT', numero: '5432198' });
  assert.deepEqual(parsearDocumento('1012345678'), { tipo: null, numero: '1012345678' });
  assert.deepEqual(parsearDocumento('cédula'), { tipo: 'CC', numero: null });
});

test('correo', () => {
  assert.equal(parsearCorreo('No tengo').sinCorreo, true);
  assert.equal(parsearCorreo('n/a').sinCorreo, true);
  assert.deepEqual(parsearCorreo('Mi correo es Rosa.Perez@Gmail.com.'), { correo: 'rosa.perez@gmail.com', valido: true, dudoso: false });
  assert.equal(parsearCorreo('rosa@gmial.com').dudoso, true);
  assert.equal(parsearCorreo('rosa@gmail').valido, false);
});

test('departamentos', () => {
  assert.equal(buscarDepartamento('santander'), 'Santander');
  assert.equal(buscarDepartamento('Norte de Santander'), 'Norte de Santander');
  assert.equal(buscarDepartamento('vivo en el Valle'), 'Valle del Cauca');
  assert.equal(buscarDepartamento('Bogotá'), 'Bogotá D.C.');
  assert.equal(buscarDepartamento('Atlantico'), 'Atlántico');
  assert.equal(buscarDepartamento('Bucaramanga'), null);
});

test('costos: opción, porcentaje y montos', () => {
  assert.equal(parsearCostos('2').opcion_id, '50_65');
  assert.equal(parsearCostos('como el 70%').opcion_id, '66_80');
  assert.equal(parsearCostos('vendo 100 y gasto 60').opcion_id, '50_65');
  assert.equal(parsearCostos('vendo 100 mil y gasto 85 mil').opcion_id, '81_mas');
  assert.equal(parsearCostos('gasto 30 de cada 100 que vendo').opcion_id, 'hasta_49');
  assert.equal(parsearCostos('la mitad').opcion_id, '50_65');
  assert.equal(parsearCostos('49').opcion_id, 'hasta_49');
});

test('sí / no', () => {
  for (const t of ['Sí', 'si señora', 'claro', 'dale', '1', 'Sí, acepto']) assert.equal(parsearSiNo(t), 'si', t);
  for (const t of ['No', 'nop', '2', 'todavía no']) assert.equal(parsearSiNo(t), 'no', t);
  assert.equal(parsearSiNo('quizás'), null);
});

test('coincidencia exacta por número o texto', () => {
  assert.deepEqual(coincidenciaExacta(P('3046'), '3').ids, ['casa']);
  assert.deepEqual(coincidenciaExacta(P('3046'), 'la 2').ids, ['punto_fijo']);
  assert.deepEqual(coincidenciaExacta(P('3046'), 'Desde mi casa').ids, ['casa']);
  assert.deepEqual(coincidenciaExacta(P('3058'), '1 y 4').ids, ['libro', 'comprobantes']);
  assert.equal(coincidenciaExacta(P('3046'), '9'), null);
  assert.deepEqual(coincidenciaExacta(P('3023'), '5').ids, ['5']);
});

test('combinaciones (#3040, #3041, #3053, #3058)', () => {
  assert.equal(combinarOpciones(P('3040'), ['cuenta_bancaria', 'billetera']).opcion_id, 'los_dos');
  assert.equal(combinarOpciones(P('3040'), ['cuenta_bancaria', 'billetera', 'credito_formal']).opcion_id, 'todos');
  assert.equal(combinarOpciones(P('3040'), ['cuenta_bancaria', 'credito_formal']).opcion_id, 'cuenta_bancaria');
  assert.equal(combinarOpciones(P('3041'), ['plan_celular', 'plan_internet', 'catalogo']).opcion_id, 'todas');
  assert.equal(combinarOpciones(P('3053'), ['efectivo', 'breb', 'billetera']).opcion_id, 'las_3');
  assert.equal(combinarOpciones(P('3053'), ['efectivo', 'breb', 'billetera', 'datafono']).opcion_id, 'todas');
  assert.deepEqual(combinarOpciones(P('3053'), ['efectivo', 'billetera']).preguntar, ['efectivo', 'billetera']);
  assert.equal(combinarOpciones(P('3058'), ['libro', 'lista_gastos']).opcion_id, 'las_dos');
  const r = combinarOpciones(P('3058'), ['libro', 'facturas']);
  assert.equal(r.opcion_id, 'todas');
  assert.deepEqual(r.lista, ['libro', 'facturas']);
  assert.deepEqual(combinarOpciones(P('3046'), ['calle', 'casa']).preguntar, ['calle', 'casa']);
});

// --- Modelo falso para probar umbrales
const modeloQueDice = (r) => ({ interpretar: async () => ({ tipo: 'respuesta', opciones: [], valor: null, interpretacion_breve: '', ...r }) });

test('umbrales de confianza del modelo: aceptar, confirmar, repreguntar', async () => {
  const p = P('3046');
  const a = await interpretar({ pregunta: p, texto: 'vendo en mi casita', modelo: modeloQueDice({ opciones: ['casa'], confianza: 0.9 }), umbrales: U });
  assert.equal(a.accion, 'aceptar');
  const c = await interpretar({ pregunta: p, texto: 'por ahí', modelo: modeloQueDice({ opciones: ['casa'], confianza: 0.6, interpretacion_breve: 'vendes desde tu casa' }), umbrales: U });
  assert.equal(c.accion, 'confirmar');
  assert.equal(c.interpretacion, 'vendes desde tu casa');
  const r = await interpretar({ pregunta: p, texto: 'ehh', modelo: modeloQueDice({ opciones: ['casa'], confianza: 0.2 }), umbrales: U });
  assert.equal(r.accion, 'repreguntar');
});

test('duda detectada por el modelo', async () => {
  const r = await interpretar({ pregunta: P('3053'), texto: '¿qué es Bre-B?', modelo: modeloQueDice({ tipo: 'duda', confianza: 0.9 }), umbrales: U });
  assert.equal(r.accion, 'duda');
});

test('si el modelo falla o tarda, se usa la regla por texto y se confirma', async () => {
  const modeloCaido = { interpretar: async () => { throw new Error('tiempo agotado'); } };
  const r = await interpretar({ pregunta: P('3053'), texto: 'casi todo por nequi', modelo: modeloCaido, umbrales: U });
  assert.equal(r.accion, 'confirmar');
  assert.equal(r.valores.opcion_id, 'billetera');
});

test('los datos personales nunca se envían al modelo', async () => {
  let llamado = false;
  const espia = { interpretar: async () => { llamado = true; return {}; } };
  for (const [id, t] of [['3009', 'Rosa Pérez'], ['3011', '34'], ['3010', 'CC 123456789'], ['3012', 'rosa@gmail.com']]) {
    await interpretar({ pregunta: P(id), texto: t, modelo: espia, umbrales: U });
  }
  assert.equal(llamado, false);
});

test('filtro de respuestas a dudas', () => {
  assert.equal(respuestaSegura('Bre-B es el sistema de pagos inmediatos de Colombia.'), true);
  assert.equal(respuestaSegura('Esa opción suma más puntos.'), false);
  assert.equal(respuestaSegura('Te conviene responder la 1.'), false);
  assert.equal(respuestaSegura('La tasa es del 2% mensual.'), false);
});
