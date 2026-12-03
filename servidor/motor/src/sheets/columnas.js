// Columnas de las pestañas del panel en Google Sheets (PRD 13).
//
// IMPORTANTE: antes del primer uso, revisar que los nombres coincidan con los
// encabezados actuales del libro (los que escribían datos_limpios.gs, quipu.gs y plurall.gs).
// El motor busca cada columna por su nombre en la fila 1: si en el libro una columna
// se llama distinto, basta con cambiar el texto aquí. Las columnas que no existan
// se agregan al final.

import { preguntaPorId } from '../catalogo/preguntas.js';
import { NOMBRE_REQUISITO } from '../catalogo/aliados.js';
import { BANDAS, NA } from '../dominio/puntaje.js';
import { nombreDetalle } from '../catalogo/detalles.js';
import { textoOpcion } from '../interpretacion/interpretar.js';

// Columnas que escribe el equipo: el motor nunca las sobrescribe si tienen contenido.
export const COLUMNAS_MANUALES = ['Líder', 'Formador(a)', 'Comentarios'];
export const COLUMNA_LLAVE = 'Teléfono';

const op = (d, id) => {
  const r = d.respuestas[id];
  if (!r || r.opcion_id === NA) return r?.opcion_id === NA ? 'N/A' : '';
  if (r.opcion_id && preguntaPorId(id)?.opciones) {
    const base = textoOpcion(preguntaPorId(id), r.opcion_id);
    return r.valor_texto && r.valor_texto.includes(',') ? `${base} (${r.valor_texto})` : base;
  }
  return r.valor_texto ?? r.opcion_id ?? '';
};
const num = (d, id) => d.respuestas[id]?.valor_numerico ?? (d.respuestas[id]?.opcion_id === NA ? 'N/A' : '');
const txt = (d, id) => d.respuestas[id]?.valor_texto ?? '';
const fecha = (iso) => (iso ? new Date(iso).toLocaleString('es-CO', { timeZone: 'America/Bogota' }) : '');
const resultadoTexto = (r) => (r ? `${BANDAS[r.banda].emoji} ${BANDAS[r.banda].nombre}` : '');
const tallerTexto = (d) => d.taller?.codigo_qr || d.diagnostico.taller_declarado || (d.diagnostico.origen === 'autonomo' ? 'Por mi cuenta' : '');

const COMUNES = {
  'Fecha de registro': (d) => fecha(d.diagnostico.completado_en),
  'Teléfono': (d) => d.participante.telefono,
  'Nombre': (d) => txt(d, '3009'),
  'Edad': (d) => num(d, '3011'),
  'Tipo de documento': (d) => d.respuestas['3010']?.opcion_id === NA ? 'N/A' : (d.respuestas['3010']?.opcion_id ?? ''),
  'Documento': (d) => txt(d, '3010'),
  'Correo': (d) => txt(d, '3012'),
  'Departamento': (d) => txt(d, '3006'),
  'Municipio': (d) => txt(d, '3008'),
};

export const PESTANA_DATOS = {
  nombre: 'Datos_limpios',
  columnas: {
    ...COMUNES,
    'Cuenta o crédito': (d) => op(d, '3040'),
    'Servicios a su nombre': (d) => op(d, '3041'),
    'Actividad': (d) => op(d, '3045'),
    'Lugar': (d) => op(d, '3046'),
    'Antigüedad': (d) => op(d, '3055'),
    'Cambio de ubicación': (d) => op(d, '3064'),
    'Inversión': (d) => op(d, '3047'),
    'Detalle de la inversión': (d) => txt(d, '3048'),
    'Deuda activa': (d) => op(d, '3049'),
    'Reporte en centrales': (d) => op(d, '3054'),
    'Ventas día bueno': (d) => num(d, '3050'),
    'Ventas día suave': (d) => num(d, '3051'),
    '% costos': (d) => op(d, '3052'),
    'Medio de pago': (d) => op(d, '3053'),
    'Soportes': (d) => op(d, '3058'),
    'Documento vigente': (d) => op(d, '3056'),
    'RUT': (d) => op(d, '3057'),
    'Referencias': (d) => op(d, '3059'),
    'Si no alcanza': (d) => op(d, '3065'),
    'P. Costos': (d) => d.resultado?.p_costos ?? '',
    'P. Historial': (d) => d.resultado?.p_historial ?? '',
    'P. Estabilidad': (d) => d.resultado?.p_estabilidad ?? '',
    'P. Ingresos': (d) => d.resultado?.p_ingresos ?? '',
    'P. Documentación': (d) => d.resultado?.p_documentacion ?? '',
    'P. Mora': (d) => d.resultado?.p_mora ?? '',
    'Puntaje final': (d) => d.resultado?.puntaje_final ?? '',
    'Resultado': (d) => resultadoTexto(d.resultado),
    'Capacidad mensual': (d) => d.resultado?.capacidad_mensual ?? '',
    'Detalles': (d) => (d.resultado?.detalles || []).map(nombreDetalle).join(', '),
    'Versión': (d) => d.diagnostico.version,
    'Origen': (d) => d.diagnostico.origen,
    'Taller': tallerTexto,
    'Requiere asesoría': (d) => (d.diagnostico.requiere_asesoria ? 'Sí' : ''),
    'Líder': (d) => d.taller?.lider ?? '',
    'Formador(a)': (d) => d.taller?.formador ?? '',
    'Comentarios': () => '',
  },
};

function columnasAliado(aliadoId) {
  const m = (d) => d.matches.find((x) => x.aliado_id === aliadoId);
  const e = (d) => d.envios.find((x) => x.aliado_id === aliadoId);
  return {
    ...COMUNES,
    'Puntaje final': (d) => d.resultado?.puntaje_final ?? '',
    'Resultado': (d) => resultadoTexto(d.resultado),
    'Capacidad mensual': (d) => d.resultado?.capacidad_mensual ?? '',
    'Estado': (d) => m(d)?.mensaje ?? '',
    'Requisitos faltantes': (d) => (m(d)?.faltantes || []).map((f) => NOMBRE_REQUISITO[f] || f).join(', '),
    'N° faltantes': (d) => m(d)?.n_faltantes ?? '',
    'Estado del enlace': (d) => ({ enviado: 'Enviado', enlace_pendiente: 'Enlace pendiente' }[e(d)?.estado] || 'Sin enviar'),
    '¿Va a solicitar?': (d) => ({ si: 'Sí', no: 'No' }[e(d)?.intencion] || ''),
    'Razón': (d) => e(d)?.razon_no ?? '',
    'Taller': tallerTexto,
    'Líder': (d) => d.taller?.lider ?? '',
    'Formador(a)': (d) => d.taller?.formador ?? '',
    'Comentarios': () => '',
  };
}

export const PESTANAS_ALIADOS = {
  quipu: { nombre: 'Quipu', columnas: columnasAliado('quipu') },
  plurall: { nombre: 'Plurall', columnas: columnasAliado('plurall') },
};
