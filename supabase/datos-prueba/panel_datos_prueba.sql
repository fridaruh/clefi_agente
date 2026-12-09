-- =============================================================================
-- Datos de prueba del panel de seguimiento (todos ficticios).
--
-- CÓMO USAR
--   Solo en una base de PRUEBA (rama de Supabase o base local), nunca en producción.
--   Va después de las migraciones (esquema, semilla y panel_seguimiento).
--   Es idempotente: se puede correr varias veces, no duplica filas (usa identificadores
--   calculados a partir del teléfono y "on conflict do nothing").
--
-- QUÉ CREA
--   * 2 talleres con formadores distintos (TALLER-QA-0001 y TALLER-QA-0002).
--   * 20 casos del embudo (teléfonos 3000000001 a 3000000020), uno por combinación de etapa y ruta.
--   * 3 casos de movilidad del criterio 3 (3000000101 a 3000000103).
--   * 1 persona con detalles que se resuelven entre versiones (criterio 4): 3000000201.
--   * 1 diagnóstico sin consentimiento (3000000301) y 1 en curso (3000000302).
--   * Respuestas #3009 nombre, #3010 documento, #3008 municipio, etc.
--   * Usuarios en auth.users y filas en equipo: admin, analista, 2 formadores,
--     uno con sesión pero sin fila en equipo y uno con fila inactiva.
--
-- Teléfonos: formato 300000XXXX. Nombres, correos y documentos inventados.
-- Si ya cargaste datos reales en la misma base, los números 3000000XXX no chocan con los reales.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- Usuarios del equipo
-- -----------------------------------------------------------------------------
-- Identificadores fijos para que las pruebas los usen:
--   admin      aaaaaaaa-0000-4000-8000-000000000001
--   analista   aaaaaaaa-0000-4000-8000-000000000002
--   formador 1 aaaaaaaa-0000-4000-8000-000000000003  (formador_nombre = 'Formadora Uno QA', taller 0001)
--   formador 2 aaaaaaaa-0000-4000-8000-000000000004  (formador_nombre = 'Formador Dos QA', taller 0002)
--   sin equipo aaaaaaaa-0000-4000-8000-000000000005  (tiene sesión, no tiene fila en equipo)
--   inactivo   aaaaaaaa-0000-4000-8000-000000000006  (fila en equipo con rol admin pero activo = false)
insert into auth.users (id, email) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'qa-admin@example.test'),
  ('aaaaaaaa-0000-4000-8000-000000000002', 'qa-analista@example.test'),
  ('aaaaaaaa-0000-4000-8000-000000000003', 'qa-formador1@example.test'),
  ('aaaaaaaa-0000-4000-8000-000000000004', 'qa-formador2@example.test'),
  ('aaaaaaaa-0000-4000-8000-000000000005', 'qa-sin-equipo@example.test'),
  ('aaaaaaaa-0000-4000-8000-000000000006', 'qa-inactivo@example.test')
on conflict (id) do nothing;

insert into public.equipo (user_id, nombre, correo, rol, formador_nombre, activo) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'Ana Admin QA',      'qa-admin@example.test',     'admin',    null,                true),
  ('aaaaaaaa-0000-4000-8000-000000000002', 'Beto Analista QA',  'qa-analista@example.test',  'analista', null,                true),
  ('aaaaaaaa-0000-4000-8000-000000000003', 'Formadora Uno QA',  'qa-formador1@example.test', 'formador', 'Formadora Uno QA',  true),
  ('aaaaaaaa-0000-4000-8000-000000000004', 'Formador Dos QA',   'qa-formador2@example.test', 'formador', 'Formador Dos QA',   true),
  ('aaaaaaaa-0000-4000-8000-000000000006', 'Ines Inactiva QA',  'qa-inactivo@example.test',  'admin',    null,                false)
on conflict (user_id) do nothing;

-- -----------------------------------------------------------------------------
-- Talleres
-- -----------------------------------------------------------------------------
insert into public.talleres (id, codigo_qr, fecha, municipio, departamento, formador, lider) values
  ('bbbbbbbb-0000-4000-8000-000000000001', 'TALLER-QA-0001', '2026-12-04', 'Bogotá',   'Bogotá D.C.', 'Formadora Uno QA', 'Lider Uno QA'),
  ('bbbbbbbb-0000-4000-8000-000000000002', 'TALLER-QA-0002', '2026-12-05', 'Medellín', 'Antioquia',   'Formador Dos QA',  'Lider Dos QA')
on conflict (id) do nothing;

-- -----------------------------------------------------------------------------
-- Definición de los casos (tabla temporal; desaparece al terminar)
--   taller: 1 o 2 (taller QA) o null (sin taller)
--   ali:    aliado del match y del envío ('quipu' o 'plurall')
--   match:  'aplica' = 0 faltantes; 'falta' = le falta 1 requisito; null = sin filas de match
--   envio:  'enviado', 'enlace_pendiente' o null
--   seg:    etapas de seguimiento_credito separadas por coma
-- -----------------------------------------------------------------------------
create temp table _qa (
  tel text, ver int, nombre text, edad int, taller int, origen text, estado text,
  banda text, puntaje numeric, detalles jsonb,
  ali text, match text, envio text, intencion text, razon text, seg text, asesoria boolean default false
) on commit drop;

insert into _qa (tel, ver, nombre, edad, taller, origen, estado, banda, puntaje, detalles, ali, match, envio, intencion, razon, seg, asesoria) values
-- ===== 20 casos del embudo (PRD 7.1). Cada comentario dice la etapa esperada en v_embudo.etapa_orden =====
-- Etapa 1: diagnóstico completo, todavía sin resultado cargado
('3000000020', 1, 'Tomasa Ibarra Quiroga',   34, null, 'autonomo', 'completo', null,       null, null,                                   null,     null,     null,               null, null, null, false),
-- Etapa 2: semáforo, sin match con aliado
('3000000001', 1, 'Camila Duarte Rincón',    29, 1, 'qr', 'completo', 'verde',    4.30, '["soportes"]',                          'quipu',  'falta',  null,               null, null, null, false), -- E2. 🟢 Ruta 1, le falta 1 requisito
('3000000002', 1, 'Julián Pardo Mejía',      41, 1, 'qr', 'completo', 'rojo',     1.80, '["margen","deuda_atrasada","lugar"]',   null,     null,     null,               null, null, null, true),  -- E2. 🔴 cierre, persona sin aliado (sin filas de match)
('3000000003', 1, 'Marcela Osorio Vélez',    37, 1, 'qr', 'completo', 'amarillo', 3.10, '["margen","soportes","rut"]',           'quipu',  'falta',  null,               null, null, null, false), -- E2. 🟡 Ruta 2 apenas empezando, aún sin enlace
-- Etapa 3: match con aliado (aplica, 0 faltantes), sin enlace enviado
('3000000004', 1, 'Hernán Salcedo Ruiz',     45, 1, 'qr', 'completo', 'verde',    4.40, '[]',                                    'quipu',  'aplica', null,               null, null, null, false), -- E3. 🟢 Ruta 1
('3000000005', 1, 'Paola Giraldo Neira',     31, 1, 'qr', 'completo', 'amarillo', 3.60, '[]',                                    'quipu',  'aplica', null,               null, null, null, false), -- E3. 🟡 sin detalles, se trata como Ruta 1
-- Etapa 4: enlace enviado o enlace pendiente
('3000000006', 1, 'Rodrigo Beltrán Cano',    52, 1, 'qr', 'completo', 'verde',    4.60, '[]',                                    'quipu',  'aplica', 'enviado',          null, null, null, false), -- E4. 🟢 Ruta 1, enlace enviado
('3000000007', 1, 'Daniela Fonseca Pinto',   27, 1, 'qr', 'completo', 'verde',    4.20, '[]',                                    'plurall','aplica', 'enlace_pendiente', null, null, null, false), -- E4. 🟢 Ruta 1, enlace_pendiente (el aliado aún no tiene URL)
('3000000008', 1, 'Esteban Quintero Mora',   39, 1, 'qr', 'completo', 'amarillo', 3.40, '["soportes"]',                          'quipu',  'falta',  'enviado',          null, null, null, false), -- E4. 🟡 Ruta 2 salta de 2 a 4 (no aparece como "aplica", pero recibió enlace)
('3000000009', 1, 'Lucía Montoya Arango',    33, 2, 'qr', 'completo', 'amarillo', 3.00, '["rut","mora"]',                        'plurall','falta',  'enlace_pendiente', null, null, null, false), -- E4. 🟡 Ruta 2 salta de 2 a 4 con enlace_pendiente
('3000000012', 1, 'Mateo Cárdenas Lozano',   48, 2, 'qr', 'completo', 'verde',    4.70, '[]',                                    'quipu',  'aplica', 'enviado',          'no', 'No necesito un crédito por ahora', null, false), -- E4. 🟢 respondió "No": se queda en 4
-- Etapa 5: va a solicitar
('3000000010', 1, 'Valentina Restrepo Gil',  26, 2, 'qr', 'completo', 'verde',    4.10, '[]',                                    'quipu',  'aplica', 'enviado',          'si', null, null, false), -- E5. 🟢 Ruta 1, va a solicitar
('3000000011', 1, 'Andrés Camargo Peña',     36, 2, 'qr', 'completo', 'amarillo', 3.50, '["lugar"]',                             'plurall','falta',  'enviado',          'si', null, null, false), -- E5. 🟡 Ruta 2, va a solicitar
-- Etapa 6: postuló (rechazado también queda aquí)
('3000000013', 1, 'Sofía Villamizar Ortiz',  30, 2, 'qr', 'completo', 'verde',    4.25, '[]',                                    'quipu',  'aplica', 'enviado',          'si', null, 'postulo', false), -- E6. 🟢 postuló
('3000000014', 1, 'Felipe Acosta Rueda',     43, 2, 'qr', 'completo', 'verde',    4.35, '[]',                                    'quipu',  'aplica', 'enviado',          'si', null, 'rechazado', false), -- E6. 🟢 rechazado: queda en Postuló (no es etapa, es etiqueta)
('3000000015', 1, 'Natalia Sandoval Prieto', 35, 2, 'qr', 'completo', 'amarillo', 3.70, '["cuenta_bancaria"]',                   'plurall','falta',  'enviado',          'si', null, 'postulo', false), -- E6. 🟡 Ruta 2, postuló
-- Etapa 7: aprobado
('3000000016', 1, 'Gabriel Ospina Ferro',    50, 2, 'qr', 'completo', 'verde',    4.80, '[]',                                    'quipu',  'aplica', 'enviado',          'si', null, 'postulo,aprobado', false), -- E7. 🟢 aprobado
('3000000017', 1, 'Isabela Rojas Cuesta',    28, 1, 'qr', 'completo', 'amarillo', 3.90, '["correo"]',                            'plurall','falta',  'enviado',          'si', null, 'postulo,aprobado', false), -- E7. 🟡 Ruta 2, aprobado
-- Etapa 8: pagando
('3000000018', 1, 'Sebastián Palacio León',  46, 1, 'qr', 'completo', 'verde',    4.55, '[]',                                    'quipu',  'aplica', 'enviado',          'si', null, 'postulo,aprobado,pagando', false), -- E8. 🟢 recorrió todo el camino
('3000000019', 1, 'Carolina Escobar Naranjo',38, 2, 'qr', 'completo', 'verde',    4.90, '[]',                                    'plurall','aplica', 'enviado',          'si', null, 'pagando', false), -- E8. 🟢 solo tiene el registro de "pagando" (la etapa más alta gana)
-- ===== 3 casos de movilidad (criterio 3): esperado movilidad 50 % y repetición 67 % =====
('3000000101', 1, 'Martina Aguirre Solano',  32, 1, 'qr', 'completo', 'amarillo', 3.20, '["margen"]',                            null, null, null, null, null, null, false), -- M1 v1. 🟡 (empieza en amarillo)
('3000000101', 2, 'Martina Aguirre Solano',  32, 1, 'qr', 'completo', 'verde',    4.20, '[]',                                    null, null, null, null, null, null, false), -- M1 v2. 🟢 (movilidad 🟡 a 🟢). Etapa esperada: 2
('3000000102', 1, 'Ricardo Londoño Bravo',   44, 2, 'qr', 'completo', 'amarillo', 3.00, '["margen","rut"]',                      null, null, null, null, null, null, false), -- M2 v1. 🟡
('3000000102', 2, 'Ricardo Londoño Bravo',   44, 2, 'qr', 'completo', 'amarillo', 3.40, '["rut"]',                               null, null, null, null, null, null, false), -- M2 v2. 🟡 (repitió y sigue en 🟡). Etapa esperada: 2
('3000000103', 1, 'Yolanda Campos Zapata',   56, null, 'declarado', 'completo', 'amarillo', 2.90, '["margen"]',                  null, null, null, null, null, null, false), -- M3 v1. 🟡 sin repetir. Etapa esperada: 2
-- ===== Criterio 4: detalles que se resuelven entre versiones =====
-- v1 {margen, soportes, rut}  ->  v2 {soportes, pagos_digitales}  ->  v3 {pagos_digitales}
-- Resueltos esperados: v1 a v2 = margen, rut; v2 a v3 = soportes. La v4 está en curso y no cuenta.
('3000000201', 1, 'Olga Barrios Tamayo',     40, 1, 'qr', 'completo', 'amarillo', 3.00, '["margen","soportes","rut"]',           null, null, null, null, null, null, false), -- D1 v1
('3000000201', 2, 'Olga Barrios Tamayo',     40, 1, 'qr', 'completo', 'amarillo', 3.30, '["soportes","pagos_digitales"]',        null, null, null, null, null, null, false), -- D1 v2
('3000000201', 3, 'Olga Barrios Tamayo',     40, 1, 'qr', 'completo', 'amarillo', 3.80, '["pagos_digitales"]',                   null, null, null, null, null, null, false), -- D1 v3. Etapa esperada: 2
('3000000201', 4, 'Olga Barrios Tamayo',     40, 1, 'qr', 'en_curso', null,       null, null,                                    null, null, null, null, null, null, false), -- D1 v4 en curso: no es la vigente
-- ===== Sin consentimiento y en curso =====
('3000000301', 1, 'Persona Sin Consentimiento', 33, 1, 'qr', 'sin_consentimiento', null, null, null,                             null, null, null, null, null, null, false), -- S1. No debe verlo ningún rol
('3000000302', 1, 'Eliana Pacheco Suárez',   29, 2, 'qr', 'en_curso', null,       null, null,                                    null, null, null, null, null, null, false); -- E1. Con consentimiento, aún no termina (no entra al embudo)

-- -----------------------------------------------------------------------------
-- Participantes y diagnósticos
-- -----------------------------------------------------------------------------
insert into public.participantes (id, telefono, creado_en)
select distinct md5('qa-p-' || tel)::uuid, tel, timestamptz '2026-12-04 09:00:00-05'
from _qa
on conflict (id) do nothing;

insert into public.diagnosticos (id, participante_id, version, taller_id, origen, taller_declarado,
                                 consentimiento, consentimiento_en, estado, requiere_asesoria,
                                 creado_en, actualizado_en, completado_en)
select md5('qa-d-' || tel || '-' || ver)::uuid,
       md5('qa-p-' || tel)::uuid,
       ver,
       case taller when 1 then 'bbbbbbbb-0000-4000-8000-000000000001'::uuid
                   when 2 then 'bbbbbbbb-0000-4000-8000-000000000002'::uuid end,
       origen,
       case when origen = 'declarado' then 'Taller de Cali (declarado por la persona)' end,
       estado <> 'sin_consentimiento',
       case when estado <> 'sin_consentimiento' then timestamptz '2026-12-04 09:05:00-05' + (ver * interval '14 days') end,
       estado,
       asesoria,
       timestamptz '2026-12-04 09:00:00-05' + (ver * interval '14 days'),
       timestamptz '2026-12-04 10:00:00-05' + (ver * interval '14 days') + ((tel::bigint % 100) * interval '1 minute'),
       case when estado = 'completo' then timestamptz '2026-12-04 10:00:00-05' + (ver * interval '14 days') + ((tel::bigint % 100) * interval '1 minute') end
from _qa
on conflict (id) do nothing;

-- -----------------------------------------------------------------------------
-- Respuestas (#3009 nombre, #3011 edad, #3010 documento, #3012 correo, #3006 departamento,
-- #3008 municipio, #3045 actividad, #3047 y #3048 propósito). Solo si el diagnóstico no tiene aún.
-- -----------------------------------------------------------------------------
insert into public.respuestas (diagnostico_id, pregunta_id, texto_crudo, opcion_id, valor_numerico, valor_texto, confianza, intento, creado_en)
select md5('qa-d-' || q.tel || '-' || q.ver)::uuid, x.pregunta_id, x.texto_crudo, x.opcion_id, x.valor_numerico, x.valor_texto, 1, 1,
       timestamptz '2026-12-04 09:10:00-05' + (q.ver * interval '14 days') + (x.ord * interval '1 minute')
from _qa q
cross join lateral (values
  (1, '3009', q.nombre,                                     null::text,  null::numeric,   q.nombre),
  (2, '3011', q.edad::text,                                 null,        q.edad::numeric, null),
  (3, '3010', case q.tel when '3000000001' then 'mi cedula es C.C. 1012345678'
                         when '3000000301' then 'C.C. 1099999999'
                         else 'C.C. 10' || right(q.tel, 8) end,
                                                            null,        null,            case q.tel when '3000000001' then 'C.C. 1012345678'
                                                                                                    when '3000000301' then 'C.C. 1099999999'
                                                                                                    else 'C.C. 10' || right(q.tel, 8) end),
  (4, '3012', lower(split_part(q.nombre, ' ', 1)) || q.tel || '@example.test', null, null,  lower(split_part(q.nombre, ' ', 1)) || q.tel || '@example.test'),
  (5, '3006', case q.taller when 1 then 'Bogotá D.C.' when 2 then 'Antioquia' else 'Valle del Cauca' end, null, null, case q.taller when 1 then 'Bogotá D.C.' when 2 then 'Antioquia' else 'Valle del Cauca' end),
  (6, '3008', case q.taller when 1 then 'Bogotá' when 2 then 'Medellín' else 'Cali' end,                  null, null, case q.taller when 1 then 'Bogotá' when 2 then 'Medellín' else 'Cali' end),
  (7, '3045', 'vendo cosas en una tienda',                  'comercio',  null,            null),
  (8, '3047', 'surtir la tienda',                           'mercancia', null,            null),
  (9, '3048', 'Quiero comprar mercancía para vender más',   null,        null,            'Quiero comprar mercancía para vender más')
) as x(ord, pregunta_id, texto_crudo, opcion_id, valor_numerico, valor_texto)
where (q.estado <> 'sin_consentimiento' or x.pregunta_id in ('3009', '3010'))   -- S1 solo con nombre y documento (para probar que no se filtran)
  and (q.estado <> 'en_curso' or x.pregunta_id in ('3009', '3011'))
  and not exists (select 1 from public.respuestas r where r.diagnostico_id = md5('qa-d-' || q.tel || '-' || q.ver)::uuid);

-- Corrección de una respuesta: la persona 3000000001 corrige su nombre. La vigente es la más reciente.
insert into public.respuestas (diagnostico_id, pregunta_id, texto_crudo, valor_texto, confianza, intento, creado_en)
select md5('qa-d-3000000001-1')::uuid, '3009', 'camila duarte rincon (corrección)', 'Camila Duarte Rincón', 1, 2, timestamptz '2026-12-04 09:40:00-05'
where not exists (select 1 from public.respuestas where diagnostico_id = md5('qa-d-3000000001-1')::uuid and intento = 2 and pregunta_id = '3009');

-- -----------------------------------------------------------------------------
-- Resultados, match con aliados, envíos y seguimiento
-- -----------------------------------------------------------------------------
insert into public.resultados (diagnostico_id, p_costos, p_historial, p_estabilidad, p_ingresos, p_documentacion, p_mora,
                               puntaje_final, banda, factor_margen, capacidad_mensual, detalles, tipo_documento, es_menor)
select md5('qa-d-' || tel || '-' || ver)::uuid, puntaje, puntaje, puntaje, puntaje, puntaje, puntaje,
       puntaje, banda, 0.425, case when banda = 'rojo' then 0 else 1200000 end, detalles, 'CC', false
from _qa
where banda is not null
on conflict (diagnostico_id) do nothing;

insert into public.match_aliados (diagnostico_id, aliado_id, faltantes, n_faltantes, etiqueta, mensaje, grupo)
select md5('qa-d-' || tel || '-' || ver)::uuid, a.id,
       case when a.id = ali and match = 'falta' then '["soportes"]'::jsonb else '[]'::jsonb end,
       case when a.id = ali then (case match when 'aplica' then 0 else 1 end) else (case match when 'aplica' then 2 else 3 end) end,
       case when a.id = ali then (case match when 'aplica' then 'Aplica' else 'Te falta 1' end) else 'Te faltan varios' end,
       'Mensaje de prueba',
       case when a.id = ali then (case match when 'aplica' then 1 else 2 end) else 4 end
from _qa
cross join (values ('quipu'), ('plurall')) as a(id)
where match is not null
on conflict (diagnostico_id, aliado_id) do nothing;

insert into public.envios_enlace (id, participante_id, aliado_id, diagnostico_id, estado, intencion, razon_no, enviado_en)
select md5('qa-e-' || tel || '-' || ver)::uuid, md5('qa-p-' || tel)::uuid, ali, md5('qa-d-' || tel || '-' || ver)::uuid,
       envio, intencion, razon, timestamptz '2026-12-05 11:00:00-05' + ((tel::bigint % 100) * interval '1 minute')
from _qa
where envio is not null
on conflict (id) do nothing;

insert into public.seguimiento_credito (id, participante_id, aliado_id, etapa, fecha, fuente, nota, registrado_por, creado_en)
select md5('qa-s-' || tel || '-' || s.etapa)::uuid, md5('qa-p-' || tel)::uuid, ali, s.etapa,
       date '2026-12-08', 'manual', 'Dato de prueba', 'aaaaaaaa-0000-4000-8000-000000000002'::uuid,
       timestamptz '2026-12-08 10:00:00-05' + (s.ord * interval '1 hour')
from _qa
cross join lateral unnest(string_to_array(seg, ',')) with ordinality as s(etapa, ord)
where seg is not null
on conflict (id) do nothing;

-- Ruta 2 y satisfacción de algunos casos
insert into public.ruta2 (diagnostico_id, detalles, acepta_conversar, puede_conseguir, quiere_presentacion, razon, cerrado_en) values
  (md5('qa-d-3000000008-1')::uuid, '["soportes"]', true, true,  true,  null, timestamptz '2026-12-05 10:30:00-05'),
  (md5('qa-d-3000000009-1')::uuid, '["rut","mora"]', true, false, false, 'No tengo tiempo este mes', timestamptz '2026-12-05 10:40:00-05')
on conflict (diagnostico_id) do nothing;

insert into public.satisfaccion (diagnostico_id, calificacion_1a5, mejora_texto) values
  (md5('qa-d-3000000004-1')::uuid, 5, 'Todo bien'),
  (md5('qa-d-3000000006-1')::uuid, 4, 'Que sea más corto')
on conflict (diagnostico_id) do nothing;

-- -----------------------------------------------------------------------------
-- Conversación (mensajes_log). Incluye el mensaje real donde la persona escribe su documento.
-- -----------------------------------------------------------------------------
insert into public.mensajes_log (diagnostico_id, direccion, texto, mensaje_id, creado_en)
select md5('qa-d-' || m.tel || '-1')::uuid, m.direccion, m.texto, 'qa-' || m.tel || '-' || m.ord, timestamptz '2026-12-04 09:10:00-05' + (m.ord * interval '1 minute')
from (values
  ('3000000001', 1, 'salida',  '👉 ¿Cuál es tu documento de identidad?'),
  ('3000000001', 2, 'entrada', 'mi cedula es C.C. 1012345678'),
  ('3000000001', 3, 'salida',  '👉 ¿Cuál es tu correo electrónico?'),
  ('3000000004', 1, 'salida',  '👉 ¿Cuál es tu documento de identidad?'),
  ('3000000004', 2, 'entrada', 'C.C. 1000000004'),
  ('3000000302', 1, 'salida',  '👉 ¿Cuál es tu nombre completo?'),
  ('3000000302', 2, 'entrada', 'Eliana Pacheco Suárez'),
  ('3000000301', 1, 'entrada', 'C.C. 1099999999')
) as m(tel, ord, direccion, texto)
where not exists (select 1 from public.mensajes_log l where l.mensaje_id = 'qa-' || m.tel || '-' || m.ord);

-- -----------------------------------------------------------------------------
-- Canal y consumo del modelo (solo admin debe verlos)
-- -----------------------------------------------------------------------------
insert into public.canal_estado (revisado_en, conectado, latencia_ms, detalle, origen)
select timestamptz '2026-12-09 08:00:00-05', true, 120, 'QA: conectado', 'cron'
where not exists (select 1 from public.canal_estado where detalle = 'QA: conectado');
insert into public.canal_estado (revisado_en, conectado, latencia_ms, detalle, origen)
select timestamptz '2026-12-09 08:05:00-05', false, null, 'QA: desconectado', 'manual'
where not exists (select 1 from public.canal_estado where detalle = 'QA: desconectado');

insert into public.uso_modelo (diagnostico_id, tarea, modelo, tokens_entrada, tokens_salida, duracion_ms, ok, creado_en)
select md5('qa-d-3000000001-1')::uuid, t.tarea, 'qa-modelo', t.te, t.ts, t.ms, t.ok, timestamptz '2026-12-04 09:20:00-05'
from (values ('interpretar', 800, 60, 900, true), ('duda', 500, 120, 1500, true), ('otra', 300, 0, 2500, false)) as t(tarea, te, ts, ms, ok)
where not exists (select 1 from public.uso_modelo where modelo = 'qa-modelo');

commit;
