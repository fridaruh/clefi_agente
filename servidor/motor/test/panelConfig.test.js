// Configuración desde las tablas del panel: requisitos, contenidos y plantilla publicada (PRD del panel 6.8 y 10.1).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluarAliado, compilarRequisitos, REQUISITOS } from '../src/dominio/aliados.js';
import { ALIADOS } from '../src/catalogo/aliados.js';
import { DETALLES, contenidosDesdeFilas, contenidoDetalle, textoDetalle } from '../src/catalogo/detalles.js';
import { preguntaPorId } from '../src/catalogo/preguntas.js';
import {
  renderizarPlantilla, variablesResultado, fechaBogota, textoCambio, mensajeDesdePlantilla, VARIABLES_PLANTILLA,
} from '../src/flujo/plantillaPublicada.js';
import { reglasVersionDe, REGLAS_VERSION_POR_DEFECTO } from '../src/flujo/motor.js';
import { leerSemillaPanel } from './datos/semillaPanel.js';
import { crearEntorno, completarDiagnostico, perfilCon, PERFIL_VERDE } from './ayudas.js';

const SEMILLA = leerSemillaPanel();
const opcionesDe = (id) => [...preguntaPorId(id).opciones.map((o) => o.id), 'NA', undefined];

// Generador determinista (sin Math.random) para recorrer muchos perfiles.
function* perfilesVariados(n) {
  let s = 7;
  const azar = (lista) => { s = (s * 1103515245 + 12345) % 2147483648; return lista[s % lista.length]; };
  for (let i = 0; i < n; i += 1) {
    yield {
      telefono: azar(['3001234567', '', null]),
      edad: azar([null, 15, 17, 18, 30, 70]),
      tipo_documento: azar(['CC', 'CE', 'PPT', null]),
      correo: azar(['a@b.co', null, '']),
      bueno: azar([null, 0, 100000]),
      suave: azar([null, 0, 50000]),
      capacidad: azar([null, 0, -10, 450000]),
      opciones: Object.fromEntries(['3040', '3046', '3053', '3055', '3064'].map((id) => [id, azar(opcionesDe(id))]).filter(([, v]) => v)),
    };
  }
}

// ---------------------------------------------------------------- requisitos

test('requisitos: la semilla de la migración trae las mismas claves y el mismo orden que el código', () => {
  const tabla = compilarRequisitos(SEMILLA.requisitos);
  for (const aliado of ALIADOS) {
    assert.deepEqual(tabla[aliado.id].reglas.map(([clave]) => clave), REQUISITOS[aliado.id].map(([clave]) => clave));
  }
});

test('requisitos: con las filas sembradas, evaluarAliado da lo mismo que las reglas del código (600 perfiles)', () => {
  const tabla = compilarRequisitos(SEMILLA.requisitos);
  let conFaltantes = 0;
  for (const perfil of perfilesVariados(600)) {
    for (const aliado of ALIADOS) {
      const codigo = evaluarAliado(aliado, perfil);
      const desdeTabla = evaluarAliado(aliado, perfil, tabla[aliado.id]);
      assert.deepEqual(desdeTabla, codigo, `${aliado.id} ${JSON.stringify(perfil)}`);
      if (codigo.n_faltantes) conFaltantes += 1;
    }
  }
  assert.ok(conFaltantes > 100); // la muestra sí cubre casos con faltantes
});

test('requisitos: nombre_persona cambia el nombre del faltante; un requisito inactivo deja de contarse', () => {
  const filas = SEMILLA.requisitos.map((f) => {
    if (f.id === 'quipu_lugar') return { ...f, nombre_persona: 'Sitio fijo para vender' };
    if (f.id === 'quipu_medio_pago') return { ...f, activo: false };
    return f;
  });
  const tabla = compilarRequisitos(filas);
  const perfil = { edad: 30, capacidad: 1000, opciones: { 3046: 'calle', 3053: 'efectivo', 3055: 'mas_1a', 3064: 'no_cambio' } };
  const m = evaluarAliado(ALIADOS[0], perfil, tabla.quipu);
  assert.deepEqual(m.faltantes, ['lugar']);
  assert.equal(m.mensaje, '🟡 Le falta 1 requisito (Sitio fijo para vender).');
});

test('requisitos: sin filas para un aliado, o con una fila que no se entiende, se usan las reglas del código', () => {
  const avisos = [];
  const soloQuipu = compilarRequisitos(SEMILLA.requisitos.filter((f) => f.aliado_id === 'quipu'));
  assert.equal(soloQuipu.plurall, undefined);
  const rara = compilarRequisitos([...SEMILLA.requisitos, { id: 'x', aliado_id: 'plurall', clave: 'x', orden: 99, activo: true, regla_especial: 'inventada' }], (m) => avisos.push(m));
  assert.equal(rara.plurall, undefined);
  assert.ok(rara.quipu);
  assert.match(avisos[0], /no se puede interpretar/);
  const perfil = { edad: 30, tipo_documento: 'CE', telefono: '3', correo: 'a@b.co', bueno: 1, capacidad: 1, opciones: {} };
  assert.deepEqual(evaluarAliado(ALIADOS[1], perfil, rara.plurall), evaluarAliado(ALIADOS[1], perfil));
});

// ---------------------------------------------------------------- contenidos

test('contenidos: con la semilla, nombre y texto de cada detalle son idénticos a los del código', () => {
  const tabla = contenidosDesdeFilas(SEMILLA.contenidos);
  assert.equal(Object.keys(tabla).length, Object.keys(DETALLES).length);
  for (const [clave, d] of Object.entries(DETALLES)) {
    assert.deepEqual(contenidoDetalle(clave, tabla), { nombre: d.nombre, explicacion: d.explicacion, enlace: null }, clave);
    assert.equal(textoDetalle(clave, tabla), d.explicacion);
  }
});

test('contenidos: une qué es, por qué importa y cómo conseguirlo; agrega el enlace; si falta el detalle usa el código', () => {
  const tabla = contenidosDesdeFilas([
    { detalle_id: 'rut', nombre_persona: 'Tu RUT', que_es: 'Es tu registro ante la DIAN.', por_que_importa: '  ', como_conseguirlo: 'Sácalo gratis.', enlace: 'https://dian.gov.co/rut', activo: true },
    { detalle_id: 'mora', nombre_persona: 'Mora', que_es: '', por_que_importa: 'x', como_conseguirlo: 'y', enlace: null, activo: false },
  ]);
  assert.equal(contenidoDetalle('rut', tabla).nombre, 'Tu RUT');
  assert.equal(textoDetalle('rut', tabla), 'Es tu registro ante la DIAN. Sácalo gratis.\n👉 Más información: https://dian.gov.co/rut');
  assert.equal(textoDetalle('mora', tabla), DETALLES.mora.explicacion); // inactivo -> código
  assert.equal(contenidoDetalle('margen', tabla).nombre, DETALLES.margen.nombre);
});

test('contenidos en la conversación: la Ruta 2 usa el texto y el enlace de la tabla', async () => {
  const env = crearEntorno();
  const filas = SEMILLA.contenidos.map((c) => (c.detalle_id === 'rut'
    ? { ...c, nombre_persona: 'RUT del negocio', que_es: 'Es el registro de tu negocio.', enlace: 'https://ejemplo.gov.co/rut' } : c));
  env.motor.recargar({ contenidos: filas });
  const r = await completarDiagnostico(env, perfilCon({ '3057': '2', '3053': '1', '3049': '1', '3052': '3' }));
  assert.match(r, /📌 RUT del negocio/);
  const detalle = await env.enviar('1');
  assert.match(detalle, /📌 \*RUT del negocio\*\nEs el registro de tu negocio\. El RUT es gratis/);
  assert.match(detalle, /👉 Más información: https:\/\/ejemplo\.gov\.co\/rut/);
});

// ---------------------------------------------------------------- plantilla: render

test('plantilla: variables con espacios, variable desconocida vacía con aviso, párrafos vacíos eliminados', () => {
  const avisos = [];
  const cuerpo = 'Hola {{ nombre }}!\n\n{{capacidad}}\n\n{{inventada}}\n\n\n\nTu puntaje: {{puntaje}}\r\n\r\n{{aliados_aplica}}\n \nFin';
  const t = renderizarPlantilla(cuerpo, { nombre: 'Rosa', capacidad: '', puntaje: '4,10', aliados_aplica: '' }, { avisar: (m) => avisos.push(m) });
  assert.equal(t, 'Hola Rosa!\n\nTu puntaje: 4,10\n\nFin');
  assert.equal(avisos.length, 1);
  assert.match(avisos[0], /\{\{inventada\}\}/);
});

test('plantilla: colapsa 3 o más saltos, no reemplaza dos veces y falla si queda vacía', () => {
  assert.equal(renderizarPlantilla('A\n\n\n\nB\n{{x}}', { x: '{{nombre}}' }), 'A\n\nB\n{{nombre}}');
  assert.equal(renderizarPlantilla('línea 1\n{{vacia}}\nlínea 3', { vacia: '' }), 'línea 1\n\nlínea 3');
  assert.throws(() => renderizarPlantilla('{{capacidad}}\n\n{{x}}', { capacidad: '' }));
});

test('plantilla: fecha en Bogotá y cambio frente a la versión anterior', () => {
  assert.equal(fechaBogota(new Date('2026-12-10T03:00:00Z')), '9 de diciembre de 2026');
  assert.equal(fechaBogota(new Date('2027-01-01T05:00:00Z')), '1 de enero de 2027');
  assert.equal(textoCambio(3.2, 4.1), 'Subiste de 3,20 a 4,10');
  assert.equal(textoCambio(4.1, 3.2), 'Bajaste de 4,10 a 3,20');
  assert.equal(textoCambio(3.2, 3.2), 'Te mantuviste en 3,20');
  assert.equal(textoCambio(undefined, 3.2), '');
});

const RESULTADO = {
  p_costos: 5, p_historial: 3.5, p_estabilidad: 4, p_ingresos: 1, p_documentacion: 2.33, p_mora: 5,
  puntaje_final: 3.79, banda: 'amarillo', capacidad_mensual: 150000, detalles: ['rut', 'pagos_digitales'],
};
const RESPUESTAS = {
  3009: { valor_texto: 'MARIA JOSE PEREZ' }, 3045: { opcion_id: 'NA' }, 3047: { opcion_id: preguntaPorId('3047').opciones[0].id },
  3048: { valor_texto: 'Una nevera' },
};

test('plantilla: todas las variables del contrato', () => {
  const v = variablesResultado({
    respuestas: RESPUESTAS, resultado: RESULTADO, aliadosQueAplican: ['Quipu', 'Plurall'], siguientePaso: 'Sigue esto',
    resultadoAnterior: { puntaje_final: 3.2 }, fecha: new Date('2026-12-09T15:00:00Z'),
    taller: { codigo_qr: 'TALLER-BOG-0412', formador: 'Ana' }, incluyeCapacidad: true,
  });
  assert.deepEqual(Object.keys(v).sort(), [...VARIABLES_PLANTILLA].sort());
  assert.equal(v.nombre, 'Maria');
  assert.equal(v.actividad, 'Sin dato');
  assert.ok(v.proposito && v.proposito !== 'Sin dato');
  assert.equal(v.detalle_inversion, 'Una nevera');
  assert.equal(v.semaforo, '🟡 Requiere acompañamiento');
  assert.equal(v.puntaje, '3,79');
  assert.equal(v.dim_documentacion, '2,33');
  assert.equal(v.dim_ingresos, '1,00');
  assert.equal(v.detalles, '📌 RUT\n📌 Pagos digitales');
  assert.equal(v.n_detalles, '2');
  assert.equal(v.capacidad, '💰 Lo que le queda a tu negocio en el mes (estimado): $150.000. Compáralo con tus registros y con las obligaciones que ya tienes.');
  assert.equal(v.aliados_aplica, '🤝 Tu perfil clasifica para crédito con Quipu y Plurall.');
  assert.equal(v.siguiente_paso, 'Sigue esto');
  assert.equal(v.cambio_vs_anterior, 'Subiste de 3,20 a 3,79');
  assert.equal(v.fecha, '9 de diciembre de 2026');
  assert.equal(v.taller, 'TALLER-BOG-0412');
  assert.equal(v.formador, 'Ana');

  const sinNada = variablesResultado({ respuestas: {}, resultado: { ...RESULTADO, banda: 'verde', detalles: [] } });
  assert.equal(sinNada.detalles, '✅ No encontramos detalles en rojo.');
  assert.equal(sinNada.capacidad, ''); // incluye_capacidad = false
  assert.equal(sinNada.aliados_aplica, '');
  assert.equal(sinNada.cambio_vs_anterior, '');
  assert.equal(sinNada.taller, '');
  assert.equal(sinNada.semaforo, '🟢 Listo para crédito');
  assert.equal(sinNada.proposito, 'Sin dato');
});

test('plantilla: {{capacidad}} solo sale si la plantilla tiene incluye_capacidad', () => {
  const datos = { respuestas: RESPUESTAS, resultado: RESULTADO };
  const cuerpo = '{{nombre}}\n\n{{capacidad}}\n\n{{semaforo}}';
  assert.equal(mensajeDesdePlantilla({ cuerpo_texto: cuerpo, incluye_capacidad: false }, datos), 'Maria\n\n🟡 Requiere acompañamiento');
  assert.match(mensajeDesdePlantilla({ cuerpo_texto: cuerpo, incluye_capacidad: true }, datos), /💰 Lo que le queda/);
});

// ---------------------------------------------------------------- plantilla en la conversación

const PLANTILLA = {
  version: 3, estado: 'publicada', incluye_capacidad: false,
  cuerpo_texto: '*Resultado de {{nombre}}* ({{fecha}})\n\n{{semaforo}}: {{puntaje}}\n\n{{cambio_vs_anterior}}\n\n{{detalles}}\n\n{{aliados_aplica}}\n\n{{siguiente_paso}}',
};

test('plantilla publicada: reemplaza el mensaje de resultado y los mensajes de la ruta siguen igual', async () => {
  const env = crearEntorno();
  env.motor.recargar({ plantilla: PLANTILLA });
  const r = await completarDiagnostico(env);
  const [resultado, enlace] = r.split('\n---\n');
  assert.equal(resultado, '*Resultado de Maria* (1 de diciembre de 2026)\n\n🟢 Listo para crédito: 5,00\n\n✅ No encontramos detalles en rojo.\n\n🤝 Tu perfil clasifica para crédito con Quipu y Plurall.\n\nAhora te cuento cómo seguir con tu solicitud 👇');
  assert.match(enlace, /¡Tu perfil coincide con Quipu!/);
  assert.doesNotMatch(r, /Tu diagnóstico de Bienestar Financiero/);
});

test('plantilla publicada: siguiente paso de Ruta 2, cierre rojo y cambio frente al diagnóstico anterior', async () => {
  const env = crearEntorno();
  env.motor.recargar({ plantilla: PLANTILLA });
  const amarillo = await completarDiagnostico(env, perfilCon({ '3057': '2', '3053': '1', '3049': '1', '3052': '3' }));
  assert.match(amarillo, /Ahora te cuento qué podemos ajustar juntos 👇\n---\n¡Gracias por completar la información/);
  await env.enviar('2'); // no quiere conversar -> cierre
  await env.enviar('2'); // volver al inicio: nueva versión
  let segundo = await env.enviar('3');
  for (const [, respuesta] of PERFIL_VERDE) segundo = await env.enviar(respuesta);
  assert.match(segundo, /Subiste de \d,\d\d a 5,00/);

  const rojo = crearEntorno();
  rojo.motor.recargar({ plantilla: PLANTILLA });
  const malo = { '3052': '4', '3049': '3', '3055': '1', '3046': '1', '3064': '3', '3058': '7', '3053': '1' };
  const r = await completarDiagnostico(rojo, perfilCon(malo));
  assert.match(r, /🔴 No apto actualmente/);
  assert.match(r, /Ahora te cuento cómo seguimos 👇\n---\nPor ahora tu negocio todavía no cumple/);
});

test('plantilla publicada con error al armarse: se usa el mensaje de siempre', async () => {
  const env = crearEntorno();
  env.motor.recargar({ plantilla: { version: 9, estado: 'publicada', cuerpo_texto: '{{inventada}}' } });
  const r = await completarDiagnostico(env);
  assert.match(r, /📊 \*Tu diagnóstico de Bienestar Financiero\*, Maria/);
});

test('tablas vacías: la conversación es idéntica a la de siempre', async () => {
  const perfiles = [PERFIL_VERDE, perfilCon({ '3057': '2', '3053': '1', '3049': '1', '3052': '3' }), perfilCon({ '3046': '1', '3012': 'no tengo' })];
  for (const perfil of perfiles) {
    const base = crearEntorno();
    const vacias = crearEntorno();
    vacias.motor.recargar({ requisitos: [], contenidos: [], plantilla: null });
    assert.equal(await completarDiagnostico(vacias, perfil), await completarDiagnostico(base, perfil));
    assert.equal(await vacias.enviar('1'), await base.enviar('1'));
  }
});

test('tablas con la semilla: la conversación es idéntica a la de siempre', async () => {
  const perfiles = [PERFIL_VERDE, perfilCon({ '3057': '2', '3053': '1', '3049': '1', '3052': '3' }), perfilCon({ '3046': '1', '3012': 'no tengo' })];
  for (const perfil of perfiles) {
    const base = crearEntorno();
    const sembrada = crearEntorno();
    sembrada.motor.recargar({ requisitos: SEMILLA.requisitos, contenidos: SEMILLA.contenidos, plantilla: null });
    assert.equal(await completarDiagnostico(sembrada, perfil), await completarDiagnostico(base, perfil));
    assert.equal(await sembrada.enviar('1'), await base.enviar('1'));
    assert.deepEqual(sembrada.almacen._db.match_aliados.map(({ diagnostico_id, ...m }) => m), // eslint-disable-line no-unused-vars
      base.almacen._db.match_aliados.map(({ diagnostico_id, ...m }) => m)); // eslint-disable-line no-unused-vars
  }
});

// ---------------------------------------------------------------- reglas_version

test('reglas_version: la mayor entre las preguntas activas, o la de siempre si ninguna tiene', async () => {
  assert.equal(reglasVersionDe([{ id: '1' }, { id: '2' }]), REGLAS_VERSION_POR_DEFECTO);
  assert.equal(reglasVersionDe([{ reglas_version: '2026-12-15' }, { reglas_version: '2027-01-02' }, {}]), '2027-01-02');

  const env = crearEntorno();
  await completarDiagnostico(env);
  assert.equal(env.almacen._db.resultados[0].reglas_version, REGLAS_VERSION_POR_DEFECTO);
});
