// Servidor HTTP del motor del flujo (se despliega en Railway).
//
//   POST /v1/mensajes                       OpenClaw -> motor (PRD 4.1)
//   GET  /salud                              revisión de que el servicio está vivo
//   GET  /v1/panel/talleres/:codigo          avance en vivo de un taller
//   GET  /v1/panel/enlaces-pendientes        envíos marcados "enlace_pendiente"
//   POST /v1/panel/enlaces/:id/enviar        envía un enlace pendiente (cuando el aliado ya tiene URL)
//   POST /v1/panel/sincronizar               actualiza Google Sheets ya
//   POST /v1/panel/recargar                  vuelve a leer preguntas y aliados de Supabase

import http from 'node:http';
import { config } from './config.js';
import { crearMotor } from './flujo/motor.js';
import { crearAlmacenMemoria } from './almacen/memoria.js';
import { crearAlmacenSupabase } from './almacen/supabase.js';
import { crearModelo, modeloNulo } from './interpretacion/modelo.js';
import { crearClienteSheets, crearSincronizador } from './sheets/panel.js';
import { T } from './flujo/textos.js';
import { PREGUNTAS } from './catalogo/preguntas.js';
import { ALIADOS } from './catalogo/aliados.js';

const log = {
  info: (...a) => console.log(new Date().toISOString(), ...a),
  error: (...a) => console.error(new Date().toISOString(), ...a),
};

export async function construirApp({ almacen, modelo, sincronizador = null } = {}) {
  const aliados = (await almacen.cargarAliados()) || ALIADOS;
  const catalogo = (await almacen.cargarPreguntas()) || PREGUNTAS;
  const motor = crearMotor({
    almacen, modelo, config, catalogo, aliados,
    alCambiar: () => sincronizador?.programar(),
  });

  async function recargar() {
    motor.recargar({ catalogo: await almacen.cargarPreguntas(), aliados: await almacen.cargarAliados() });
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
      const envio = await almacen.envioPorId(id);
      if (!envio) throw conEstado(404, 'Envío no encontrado');
      if (envio.estado === 'enviado') return { ok: true, ya_enviado: true };
      const aliado = motor.aliados().find((a) => a.id === envio.aliado_id);
      if (!aliado?.url) throw conEstado(409, `El aliado ${envio.aliado_id} todavía no tiene URL configurada`);
      const participante = await almacen.participantePorId(envio.participante_id);
      const texto = [T.enlaceListo(aliado.nombre, aliado.url), aliado.id === 'plurall' ? T.mismoCelular : null].filter(Boolean).join('\n\n');
      await enviarPorOpenClaw(participante.telefono, texto);
      await almacen.actualizarEnvio(id, { estado: 'enviado', enviado_en: new Date().toISOString() });
      sincronizador?.programar();
      return { ok: true };
    }],

    ['POST', /^\/v1\/panel\/sincronizar$/, 'panel', async () => {
      if (!sincronizador) throw conEstado(409, 'Google Sheets no está configurado');
      await sincronizador.ahora();
      return { ok: true };
    }],

    ['POST', /^\/v1\/panel\/recargar$/, 'panel', async () => { await recargar(); return { ok: true }; }],
  ];

  async function manejador(req, res) {
    const inicio = Date.now();
    try {
      const url = new URL(req.url, 'http://local');
      const ruta = rutas.find(([metodo, re]) => metodo === req.method && re.test(url.pathname));
      if (!ruta) return responder(res, 404, { error: 'No encontrado' });
      const [, re, permiso, accion] = ruta;
      if (permiso) autorizar(req, permiso);
      const cuerpo = req.method === 'POST' ? await leerJson(req) : null;
      const salida = await accion(url.pathname.match(re), cuerpo);
      responder(res, 200, salida);
    } catch (e) {
      const estado = e.status || 500;
      if (estado >= 500) log.error(`[error] ${req.method} ${req.url}: ${e.stack || e.message}`);
      responder(res, estado, { error: estado >= 500 ? 'Error interno' : e.message });
    } finally {
      if (Date.now() - inicio > 5000) log.info(`[lento] ${req.method} ${req.url} ${Date.now() - inicio} ms`);
    }
  }

  return { manejador, motor, recargar };
}

function autorizar(req, permiso) {
  const token = permiso === 'panel' ? config.tokenPanel : config.tokenEntrada;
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

async function enviarPorOpenClaw(telefono, texto) {
  if (!config.openclawEnvioUrl) throw conEstado(409, 'Configura OPENCLAW_ENVIO_URL para enviar mensajes desde el panel');
  const r = await fetch(config.openclawEnvioUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(config.openclawEnvioToken ? { Authorization: `Bearer ${config.openclawEnvioToken}` } : {}) },
    body: JSON.stringify({ telefono: `57${telefono}`, mensajes: [{ texto }] }),
  });
  if (!r.ok) throw conEstado(502, `OpenClaw respondió ${r.status}`);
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
  const modelo = config.modelo.llave ? crearModelo() : modeloNulo;
  if (!config.modelo.llave) log.info('[aviso] Sin OLLAMA_API_KEY: solo se usan reglas por texto.');

  let sincronizador = null;
  if (config.sheets.libroId && config.sheets.credencialesJson) {
    const sheets = await crearClienteSheets(config.sheets.credencialesJson);
    sincronizador = crearSincronizador({ almacen, sheets, libroId: config.sheets.libroId, registrar: log });
  } else {
    log.info('[aviso] Sin SHEETS_LIBRO_ID / GOOGLE_SERVICE_ACCOUNT_JSON: no se actualiza el panel.');
  }

  const app = await construirApp({ almacen, modelo, sincronizador });
  setInterval(() => app.recargar().catch((e) => log.error(`[recargar] ${e.message}`)), 5 * 60 * 1000).unref();
  programarNocturno(almacen, sincronizador);

  http.createServer(app.manejador).listen(config.puerto, () => log.info(`Motor del flujo escuchando en el puerto ${config.puerto}`));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  iniciar().catch((e) => {
    log.error(e);
    process.exit(1);
  });
}
