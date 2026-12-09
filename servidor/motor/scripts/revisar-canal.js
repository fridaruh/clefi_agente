// Revisión del canal de WhatsApp (tarea programada en Railway, cada hora: 0 * * * *).
// Uso: npm run revisar-canal
// Consulta el estado de la sesión en OpenClaw, guarda una fila en `canal_estado` y,
// si las dos últimas revisiones fallaron, avisa por correo a los admin del panel.
import { config } from '../src/config.js';
import { crearAlmacenSupabase } from '../src/almacen/supabase.js';
import { crearRevisorCanal } from '../src/canal/revisarCanal.js';

try {
  const almacen = crearAlmacenSupabase(config.supabase);
  const { revisarCanal } = crearRevisorCanal({ almacen, config });
  const fila = await revisarCanal('cron');
  console.log(`Canal ${fila.conectado ? 'conectado' : 'desconectado'}${fila.latencia_ms != null ? ` (${fila.latencia_ms} ms)` : ''}${fila.detalle ? `: ${fila.detalle}` : ''}`);
} catch (e) {
  console.error(`No se pudo revisar el canal: ${e.message}`);
  process.exitCode = 1;
}
