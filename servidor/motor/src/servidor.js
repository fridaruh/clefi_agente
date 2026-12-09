// Servidor HTTP del motor del flujo (se despliega en Railway).
//
//   POST /v1/mensajes                       OpenClaw -> motor (PRD 4.1)
//   GET  /salud                              revisión de que el servicio está vivo
//   GET  /v1/panel/talleres/:codigo          avance en vivo de un taller
//   GET  /v1/panel/enlaces-pendientes        envíos marcados "enlace_pendiente"
//   POST /v1/panel/enlaces/:id/enviar        envía un enlace pendiente (cuando el aliado ya tiene URL)
//   POST /v1/panel/sincronizar               actualiza Google Sheets ya
//   POST /v1/panel/recargar                  vuelve a leer preguntas, aliados, requisitos, contenidos y plantilla
//   POST /v1/panel/canal/revisar             revisa ya el canal de WhatsApp (origen 'manual')
//   POST /v1/panel/equipo/invitar            invita a una persona al panel (Supabase Auth + tabla equipo)

import http from 'node:http';
import { config } from './config.js';
import { crearMotor } from './flujo/motor.js';
import { crearAlmacenMemoria } from './almacen/memoria.js';
import { crearAlmacenSupabase } from './almacen/supabase.js';
import { crearModelo, modeloNulo } from './interpretacion/modelo.js';
import { crearRegistroUso } from './interpretacion/usoModelo.js';
import { crearRevisorCanal } from './canal/revisarCanal.js';
import { crearClienteSheets, crearSincronizador } from './sheets/panel.js';
import { T } from './flujo/textos.js';
import { PREGUNTAS } from './catalogo/preguntas.js';
import { ALIADOS } from './catalogo/aliados.js';

const log = {
  info: (...a) => console.log(new Date().toISOString(), ...a),
  error: (...a) => console.error(new Date().toISOString(), ...a),
};

/**
 * Lee una pieza de configuración. Si falla devuelve `undefined`, que para el motor
 * significa "conserva la última copia que tienes en memoria".
 */
async function leerSeguro(nombre, fn, registro, fallaron) {
  if (typeof fn !== 'function') return undefined;
  try {
    return await fn();
  } catch (e) {
    fallaron?.push(nombre);
    registro.error(`[recargar] no se pudo leer ${nombre}: ${e.message}. Se sigue usando la última copia.`);
    return undefined;
  }
}

/** Configuración del panel: requisitos, contenidos y plantilla publicada. */
async function leerConfigPanel(almacen, registro, fallaron) {
  const [requisitos, contenidos, plantilla] = await Promise.all([
    leerSeguro('requisitos_aliado', almacen.cargarRequisitosAliado?.bind(almacen), registro, fallaron),
    leerSeguro('contenidos_detalle', almacen.cargarContenidosDetalle?.bind(almacen), registro, fallaron),
    leerSeguro('plantillas_resultado', almacen.cargarPlantillaPublicada?.bind(almacen), registro, fallaron),
  ]);
  return { requisitos, contenidos, plantilla };
}

/**
 * Envíos iniciados desde el panel: uno a la vez, con una pausa mínima entre uno y otro
 * para no disparar ráfagas en WhatsApp (riesgo de bloqueo con Baileys, PRD flujo 1, 15).
 * Si ya hay muchos esperando, responde 429 para que el panel reintente después.
 */
export function crearLimitadorEnvios({ intervaloMs = 3000, maxEnCola = 10, esperar = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  let cadena = Promise.resolve();
  let enCola = 0;
  let ultimo = 0;
  return async function enTurno(tarea) {
    if (enCola >= maxEnCola) throw conEstado(429, 'Hay muchos envíos seguidos. Intenta de nuevo en unos segundos.');
    enCola += 1;
    const turno = cadena.then(async () => {
      const espera = ultimo + intervaloMs - Date.now();
      if (espera > 0) await esperar(espera);
      try { return await tarea(); } finally { ultimo = Date.now(); }
    });
    cadena = turno.catch(() => {});
    try { return await turno; } finally { enCola -= 1; }
  };
}

const ROLES = ['admin', 'analista', 'formador'];
const RE_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Valida el cuerpo de una invitación. Devuelve la fila lista para `equipo` (sin user_id). */
export function validarInvitacion(cuerpo) {
  const correo = String(cuerpo?.correo || '').trim().toLowerCase();
  const nombre = String(cuerpo?.nombre || '').trim();
  const rol = String(cuerpo?.rol || '').trim();
  const formador = String(cuerpo?.formador_nombre || '').trim();
  if (!RE_CORREO.test(correo)) throw conEstado(400, 'Correo inválido');
  if (!nombre) throw conEstado(400, 'Falta el nombre');
  if (!ROLES.includes(rol)) throw conEstado(400, 'El rol debe ser admin, analista o formador');
  if (rol === 'formador' && !formador) throw conEstado(400, 'Para el rol formador hay que indicar formador_nombre (igual al de la tabla talleres)');
  return { correo, nombre, rol, formador_nombre: rol === 'formador' ? formador : null, activo: true };
}

export async function construirApp({
  almacen, modelo, sincronizador = null, ajustes = config, fetchFn = globalThis.fetch, registro = log,
  revisor = null, limitador = null,
} = {}) {
  const aliados = (await almacen.cargarAliados()) || ALIADOS;
  const catalogo = (await almacen.cargarPreguntas()) || PREGUNTAS;
  const panelInicial = await leerConfigPanel(almacen, registro);
  const motor = crearMotor({
    almacen, modelo, config: ajustes, catalogo, aliados,
    requisitos: panelInicial.requisitos ?? null,
    contenidos: panelInicial.contenidos ?? null,
    plantilla: panelInicial.plantilla ?? null,
    alCambiar: () => sincronizador?.programar(),
    log: registro,
  });
  const revisorCanal = revisor || crearRevisorCanal({ almacen, config: ajustes, fetchFn, log: registro });
  const enTurno = limitador || crearLimitadorEnvios({ intervaloMs: ajustes.envioPanelIntervaloMs, maxEnCola: ajustes.envioPanelMaxEnCola });
  const enviando = new Set(); // evita enviar dos veces el mismo enlace si llegan dos clics seguidos

  /** Vuelve a leer todo de Supabase. Lo que falle conserva la última copia en memoria. */
  async function recargar() {
    const fallaron = [];
    const [c, a, panel] = await Promise.all([
      leerSeguro('preguntas', almacen.cargarPreguntas.bind(almacen), registro, fallaron),
      leerSeguro('aliados', almacen.cargarAliados.bind(almacen), registro, fallaron),
      leerConfigPanel(almacen, registro, fallaron),
    ]);
    motor.recargar({ catalogo: c, aliados: a, ...panel });
    return { fallaron };
  }

  async function enviarPorOpenClaw(telefono, texto) {
    if (!ajustes.openclawEnvioUrl) throw conEstado(409, 'Configura OPENCLAW_ENVIO_URL para enviar mensajes desde el panel');
    const r = await fetchFn(ajustes.openclawEnvioUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(ajustes.openclawEnvioToken ? { Authorization: `Bearer ${ajustes.openclawEnvioToken}` } : {}) },
      body: JSON.stringify({ telefono: `57${telefono}`, mensajes: [{ texto }] }),
    });
    if (!r.ok) throw conEstado(502, `OpenClaw respondió ${r.status}`);
  }

  const rutas = [
    ['GET', /^\/salud$/, false, async () => ({ ok: true })],

    ['POST', /^\/v1\/mensajes$/, 'motor', async (_m, cuerpo) => {
      if (!cuerpo?.telefono) throw conEstado(400, 'Falta "telefono"');
      return motor.procesarMensaje({
        telefono: cuerpo.telefono, texto: cuerpo.texto, mensaje_id: cuerpo.mensaje_id,
        recibido_en: cuerpo.recibido_en, tipo: cuerpo.tipo,
      });
    }],

    ['GET', /^\/v1\/panel\/talleres\/([^/]+)$/, 'panel', async ([, codigo]) => {
      const r = await almacen.avanceTaller(decodeURIComponent(codigo));
      if (!r) throw conEstado(404, 'Taller no encontrado');
      const porEstado = {};
      const porPregunta = {};
      for (const d of r.diagnosticos) {
        porEstado[d.estado] = (porEstado[d.estado] || 0) + 1;
        if (d.estado === 'en_curso') porPregunta[d.pregunta_actual] = (porPregunta[d.pregunta_actual] || 0) + 1;
      }
      return { taller: r.taller, total: r.diagnosticos.length, por_estado: porEstado, en_curso_por_paso: porPregunta };
    }],

    ['GET', /^\/v1\/panel\/enlaces-pendientes$/, 'panel', async () => ({ pendientes: await almacen.enviosPendientes() })],

    ['POST', /^\/v1\/panel\/enlaces\/([^/]+)\/enviar$/, 'panel', async ([, id]) => {
      if (enviando.has(id)) throw conEstado(409, 'Este enlace ya se está enviando');
      enviando.add(id);
      try {
        return await enTurno(async () => {
          const envio = await almacen.envioPorId(id);
          if (!envio) throw conEstado(404, 'Envío no encontrado');
          if (envio.estado === 'enviado') return { ok: true, ya_enviado: true };
          const aliado = motor.aliados().find((a) => a.id === envio.aliado_id);
          if (!aliado?.url) throw conEstado(409, `El aliado ${envio.aliado_id} todavía no tiene URL configurada`);
          const participante = await almacen.participantePorId(envio.participante_id);
          // Un solo mensaje por persona (máximo de ráfaga del PRD: 2 a 3 mensajes seguidos).
          const texto = [T.enlaceListo(aliado.nombre, aliado.url), aliado.id === 'plurall' ? T.mismoCelular : null].filter(Boolean).join('\n\n');
          await enviarPorOpenClaw(participante.telefono, texto);
          await almacen.actualizarEnvio(id, { estado: 'enviado', enviado_en: new Date().toISOString() });
          try {
            await almacen.registrarMensaje({ diagnostico_id: envio.diagnostico_id ?? null, direccion: 'salida', texto, mensaje_id: null });
          } catch (e) {
            registro.error(`[enlaces] enviado, pero no se pudo guardar en mensajes_log: ${e.message}`);
          }
          sincronizador?.programar();
          return { ok: true };
        });
      } finally {
        enviando.delete(id);
      }
    }],

    ['POST', /^\/v1\/panel\/sincronizar$/, 'panel', async () => {
      if (!sincronizador) throw conEstado(409, 'Google Sheets no está configurado');
      await sincronizador.ahora();
      return { ok: true };
    }],

    ['POST', /^\/v1\/panel\/recargar$/, 'panel', async () => ({ ok: true, ...(await recargar()) })],

    ['POST', /^\/v1\/panel\/canal\/revisar$/, 'panel', async () => revisorCanal.revisarCanal('manual')],

    // El panel solo muestra esta acción a un admin y la llama desde su servidor con PANEL_TOKEN.
    ['POST', /^\/v1\/panel\/equipo\/invitar$/, 'panel', async (_m, cuerpo) => {
      const fila = validarInvitacion(cuerpo);
      if (!ajustes.panelUrl) throw conEstado(409, 'Configura PANEL_URL para enviar invitaciones');
      const { user_id: userId, ya_existia: yaExistia } = await almacen.invitarUsuario(fila.correo, `${ajustes.panelUrl}/auth/confirmar`);
      const miembro = await almacen.guardarMiembroEquipo({ user_id: userId, ...fila });
      return { ok: true, invitacion_enviada: !yaExistia, miembro };
    }],
  ];

  async function manejador(req, res) {
    const inicio = Date.now();
    try {
      const url = new URL(req.url, 'http://local');
      const ruta = rutas.find(([metodo, re]) => metodo === req.method && re.test(url.pathname));
      if (!ruta) return responder(res, 404, { error: 'No encontrado' });
      const [, re, permiso, accion] = ruta;
      if (permiso) autorizar(req, permiso, ajustes);
      const cuerpo = req.method === 'POST' ? await leerJson(req) : null;
      const salida = await accion(url.pathname.match(re), cuerpo);
      responder(res, 200, salida);
    } catch (e) {
      const estado = e.status || 500;
      if (estado >= 500) registro.error(`[error] ${req.method} ${req.url}: ${e.stack || e.message}`);
      responder(res, estado, { error: estado >= 500 ? 'Error interno' : e.message });
    } finally {
      if (Date.now() - inicio > 5000) registro.info(`[lento] ${req.method} ${req.url} ${Date.now() - inicio} ms`);
    }
  }

  return { manejador, motor, recargar, revisorCanal };
}

function autorizar(req, permiso, ajustes = config) {
  const token = permiso === 'panel' ? ajustes.tokenPanel : ajustes.tokenEntrada;
  if (!token) {
    if (permiso === 'panel') throw conEstado(403, 'Configura PANEL_TOKEN para usar el panel');
    return; // sin MOTOR_TOKEN (solo desarrollo local)
  }
  if (req.headers.authorization !== `Bearer ${token}`) throw conEstado(401, 'No autorizado');
}

function conEstado(status, mensaje) { return Object.assign(new Error(mensaje), { status }); }

function leerJson(req) {
  return new Promise((resolve, reject) => {
    let datos = '';
    req.on('data', (c) => {
      datos += c;
      if (datos.length > 1e6) { reject(conEstado(413, 'Mensaje demasiado grande')); req.destroy(); }
    });
    req.on('end', () => {
      try { resolve(datos ? JSON.parse(datos) : {}); } catch { reject(conEstado(400, 'JSON inválido')); }
    });
    req.on('error', reject);
  });
}

function responder(res, estado, cuerpo) {
  res.writeHead(estado, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(cuerpo));
}

// Tareas nocturnas (2 a. m. hora de Bogotá): marcar abandonados y sincronización completa.
function programarNocturno(almacen, sincronizador) {
  let ultimoDia = null;
  setInterval(async () => {
    const bogota = new Date(Date.now() - 5 * 3600e3); // Colombia: UTC-5 todo el año
    const dia = bogota.toISOString().slice(0, 10);
    if (bogota.getUTCHours() !== 2 || ultimoDia === dia) return;
    ultimoDia = dia;
    try {
      await almacen.marcarAbandonados(new Date(Date.now() - config.diasAbandono * 864e5).toISOString());
      await sincronizador?.ahora();
      log.info('[nocturno] listo');
    } catch (e) {
      log.error(`[nocturno] ${e.message}`);
    }
  }, 10 * 60 * 1000).unref();
}

async function iniciar() {
  let almacen;
  if (config.supabase.url) {
    almacen = crearAlmacenSupabase(config.supabase);
  } else {
    log.info('[aviso] Sin SUPABASE_URL: se usa memoria (los datos se pierden al reiniciar). Solo para pruebas.');
    almacen = crearAlmacenMemoria();
  }
  const modelo = config.modelo.llave ? crearModelo({ registrarUso: crearRegistroUso({ almacen, log }) }) : modeloNulo;
  if (!config.modelo.llave) log.info('[aviso] Sin OLLAMA_API_KEY: solo se usan reglas por texto.');

  let sincronizador = null;
  if (config.sheets.libroId && config.sheets.credencialesJson) {
    const sheets = await crearClienteSheets(config.sheets.credencialesJson);
    sincronizador = crearSincronizador({ almacen, sheets, libroId: config.sheets.libroId, registrar: log });
  } else {
    log.info('[aviso] Sin SHEETS_LIBRO_ID / GOOGLE_SERVICE_ACCOUNT_JSON: no se actualiza el panel.');
  }

  const app = await construirApp({ almacen, modelo, sincronizador });
  // Caché de 60 s: cada minuto se relee la configuración (preguntas, aliados, requisitos,
  // contenidos y plantilla). Si una lectura falla, se sigue con la última copia.
  setInterval(() => app.recargar().catch((e) => log.error(`[recargar] ${e.message}`)), config.recargaMs).unref();
  programarNocturno(almacen, sincronizador);

  http.createServer(app.manejador).listen(config.puerto, () => log.info(`Motor del flujo escuchando en el puerto ${config.puerto}`));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  iniciar().catch((e) => {
    log.error(e);
    process.exit(1);
  });
}
