// Pruebas de punta a punta del flujo (PRD 16, criterio 4).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearEntorno, completarDiagnostico, perfilCon, PERFIL_VERDE } from './ayudas.js';
import { ALIADOS } from '../src/catalogo/aliados.js';

const ultimoDiag = (env) => [...env.almacen._db.diagnosticos].sort((a, b) => b.version - a.version)[0];
const respuestas = (env) => env.almacen.respuestasVigentes(ultimoDiag(env).id);

test('sin consentimiento no se pregunta nada y se guarda solo la negativa', async () => {
  const env = crearEntorno();
  await env.enviar('Hola');
  const r = await env.enviar('2');
  assert.match(r, /Sin esta autorización no podemos continuar/);
  assert.equal(ultimoDiag(env).estado, 'sin_consentimiento');
  assert.equal(env.almacen._db.respuestas.length, 0);
  assert.match(await env.enviar('2'), /Aceptas nuestra política/); // volver al inicio
});

test('con QR: el taller se asocia y no se pregunta por el formador', async () => {
  const env = crearEntorno({ talleres: [{ codigo_qr: 'TALLER-BOG-0412', formador: 'Ana', lider: 'Luis' }] });
  await env.enviar('Hola Clefi TALLER-BOG-0412');
  const r = await env.enviar('Sí, acepto');
  assert.match(r, /en qué parte del proceso estás hoy/);
  const d = ultimoDiag(env);
  assert.equal(d.origen, 'qr');
  assert.ok(d.taller_id);
});

test('sin QR: se pregunta el taller y se guarda como texto declarado', async () => {
  const env = crearEntorno();
  await env.enviar('Hola');
  assert.match(await env.enviar('1'), /Con qué formador/);
  await env.enviar('Con la profe Marta en la plaza de Kennedy');
  const d = ultimoDiag(env);
  assert.equal(d.origen, 'declarado');
  assert.equal(d.taller_declarado, 'Con la profe Marta en la plaza de Kennedy');
});

test('opciones del menú fuera de alcance registran el interés', async () => {
  const env = crearEntorno();
  await env.enviar('Hola'); await env.enviar('1'); await env.enviar('Por mi cuenta');
  const r = await env.enviar('1');
  assert.match(r, /pronto te acompañaremos/);
  assert.equal(ultimoDiag(env).menu_opcion, 'pago');
  assert.match(await env.enviar('2'), /en qué parte del proceso/);
});

test('🟢 sin detalle-requisito: resultado, enlace al aliado con más match, intención y cierre', async () => {
  const env = crearEntorno();
  const r = await completarDiagnostico(env);
  assert.match(r, /🟢 \*Listo para crédito\*: 5,00/);
  assert.match(r, /Tu perfil clasifica para crédito con Quipu y Plurall/);
  assert.match(r, /¡Tu perfil coincide con Quipu!/); // empate: Quipu por prioridad
  assert.equal(env.almacen._db.envios_enlace[0].estado, 'enlace_pendiente');
  const fin = await env.enviar('Sí');
  assert.match(fin, /Mucho éxito/);
  assert.match(fin, /escríbenos por aquí/); // por cuenta propia
  assert.equal(env.almacen._db.envios_enlace[0].intencion, 'si');
  assert.equal(ultimoDiag(env).estado, 'completo');
});

test('🟢 con URL configurada envía el enlace directamente; Plurall recuerda el mismo celular', async () => {
  const aliados = ALIADOS.map((a) => ({ ...a, url: `https://${a.id}.ejemplo/solicitud` }));
  const env = crearEntorno({ aliados: aliados.map((a) => (a.id === 'quipu' ? { ...a, prioridad: 3 } : a)) });
  const r = await completarDiagnostico(env);
  assert.match(r, /Aquí puedes presentar tu solicitud: https:\/\/plurall\.ejemplo\/solicitud/);
  assert.match(r, /mismo número de celular/);
  assert.equal(env.almacen._db.envios_enlace[0].estado, 'enviado');
});

test('🟢 con detalle-requisito del aliado: explica, pregunta si lo consigue, "No" ofrece otro aliado que aplica', async () => {
  const env = crearEntorno();
  // Vende en la calle: 4,85 (🟢). Quipu pide lugar; Plurall no. Prioridad: Plurall (0 faltantes) gana.
  // Para forzar el caso, Quipu con faltante y Plurall también con 1 faltante -> desempate Quipu.
  const r = await completarDiagnostico(env, perfilCon({ '3046': '1', '3012': 'no tengo' }));
  assert.match(r, /🟢/);
  assert.match(r, /Tu perfil está muy cerca de Quipu/);
  assert.match(r, /Lugar del negocio/);
  assert.match(await env.enviar('no'), /por qué crees que no podrías conseguirlo/);
  const r2 = await env.enviar('No tengo dónde poner un puesto fijo');
  assert.match(r2, /próxima convocatoria/);
  assert.doesNotMatch(r2, /también coincide/); // Plurall también tiene un faltante (correo)
  assert.equal(env.almacen._db.envios_enlace.length, 0);
});

test('🟢 con detalle-requisito y "Sí": envía el enlace', async () => {
  const env = crearEntorno();
  await completarDiagnostico(env, perfilCon({ '3046': '1', '3012': 'no' }));
  const r = await env.enviar('sí, este mes lo consigo');
  assert.match(r, /¡Tu perfil coincide con Quipu!/);
  assert.equal(env.almacen._db.envios_enlace[0].aliado_id, 'quipu');
});

test('después del enlace "No": razón, "otra entidad" ofrece el otro aliado', async () => {
  const env = crearEntorno();
  await completarDiagnostico(env);
  assert.match(await env.enviar('no'), /Quiero ver otra entidad/);
  const r = await env.enviar('5');
  assert.match(r, /también coincide con Plurall/);
  assert.equal(env.almacen._db.envios_enlace[0].razon_no, 'otra_entidad');
  assert.match(await env.enviar('si'), /¡Tu perfil coincide con Plurall!/);
});

test('después del enlace "No" con asesor: queda marcado para asesoría 1:1', async () => {
  const env = crearEntorno();
  await completarDiagnostico(env);
  await env.enviar('no');
  assert.match(await env.enviar('7'), /asesoría 1:1/);
  assert.equal(ultimoDiag(env).requiere_asesoria, true);
});

const AMARILLO = perfilCon({ '3046': '1', '3053': '1', '3058': '7', '3049': '3' });

test('🟡 Ruta 2 completa con Sí en cada paso termina en enlace', async () => {
  const env = crearEntorno();
  const r = await completarDiagnostico(env, AMARILLO);
  assert.match(r, /🟡 \*Requiere acompañamiento\*/);
  assert.match(r, /nos hace falta ajustar 4 detalles/);
  const exp = await env.enviar('Sí');
  assert.match(exp, /\*Deuda atrasada\*/);
  assert.doesNotMatch(exp, /https?:\/\//); // no inventa enlaces
  assert.match(exp, /¿Te es posible conseguir estos detalles este mes\?/);
  assert.match(await env.enviar('si'), /¿Quieres que te presentemos/);
  assert.match(await env.enviar('si'), /¡Tu perfil coincide con Plurall!/);
  const r2 = env.almacen._db.ruta2[0];
  assert.equal(r2.acepta_conversar, true);
  assert.equal(r2.puede_conseguir, true);
  assert.equal(r2.quiere_presentacion, true);
});

test('🟡 Ruta 2: "No" a conversar cierra con invitación', async () => {
  const env = crearEntorno();
  await completarDiagnostico(env, AMARILLO);
  const r = await env.enviar('2');
  assert.match(r, /próxima convocatoria/);
  assert.match(r, /Finalizar el chat/);
  assert.equal(env.almacen._db.ruta2[0].acepta_conversar, false);
});

test('🟡 Ruta 2: "No" en la verificación pide la razón y cierra', async () => {
  const env = crearEntorno();
  await completarDiagnostico(env, AMARILLO);
  await env.enviar('si');
  assert.match(await env.enviar('no'), /por qué crees que no podrías conseguirlos/);
  assert.match(await env.enviar('Porque no me alcanza la plata'), /próxima convocatoria/);
  assert.equal(env.almacen._db.ruta2[0].razon, 'Porque no me alcanza la plata');
  assert.equal(env.almacen._db.envios_enlace.length, 0);
});

test('🟡 Ruta 2: "No" a la presentación pide la razón y cierra', async () => {
  const env = crearEntorno();
  await completarDiagnostico(env, AMARILLO);
  await env.enviar('si'); await env.enviar('si');
  assert.match(await env.enviar('no'), /por qué no/);
  await env.enviar('Prefiero esperar');
  assert.equal(env.almacen._db.ruta2[0].quiere_presentacion, false);
  assert.equal(env.almacen._db.envios_enlace.length, 0);
});

test('🟡 sin detalles y con aliado que aplica se trata como Ruta 1', async () => {
  const env = crearEntorno();
  // Puntajes medios sin ningún 1: 3,9 aprox.
  const r = await completarDiagnostico(env, perfilCon({ '3052': '3', '3049': '1', '3055': '2', '3064': '2', '3058': '1', '3056': '2', '3057': '3', '3059': '2', '3065': '3' }));
  assert.match(r, /🟡/);
  assert.match(r, /¡Tu perfil coincide con Quipu!/);
});

test('🔴 no apto: sin ruta 2 ni enlace', async () => {
  const env = crearEntorno();
  const r = await completarDiagnostico(env, perfilCon({ '3052': '4', '3049': '3', '3055': '1', '3046': '1', '3064': '3', '3058': '7', '3053': '1' }));
  assert.match(r, /🔴 \*No apto actualmente\*/);
  assert.match(r, /próxima convocatoria/);
  assert.match(r, /Finalizar el chat/);
  assert.equal(env.almacen._db.match_aliados.length, 0);
  assert.equal(env.almacen._db.envios_enlace.length, 0);
});

test('menor de edad: resultado y agradecimiento, sin aliados', async () => {
  const env = crearEntorno();
  const r = await completarDiagnostico(env, perfilCon({ '3011': '16' }));
  assert.match(r, /🟢/);
  assert.match(r, /Gracias por participar/);
  assert.doesNotMatch(r, /Quipu|Plurall/);
  assert.equal(env.almacen._db.match_aliados.length, 0);
  assert.equal(env.almacen._db.resultados[0].es_menor, true);
});

test('repetición: nueva versión y nadie recibe dos veces el enlace del mismo aliado', async () => {
  const env = crearEntorno();
  await completarDiagnostico(env);
  await env.enviar('si'); // va a solicitar Quipu
  assert.match(await env.enviar('2'), /en qué parte del proceso/); // volver al inicio
  let r = await env.enviar('3');
  for (const [, v] of PERFIL_VERDE) r = await env.enviar(v);
  assert.equal(ultimoDiag(env).version, 2);
  assert.match(r, /¡Tu perfil coincide con Plurall!/); // Quipu excluido
  await env.enviar('si'); await env.enviar('2'); await env.enviar('3');
  for (const [, v] of PERFIL_VERDE) r = await env.enviar(v);
  assert.match(r, /Ya te habíamos compartido/);
  const envios = env.almacen._db.envios_enlace;
  assert.equal(envios.length, 2);
  assert.equal(new Set(envios.map((e) => e.aliado_id)).size, 2);
});

test('mensajes duplicados no se registran dos veces (idempotencia)', async () => {
  const env = crearEntorno();
  const m = { telefono: '573009998877', texto: 'Hola', mensaje_id: 'wamid.1' };
  const a = await env.motor.procesarMensaje(m);
  const b = await env.motor.procesarMensaje(m);
  assert.deepEqual(a, b);
  assert.equal(env.almacen._db.mensajes_log.filter((x) => x.direccion === 'entrada').length, 1);
});

test('audios y stickers: responde que solo lee texto y repite la pregunta', async () => {
  const env = crearEntorno();
  await env.enviar('Hola'); await env.enviar('1'); await env.enviar('Por mi cuenta'); await env.enviar('3');
  const r = await env.motor.procesarMensaje({ telefono: '573001234567', tipo: 'audio', mensaje_id: 'a1' });
  assert.match(r.mensajes[0].texto, /solo puedo leer mensajes de texto/);
  assert.match(r.mensajes[1].texto, /nombre completo/);
});

test('2 repreguntas y al tercer intento se guarda N/A', async () => {
  const env = crearEntorno();
  await env.enviar('Hola'); await env.enviar('1'); await env.enviar('Por mi cuenta'); await env.enviar('3');
  for (const [, v] of PERFIL_VERDE.slice(0, 9)) await env.enviar(v); // hasta #3045
  assert.match(await env.enviar('mmm'), /No logré entenderte/);
  assert.match(await env.enviar('jaja'), /No logré entenderte/);
  assert.match(await env.enviar('xyz'), /antigüedad de tu negocio/);
  assert.equal((await respuestas(env))['3046'].opcion_id, 'NA');
});

test('confianza media: confirma en una línea', async () => {
  const modelo = {
    interpretar: async () => ({ tipo: 'respuesta', opciones: ['casa'], valor: null, confianza: 0.6, interpretacion_breve: 'vendes desde tu casa' }),
    responderDuda: async () => null, clasificar: async () => ({ opcion: null, confianza: 0 }),
  };
  const env = crearEntorno({ modelo });
  await env.enviar('Hola'); await env.enviar('1'); await env.enviar('Por mi cuenta'); await env.enviar('3');
  for (const [, v] of PERFIL_VERDE.slice(0, 9)) await env.enviar(v);
  assert.match(await env.enviar('pues en la casita'), /Entiendo que vendes desde tu casa, ¿es así\?/);
  assert.match(await env.enviar('sí'), /antigüedad/);
  assert.equal((await respuestas(env))['3046'].opcion_id, 'casa');
});

test('duda a mitad del flujo: responde y repite la pregunta pendiente sin contar intento', async () => {
  const modelo = {
    interpretar: async () => ({ tipo: 'duda', opciones: [], valor: null, confianza: 0.9, interpretacion_breve: '' }),
    responderDuda: async () => 'Bre-B es el sistema de pagos inmediatos de Colombia.',
    clasificar: async () => ({ opcion: null, confianza: 0 }),
  };
  const env = crearEntorno({ modelo });
  await env.enviar('Hola'); await env.enviar('1'); await env.enviar('Por mi cuenta'); await env.enviar('3');
  for (const [, v] of PERFIL_VERDE.slice(0, 19)) await env.enviar(v); // hasta #3052
  const r = await env.enviar('¿qué es Bre-B?');
  assert.match(r, /sistema de pagos inmediatos/);
  assert.match(r, /cuál es la opción que más usas/i);
  assert.equal(ultimoDiag(env).intentos_pregunta_actual, 0);
});

test('#3053 con dos medios sin combinación exacta: pregunta cuál usa más', async () => {
  const env = crearEntorno();
  await env.enviar('Hola'); await env.enviar('1'); await env.enviar('Por mi cuenta'); await env.enviar('3');
  for (const [, v] of PERFIL_VERDE.slice(0, 19)) await env.enviar(v);
  assert.match(await env.enviar('1 y 3'), /¿Cuál es la que más usas/);
  assert.match(await env.enviar('2'), /soportes/); // 2 = Billetera digital en la sublista
  assert.equal((await respuestas(env))['3053'].opcion_id, 'billetera');
});

test('día suave mayor que día bueno: confirma una vez', async () => {
  const env = crearEntorno();
  await env.enviar('Hola'); await env.enviar('1'); await env.enviar('Por mi cuenta'); await env.enviar('3');
  for (const [, v] of PERFIL_VERDE.slice(0, 17)) await env.enviar(v); // hasta #3050 (300 mil)
  assert.match(await env.enviar('500 mil'), /¿Es correcto\?/);
  assert.match(await env.enviar('no'), /cuéntame de nuevo/);
  assert.match(await env.enviar('50 mil'), /cuánta plata se te va/);
  assert.equal((await respuestas(env))['3051'].valor_numerico, 50000);
});

test('sin ventas tras 3 intentos: se vuelve a pedir el dato antes de calcular', async () => {
  const env = crearEntorno();
  const perfil = perfilCon({});
  await env.enviar('Hola'); await env.enviar('1'); await env.enviar('Por mi cuenta'); await env.enviar('3');
  for (const [id, v] of perfil) {
    if (id === '3050') { await env.enviar('no sé'); await env.enviar('ni idea'); await env.enviar('mmm'); continue; }
    await env.enviar(v);
  }
  const r = await env.almacen.respuestasVigentes(ultimoDiag(env).id);
  assert.equal(r['3050'].opcion_id, 'NA');
  assert.equal(ultimoDiag(env).pregunta_actual, '3050');
  const fin = await env.enviar('250000');
  assert.match(fin, /Tu diagnóstico de Bienestar Financiero/);
});

test('retoma donde iba y, tras 7 días sin actividad, empieza una nueva versión', async () => {
  const env = crearEntorno();
  await env.enviar('Hola'); await env.enviar('1'); await env.enviar('Por mi cuenta'); await env.enviar('3');
  await env.enviar('Rosa Pérez');
  env.avanzarDias(1);
  assert.match(await env.enviar('Hola'), /Sigamos donde íbamos/);
  env.avanzarDias(8);
  const r = await env.enviar('Hola');
  assert.match(r, /Hola de nuevo/);
  const diags = env.almacen._db.diagnosticos;
  assert.equal(diags.length, 2);
  assert.equal(diags[0].estado, 'abandonado');
});

test('respuestas inválidas de datos personales: edad no creíble y correo dudoso', async () => {
  const env = crearEntorno();
  await env.enviar('Hola'); await env.enviar('1'); await env.enviar('Por mi cuenta'); await env.enviar('3');
  await env.enviar('Rosa Pérez');
  assert.match(await env.enviar('3'), /confirmas tu edad/);
  await env.enviar('45');
  await env.enviar('CC 52123456');
  assert.match(await env.enviar('rosa@gmial.com'), /Entiendo que tu correo es rosa@gmial.com/);
});
