// Almacén en Supabase (Postgres). Misma interfaz que almacen/memoria.js.
// Usa la llave de servicio (SUPABASE_SERVICE_ROLE_KEY), que solo vive en variables de entorno.

import { createClient } from '@supabase/supabase-js';

const LOTE = 200;

export function crearAlmacenSupabase({ url, llaveServicio }) {
  if (!url || !llaveServicio) throw new Error('Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY');
  const sb = createClient(url, llaveServicio, { auth: { persistSession: false, autoRefreshToken: false } });

  const ok = ({ data, error }) => {
    if (error) throw new Error(`Supabase: ${error.message}`);
    return data;
  };
  const ahora = () => new Date().toISOString();

  /** Lee todas las filas paginando de 1000 en 1000. */
  async function todo(constructor) {
    const filas = [];
    for (let desde = 0; ; desde += 1000) {
      const lote = ok(await constructor().range(desde, desde + 999));
      filas.push(...lote);
      if (lote.length < 1000) return filas;
    }
  }

  async function porLotes(tabla, columna, ids, select = '*') {
    const filas = [];
    for (let i = 0; i < ids.length; i += LOTE) {
      const parte = ids.slice(i, i + LOTE);
      filas.push(...(await todo(() => sb.from(tabla).select(select).in(columna, parte))));
    }
    return filas;
  }

  /** Busca el id de un usuario de Auth por correo: primero en `equipo`, luego en la lista de Auth. */
  async function idUsuarioPorCorreo(correo) {
    const fila = ok(await sb.from('equipo').select('user_id').eq('correo', correo.toLowerCase()).limit(1).maybeSingle());
    if (fila) return fila.user_id;
    for (let page = 1; page <= 50; page += 1) {
      const { data, error } = await sb.auth.admin.listUsers({ page, perPage: 200 });
      if (error) throw new Error(`Supabase Auth: ${error.message}`);
      const u = data.users.find((x) => (x.email || '').toLowerCase() === correo.toLowerCase());
      if (u) return u.id;
      if (data.users.length < 200) return null;
    }
    return null;
  }

  const mapaRespuestas = (filas) => Object.fromEntries(filas.map((r) => [r.pregunta_id, normalizarRespuesta(r)]));
  const normalizarRespuesta = (r) => ({ ...r, valor_numerico: r.valor_numerico == null ? null : Number(r.valor_numerico) });
  const normalizarResultado = (r) => r && ({
    ...r,
    ...Object.fromEntries(['p_costos', 'p_historial', 'p_estabilidad', 'p_ingresos', 'p_documentacion', 'p_mora', 'puntaje_final', 'factor_margen', 'capacidad_mensual']
      .map((k) => [k, r[k] == null ? null : Number(r[k])])),
  });

  return {
    async cargarAliados() {
      const filas = ok(await sb.from('aliados').select('*').order('prioridad'));
      return filas.length ? filas : null;
    },

    async cargarPreguntas() {
      const filas = ok(await sb.from('preguntas').select('*').eq('activa', true).order('orden'));
      if (!filas.length) return null;
      return filas.map((p) => ({
        id: p.id, orden: p.orden, bloque: p.bloque, texto: p.texto, tipo: p.tipo, opciones: p.opciones || undefined,
        dimension: p.dimension, detalle: p.detalle, multiple: p.multiple || undefined,
        ...(p.reglas_puntaje || {}),
      }));
    },

    async buscarTaller(codigo) {
      return ok(await sb.from('talleres').select('*').ilike('codigo_qr', codigo).eq('activo', true).maybeSingle());
    },
    async tallerPorId(id) { return ok(await sb.from('talleres').select('*').eq('id', id).maybeSingle()); },

    async obtenerOCrearParticipante(telefono) {
      const existe = ok(await sb.from('participantes').select('*').eq('telefono', telefono).maybeSingle());
      if (existe) return existe;
      return ok(await sb.from('participantes').upsert({ telefono }, { onConflict: 'telefono' }).select().single());
    },

    async ultimoDiagnostico(participanteId) {
      return ok(await sb.from('diagnosticos').select('*').eq('participante_id', participanteId)
        .order('version', { ascending: false }).limit(1).maybeSingle());
    },

    async crearDiagnostico(datos) { return ok(await sb.from('diagnosticos').insert(datos).select().single()); },

    async actualizarDiagnostico(id, cambios) {
      return ok(await sb.from('diagnosticos').update({ ...cambios, actualizado_en: ahora() }).eq('id', id).select().single());
    },

    async guardarRespuesta(r) {
      const { lista, ...fila } = r; // eslint-disable-line no-unused-vars
      return ok(await sb.from('respuestas').insert(fila).select().single());
    },

    async respuestasVigentes(diagnosticoId) {
      return mapaRespuestas(ok(await sb.from('respuestas_vigentes').select('*').eq('diagnostico_id', diagnosticoId)));
    },

    async guardarResultado(res) {
      return ok(await sb.from('resultados').upsert(res, { onConflict: 'diagnostico_id' }).select().single());
    },
    async resultadoDe(diagnosticoId) {
      return normalizarResultado(ok(await sb.from('resultados').select('*').eq('diagnostico_id', diagnosticoId).maybeSingle()));
    },

    async guardarMatches(diagnosticoId, matches) {
      ok(await sb.from('match_aliados').delete().eq('diagnostico_id', diagnosticoId));
      if (matches.length) ok(await sb.from('match_aliados').insert(matches.map((m) => ({ diagnostico_id: diagnosticoId, ...m }))));
    },
    async matchesDe(diagnosticoId) { return ok(await sb.from('match_aliados').select('*').eq('diagnostico_id', diagnosticoId)); },

    async enviosDe(participanteId) { return ok(await sb.from('envios_enlace').select('*').eq('participante_id', participanteId)); },

    async registrarEnvio(e) {
      const { data, error } = await sb.from('envios_enlace').insert(e).select().single();
      if (error) {
        if (error.code === '23505') { // ya existe (restricción única participante + aliado)
          const existente = ok(await sb.from('envios_enlace').select('*')
            .eq('participante_id', e.participante_id).eq('aliado_id', e.aliado_id).single());
          return { ...existente, duplicado: true };
        }
        throw new Error(`Supabase: ${error.message}`);
      }
      return data;
    },

    async actualizarEnvio(id, cambios) { return ok(await sb.from('envios_enlace').update(cambios).eq('id', id).select().single()); },
    async enviosPendientes() { return ok(await sb.from('envios_enlace').select('*').eq('estado', 'enlace_pendiente')); },
    async envioPorId(id) { return ok(await sb.from('envios_enlace').select('*').eq('id', id).maybeSingle()); },
    async participantePorId(id) { return ok(await sb.from('participantes').select('*').eq('id', id).maybeSingle()); },

    async guardarRuta2(diagnosticoId, cambios) {
      return ok(await sb.from('ruta2').upsert({ diagnostico_id: diagnosticoId, ...cambios }, { onConflict: 'diagnostico_id' }).select().single());
    },
    async guardarSatisfaccion(diagnosticoId, cambios) {
      return ok(await sb.from('satisfaccion').upsert({ diagnostico_id: diagnosticoId, ...cambios }, { onConflict: 'diagnostico_id' }).select().single());
    },

    async registrarMensaje(log) { ok(await sb.from('mensajes_log').insert(log)); },

    async buscarProcesado(mensajeId) {
      const fila = ok(await sb.from('mensajes_procesados').select('respuesta').eq('mensaje_id', mensajeId).maybeSingle());
      return fila?.respuesta || null;
    },
    async guardarProcesado(mensajeId, salida) {
      ok(await sb.from('mensajes_procesados').upsert({ mensaje_id: mensajeId, respuesta: salida }, { onConflict: 'mensaje_id' }));
    },

    async marcarAbandonados(antesDe) {
      ok(await sb.from('diagnosticos').update({ estado: 'abandonado' }).eq('estado', 'en_curso').lt('actualizado_en', antesDe));
    },

    async datosPanel() {
      const completos = await todo(() => sb.from('diagnosticos').select('*').eq('estado', 'completo')
        .order('participante_id').order('version', { ascending: false }));
      const ultimos = new Map();
      for (const d of completos) if (!ultimos.has(d.participante_id)) ultimos.set(d.participante_id, d);
      const diags = [...ultimos.values()];
      const idsDiag = diags.map((d) => d.id);
      const idsPart = diags.map((d) => d.participante_id);

      const [participantes, talleres, respuestas, resultados, matches, envios, ruta2] = await Promise.all([
        porLotes('participantes', 'id', idsPart),
        todo(() => sb.from('talleres').select('*')),
        porLotes('respuestas_vigentes', 'diagnostico_id', idsDiag),
        porLotes('resultados', 'diagnostico_id', idsDiag),
        porLotes('match_aliados', 'diagnostico_id', idsDiag),
        porLotes('envios_enlace', 'participante_id', idsPart),
        porLotes('ruta2', 'diagnostico_id', idsDiag),
      ]);
      const agrupar = (filas, k) => filas.reduce((m, f) => m.set(f[k], [...(m.get(f[k]) || []), f]), new Map());
      const respPorDiag = agrupar(respuestas, 'diagnostico_id');
      const matchPorDiag = agrupar(matches, 'diagnostico_id');
      const envPorPart = agrupar(envios, 'participante_id');

      return diags.map((d) => ({
        participante: participantes.find((p) => p.id === d.participante_id),
        diagnostico: d,
        taller: talleres.find((t) => t.id === d.taller_id) || null,
        respuestas: mapaRespuestas(respPorDiag.get(d.id) || []),
        resultado: normalizarResultado(resultados.find((r) => r.diagnostico_id === d.id) || null),
        matches: matchPorDiag.get(d.id) || [],
        envios: envPorPart.get(d.participante_id) || [],
        ruta2: ruta2.find((r) => r.diagnostico_id === d.id) || null,
      }));
    },

    // ------------------------------------------------ panel de seguimiento
    // Si una tabla nueva no existe todavía, estas lecturas lanzan error y el motor
    // sigue con la última copia en memoria (o con las reglas del código).

    async cargarRequisitosAliado() {
      return ok(await sb.from('requisitos_aliado').select('*').eq('activo', true).order('aliado_id').order('orden'));
    },
    async cargarContenidosDetalle() {
      return ok(await sb.from('contenidos_detalle').select('*').eq('activo', true));
    },
    async cargarPlantillaPublicada() {
      return ok(await sb.from('plantillas_resultado').select('*').eq('estado', 'publicada').maybeSingle());
    },

    async resultadoAnterior(participanteId, version) {
      const previo = ok(await sb.from('diagnosticos').select('id').eq('participante_id', participanteId)
        .eq('estado', 'completo').lt('version', version).order('version', { ascending: false }).limit(1).maybeSingle());
      return previo ? this.resultadoDe(previo.id) : null;
    },

    async registrarUsoModelo(fila) { ok(await sb.from('uso_modelo').insert(fila)); },

    async registrarCanalEstado(fila) { return ok(await sb.from('canal_estado').insert(fila).select().single()); },
    async ultimasRevisionesCanal(n) {
      return ok(await sb.from('canal_estado').select('*').order('revisado_en', { ascending: false }).order('id', { ascending: false }).limit(n));
    },

    async adminsActivos() {
      return ok(await sb.from('equipo').select('user_id, nombre, correo').eq('rol', 'admin').eq('activo', true));
    },

    /**
     * Invita por correo con la API de administración de Supabase Auth (llave de servicio).
     * Si la persona ya tiene usuario, no se reenvía la invitación: se devuelve su id.
     */
    async invitarUsuario(correo, redirectTo) {
      const { data, error } = await sb.auth.admin.inviteUserByEmail(correo, { redirectTo });
      if (!error) return { user_id: data.user.id, ya_existia: false };
      const yaRegistrado = error.status === 422 || /already|registered|exists/i.test(error.message || '')
        || ['email_exists', 'user_already_exists'].includes(error.code);
      if (!yaRegistrado) throw new Error(`Supabase Auth: ${error.message}`);
      const id = await idUsuarioPorCorreo(correo);
      if (!id) throw new Error('Supabase Auth: el usuario ya existe pero no se encontró su id');
      return { user_id: id, ya_existia: true };
    },

    async guardarMiembroEquipo(fila) {
      return ok(await sb.from('equipo').upsert(fila, { onConflict: 'user_id' }).select().single());
    },

    async avanceTaller(codigo) {
      const taller = await this.buscarTaller(codigo);
      if (!taller) return null;
      const diagnosticos = await todo(() => sb.from('diagnosticos')
        .select('id, participante_id, version, estado, pregunta_actual, actualizado_en, completado_en').eq('taller_id', taller.id));
      return { taller, diagnosticos };
    },
  };
}
