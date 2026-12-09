// Máquina de estados del flujo 1 (PRD secciones 5, 6, 9, 10 y 11).
// El orden de preguntas, los puntajes y el ruteo viven aquí como reglas fijas.
// El modelo de lenguaje solo se usa para interpretar texto libre y responder dudas.

import { PREGUNTAS, preguntaPorId, siguientePregunta, formatearPregunta } from '../catalogo/preguntas.js';
import { ALIADOS } from '../catalogo/aliados.js';
import { DETALLE_POR_REQUISITO, contenidosDesdeFilas, contenidoDetalle, textoDetalle } from '../catalogo/detalles.js';
import { calcularResultado, NA } from '../dominio/puntaje.js';
import { perfilDesde, evaluarAliado, ordenarPorMatch, seEvaluaConAliados, compilarRequisitos } from '../dominio/aliados.js';
import { interpretar, textoOpcion, formatoPesos } from '../interpretacion/interpretar.js';
import { parsearSiNo, parsearTipoDocumento, buscarDepartamento, pareceDuda } from '../interpretacion/parsers.js';
import { normalizar } from '../interpretacion/texto.js';
import { T, RAZONES_NO_SOLICITAR } from './textos.js';
import { mensajeResultado, nombrePila } from './plantillaResultado.js';
import { mensajeDesdePlantilla } from './plantillaPublicada.js';
import { contextoUso } from '../interpretacion/usoModelo.js';

const DATOS_INDISPENSABLES = ['3011', '3050', '3051', '3052'];
// Versión de reglas por defecto (la misma que el valor por defecto de resultados.reglas_version).
export const REGLAS_VERSION_POR_DEFECTO = '2026-12-01';

/** Mayor `reglas_version` entre las preguntas del catálogo (viene de preguntas.reglas_puntaje). */
export function reglasVersionDe(catalogo) {
  let mayor = null;
  for (const p of catalogo || []) {
    const v = p?.reglas_version == null ? '' : String(p.reglas_version);
    if (v && (mayor === null || v > mayor)) mayor = v;
  }
  return mayor || REGLAS_VERSION_POR_DEFECTO;
}
const MINUTOS_PARA_SALUDO = 30;

/** Misma regla que limpiarTelefono del Apps Script: 10 dígitos colombianos. */
export function limpiarTelefono(tel) {
  let d = String(tel || '').replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('57')) d = d.slice(2);
  if (d.length > 10) d = d.slice(-10);
  return d;
}

export function crearMotor({
  almacen, modelo, config, catalogo: catalogoInicial = PREGUNTAS, aliados: aliadosIniciales = ALIADOS,
  requisitos = null, contenidos = null, plantilla = null,
  ahora = () => new Date(), alCambiar = () => {}, log = console,
}) {
  // Catálogo y aliados se pueden recargar desde la base sin reiniciar (por ejemplo, al cargar las URL).
  let catalogo = catalogoInicial;
  let aliados = aliadosIniciales;
  // Configuración del panel (tablas requisitos_aliado, contenidos_detalle y plantilla publicada).
  // Vacías = se usa lo del código, exactamente como antes del panel.
  const avisar = (m) => log.info?.(m);
  let reglasTabla = compilarRequisitos(requisitos, avisar);
  let contenidosTabla = contenidosDesdeFilas(contenidos);
  let plantillaPublicada = plantilla || null;

  /**
   * Cambia la configuración en memoria. Un valor `undefined` significa "no se pudo leer":
   * se conserva la última copia. `null` o lista vacía significa "la tabla está vacía":
   * se vuelve a lo del código.
   */
  function recargar({ catalogo: c, aliados: a, requisitos: r, contenidos: co, plantilla: pl } = {}) {
    if (c?.length) catalogo = c;
    if (a?.length) aliados = a;
    if (r !== undefined) reglasTabla = compilarRequisitos(r, avisar);
    if (co !== undefined) contenidosTabla = contenidosDesdeFilas(co);
    if (pl !== undefined) plantillaPublicada = pl || null;
  }
  const nombreDet = (k) => contenidoDetalle(k, contenidosTabla).nombre;
  const umbrales = config.umbrales;
  const colas = new Map(); // una cola por teléfono: los mensajes de una persona se procesan en orden

  async function procesarMensaje(entrada) {
    const tel = limpiarTelefono(entrada.telefono);
    if (!tel) throw Object.assign(new Error('Teléfono inválido'), { status: 400 });
    const previo = colas.get(tel) || Promise.resolve();
    const actual = previo.catch(() => {}).then(() => procesarEnOrden({ ...entrada, telefono: tel }));
    colas.set(tel, actual);
    try {
      return await actual;
    } finally {
      if (colas.get(tel) === actual) colas.delete(tel);
    }
  }

  async function procesarEnOrden(entrada) {
    if (entrada.mensaje_id) {
      const ya = await almacen.buscarProcesado(entrada.mensaje_id);
      if (ya) return ya; // idempotencia: mismo mensaje, misma respuesta, sin registrar dos veces
    }
    const ctx = await cargarContexto(entrada);
    const preguntaAntes = ctx.diag.pregunta_actual;
    const salida = [];
    const decir = (...m) => salida.push(...m.filter(Boolean));

    if (entrada.tipo && entrada.tipo !== 'texto') {
      decir(T.soloTexto, await textoPasoActual(ctx));
    } else if (!String(entrada.texto ?? '').trim()) {
      decir(T.soloTexto, await textoPasoActual(ctx));
    } else {
      // El diagnóstico queda disponible para el registro de consumo del modelo (uso_modelo).
      await contextoUso.run({ diagnostico_id: ctx.diag.id }, () => manejar(ctx, String(entrada.texto), decir));
    }

    const respuesta = { mensajes: limitar(salida).map((texto) => ({ texto })), estado: ctx.diag.estado };
    // El número de documento (#3010) no se guarda completo en el historial (PRD panel 12).
    const enDocumento = preguntaAntes === '3010' || ctx.diag.pregunta_actual === '3010';
    const paraLog = (t) => (enDocumento ? ocultarDocumento(t) : t);
    await almacen.registrarMensaje({ diagnostico_id: ctx.diag.id, direccion: 'entrada', texto: paraLog(entrada.texto ?? `[${entrada.tipo}]`), mensaje_id: entrada.mensaje_id || null });
    for (const m of respuesta.mensajes) await almacen.registrarMensaje({ diagnostico_id: ctx.diag.id, direccion: 'salida', texto: paraLog(m.texto), mensaje_id: null });
    if (entrada.mensaje_id) await almacen.guardarProcesado(entrada.mensaje_id, respuesta);
    return respuesta;
  }

  function limitar(mensajes) {
    const max = config.maxMensajesPorRespuesta || 3;
    if (mensajes.length <= max) return mensajes;
    return [...mensajes.slice(0, max - 1), mensajes.slice(max - 1).join('\n\n')];
  }

  // ---------------------------------------------------------------- contexto

  async function cargarContexto(entrada) {
    const participante = await almacen.obtenerOCrearParticipante(entrada.telefono);
    let diag = await almacen.ultimoDiagnostico(participante.id);
    const limite = new Date(ahora().getTime() - config.diasAbandono * 864e5).toISOString();
    let nuevo = false;
    let previo = null;

    if (diag && diag.estado === 'en_curso' && diag.actualizado_en < limite) {
      diag = await almacen.actualizarDiagnostico(diag.id, { estado: 'abandonado' });
    }
    // Abandonado, finalizado o sin actividad por más de N días (también en el ruteo): nueva versión
    const terminado = diag && (diag.estado === 'abandonado' || diag.pregunta_actual === 'fin' || diag.actualizado_en < limite);
    if (!diag || terminado) {
      previo = diag;
      diag = await nuevaVersion(participante, diag, entrada.texto);
      nuevo = true;
    }
    const minutosInactivo = (ahora().getTime() - new Date(diag.actualizado_en).getTime()) / 60000;
    return { participante, diag, nuevo, previo, minutosInactivo };
  }

  async function nuevaVersion(participante, anterior, texto) {
    const version = (anterior?.version || 0) + 1;
    const datos = {
      participante_id: participante.id, version, estado: 'en_curso', pregunta_actual: 'consentimiento',
      origen: 'autonomo', taller_id: null, taller_declarado: null, consentimiento: false, consentimiento_en: null,
      intentos_pregunta_actual: 0, contexto: {},
    };
    const taller = await tallerDesdeTexto(texto);
    if (taller) Object.assign(datos, { taller_id: taller.id, origen: 'qr' });
    else if (anterior?.taller_id) Object.assign(datos, { taller_id: anterior.taller_id, origen: anterior.origen });
    else if (anterior?.origen === 'declarado') Object.assign(datos, { origen: 'declarado', taller_declarado: anterior.taller_declarado });
    return almacen.crearDiagnostico(datos);
  }

  async function tallerDesdeTexto(texto) {
    const m = String(texto || '').match(/TALLER-[A-Z0-9-]+/i);
    return m ? almacen.buscarTaller(m[0].toUpperCase()) : null;
  }

  async function actualizar(ctx, cambios) {
    ctx.diag = await almacen.actualizarDiagnostico(ctx.diag.id, cambios);
    return ctx.diag;
  }
  const contexto = (ctx) => ctx.diag.contexto || {};
  const setContexto = (ctx, cambios) => actualizar(ctx, { contexto: { ...contexto(ctx), ...cambios } });

  async function textoPasoActual(ctx) {
    const paso = ctx.diag.pregunta_actual;
    const p = preguntaPorId(paso, catalogo);
    if (p) return formatearPregunta(p);
    if (paso === 'consentimiento') return T.consentimiento;
    if (paso === 'menu') return T.menu;
    if (paso === 'taller') return T.taller;
    return null;
  }

  // ---------------------------------------------------------------- despacho

  async function manejar(ctx, texto, decir) {
    const { diag } = ctx;

    // Conversación nueva (primera vez, después de abandonar o de finalizar)
    if (ctx.nuevo) {
      const yaAcepto = ctx.previo?.consentimiento;
      if (yaAcepto) {
        await actualizar(ctx, { consentimiento: true, consentimiento_en: ctx.previo.consentimiento_en, pregunta_actual: 'menu' });
        decir(T.holaDeNuevo, T.menu);
      } else {
        decir(T.consentimiento);
      }
      return;
    }

    switch (diag.pregunta_actual) {
      case 'consentimiento': return pasoConsentimiento(ctx, texto, decir);
      case 'rechazo': return pasoFinalizarOVolver(ctx, texto, decir, 'consentimiento');
      case 'taller': return pasoTaller(ctx, texto, decir);
      case 'menu': return pasoMenu(ctx, texto, decir);
      case 'fuera_alcance': return pasoFinalizarOVolver(ctx, texto, decir, 'menu');
      case 'cierre': return pasoFinalizarOVolver(ctx, texto, decir, 'nueva_version');
      default:
        if (preguntaPorId(diag.pregunta_actual, catalogo)) return pasoPregunta(ctx, texto, decir);
        if (diag.pregunta_actual?.startsWith('r')) return pasoRuta(ctx, texto, decir);
        decir(T.menu);
        return actualizar(ctx, { pregunta_actual: 'menu' });
    }
  }

  // ---------------------------------------------------------------- consentimiento y menú

  async function pasoConsentimiento(ctx, texto, decir) {
    const taller = await tallerDesdeTexto(texto);
    if (taller && !ctx.diag.taller_id) await actualizar(ctx, { taller_id: taller.id, origen: 'qr' });
    const n = normalizar(texto);
    let r = parsearSiNo(texto);
    if (!r && /\bacepto\b/.test(n) && !/\bno acepto\b/.test(n)) r = 'si';
    if (!r && /\bno acepto\b/.test(n)) r = 'no';

    if (r === 'si') {
      await actualizar(ctx, { consentimiento: true, consentimiento_en: ahora().toISOString() });
      if (ctx.diag.taller_id || ctx.diag.origen === 'declarado') {
        await actualizar(ctx, { pregunta_actual: 'menu' });
        return decir(T.menu);
      }
      await actualizar(ctx, { pregunta_actual: 'taller' });
      return decir(T.taller);
    }
    if (r === 'no') {
      // Solo se guarda el teléfono y la negativa (PRD 5.2)
      await actualizar(ctx, { estado: 'sin_consentimiento', consentimiento: false, pregunta_actual: 'rechazo' });
      return decir(T.noAcepta);
    }
    if (pareceDuda(texto) && !taller) {
      const resp = await responderDuda(texto, null);
      return decir(resp, T.consentimientoRepetir);
    }
    if (taller || /^(hola|buen|hey|ola)/.test(n)) return decir(T.consentimiento);
    return decir(T.consentimientoRepetir);
  }

  async function pasoFinalizarOVolver(ctx, texto, decir, destino) {
    const n = normalizar(texto);
    const elegir = /^1\b|finaliz|terminar|chao|adios|gracias/.test(n) ? 'fin' : /^2\b|volver|inicio|empezar|menu/.test(n) ? 'volver' : null;
    if (elegir === 'fin') {
      await actualizar(ctx, { pregunta_actual: 'fin' });
      return decir(T.despedidaFinal);
    }
    if (elegir === 'volver') {
      if (destino === 'consentimiento') {
        await actualizar(ctx, { pregunta_actual: 'consentimiento', estado: 'en_curso' });
        return decir(T.consentimiento);
      }
      if (destino === 'menu') {
        await actualizar(ctx, { pregunta_actual: 'menu' });
        return decir(T.menu);
      }
      // Desde el cierre de un diagnóstico completo: nueva versión, consentimiento ya dado
      await actualizar(ctx, { pregunta_actual: 'fin' });
      const nueva = await nuevaVersion(ctx.participante, ctx.diag, '');
      ctx.diag = await almacen.actualizarDiagnostico(nueva.id, {
        consentimiento: true, consentimiento_en: ctx.diag.consentimiento_en, pregunta_actual: 'menu',
      });
      return decir(T.menu);
    }
    return decir(`¿Qué quieres hacer?\n${T.opcionesCierre}`);
  }

  async function pasoTaller(ctx, texto, decir) {
    const taller = await tallerDesdeTexto(texto);
    const n = normalizar(texto);
    if (taller) await actualizar(ctx, { taller_id: taller.id, origen: 'qr' });
    else if (/por mi cuenta|mi cuenta|sol[oa]\b|ninguno|ningun taller|no estoy en (un )?taller|desde (mi )?casa/.test(n)) {
      await actualizar(ctx, { origen: 'autonomo', taller_declarado: null });
    } else {
      await actualizar(ctx, { origen: 'declarado', taller_declarado: texto.trim().slice(0, 200) });
    }
    await actualizar(ctx, { pregunta_actual: 'menu' });
    decir(T.menu);
  }

  async function pasoMenu(ctx, texto, decir) {
    const n = normalizar(texto);
    let op = null;
    if (/^(opcion\s*)?1\b|aprobaron|ya me aprob/.test(n)) op = 'pago';
    else if (/^(opcion\s*)?2\b|otro aliado|intentarlo/.test(n)) op = 'solicitud';
    else if (/^(opcion\s*)?3\b|diagnostico|resultado/.test(n)) op = 'diagnostico';
    if (!op) {
      const c = await clasificarSeguro('¿En qué parte del proceso estás hoy?', {
        pago: 'Ya me aprobaron el crédito', solicitud: 'Quiero intentarlo con otro aliado', diagnostico: 'Quiero ver mi diagnóstico',
      }, texto);
      if (c.opcion && c.confianza >= umbrales.aceptar) op = c.opcion;
    }
    if (!op) return decir(T.menuRepetir);
    await actualizar(ctx, { menu_opcion: op });
    if (op !== 'diagnostico') {
      // P7: flujos 2 y 3 fuera de alcance. Se registra el interés.
      await actualizar(ctx, { pregunta_actual: 'fuera_alcance' });
      return decir(T.fueraDeAlcance, T.opcionesCierre);
    }
    return irAPregunta(ctx, siguientePregunta(null, catalogo), decir);
  }

  // ---------------------------------------------------------------- preguntas

  async function irAPregunta(ctx, pregunta, decir, prefijo) {
    await actualizar(ctx, { pregunta_actual: pregunta.id, intentos_pregunta_actual: 0, contexto: { ...soloPersistente(ctx) } });
    decir(prefijo, formatearPregunta(pregunta));
  }

  // Lo que sobrevive entre preguntas en `contexto`
  function soloPersistente(ctx) {
    const c = contexto(ctx);
    const out = {};
    for (const k of ['reintentoFinal', 'reintentados', 'animoInversion', 'confirmoSuave', 'aliadoActual', 'requiere_asesoria']) {
      if (c[k] !== undefined) out[k] = c[k];
    }
    return out;
  }

  async function pasoPregunta(ctx, texto, decir) {
    const pregunta = preguntaPorId(ctx.diag.pregunta_actual, catalogo);
    const c = contexto(ctx);

    // Saludo tras un rato sin escribir: se retoma sin contar intento
    if (ctx.minutosInactivo >= MINUTOS_PARA_SALUDO && /^(hola|buenas|buenos|buen dia|hey|ola|holi)\b/.test(normalizar(texto)) && normalizar(texto).split(' ').length <= 4) {
      return decir(T.sigamos, formatearPregunta(pregunta));
    }

    // Confirmación pendiente (confianza media)
    if (c.confirmacion) {
      const r = parsearSiNo(texto);
      if (r === 'si') return aceptarRespuesta(ctx, pregunta, c.confirmacion.texto_crudo, c.confirmacion.valores, c.confirmacion.confianza, decir);
      if (r === 'no') {
        await setContexto(ctx, { confirmacion: null });
        return repreguntar(ctx, pregunta, decir);
      }
      await setContexto(ctx, { confirmacion: null });
    }

    // Confirmación de día suave mayor que día bueno
    if (c.confirmarSuave) {
      const r = parsearSiNo(texto);
      if (r === 'si') {
        await setContexto(ctx, { confirmarSuave: null, confirmoSuave: true });
        return aceptarRespuesta(ctx, pregunta, c.confirmarSuave.texto_crudo, c.confirmarSuave.valores, 1, decir);
      }
      if (r === 'no') {
        await setContexto(ctx, { confirmarSuave: null, confirmoSuave: true });
        return decir(T.suaveCorregir);
      }
      await setContexto(ctx, { confirmarSuave: null, confirmoSuave: true });
    }

    // Tipo de documento pendiente
    if (c.numeroDocumento) {
      const tipo = parsearTipoDocumento(texto);
      if (tipo) return aceptarRespuesta(ctx, pregunta, texto, { opcion_id: tipo, valor_texto: c.numeroDocumento }, 1, decir);
      return intentoFallido(ctx, pregunta, decir, T.pedirTipoDoc);
    }
    // Número de documento pendiente (dio solo el tipo)
    if (c.tipoDocumento) {
      const r = await interpretar({ pregunta, texto, modelo: null, umbrales });
      const numero = r.valores?.valor_texto;
      if (numero) return aceptarRespuesta(ctx, pregunta, texto, { opcion_id: r.valores.opcion_id || c.tipoDocumento, valor_texto: numero }, 1, decir);
      return intentoFallido(ctx, pregunta, decir, T.pedirNumeroDoc);
    }

    // Elegir una entre varias (#3053 u otras sin combinación exacta)
    let preguntaEval = pregunta;
    if (c.elegirEntre) {
      preguntaEval = { ...pregunta, opciones: pregunta.opciones.filter((o) => c.elegirEntre.includes(o.id)), multiple: undefined };
    }

    const r = await interpretar({ pregunta: preguntaEval, texto, modelo: pregunta.tipo === 'nombre' ? null : modelo, umbrales });

    switch (r.accion) {
      case 'aceptar':
        return aceptarRespuesta(ctx, pregunta, texto, r.valores, r.confianza, decir);
      case 'confirmar':
        await setContexto(ctx, { confirmacion: { valores: r.valores, confianza: r.confianza, texto_crudo: texto } });
        return decir(T.confirmar(r.interpretacion));
      case 'duda': {
        const resp = await responderDuda(texto, pregunta);
        return decir(resp, `${T.volvamos}\n${formatearPregunta(pregunta)}`);
      }
      case 'elegir_una': {
        await setContexto(ctx, { elegirEntre: r.extra.ids });
        const lista = r.extra.ids.map((id, i) => `${i + 1}. ${textoOpcion(pregunta, id)}`).join('\n');
        return decir(T.elegirUna(lista));
      }
      case 'pedir_nombre_completo':
        if (c.pidioNombreCompleto) return aceptarRespuesta(ctx, pregunta, texto, r.valores, 1, decir);
        await setContexto(ctx, { pidioNombreCompleto: true });
        return decir(T.nombreCompleto);
      case 'pedir_tipo_documento':
        await setContexto(ctx, { numeroDocumento: r.valores.valor_texto });
        return decir(T.pedirTipoDoc);
      default:
        if (pregunta.tipo === 'documento' && r.extra?.tipo) {
          await setContexto(ctx, { tipoDocumento: r.extra.tipo });
          return decir(T.pedirNumeroDoc);
        }
        return repreguntar(ctx, preguntaEval, decir);
    }
  }

  function mensajeRepregunta(pregunta) {
    switch (pregunta.tipo) {
      case 'edad': return T.edadRepregunta;
      case 'correo': return T.correoRepregunta;
      case 'dinero': return `${T.noEntendiValor} ${T.dineroRepregunta}`;
      case 'documento': return `${T.noEntendiValor}\n${formatearPregunta(pregunta)}`;
      case 'nombre': return T.nombreCompleto;
      default: return `${T.noEntendi}\n${formatearPregunta(pregunta)}`;
    }
  }

  async function repreguntar(ctx, pregunta, decir) {
    return intentoFallido(ctx, pregunta, decir, mensajeRepregunta(pregunta));
  }

  /** Máximo 2 repreguntas; al tercer intento fallido se guarda N/A y se avanza (PRD 5.4). */
  async function intentoFallido(ctx, pregunta, decir, mensaje) {
    const preguntaReal = preguntaPorId(ctx.diag.pregunta_actual, catalogo);
    const intentos = (ctx.diag.intentos_pregunta_actual || 0) + 1;
    const enReintentoFinal = contexto(ctx).reintentoFinal;
    if (intentos > umbrales.maxRepreguntas || enReintentoFinal) {
      await almacen.guardarRespuesta({
        diagnostico_id: ctx.diag.id, pregunta_id: preguntaReal.id, texto_crudo: null,
        opcion_id: NA, valor_numerico: null, valor_texto: null, confianza: 0, intento: intentos,
      });
      return avanzar(ctx, preguntaReal, decir);
    }
    await actualizar(ctx, { intentos_pregunta_actual: intentos });
    return decir(mensaje);
  }

  async function aceptarRespuesta(ctx, pregunta, textoCrudo, valores, confianza, decir) {
    const c = contexto(ctx);

    // #3048: si queda vacío o "no sé", se anima una vez con el ejemplo de la guía
    if (pregunta.id === '3048' && !c.animoInversion) {
      const n = normalizar(valores.valor_texto);
      if (!n || /^(no se|nose|no|nada|ni idea|no lo se|ns)$/.test(n)) {
        await setContexto(ctx, { animoInversion: true });
        return decir(T.animarInversion);
      }
    }

    // #3051: si el día suave queda mayor que el día bueno, se confirma una vez
    if (pregunta.id === '3051' && !c.confirmoSuave) {
      const resp = await almacen.respuestasVigentes(ctx.diag.id);
      const bueno = resp['3050']?.valor_numerico;
      if (typeof bueno === 'number' && valores.valor_numerico > bueno) {
        await setContexto(ctx, { confirmarSuave: { valores, texto_crudo: textoCrudo } });
        return decir(T.suaveMayor(formatoPesos(valores.valor_numerico), formatoPesos(bueno)));
      }
    }

    await almacen.guardarRespuesta({
      diagnostico_id: ctx.diag.id,
      pregunta_id: pregunta.id,
      texto_crudo: textoCrudo,
      opcion_id: valores.opcion_id ?? null,
      valor_numerico: valores.valor_numerico ?? null,
      valor_texto: valores.valor_texto ?? (valores.lista ? valores.lista.join(',') : null),
      confianza: confianza ?? null,
      intento: (ctx.diag.intentos_pregunta_actual || 0) + 1,
    });

    // #3008: si invirtió departamento y municipio, se corrige con la lista de departamentos
    if (pregunta.id === '3008') {
      const resp = await almacen.respuestasVigentes(ctx.diag.id);
      const dep = resp['3006'];
      const comoDep = buscarDepartamento(valores.valor_texto);
      if (dep && dep.opcion_id === 'no_reconocido' && comoDep) {
        await almacen.guardarRespuesta({ ...sinId(dep), opcion_id: 'reconocido', valor_texto: comoDep, texto_crudo: textoCrudo, intento: 99 });
        await almacen.guardarRespuesta({ ...sinId(dep), pregunta_id: '3008', opcion_id: null, valor_texto: dep.valor_texto, texto_crudo: dep.texto_crudo, intento: 99 });
      }
    }
    if (pregunta.id === '3023') await almacen.guardarSatisfaccion(ctx.diag.id, { calificacion_1a5: Number(valores.opcion_id) });
    if (pregunta.id === '3026') await almacen.guardarSatisfaccion(ctx.diag.id, { mejora_texto: valores.valor_texto });

    return avanzar(ctx, pregunta, decir);
  }

  const sinId = ({ id, creado_en, secuencia, ...resto }) => resto; // eslint-disable-line no-unused-vars

  async function avanzar(ctx, pregunta, decir) {
    const c = contexto(ctx);
    if (c.reintentoFinal) return revisarIndispensables(ctx, decir);
    const sig = siguientePregunta(pregunta.id, catalogo);
    if (sig) return irAPregunta(ctx, sig, decir);
    return revisarIndispensables(ctx, decir);
  }

  /** Antes de calcular: edad, día bueno, día suave y % de costos (PRD 6). Se piden una vez más. */
  async function revisarIndispensables(ctx, decir) {
    const resp = await almacen.respuestasVigentes(ctx.diag.id);
    const c = contexto(ctx);
    const reintentados = c.reintentados || [];
    const falta = DATOS_INDISPENSABLES.find((id) => {
      const r = resp[id];
      const sinDato = !r || r.opcion_id === NA || (preguntaPorId(id, catalogo).tipo !== 'costos' && r.valor_numerico == null);
      return sinDato && !reintentados.includes(id);
    });
    if (falta) {
      await actualizar(ctx, { contexto: { ...soloPersistente(ctx), reintentoFinal: true, reintentados: [...reintentados, falta] } });
      const p = preguntaPorId(falta, catalogo);
      await actualizar(ctx, { pregunta_actual: p.id, intentos_pregunta_actual: 0 });
      return decir(falta === '3011' ? T.edadIndispensable : T.datoIndispensable, formatearPregunta(p));
    }
    return finalizarDiagnostico(ctx, decir);
  }

  // ---------------------------------------------------------------- resultado y ruteo

  async function finalizarDiagnostico(ctx, decir) {
    const respuestas = await almacen.respuestasVigentes(ctx.diag.id);
    const resultado = calcularResultado(respuestas, catalogo);
    const edad = respuestas['3011']?.valor_numerico ?? null;
    const tipoDoc = respuestas['3010']?.opcion_id && respuestas['3010'].opcion_id !== NA ? respuestas['3010'].opcion_id : null;
    const filaResultado = {
      diagnostico_id: ctx.diag.id, ...resultado, tipo_documento: tipoDoc, es_menor: typeof edad === 'number' ? edad < 18 : null,
      reglas_version: reglasVersionDe(catalogo),
    };
    await almacen.guardarResultado(filaResultado);
    await actualizar(ctx, { estado: 'completo', completado_en: ahora().toISOString(), contexto: {} });

    const evaluar = seEvaluaConAliados({ edad, banda: resultado.banda });
    let matches = [];
    if (evaluar) {
      const perfil = perfilDesde({ telefono: ctx.participante.telefono, respuestas, resultado });
      matches = aliadosActivos().map((a) => evaluarAliado(a, perfil, reglasTabla[a.id]));
      await almacen.guardarMatches(ctx.diag.id, matches);
    }
    const aplican = matches.filter((m) => m.n_faltantes === 0).map((m) => nombreAliado(m.aliado_id));

    // La ruta se decide antes de enviar el resultado para poder llenar {{siguiente_paso}}.
    const menor = typeof edad !== 'number' || edad < 18;
    let orden = [];
    if (evaluar) {
      const excluidos = (await almacen.enviosDe(ctx.participante.id)).map((e) => e.aliado_id);
      orden = ordenarPorMatch(matches, aliadosActivos(), excluidos);
    }
    let ruta;
    if (!evaluar) ruta = menor ? 'menor' : 'rojo';
    else if (!orden.length) ruta = 'ya_enviados';
    else if (resultado.banda === 'verde') ruta = 'ruta1';
    else ruta = !resultado.detalles.length && !detallesDeFaltantes(orden[0].faltantes).length && orden[0].n_faltantes === 0 ? 'ruta1' : 'ruta2';

    decir(await mensajeFinal({ ctx, respuestas, resultado, aplican, ruta }));
    alCambiar({ tipo: 'diagnostico_completo', diagnostico_id: ctx.diag.id });

    if (!evaluar) {
      if (menor) decir(T.menor); // menor de edad o sin edad: sin aliados
      else decir(`${T.rojo} ${T.invitacion}`);
      return irACierre(ctx, decir);
    }

    if (!orden.length) {
      decir(T.yaEnviados);
      return irACierre(ctx, decir);
    }
    const mejor = orden[0];
    await setContexto(ctx, { aliadoActual: mejor.aliado_id });

    if (resultado.banda === 'verde') return ruta1Inicio(ctx, mejor, decir);
    return ruta2Inicio(ctx, resultado, mejor, respuestas, decir);
  }

  /**
   * Mensaje de resultado: la plantilla publicada en el panel si existe; si no hay
   * o falla al armarse, el mensaje de siempre (plantillaResultado.js).
   */
  async function mensajeFinal({ ctx, respuestas, resultado, aplican, ruta }) {
    const deCodigo = () => mensajeResultado({
      respuestas, resultado, aliadosQueAplican: aplican, mostrarCapacidad: config.mostrarCapacidad, nombreDetalle: nombreDet,
    });
    const pl = plantillaPublicada;
    if (!pl?.cuerpo_texto) return deCodigo();
    try {
      const [anterior, taller] = await Promise.all([
        almacen.resultadoAnterior ? almacen.resultadoAnterior(ctx.participante.id, ctx.diag.version) : null,
        ctx.diag.taller_id ? almacen.tallerPorId(ctx.diag.taller_id) : null,
      ]);
      return mensajeDesdePlantilla(pl, {
        respuestas, resultado, catalogo, aliadosQueAplican: aplican, siguientePaso: T.siguientePaso[ruta] || '',
        resultadoAnterior: anterior, fecha: ahora(), taller, nombreDetalle: nombreDet,
      }, { avisar });
    } catch (e) {
      log.error?.(`[plantilla] no se pudo usar la plantilla publicada (versión ${pl.version ?? '?'}): ${e.message}. Se usa el mensaje del código.`);
      return deCodigo();
    }
  }

  function aliadosActivos() { return aliados.filter((a) => a.activo !== false); }
  function nombreAliado(id) { return aliados.find((a) => a.id === id)?.nombre || id; }
  function aliadoPorId(id) { return aliados.find((a) => a.id === id); }

  async function ruta1Inicio(ctx, match, decir) {
    if (match.n_faltantes === 0) return enviarEnlace(ctx, match.aliado_id, decir);
    const lista = detallesDeFaltantes(match.faltantes);
    const texto = lista.map((k) => `📌 ${nombreDet(k)}: ${textoDetalle(k, contenidosTabla)}`).join('\n');
    await actualizar(ctx, { pregunta_actual: 'r1_requisito' });
    return decir(T.requisitoAliado(nombreAliado(match.aliado_id), texto));
  }

  function detallesDeFaltantes(faltantes) {
    return [...new Set(faltantes.map((f) => DETALLE_POR_REQUISITO[f]).filter(Boolean))];
  }

  async function ruta2Inicio(ctx, resultado, mejor, respuestas, decir) {
    const lista = [...new Set([...resultado.detalles, ...detallesDeFaltantes(mejor.faltantes)])];
    if (!lista.length && mejor.n_faltantes === 0) return enviarEnlace(ctx, mejor.aliado_id, decir); // PRD 10.2: se trata como Ruta 1
    await almacen.guardarRuta2(ctx.diag.id, { detalles: lista });
    await actualizar(ctx, { pregunta_actual: 'r2_ofrece' });
    return decir(T.ruta2Resumen(nombrePila(respuestas['3009']?.valor_texto) || 'emprendedor(a)', lista.map(nombreDet)));
  }

  async function enviarEnlace(ctx, aliadoId, decir) {
    const aliado = aliadoPorId(aliadoId);
    const envio = await almacen.registrarEnvio({
      participante_id: ctx.participante.id, aliado_id: aliadoId, diagnostico_id: ctx.diag.id,
      estado: aliado.url ? 'enviado' : 'enlace_pendiente',
    });
    if (envio.duplicado) {
      decir(T.yaEnviados);
      return irACierre(ctx, decir);
    }
    const partes = [aliado.url ? T.enlaceListo(aliado.nombre, aliado.url) : T.enlacePendiente(aliado.nombre)];
    if (aliado.id === 'plurall') partes.push(T.mismoCelular);
    partes.push(T.vasASolicitar);
    await setContexto(ctx, { aliadoActual: aliadoId, envioActual: envio.id });
    await actualizar(ctx, { pregunta_actual: 'r1_solicitar' });
    alCambiar({ tipo: 'envio', diagnostico_id: ctx.diag.id });
    return decir(partes.join('\n\n'));
  }

  async function irACierre(ctx, decir) {
    await actualizar(ctx, { pregunta_actual: 'cierre' });
    const conTaller = ctx.diag.origen === 'qr' || ctx.diag.origen === 'declarado';
    return decir(T.cierre(conTaller));
  }

  async function otroAliadoQueAplica(ctx, excluirId) {
    const matches = await almacen.matchesDe(ctx.diag.id);
    const enviados = (await almacen.enviosDe(ctx.participante.id)).map((e) => e.aliado_id);
    return ordenarPorMatch(matches, aliadosActivos(), [...enviados, excluirId]).find((m) => m.n_faltantes === 0) || null;
  }

  async function pasoRuta(ctx, texto, decir) {
    const c = contexto(ctx);
    const paso = ctx.diag.pregunta_actual;
    const sn = parsearSiNo(texto);
    const pedirSiNo = () => decir(T.siONo);

    switch (paso) {
      // ---- Ruta 1
      case 'r1_requisito':
        if (sn === 'si') {
          await almacen.guardarRuta2(ctx.diag.id, { puede_conseguir: true });
          return enviarEnlace(ctx, c.aliadoActual, decir);
        }
        if (sn === 'no') {
          await almacen.guardarRuta2(ctx.diag.id, { puede_conseguir: false });
          await actualizar(ctx, { pregunta_actual: 'r1_razon_no_puede' });
          return decir(T.porQueNoPuede);
        }
        return pedirSiNo();

      case 'r1_razon_no_puede': {
        await almacen.guardarRuta2(ctx.diag.id, { razon: texto.trim().slice(0, 1000), cerrado_en: ahora().toISOString() });
        const otro = await otroAliadoQueAplica(ctx, c.aliadoActual);
        decir(`${T.graciasRazon} ${T.invitacion}`);
        if (otro) {
          await setContexto(ctx, { aliadoOfrecido: otro.aliado_id });
          await actualizar(ctx, { pregunta_actual: 'r1_otro_aliado' });
          return decir(T.ofrecerOtro(nombreAliado(otro.aliado_id)));
        }
        return irACierre(ctx, decir);
      }

      case 'r1_otro_aliado':
        if (sn === 'si') return enviarEnlace(ctx, c.aliadoOfrecido, decir);
        if (sn === 'no') return irACierre(ctx, decir);
        return pedirSiNo();

      case 'r1_solicitar':
        if (sn === 'si') {
          await almacen.actualizarEnvio(c.envioActual, { intencion: 'si' });
          alCambiar({ tipo: 'envio', diagnostico_id: ctx.diag.id });
          decir(T.intencionSi);
          return irACierre(ctx, decir);
        }
        if (sn === 'no') {
          await almacen.actualizarEnvio(c.envioActual, { intencion: 'no' });
          await actualizar(ctx, { pregunta_actual: 'r1_razon_no_solicita' });
          return decir(T.razonesNoSolicitar);
        }
        return pedirSiNo();

      case 'r1_razon_no_solicita': {
        const razon = await clasificarRazon(texto);
        await almacen.actualizarEnvio(c.envioActual, { razon_no: razon === 'otra' ? `otra: ${texto.trim().slice(0, 500)}` : razon });
        alCambiar({ tipo: 'envio', diagnostico_id: ctx.diag.id });
        if (razon === 'otra_entidad') {
          const otro = await otroAliadoQueAplica(ctx, c.aliadoActual);
          if (otro) {
            await setContexto(ctx, { aliadoOfrecido: otro.aliado_id });
            await actualizar(ctx, { pregunta_actual: 'r1_otro_aliado' });
            return decir(T.ofrecerOtro(nombreAliado(otro.aliado_id)));
          }
        }
        if (razon === 'asesor') {
          await actualizar(ctx, { requiere_asesoria: true });
          decir(T.asesor);
        } else {
          decir(T.graciasRazon);
        }
        return irACierre(ctx, decir);
      }

      // ---- Ruta 2
      case 'r2_ofrece':
        if (sn === 'si') {
          await almacen.guardarRuta2(ctx.diag.id, { acepta_conversar: true });
          const lista = await detallesRuta2(ctx);
          const explicaciones = lista.map((k) => `📌 *${nombreDet(k)}*\n${textoDetalle(k, contenidosTabla)}`);
          await actualizar(ctx, { pregunta_actual: 'r2_verifica' });
          return decir(explicaciones.join('\n\n'), T.ruta2Verificar);
        }
        if (sn === 'no') {
          await almacen.guardarRuta2(ctx.diag.id, { acepta_conversar: false, cerrado_en: ahora().toISOString() });
          decir(T.invitacion);
          return irACierre(ctx, decir);
        }
        return pedirSiNo();

      case 'r2_verifica':
        if (sn === 'si') {
          await almacen.guardarRuta2(ctx.diag.id, { puede_conseguir: true });
          await actualizar(ctx, { pregunta_actual: 'r2_presentar' });
          return decir(T.ruta2Presentar);
        }
        if (sn === 'no') {
          await almacen.guardarRuta2(ctx.diag.id, { puede_conseguir: false });
          await actualizar(ctx, { pregunta_actual: 'r2_razon' });
          return decir(T.ruta2PorQueNo);
        }
        return pedirSiNo();

      case 'r2_presentar':
        if (sn === 'si') {
          await almacen.guardarRuta2(ctx.diag.id, { quiere_presentacion: true, cerrado_en: ahora().toISOString() });
          return enviarEnlace(ctx, c.aliadoActual, decir);
        }
        if (sn === 'no') {
          await almacen.guardarRuta2(ctx.diag.id, { quiere_presentacion: false });
          await actualizar(ctx, { pregunta_actual: 'r2_razon' });
          return decir(T.porQueNoPresentar);
        }
        return pedirSiNo();

      case 'r2_razon':
        await almacen.guardarRuta2(ctx.diag.id, { razon: texto.trim().slice(0, 1000), cerrado_en: ahora().toISOString() });
        decir(`${T.graciasRazon} ${T.invitacion}`);
        return irACierre(ctx, decir);

      default:
        return irACierre(ctx, decir);
    }
  }

  async function detallesRuta2(ctx) {
    const resultado = await almacen.resultadoDe(ctx.diag.id);
    const matches = await almacen.matchesDe(ctx.diag.id);
    const mejor = matches.find((m) => m.aliado_id === contexto(ctx).aliadoActual);
    return [...new Set([...(resultado?.detalles || []), ...detallesDeFaltantes(mejor?.faltantes || [])])];
  }

  async function clasificarRazon(texto) {
    const n = normalizar(texto);
    const num = n.match(/^([1-7])\b/);
    const claves = Object.keys(RAZONES_NO_SOLICITAR);
    if (num) return claves[Number(num[1]) - 1];
    const c = await clasificarSeguro('¿Por qué no vas a solicitar el crédito?', RAZONES_NO_SOLICITAR, texto, 'clasificar_razon');
    return c.opcion && c.confianza >= umbrales.confirmar ? c.opcion : 'otra';
  }

  async function clasificarSeguro(pregunta, opciones, texto, tarea = 'otra') {
    try {
      return await modelo.clasificar(pregunta, opciones, texto, tarea);
    } catch {
      return { opcion: null, confianza: 0 };
    }
  }

  async function responderDuda(texto, pregunta) {
    try {
      const r = await modelo.responderDuda(texto, pregunta);
      return r || T.sinInfoDuda;
    } catch {
      return T.sinInfoDuda;
    }
  }

  return {
    procesarMensaje, recargar, aliados: () => aliados,
    // Para pruebas y diagnóstico: qué configuración está usando el motor ahora.
    configuracion: () => ({ reglasTabla, contenidosTabla, plantillaPublicada, reglasVersion: reglasVersionDe(catalogo) }),
  };
}

/** Oculta secuencias de 5 o más dígitos (con puntos o espacios) conservando los 4 últimos. */
export function ocultarDocumento(texto) {
  return String(texto ?? '').replace(/\d[\d. ]{3,}\d/g, (m) => `•••••${m.replace(/\D/g, '').slice(-4)}`);
}
