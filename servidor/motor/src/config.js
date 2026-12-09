// Configuración desde variables de entorno (archivo .env en local, variables de Railway en producción).
// Nunca escribir claves en el código ni en el repositorio.

import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const RAIZ_REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

// Carga simple de .env (sin dependencias). Las variables ya definidas no se pisan.
const rutaEnv = path.join(RAIZ_REPO, '.env');
if (existsSync(rutaEnv)) {
  for (const linea of readFileSync(rutaEnv, 'utf8').split('\n')) {
    const m = linea.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/\s+#.*$/, '').trim().replace(/^["']|["']$/g, '');
  }
}

const num = (v, d) => (v === undefined || v === '' ? d : Number(v));

export const config = {
  puerto: num(process.env.PORT, 3000),
  tokenEntrada: process.env.MOTOR_TOKEN || '', // OpenClaw manda "Authorization: Bearer <MOTOR_TOKEN>"
  tokenPanel: process.env.PANEL_TOKEN || '',

  supabase: {
    url: process.env.SUPABASE_URL || '',
    llaveServicio: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
  },

  modelo: {
    url: process.env.OLLAMA_URL || 'https://ollama.com/api/chat',
    llave: process.env.OLLAMA_API_KEY || '',
    nombre: process.env.OLLAMA_MODEL || 'gpt-oss:20b',
    limiteMs: num(process.env.MODELO_LIMITE_MS, 8000), // PRD 15: más de 8 s -> regla por texto
  },

  umbrales: {
    aceptar: num(process.env.CONFIANZA_ACEPTAR, 0.75),
    confirmar: num(process.env.CONFIANZA_CONFIRMAR, 0.4),
    maxRepreguntas: num(process.env.MAX_REPREGUNTAS, 2),
  },

  diasAbandono: num(process.env.DIAS_ABANDONO, 7), // P8
  // La capacidad mensual solo se muestra si la plantilla oficial la incluye (P1).
  mostrarCapacidad: process.env.MOSTRAR_CAPACIDAD === 'true',
  maxMensajesPorRespuesta: 3, // PRD 15: máximo 2 a 3 mensajes seguidos

  sheets: {
    libroId: process.env.SHEETS_LIBRO_ID || '',
    credencialesJson: process.env.GOOGLE_SERVICE_ACCOUNT_JSON || '',
  },

  // Envío de mensajes iniciados por el motor (enlaces pendientes desde el panel).
  openclawEnvioUrl: process.env.OPENCLAW_ENVIO_URL || '',
  openclawEnvioToken: process.env.OPENCLAW_ENVIO_TOKEN || '',

  // Panel de seguimiento (PRD del panel 6.8)
  recargaMs: num(process.env.RECARGA_CONFIG_MS, 60_000), // cada cuánto se releen preguntas, aliados, requisitos, contenidos y plantilla
  envioPanelIntervaloMs: num(process.env.ENVIO_PANEL_INTERVALO_MS, 3000), // pausa entre envíos iniciados desde el panel
  envioPanelMaxEnCola: num(process.env.ENVIO_PANEL_MAX_EN_COLA, 10),
  openclawEstadoUrl: process.env.OPENCLAW_ESTADO_URL || '', // estado de la sesión de WhatsApp (pendiente PS2)
  openclawEstadoToken: process.env.OPENCLAW_ESTADO_TOKEN || '',
  resendApiKey: process.env.RESEND_API_KEY || '', // correo de alerta del canal
  alertaRemitente: process.env.ALERTA_REMITENTE || '',
  panelUrl: (process.env.PANEL_URL || '').replace(/\/+$/, ''), // para el enlace de invitación al equipo

  conocimientoDir: process.env.CONOCIMIENTO_DIR || path.join(RAIZ_REPO, 'conocimiento'),
  promptsDir: process.env.PROMPTS_DIR || path.join(RAIZ_REPO, 'agente', 'prompts'),
};
