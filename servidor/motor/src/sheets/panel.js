// Sincronización del panel en Google Sheets (PRD 13).
// Escribe Datos_limpios, Quipu y Plurall respetando las columnas manuales.

import { PESTANA_DATOS, PESTANAS_ALIADOS, COLUMNAS_MANUALES, COLUMNA_LLAVE } from './columnas.js';

/** Construye las filas (objetos por encabezado) de cada pestaña. Función pura: se prueba sin Google. */
export function construirPestanas(datos) {
  const porFecha = (a, b) => String(a.diagnostico.completado_en).localeCompare(String(b.diagnostico.completado_en));
  const filas = (lista, columnas) => lista.map((d) => Object.fromEntries(Object.entries(columnas).map(([k, f]) => [k, f(d)])));

  const salida = { [PESTANA_DATOS.nombre]: { encabezados: Object.keys(PESTANA_DATOS.columnas), filas: filas([...datos].sort(porFecha), PESTANA_DATOS.columnas) } };

  for (const [aliadoId, pest] of Object.entries(PESTANAS_ALIADOS)) {
    const evaluados = datos.filter((d) => d.matches.some((m) => m.aliado_id === aliadoId));
    const grupo = (d) => d.matches.find((m) => m.aliado_id === aliadoId).grupo ?? Math.min(d.matches.find((m) => m.aliado_id === aliadoId).n_faltantes, 3);
    evaluados.sort((a, b) => grupo(a) - grupo(b) || porFecha(a, b));
    salida[pest.nombre] = { encabezados: Object.keys(pest.columnas), filas: filas(evaluados, pest.columnas) };
  }
  return salida;
}

/**
 * Mezcla las filas nuevas con lo que ya hay en la hoja:
 * - respeta el orden de columnas existente y agrega las nuevas al final;
 * - las columnas manuales conservan lo que escribió el equipo (solo se llenan si están vacías);
 * - las filas de personas que ya no aparecen se conservan al final, sin cambios.
 * existentes: matriz de valores tal como la devuelve Sheets (fila 0 = encabezados).
 */
export function mezclar(existentes, { encabezados, filas }) {
  const actuales = existentes?.[0]?.map((h) => String(h).trim()) || [];
  const cabecera = actuales.length ? [...actuales] : [...encabezados];
  for (const h of encabezados) if (!cabecera.includes(h)) cabecera.push(h);

  const iLlave = cabecera.indexOf(COLUMNA_LLAVE);
  const previas = new Map();
  for (const fila of (existentes || []).slice(1)) {
    const llave = String(fila[actuales.indexOf(COLUMNA_LLAVE)] ?? '').trim();
    if (llave) previas.set(llave, fila);
  }

  const valorPrevio = (filaPrevia, h) => {
    const i = actuales.indexOf(h);
    return i >= 0 ? filaPrevia?.[i] ?? '' : '';
  };

  const usadas = new Set();
  const matriz = filas.map((f) => {
    const llave = String(f[COLUMNA_LLAVE]);
    usadas.add(llave);
    const previa = previas.get(llave);
    return cabecera.map((h) => {
      if (COLUMNAS_MANUALES.includes(h)) {
        const antes = valorPrevio(previa, h);
        return antes !== '' && antes != null ? antes : (f[h] ?? '');
      }
      if (h in f) return f[h] ?? '';
      return valorPrevio(previa, h); // columna que el motor no conoce: se conserva
    });
  });
  for (const [llave, fila] of previas) {
    if (!usadas.has(llave)) matriz.push(cabecera.map((h) => valorPrevio(fila, h)));
  }
  if (iLlave < 0) throw new Error(`La pestaña no tiene la columna llave "${COLUMNA_LLAVE}"`);
  return [cabecera, ...matriz];
}

export async function crearClienteSheets(credencialesJson) {
  const { google } = await import('googleapis');
  const credenciales = JSON.parse(credencialesJson);
  const auth = new google.auth.GoogleAuth({ credentials: credenciales, scopes: ['https://www.googleapis.com/auth/spreadsheets'] });
  return google.sheets({ version: 'v4', auth });
}

export async function sincronizarPanel({ almacen, sheets, libroId }) {
  const datos = await almacen.datosPanel();
  const pestanas = construirPestanas(datos);
  const libro = await sheets.spreadsheets.get({ spreadsheetId: libroId, fields: 'sheets.properties.title' });
  const titulos = libro.data.sheets.map((s) => s.properties.title);

  for (const [nombre, contenido] of Object.entries(pestanas)) {
    if (!titulos.includes(nombre)) {
      await sheets.spreadsheets.batchUpdate({ spreadsheetId: libroId, requestBody: { requests: [{ addSheet: { properties: { title: nombre } } }] } });
    }
    const rango = `'${nombre}'`;
    const actual = await sheets.spreadsheets.values.get({ spreadsheetId: libroId, range: rango });
    const matriz = mezclar(actual.data.values || [], contenido);
    await sheets.spreadsheets.values.update({
      spreadsheetId: libroId, range: `${rango}!A1`, valueInputOption: 'RAW', requestBody: { values: matriz },
    });
    const filasPrevias = (actual.data.values || []).length;
    if (filasPrevias > matriz.length) {
      await sheets.spreadsheets.values.clear({ spreadsheetId: libroId, range: `${rango}!A${matriz.length + 1}:ZZ${filasPrevias}` });
    }
  }
  return { personas: datos.length };
}

/**
 * Sincronizador con espera: agrupa los cambios de varias personas (un taller completo
 * termina casi al mismo tiempo) en una sola escritura cada `esperaMs`.
 */
export function crearSincronizador({ almacen, sheets, libroId, esperaMs = 20000, registrar = console }) {
  let temporizador = null;
  let enCurso = false;
  let pendiente = false;

  async function correr() {
    temporizador = null;
    if (enCurso) { pendiente = true; return; }
    enCurso = true;
    try {
      const r = await sincronizarPanel({ almacen, sheets, libroId });
      registrar.info?.(`[sheets] panel actualizado (${r.personas} personas)`);
    } catch (e) {
      registrar.error?.(`[sheets] error al sincronizar: ${e.message}`);
    } finally {
      enCurso = false;
      if (pendiente) { pendiente = false; programar(); }
    }
  }
  function programar() {
    if (!temporizador) temporizador = setTimeout(correr, esperaMs);
  }
  return { programar, ahora: correr };
}
