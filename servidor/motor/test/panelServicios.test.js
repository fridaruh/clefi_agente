// Consumo del modelo, revisión del canal y rutas del panel (PRD del panel 6.8).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { crearModelo } from '../src/interpretacion/modelo.js';
import { crearRegistroUso } from '../src/interpretacion/usoModelo.js';
import { crearRevisorCanal, debeAlertar, interpretarEstado } from '../src/canal/revisarCanal.js';
import { construirApp, crearLimitadorEnvios, validarInvitacion } from '../src/servidor.js';
import { crearAlmacenMemoria } from '../src/almacen/memoria.js';
import { modeloNulo } from '../src/interpretacion/modelo.js';
import { crearEntorno, completarDiagnostico, PERFIL_VERDE, CONFIG_PRUEBA, LOG_SILENCIOSO } from './ayudas.js';

const OPCIONES_MODELO = { url: 'https://ollama.test/api/chat', llave: 'x', nombre: 'modelo-prueba', limiteMs: 500 };
const esperarUnTurno = () => new Promise((r) => setImmediate(r));

/** Ollama simulado: responde según la tarea y reporta tokens. */
function ollamaFalso({ fallar = false } = {}) {
  return async (_url, init) => {
    if (fallar) return { ok: false, status: 500, json: async () => ({}) };
    const prompt = JSON.parse(init.body).messages[0].content;
    let content = '{"tipo":"otro","opciones":[],"valor":null,"confianza":0}';
    if (prompt.includes('¿Por qué no vas a solicitar')) content = '{"opcion":"plazo","confianza":0.9}';
    else if (prompt.includes('¿En qué parte del proceso')) content = '{"opcion":"diagnostico","confianza":0.95}';
    return { ok: true, json: async () => ({ message: { content }, prompt_eval_count: 120, eval_count: 15 }) };
  };
}

function entornoConUso({ fallarModelo = false, almacenRoto = null } = {}) {
  let env;
  const almacenUso = { registrarUsoModelo: (fila) => (almacenRoto ? almacenRoto(fila) : env.almacen.registrarUsoModelo(fila)) };
  const modelo = crearModelo({
    fetchFn: ollamaFalso({ fallar: fallarModelo }), opciones: OPCIONES_MODELO,
    registrarUso: crearRegistroUso({ almacen: almacenUso, log: LOG_SILENCIOSO }),
  });
  env = crearEntorno({ modelo });
  return env;
}

// ---------------------------------------------------------------- uso_modelo

test('uso_modelo: cada llamada al modelo deja una fila con tokens, tarea y diagnóstico, sin texto', async () => {
  const env = entornoConUso();
  await env.enviar('Hola'); await env.enviar('1'); await env.enviar('Por mi cuenta');
  const r = await env.enviar('quiero saber cómo me fue');
  assert.match(r, /nombre/i); // el modelo eligió "ver mi diagnóstico"
  await esperarUnTurno();
  const filas = env.almacen._db.uso_modelo;
  assert.equal(filas.length, 1);
  const diag = env.almacen._db.diagnosticos[0];
  const { id, creado_en, ...fila } = filas[0]; // eslint-disable-line no-unused-vars
  assert.deepEqual(fila, {
    diagnostico_id: diag.id, tarea: 'otra', modelo: 'modelo-prueba', tokens_entrada: 120, tokens_salida: 15,
    duracion_ms: fila.duracion_ms, ok: true,
  });
  assert.equal(typeof fila.duracion_ms, 'number');
});

test('uso_modelo: la razón del "No" se registra como clasificar_razon', async () => {
  const env = entornoConUso();
  await completarDiagnostico(env);
  await env.enviar('No');
  assert.match(await env.enviar('es que el tiempo para pagar no me sirve'), /Gracias por contarnos/);
  await esperarUnTurno();
  assert.equal(env.almacen._db.envios_enlace[0].razon_no, 'plazo');
  const tareas = env.almacen._db.uso_modelo.map((f) => f.tarea);
  assert.ok(tareas.includes('clasificar_razon'));
  for (const f of env.almacen._db.uso_modelo) {
    assert.ok(['interpretar', 'duda', 'clasificar_razon', 'otra'].includes(f.tarea));
    assert.ok(f.diagnostico_id);
  }
});

test('uso_modelo: si el modelo falla se registra ok=false y la conversación sigue con reglas', async () => {
  const env = entornoConUso({ fallarModelo: true });
  await env.enviar('Hola'); await env.enviar('1'); await env.enviar('Por mi cuenta');
  assert.match(await env.enviar('quiero saber cómo me fue'), /Escribe el número de la opción/);
  await esperarUnTurno();
  assert.equal(env.almacen._db.uso_modelo[0].ok, false);
  assert.equal(env.almacen._db.uso_modelo[0].tokens_entrada, 0);
});

test('uso_modelo: si guardar el registro falla (o lanza), la conversación no se entera', async () => {
  const base = entornoConUso();
  const salidaBase = await completarDiagnostico(base);
  for (const roto of [() => { throw new Error('sin tabla'); }, async () => { throw new Error('sin red'); }]) {
    const env = entornoConUso({ almacenRoto: roto });
    assert.equal(await completarDiagnostico(env), salidaBase);
    await env.enviar('Hola'); // otro mensaje después de la falla
  }
  await esperarUnTurno();
});

// ---------------------------------------------------------------- canal

test('canal: interpretación de la respuesta de OpenClaw', () => {
  assert.equal(interpretarEstado(true, { connected: true }), true);
  assert.equal(interpretarEstado(true, { estado: 'conectado' }), true);
  assert.equal(interpretarEstado(true, { estado: 'open' }), true);
  assert.equal(interpretarEstado(true, { estado: 'close' }), false);
  assert.equal(interpretarEstado(true, null), false);
  assert.equal(interpretarEstado(false, { connected: true }), false);
});

test('canal: alerta solo en la segunda falla seguida', () => {
  const ok = { conectado: true };
  const mal = { conectado: false };
  assert.equal(debeAlertar([mal]), false);
  assert.equal(debeAlertar([mal, ok]), false);
  assert.equal(debeAlertar([mal, mal]), true);
  assert.equal(debeAlertar([mal, mal, ok]), true);
  assert.equal(debeAlertar([mal, mal, mal]), false); // ya se avisó en esta racha
});

function canalSimulado(estados, { resend = true } = {}) {
  const almacen = crearAlmacenMemoria({ equipo: [
    { user_id: 'a1', nombre: 'Ana', correo: 'ana@clefi.co', rol: 'admin', activo: true },
    { user_id: 'a2', nombre: 'Leo', correo: 'leo@clefi.co', rol: 'admin', activo: false },
    { user_id: 'a3', nombre: 'Eva', correo: 'eva@clefi.co', rol: 'analista', activo: true },
  ] });
  const correos = [];
  const avisos = [];
  let i = 0;
  const fetchFn = async (url, init) => {
    if (url === 'https://api.resend.com/emails') { correos.push(JSON.parse(init.body)); return { ok: true, json: async () => ({}) }; }
    const e = estados[i++];
    if (e === 'caido') throw new Error('ECONNREFUSED');
    return { ok: e !== 500, status: e === 500 ? 500 : 200, json: async () => (typeof e === 'object' ? e : {}) };
  };
  const config = {
    openclawEstadoUrl: 'https://openclaw.test/estado', openclawEstadoToken: 't',
    resendApiKey: resend ? 're_prueba' : '', alertaRemitente: resend ? 'Alertas <a@clefi.co>' : '',
  };
  const revisor = crearRevisorCanal({ almacen, config, fetchFn, log: { info: () => {}, error: (m) => avisos.push(m) } });
  return { almacen, revisor, correos, avisos };
}

test('canal: dos fallas seguidas envían un solo correo por racha a los admin activos', async () => {
  const s = canalSimulado([{ connected: true }, 500, 'caido', { estado: 'close' }, { estado: 'open' }, 500, 500]);
  const filas = [];
  for (let n = 0; n < 7; n += 1) filas.push(await s.revisor.revisarCanal(n === 2 ? 'manual' : 'cron'));
  assert.deepEqual(filas.map((f) => f.conectado), [true, false, false, false, true, false, false]);
  assert.equal(filas[2].origen, 'manual');
  assert.match(filas[1].detalle, /500/);
  assert.match(filas[2].detalle, /ECONNREFUSED/);
  assert.equal(typeof filas[0].latencia_ms, 'number');
  assert.equal(s.almacen._db.canal_estado.length, 7);
  assert.equal(s.correos.length, 2); // una por cada racha (revisiones 3 y 7)
  assert.deepEqual(s.correos[0].to, ['ana@clefi.co']);
  assert.match(s.correos[0].subject, /desconectado/);
});

test('canal: sin Resend configurado la alerta queda en el log; sin URL no se alerta', async () => {
  const s = canalSimulado([500, 500], { resend: false });
  await s.revisor.revisarCanal(); await s.revisor.revisarCanal();
  assert.equal(s.correos.length, 0);
  assert.ok(s.avisos.some((m) => /RESEND_API_KEY/.test(m)));

  const almacen = crearAlmacenMemoria();
  const revisor = crearRevisorCanal({ almacen, config: {}, fetchFn: async () => { throw new Error('no debería llamarse'); }, log: LOG_SILENCIOSO });
  const f1 = await revisor.revisarCanal(); await revisor.revisarCanal();
  assert.equal(f1.conectado, false);
  assert.match(f1.detalle, /OPENCLAW_ESTADO_URL/);
});

// ---------------------------------------------------------------- rutas del panel

async function levantar({ almacen = crearAlmacenMemoria(), ajustes = {}, fetchFn, limitador } = {}) {
  const enviados = [];
  const app = await construirApp({
    almacen, modelo: modeloNulo, registro: LOG_SILENCIOSO, limitador,
    ajustes: { ...CONFIG_PRUEBA, tokenPanel: 'secreto', panelUrl: 'https://panel.test', openclawEnvioUrl: 'https://openclaw.test/enviar', envioPanelIntervaloMs: 0, envioPanelMaxEnCola: 10, ...ajustes },
    fetchFn: fetchFn || (async (url, init) => { if (init.body) enviados.push({ url, cuerpo: JSON.parse(init.body) }); return { ok: true, json: async () => ({ connected: true }) }; }),
  });
  const servidor = http.createServer(app.manejador);
  await new Promise((r) => servidor.listen(0, r));
  const base = `http://127.0.0.1:${servidor.address().port}`;
  const pedir = async (ruta, cuerpo, token = 'secreto') => {
    const r = await fetch(base + ruta, {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(cuerpo || {}),
    });
    return { status: r.status, cuerpo: await r.json() };
  };
  return { app, almacen, pedir, enviados, cerrar: () => new Promise((r) => servidor.close(r)) };
}

test('panel: las rutas nuevas piden el token del panel', async () => {
  const s = await levantar();
  try {
    assert.equal((await s.pedir('/v1/panel/canal/revisar', {}, null)).status, 401);
    assert.equal((await s.pedir('/v1/panel/equipo/invitar', {}, 'otro')).status, 401);
  } finally { await s.cerrar(); }
});

test('panel: invitar valida el cuerpo, crea la fila y reactiva si la persona ya existía', async () => {
  assert.throws(() => validarInvitacion({ correo: 'malo', nombre: 'A', rol: 'admin' }), /Correo/);
  assert.throws(() => validarInvitacion({ correo: 'a@b.co', nombre: 'A', rol: 'jefe' }), /rol/);
  assert.throws(() => validarInvitacion({ correo: 'a@b.co', nombre: 'A', rol: 'formador' }), /formador_nombre/);
  assert.equal(validarInvitacion({ correo: 'A@B.co', nombre: 'A', rol: 'analista', formador_nombre: 'x' }).formador_nombre, null);

  const s = await levantar();
  try {
    assert.equal((await s.pedir('/v1/panel/equipo/invitar', { correo: 'x', nombre: 'Ana', rol: 'admin' })).status, 400);
    const r1 = await s.pedir('/v1/panel/equipo/invitar', { correo: 'Marta@Clefi.co', nombre: 'Marta', rol: 'formador', formador_nombre: 'Marta Ruiz' });
    assert.equal(r1.status, 200);
    assert.equal(r1.cuerpo.invitacion_enviada, true);
    assert.equal(s.almacen._db.usuarios_auth[0].invitado_con, 'https://panel.test/auth/confirmar');
    const fila = s.almacen._db.equipo[0];
    assert.deepEqual({ ...fila, user_id: undefined }, { user_id: undefined, correo: 'marta@clefi.co', nombre: 'Marta', rol: 'formador', formador_nombre: 'Marta Ruiz', activo: true });

    fila.activo = false; // un admin la desactivó
    const r2 = await s.pedir('/v1/panel/equipo/invitar', { correo: 'marta@clefi.co', nombre: 'Marta', rol: 'formador', formador_nombre: 'Marta Ruiz' });
    assert.equal(r2.cuerpo.invitacion_enviada, false);
    assert.equal(s.almacen._db.equipo.length, 1);
    assert.equal(s.almacen._db.equipo[0].activo, true);
    assert.equal(s.almacen._db.usuarios_auth.length, 1);
  } finally { await s.cerrar(); }
});

test('panel: revisar el canal ahora devuelve la fila con origen manual', async () => {
  const s = await levantar({ ajustes: { openclawEstadoUrl: 'https://openclaw.test/estado' } });
  try {
    const r = await s.pedir('/v1/panel/canal/revisar');
    assert.equal(r.status, 200);
    assert.equal(r.cuerpo.conectado, true);
    assert.equal(r.cuerpo.origen, 'manual');
    assert.equal(s.almacen._db.canal_estado.length, 1);
  } finally { await s.cerrar(); }
});

test('panel: enviar un enlace pendiente lo registra en mensajes_log y no lo envía dos veces', async () => {
  const s = await levantar();
  try {
    const env = { enviar: async (texto) => (await s.app.motor.procesarMensaje({ telefono: '573001234567', texto })).mensajes.map((m) => m.texto).join('\n---\n') };
    await completarDiagnostico(env, PERFIL_VERDE);
    const envio = s.almacen._db.envios_enlace[0];
    assert.equal(envio.estado, 'enlace_pendiente');
    assert.equal((await s.pedir(`/v1/panel/enlaces/${envio.id}/enviar`)).status, 409); // aliado sin URL

    s.app.motor.recargar({ aliados: s.app.motor.aliados().map((a) => ({ ...a, url: `https://${a.id}.test` })) });
    const antes = s.almacen._db.mensajes_log.length;
    const [r1, r2] = await Promise.all([
      s.pedir(`/v1/panel/enlaces/${envio.id}/enviar`), s.pedir(`/v1/panel/enlaces/${envio.id}/enviar`),
    ]);
    // El segundo clic responde 409 (si llega mientras se envía) o "ya_enviado"; nunca reenvía.
    for (const r of [r1, r2]) assert.ok(r.status === 409 || (r.status === 200 && r.cuerpo.ok), JSON.stringify(r));
    assert.equal(s.enviados.length, 1);
    assert.equal(s.enviados[0].cuerpo.telefono, '573001234567');
    const log = s.almacen._db.mensajes_log.slice(antes);
    assert.equal(log.length, 1);
    assert.equal(log[0].direccion, 'salida');
    assert.equal(log[0].diagnostico_id, envio.diagnostico_id);
    assert.match(log[0].texto, /https:\/\/quipu\.test/);
    assert.deepEqual((await s.pedir(`/v1/panel/enlaces/${envio.id}/enviar`)).cuerpo, { ok: true, ya_enviado: true });
  } finally { await s.cerrar(); }
});

test('panel: límite de ráfagas: envíos de uno en uno, con pausa, y 429 si la cola está llena', async () => {
  const pausas = [];
  const limitar = crearLimitadorEnvios({ intervaloMs: 1000, maxEnCola: 3, esperar: async (ms) => { pausas.push(ms); } });
  let activos = 0;
  let maxActivos = 0;
  const tarea = async () => { activos += 1; maxActivos = Math.max(maxActivos, activos); await esperarUnTurno(); activos -= 1; return 'ok'; };
  const resultados = await Promise.allSettled([1, 2, 3, 4].map(() => limitar(tarea)));
  assert.deepEqual(resultados.map((r) => r.status), ['fulfilled', 'fulfilled', 'fulfilled', 'rejected']);
  assert.equal(resultados[3].reason.status, 429);
  assert.equal(maxActivos, 1);
  assert.equal(pausas.length, 2); // el primero sale de una vez; los demás esperan su turno
});

test('panel: recargar trae la plantilla publicada; si la lectura falla, se conserva la última copia', async () => {
  const almacen = crearAlmacenMemoria();
  const s = await levantar({ almacen });
  try {
    assert.equal(s.app.motor.configuracion().plantillaPublicada, null);
    almacen._db.plantillas_resultado.push({ id: 'p1', version: 1, estado: 'publicada', cuerpo_texto: 'Hola {{nombre}}\n\n{{siguiente_paso}}' });
    almacen._db.requisitos_aliado.push({ id: 'quipu_edad', aliado_id: 'quipu', clave: 'edad', nombre_persona: 'Edad', regla_especial: 'edad_18', orden: 1, activo: true });
    assert.deepEqual((await s.pedir('/v1/panel/recargar')).cuerpo, { ok: true, fallaron: [] });
    assert.equal(s.app.motor.configuracion().plantillaPublicada.version, 1);
    assert.ok(s.app.motor.configuracion().reglasTabla.quipu);

    almacen.cargarPlantillaPublicada = async () => { throw new Error('tabla no existe'); };
    almacen.cargarRequisitosAliado = async () => { throw new Error('sin red'); };
    const r = await s.pedir('/v1/panel/recargar');
    assert.deepEqual(r.cuerpo.fallaron.sort(), ['plantillas_resultado', 'requisitos_aliado']);
    assert.equal(s.app.motor.configuracion().plantillaPublicada.version, 1); // última copia
    assert.ok(s.app.motor.configuracion().reglasTabla.quipu);

    almacen.cargarPlantillaPublicada = async () => null; // se despublicó: vuelve el mensaje del código
    await s.pedir('/v1/panel/recargar');
    assert.equal(s.app.motor.configuracion().plantillaPublicada, null);
  } finally { await s.cerrar(); }
});

test('panel: si las tablas nuevas no existen al arrancar, el motor arranca con lo del código', async () => {
  const almacen = crearAlmacenMemoria();
  for (const k of ['cargarRequisitosAliado', 'cargarContenidosDetalle', 'cargarPlantillaPublicada']) almacen[k] = async () => { throw new Error('no existe'); };
  const s = await levantar({ almacen });
  try {
    const cfg = s.app.motor.configuracion();
    assert.deepEqual(cfg.reglasTabla, {});
    assert.deepEqual(cfg.contenidosTabla, {});
    assert.equal(cfg.plantillaPublicada, null);
  } finally { await s.cerrar(); }
});
