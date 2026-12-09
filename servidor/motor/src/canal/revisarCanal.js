// Revisión del canal de WhatsApp (PRD del panel 6.8 y 10.2).
// Pregunta a OpenClaw si la sesión de Baileys está conectada, guarda el resultado en
// `canal_estado` y, si las dos últimas revisiones fallaron, avisa por correo a los admin.
//
// El endpoint de estado en OpenClaw todavía no existe (pendiente PS2). Por eso la URL y el
// token son configurables: OPENCLAW_ESTADO_URL y OPENCLAW_ESTADO_TOKEN.

const LIMITE_MS = 10_000;

/** Lee la respuesta de OpenClaw: conectado si responde 2xx y trae connected:true o estado conectado/open. */
export function interpretarEstado(ok, cuerpo) {
  if (!ok) return false;
  if (cuerpo?.connected === true) return true;
  return ['conectado', 'open'].includes(String(cuerpo?.estado || '').toLowerCase());
}

/**
 * ¿Hay que enviar alerta? Solo en la segunda falla seguida de una racha:
 * las dos más recientes fallaron y la anterior a ellas no existe o estuvo conectada.
 * Así llega un solo correo por racha, aunque cada revisión corra en un proceso distinto.
 * `revisiones` va de la más reciente a la más antigua.
 */
export function debeAlertar(revisiones) {
  const [r0, r1, r2] = revisiones;
  if (!r0 || !r1) return false;
  if (r0.conectado || r1.conectado) return false;
  return !r2 || r2.conectado === true;
}

export function crearRevisorCanal({ almacen, config, fetchFn = globalThis.fetch, log = console }) {
  async function consultarOpenClaw() {
    const url = config.openclawEstadoUrl;
    if (!url) return { conectado: false, latencia_ms: null, detalle: 'Sin configurar: falta OPENCLAW_ESTADO_URL', sinConfigurar: true };
    const control = new AbortController();
    const reloj = setTimeout(() => control.abort(), LIMITE_MS);
    const inicio = Date.now();
    try {
      const r = await fetchFn(url, {
        method: 'GET',
        signal: control.signal,
        headers: config.openclawEstadoToken ? { Authorization: `Bearer ${config.openclawEstadoToken}` } : {},
      });
      const latencia = Date.now() - inicio;
      let cuerpo = null;
      try { cuerpo = await r.json(); } catch { cuerpo = null; }
      const conectado = interpretarEstado(r.ok, cuerpo);
      let detalle = null;
      if (!r.ok) detalle = `OpenClaw respondió ${r.status}`;
      else if (!conectado) detalle = `Sesión no conectada${cuerpo?.estado ? ` (estado: ${String(cuerpo.estado).slice(0, 50)})` : ''}`;
      return { conectado, latencia_ms: latencia, detalle };
    } catch (e) {
      const detalle = e.name === 'AbortError' ? `Sin respuesta en ${LIMITE_MS / 1000} s` : `Error de conexión: ${String(e.message).slice(0, 200)}`;
      return { conectado: false, latencia_ms: Date.now() - inicio, detalle };
    } finally {
      clearTimeout(reloj);
    }
  }

  async function enviarAlerta(revisiones) {
    const admins = (await almacen.adminsActivos()).map((a) => a.correo).filter(Boolean);
    const asunto = 'Alerta: el canal de WhatsApp de Clefi está desconectado';
    const texto = [
      'Hola,',
      '',
      'Las dos últimas revisiones del canal de WhatsApp fallaron, así que el agente probablemente no está recibiendo mensajes.',
      ...revisiones.slice(0, 2).map((r) => `- ${r.revisado_en}: ${r.detalle || 'desconectado'}`),
      '',
      'Qué hacer: revisa la sesión de WhatsApp en OpenClaw (puede que haya que volver a escanear el código QR) y luego usa "Revisar ahora" en el panel.',
    ].join('\n');

    if (!admins.length) {
      log.error?.('[canal] alerta: el canal falló dos veces seguidas, pero no hay administradores activos en `equipo`');
      return { enviada: false, motivo: 'sin_admins' };
    }
    if (!config.resendApiKey || !config.alertaRemitente) {
      log.error?.(`[canal] alerta: el canal falló dos veces seguidas. Falta RESEND_API_KEY o ALERTA_REMITENTE para enviar el correo a ${admins.length} admin(s).`);
      return { enviada: false, motivo: 'sin_correo_configurado' };
    }
    const r = await fetchFn('https://api.resend.com/emails', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.resendApiKey}` },
      body: JSON.stringify({ from: config.alertaRemitente, to: admins, subject: asunto, text: texto }),
    });
    if (!r.ok) {
      log.error?.(`[canal] Resend respondió ${r.status}: no se pudo enviar la alerta`);
      return { enviada: false, motivo: `resend_${r.status}` };
    }
    log.info?.(`[canal] alerta enviada a ${admins.length} admin(s)`);
    return { enviada: true, destinatarios: admins.length };
  }

  /** Revisa el canal, guarda la fila en canal_estado y alerta si corresponde. Devuelve la fila. */
  async function revisarCanal(origen = 'cron') {
    const { sinConfigurar, ...estado } = await consultarOpenClaw();
    const fila = await almacen.registrarCanalEstado({ ...estado, origen: origen === 'manual' ? 'manual' : 'cron' });
    if (sinConfigurar) {
      log.info?.('[canal] OPENCLAW_ESTADO_URL no está configurada: se registró la revisión y no se envían alertas');
      return fila;
    }
    if (!fila.conectado) {
      try {
        const ultimas = await almacen.ultimasRevisionesCanal(3);
        if (debeAlertar(ultimas)) await enviarAlerta(ultimas);
      } catch (e) {
        log.error?.(`[canal] no se pudo revisar o enviar la alerta: ${e.message}`);
      }
    }
    return fila;
  }

  return { revisarCanal, consultarOpenClaw, enviarAlerta };
}
