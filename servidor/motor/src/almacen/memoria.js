// Almacén en memoria: misma interfaz que el de Supabase. Se usa en pruebas,
// en el simulador de chat y en desarrollo local sin base de datos.

import { randomUUID } from 'node:crypto';

const copia = (x) => (x == null ? x : structuredClone(x));

// `reloj` permite que las pruebas usen la misma hora simulada que el motor.
export function crearAlmacenMemoria({
  talleres = [], aliados = null, preguntas = null, requisitos = [], contenidos = [], plantillas = [], equipo = [],
  reloj = () => new Date(),
} = {}) {
  const ahora = () => reloj().toISOString();
  const db = {
    talleres: talleres.map((t) => ({ id: randomUUID(), activo: true, ...t })),
    participantes: [], diagnosticos: [], respuestas: [], resultados: [], match_aliados: [],
    envios_enlace: [], ruta2: [], satisfaccion: [], mensajes_log: [], mensajes_procesados: new Map(),
    // Tablas del panel de seguimiento
    requisitos_aliado: copia(requisitos), contenidos_detalle: copia(contenidos), plantillas_resultado: copia(plantillas),
    canal_estado: [], uso_modelo: [], equipo: copia(equipo), usuarios_auth: [],
  };
  let siguienteId = 1;

  const upsert = (tabla, clave, valor) => {
    const i = db[tabla].findIndex((r) => r[clave] === valor[clave]);
    if (i >= 0) db[tabla][i] = { ...db[tabla][i], ...valor };
    else db[tabla].push({ ...valor });
    return copia(db[tabla][i >= 0 ? i : db[tabla].length - 1]);
  };

  return {
    _db: db,

    async cargarAliados() { return aliados ? copia(aliados) : null; },
    async cargarPreguntas() { return preguntas ? copia(preguntas) : null; },

    async buscarTaller(codigo) {
      return copia(db.talleres.find((t) => t.activo && t.codigo_qr.toUpperCase() === codigo.toUpperCase()) || null);
    },
    async tallerPorId(id) { return copia(db.talleres.find((t) => t.id === id) || null); },

    async obtenerOCrearParticipante(telefono) {
      let p = db.participantes.find((x) => x.telefono === telefono);
      if (!p) { p = { id: randomUUID(), telefono, creado_en: ahora() }; db.participantes.push(p); }
      return copia(p);
    },

    async ultimoDiagnostico(participanteId) {
      const lista = db.diagnosticos.filter((d) => d.participante_id === participanteId);
      return copia(lista.sort((a, b) => b.version - a.version)[0] || null);
    },

    async crearDiagnostico(datos) {
      const d = { id: randomUUID(), contexto: {}, intentos_pregunta_actual: 0, creado_en: ahora(), actualizado_en: ahora(), ...datos };
      db.diagnosticos.push(d);
      return copia(d);
    },

    async actualizarDiagnostico(id, cambios) {
      const d = db.diagnosticos.find((x) => x.id === id);
      Object.assign(d, cambios, { actualizado_en: ahora() });
      return copia(d);
    },

    async guardarRespuesta(r) {
      const fila = { id: randomUUID(), creado_en: ahora(), ...r };
      db.respuestas.push(fila);
      return copia(fila);
    },

    async respuestasVigentes(diagnosticoId) {
      const mapa = {};
      for (const r of db.respuestas.filter((x) => x.diagnostico_id === diagnosticoId)) mapa[r.pregunta_id] = r;
      return copia(mapa);
    },

    async guardarResultado(res) { return upsert('resultados', 'diagnostico_id', res); },
    async resultadoDe(diagnosticoId) { return copia(db.resultados.find((r) => r.diagnostico_id === diagnosticoId) || null); },

    async guardarMatches(diagnosticoId, matches) {
      db.match_aliados = db.match_aliados.filter((m) => m.diagnostico_id !== diagnosticoId);
      for (const m of matches) db.match_aliados.push({ diagnostico_id: diagnosticoId, ...m });
    },
    async matchesDe(diagnosticoId) { return copia(db.match_aliados.filter((m) => m.diagnostico_id === diagnosticoId)); },

    async enviosDe(participanteId) { return copia(db.envios_enlace.filter((e) => e.participante_id === participanteId)); },

    async registrarEnvio(e) {
      const existe = db.envios_enlace.find((x) => x.participante_id === e.participante_id && x.aliado_id === e.aliado_id);
      if (existe) return { ...copia(existe), duplicado: true };
      const fila = { id: randomUUID(), intencion: null, razon_no: null, enviado_en: ahora(), ...e };
      db.envios_enlace.push(fila);
      return copia(fila);
    },

    async actualizarEnvio(id, cambios) {
      const e = db.envios_enlace.find((x) => x.id === id);
      Object.assign(e, cambios);
      return copia(e);
    },

    async enviosPendientes() { return copia(db.envios_enlace.filter((e) => e.estado === 'enlace_pendiente')); },

    async guardarRuta2(diagnosticoId, cambios) { return upsert('ruta2', 'diagnostico_id', { diagnostico_id: diagnosticoId, ...cambios }); },
    async guardarSatisfaccion(diagnosticoId, cambios) { return upsert('satisfaccion', 'diagnostico_id', { diagnostico_id: diagnosticoId, ...cambios }); },

    async registrarMensaje(log) { db.mensajes_log.push({ creado_en: ahora(), ...log }); },

    async buscarProcesado(mensajeId) { return copia(db.mensajes_procesados.get(mensajeId) || null); },
    async guardarProcesado(mensajeId, salida) { db.mensajes_procesados.set(mensajeId, copia(salida)); },

    async marcarAbandonados(antesDe) {
      for (const d of db.diagnosticos) {
        if (d.estado === 'en_curso' && d.actualizado_en < antesDe) d.estado = 'abandonado';
      }
    },

    /** Datos para el panel: versión completa más reciente de cada participante. */
    async datosPanel() {
      const salida = [];
      for (const p of db.participantes) {
        const completos = db.diagnosticos.filter((d) => d.participante_id === p.id && d.estado === 'completo')
          .sort((a, b) => b.version - a.version);
        const d = completos[0];
        if (!d) continue;
        salida.push({
          participante: copia(p),
          diagnostico: copia(d),
          taller: copia(db.talleres.find((t) => t.id === d.taller_id) || null),
          respuestas: await this.respuestasVigentes(d.id),
          resultado: await this.resultadoDe(d.id),
          matches: await this.matchesDe(d.id),
          envios: await this.enviosDe(p.id),
          ruta2: copia(db.ruta2.find((r) => r.diagnostico_id === d.id) || null),
        });
      }
      return salida;
    },

    async avanceTaller(codigo) {
      const t = db.talleres.find((x) => x.codigo_qr.toUpperCase() === codigo.toUpperCase());
      if (!t) return null;
      const diags = db.diagnosticos.filter((d) => d.taller_id === t.id);
      return copia({ taller: t, diagnosticos: diags });
    },

    async envioPorId(id) { return copia(db.envios_enlace.find((e) => e.id === id) || null); },
    async participantePorId(id) { return copia(db.participantes.find((p) => p.id === id) || null); },

    // ------------------------------------------------ panel de seguimiento

    async cargarRequisitosAliado() {
      return copia(db.requisitos_aliado.filter((r) => r.activo !== false)
        .sort((a, b) => a.aliado_id.localeCompare(b.aliado_id) || (a.orden ?? 0) - (b.orden ?? 0)));
    },
    async cargarContenidosDetalle() { return copia(db.contenidos_detalle.filter((c) => c.activo !== false)); },
    async cargarPlantillaPublicada() { return copia(db.plantillas_resultado.find((p) => p.estado === 'publicada') || null); },

    /** Resultado de la versión completa más reciente anterior a `version` (para {{cambio_vs_anterior}}). */
    async resultadoAnterior(participanteId, version) {
      const previo = db.diagnosticos
        .filter((d) => d.participante_id === participanteId && d.estado === 'completo' && d.version < version)
        .sort((a, b) => b.version - a.version)[0];
      return previo ? this.resultadoDe(previo.id) : null;
    },

    async registrarUsoModelo(fila) { db.uso_modelo.push({ id: siguienteId++, creado_en: ahora(), ...fila }); },

    async registrarCanalEstado(fila) {
      const f = { id: siguienteId++, revisado_en: ahora(), origen: 'cron', ...fila };
      db.canal_estado.push(f);
      return copia(f);
    },
    async ultimasRevisionesCanal(n) {
      return copia([...db.canal_estado].sort((a, b) => b.id - a.id).slice(0, n));
    },

    async adminsActivos() { return copia(db.equipo.filter((e) => e.rol === 'admin' && e.activo !== false)); },

    /** Simula supabase.auth.admin.inviteUserByEmail. Devuelve { user_id, ya_existia }. */
    async invitarUsuario(correo, redirectTo) {
      const existe = db.usuarios_auth.find((u) => u.email === correo);
      if (existe) return { user_id: existe.id, ya_existia: true };
      const u = { id: randomUUID(), email: correo, invitado_con: redirectTo };
      db.usuarios_auth.push(u);
      return { user_id: u.id, ya_existia: false };
    },

    async guardarMiembroEquipo(fila) { return upsert('equipo', 'user_id', fila); },
  };
}
