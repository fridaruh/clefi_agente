import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearModelo } from '../src/interpretacion/modelo.js';
import { preguntaPorId } from '../src/catalogo/preguntas.js';

const opciones = { url: 'https://ollama.test/api/chat', llave: 'x', nombre: 'm', limiteMs: 200 };
const respuestaOllama = (content) => async () => ({ ok: true, json: async () => ({ message: { content } }) });

test('interpreta la respuesta JSON del modelo y no envía datos de identificación', async () => {
  let cuerpo;
  const fetchFn = async (_url, init) => {
    cuerpo = JSON.parse(init.body);
    return respuestaOllama('{"tipo":"respuesta","opciones":["casa"],"valor":null,"confianza":0.92,"interpretacion_breve":"vendes desde tu casa"}')();
  };
  const m = crearModelo({ fetchFn, opciones });
  const r = await m.interpretar(preguntaPorId('3046'), 'en mi casita');
  assert.deepEqual(r.opciones, ['casa']);
  assert.equal(r.confianza, 0.92);
  assert.equal(cuerpo.format, 'json');
  assert.match(cuerpo.messages[0].content, /en mi casita/);
  assert.doesNotMatch(cuerpo.messages[0].content, /3001234567/);
});

test('tiempo agotado: lanza error para que el motor use la regla por texto', async () => {
  const fetchFn = (_url, init) => new Promise((_, reject) => init.signal.addEventListener('abort', () => reject(new Error('abortado'))));
  const m = crearModelo({ fetchFn, opciones });
  await assert.rejects(() => m.interpretar(preguntaPorId('3046'), 'x'));
});

test('respuesta a duda insegura o sin información se descarta', async () => {
  const insegura = crearModelo({ fetchFn: respuestaOllama('Si eliges esa opción suma más puntos.'), opciones });
  assert.equal(await insegura.responderDuda('¿qué suma más?', preguntaPorId('3053')), null);
  const sinInfo = crearModelo({ fetchFn: respuestaOllama('[SIN_INFO] No sé.'), opciones });
  assert.equal(await sinInfo.responderDuda('¿quién ganó el partido?', null), null);
  const buena = crearModelo({ fetchFn: respuestaOllama('Bre-B es el sistema de pagos inmediatos de Colombia.'), opciones });
  assert.match(await buena.responderDuda('¿qué es Bre-B?', null), /pagos inmediatos/);
});
