// Sincronización completa del panel en Google Sheets (para correr cada noche como tarea programada en Railway).
// Uso: npm run sync-sheets
import { config } from '../src/config.js';
import { crearAlmacenSupabase } from '../src/almacen/supabase.js';
import { crearClienteSheets, sincronizarPanel } from '../src/sheets/panel.js';

const almacen = crearAlmacenSupabase(config.supabase);
await almacen.marcarAbandonados(new Date(Date.now() - config.diasAbandono * 864e5).toISOString());
const sheets = await crearClienteSheets(config.sheets.credencialesJson);
const r = await sincronizarPanel({ almacen, sheets, libroId: config.sheets.libroId });
console.log(`Panel actualizado: ${r.personas} personas.`);
