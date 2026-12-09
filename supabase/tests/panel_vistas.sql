-- =============================================================================
-- Pruebas de las vistas del panel (criterios de aceptación 2, 3 y 4 del PRD, sección 14)
--   Criterio 2: embudo, 20 casos, etapa esperada = etapa mostrada.
--   Criterio 3: movilidad 50 % y repetición 67 % con 3 personas.
--   Criterio 4: detalles resueltos = diferencia de resultados.detalles entre versiones consecutivas.
--
-- Requiere: migraciones aplicadas y datos-prueba/panel_datos_prueba.sql cargado.
-- No deja rastro (rollback al final). Sale con error si algo falla.
-- =============================================================================
\set ON_ERROR_STOP on
begin;
\ir _ayudas.sql

-- =============================================================================
-- CONSULTA DE REFERENCIA de la métrica de movilidad (PRD 9.1).
-- Es la consulta SQL directa contra la cual deben coincidir las cifras del dashboard.
-- p_ids = lista de participantes a medir (null = todos los que el rol puede ver).
--   movilidad_pct  : de quienes empezaron en amarillo y tienen 2 o más versiones completas,
--                    % cuya versión más reciente es verde.
--   repeticion_pct : de quienes empezaron en amarillo, % con al menos una versión más.
--   cambio_medio   : promedio de (puntaje_actual - puntaje_inicial) entre quienes repitieron.
-- =============================================================================
create function qa.movilidad_ref(p_ids uuid[] default null)
returns table (empezaron_amarillo bigint, repitieron bigint, llegaron_verde bigint,
               movilidad_pct numeric, repeticion_pct numeric, cambio_medio numeric)
language sql stable as $$
  select count(*) filter (where banda_inicial = 'amarillo'),
         count(*) filter (where banda_inicial = 'amarillo' and versiones >= 2),
         count(*) filter (where banda_inicial = 'amarillo' and versiones >= 2 and banda_actual = 'verde'),
         round(100.0 * count(*) filter (where banda_inicial = 'amarillo' and versiones >= 2 and banda_actual = 'verde')
               / nullif(count(*) filter (where banda_inicial = 'amarillo' and versiones >= 2), 0)),
         round(100.0 * count(*) filter (where banda_inicial = 'amarillo' and versiones >= 2)
               / nullif(count(*) filter (where banda_inicial = 'amarillo'), 0)),
         round(avg(puntaje_actual - puntaje_inicial) filter (where banda_inicial = 'amarillo' and versiones >= 2), 2)
  from public.v_movilidad
  where p_ids is null or participante_id = any (p_ids)
$$;

grant execute on function qa.movilidad_ref(uuid[]) to authenticated;

-- =============================================================================
-- Criterio 2: embudo. (teléfono, etapa esperada, comentario del caso)
-- =============================================================================
create temp table _esperado_embudo (tel text primary key, etapa int not null, caso text);
insert into _esperado_embudo values
  ('3000000020', 1, 'diagnóstico completo sin resultado'),
  ('3000000001', 2, '🟢 Ruta 1, le falta 1 requisito'),
  ('3000000002', 2, '🔴 cierre, persona sin aliado'),
  ('3000000003', 2, '🟡 Ruta 2 sin avance'),
  ('3000000004', 3, '🟢 aplica a aliado'),
  ('3000000005', 3, '🟡 sin detalles, aplica a aliado'),
  ('3000000006', 4, '🟢 enlace enviado'),
  ('3000000007', 4, '🟢 enlace_pendiente'),
  ('3000000008', 4, '🟡 Ruta 2 salta de 2 a 4, enviado'),
  ('3000000009', 4, '🟡 Ruta 2 salta de 2 a 4, enlace_pendiente'),
  ('3000000012', 4, '🟢 respondió No, se queda en 4'),
  ('3000000010', 5, '🟢 va a solicitar'),
  ('3000000011', 5, '🟡 Ruta 2 va a solicitar'),
  ('3000000013', 6, '🟢 postuló'),
  ('3000000014', 6, '🟢 rechazado queda en 6'),
  ('3000000015', 6, '🟡 postuló'),
  ('3000000016', 7, '🟢 aprobado'),
  ('3000000017', 7, '🟡 aprobado'),
  ('3000000018', 8, '🟢 postuló, aprobado y pagando'),
  ('3000000019', 8, '🟢 solo pagando'),
  ('3000000101', 2, 'movilidad M1 (vigente v2)'),
  ('3000000102', 2, 'movilidad M2 (vigente v2)'),
  ('3000000103', 2, 'movilidad M3'),
  ('3000000201', 2, 'detalles D1 (vigente v3, la v4 en curso no cuenta)');

do $$
declare v_mal text; r record; v int; ro text;
begin
  perform qa.check('los 20 casos del embudo cubren las 8 etapas',
    (select count(distinct etapa) from _esperado_embudo where tel <= '3000000020') = 8
    and (select count(*) from _esperado_embudo where tel <= '3000000020') = 20);

  -- Como superusuario (sin RLS) y como admin (con RLS) el resultado debe ser el mismo
  foreach ro in array array['postgres','admin','analista'] loop
    v_mal := '';
    if ro = 'postgres' then
      for r in select e.tel, e.etapa as esperada, e.caso,
                      (select v.etapa_orden from public.v_embudo v where v.participante_id = qa.p(e.tel)) as real
               from _esperado_embudo e order by e.tel loop
        if r.real is distinct from r.esperada then v_mal := v_mal || format(' %s[%s]: esperada %s, real %s;', r.tel, r.caso, r.esperada, r.real); end if;
      end loop;
    else
      for r in select e.tel, e.etapa as esperada, e.caso,
                      qa.v(qa.u(ro), 'authenticated', format('select etapa_orden from public.v_embudo where participante_id = %L', qa.p(e.tel)))::int as real
               from _esperado_embudo e order by e.tel loop
        if r.real is distinct from r.esperada then v_mal := v_mal || format(' %s[%s]: esperada %s, real %s;', r.tel, r.caso, r.esperada, r.real); end if;
      end loop;
    end if;
    perform qa.check(format('criterio 2 [%s]: etapa_orden coincide con la esperada en los 24 casos', ro), v_mal = '', nullif(v_mal, ''));
  end loop;

  perform qa.check('v_embudo muestra a cada persona una sola vez',
    (select count(*) from public.v_embudo) = (select count(distinct participante_id) from public.v_embudo));
  perform qa.check('v_embudo no incluye al diagnóstico sin consentimiento ni al que sigue en curso',
    not exists (select 1 from public.v_embudo where participante_id in (qa.p('3000000301'), qa.p('3000000302'))));
  perform qa.check('rechazado es etiqueta: 3000000014 queda en etapa 6 con rechazado = true',
    (select (etapa_orden, rechazado) from public.v_embudo where participante_id = qa.p('3000000014')) = row(6, true));
  perform qa.check('solo 3000000014 tiene la etiqueta rechazado',
    (select count(*) from public.v_embudo where rechazado) = 1);
  perform qa.check('enlace_pendiente: 3000000007 y 3000000009 (y nadie más)',
    (select array_agg(p.telefono order by p.telefono) from public.v_embudo v join public.participantes p on p.id = v.participante_id where v.enlace_pendiente)
      = array['3000000007','3000000009']);
  perform qa.check('3000000008 (Ruta 2) llega a etapa 4 sin aplicar a aliado (salto de 2 a 4)',
    (select (aplica_a_aliado, enlace_enviado, etapa_orden) from public.v_embudo where participante_id = qa.p('3000000008')) = row(false, true, 4));
  perform qa.check('el caso en rojo y sin aliado no tiene match ni envío',
    (select (aplica_a_aliado, enlace_enviado, enlace_pendiente, banda) from public.v_embudo where participante_id = qa.p('3000000002')) = row(false, false, false, 'rojo'::text));
  perform qa.check('el embudo usa la versión vigente: 3000000201 muestra la v3 y 3000000101 la v2',
    (select version from public.v_embudo where participante_id = qa.p('3000000201')) = 3
    and (select version from public.v_embudo where participante_id = qa.p('3000000101')) = 2);
end $$;

-- v_beneficiarios (tarjeta y filtros)
do $$
declare b record;
begin
  select * into b from public.v_beneficiarios where participante_id = qa.p('3000000001');
  perform qa.check('v_beneficiarios usa la respuesta vigente: el nombre corregido de 3000000001',
    b.nombre = 'Camila Duarte Rincón', b.nombre);
  perform qa.check('v_beneficiarios trae edad, correo, municipio, departamento, actividad, propósito y teléfono',
    b.edad = 29 and b.correo = 'camila3000000001@example.test' and b.municipio = 'Bogotá' and b.departamento = 'Bogotá D.C.'
    and b.actividad = 'comercio' and b.proposito = 'mercancia' and b.telefono = '3000000001');
  perform qa.check('v_beneficiarios: formador del taller QR y taller_codigo',
    b.formador = 'Formadora Uno QA' and b.taller_codigo = 'TALLER-QA-0001');
  select * into b from public.v_beneficiarios where participante_id = qa.p('3000000020');
  perform qa.check('v_beneficiarios: persona sin taller por su cuenta aparece como "Por su cuenta"', b.formador = 'Por su cuenta', b.formador);
  select * into b from public.v_beneficiarios where participante_id = qa.p('3000000103');
  perform qa.check('v_beneficiarios: taller declarado muestra el texto declarado', b.formador like 'Taller de Cali%', b.formador);
  select * into b from public.v_beneficiarios where participante_id = qa.p('3000000004');
  perform qa.check('v_beneficiarios: aliado_top es quipu con 0 faltantes (3000000004)', b.aliado_top = 'quipu' and b.aliado_top_faltantes = 0);
  select * into b from public.v_beneficiarios where participante_id = qa.p('3000000002');
  perform qa.check('v_beneficiarios: persona sin aliado tiene aliado_top nulo y requiere_asesoria', b.aliado_top is null and b.requiere_asesoria);
  perform qa.check('v_beneficiarios no tiene columna de documento',
    not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'v_beneficiarios' and column_name in ('documento', 'numero_documento', 'cedula', 'doc')));
end $$;

-- =============================================================================
-- Criterio 3: movilidad con 3 personas (🟡→🟢, 🟡→🟡, 🟡 sin repetir)
-- =============================================================================
do $$
declare ids uuid[] := array[qa.p('3000000101'), qa.p('3000000102'), qa.p('3000000103')];
        m record; ro text; r_global record; v_esp_amarillo int; v_esp_rep int; v_esp_verde int;
begin
  -- Las 3 personas, vistas desde cada rol que puede ver todo
  foreach ro in array array['postgres','admin','analista'] loop
    if ro = 'postgres' then
      select * into m from qa.movilidad_ref(ids);
    else
      perform qa.entrar(qa.u(ro), 'authenticated');
      select * into m from qa.movilidad_ref(ids);
      reset role;
    end if;
    perform qa.check(format('criterio 3 [%s]: movilidad = 50 %% (1 de 2 llegó a verde)', ro), m.movilidad_pct = 50 and m.llegaron_verde = 1 and m.repitieron = 2, row_to_json(m)::text);
    perform qa.check(format('criterio 3 [%s]: repetición = 67 %% (2 de 3 repitieron)', ro), m.repeticion_pct = 67 and m.empezaron_amarillo = 3, row_to_json(m)::text);
    perform qa.check(format('criterio 3 [%s]: cambio medio de puntaje = 0,70 ((4,20-3,20 + 3,40-3,00) / 2)', ro), m.cambio_medio = 0.70, row_to_json(m)::text);
  end loop;

  -- v_movilidad por persona
  perform qa.check('v_movilidad: 🟡→🟢, 🟡→🟡 y 🟡 sin repetir tienen sus bandas y versiones',
    (select array_agg((banda_inicial, banda_actual, versiones)::text order by participante_id = ids[1] desc, participante_id = ids[2] desc)
       from public.v_movilidad where participante_id = any (ids))
    = array['(amarillo,verde,2)', '(amarillo,amarillo,2)', '(amarillo,amarillo,1)']);

  -- Con todos los datos de prueba (incluye los 20 del embudo y a la persona de detalles):
  -- la vista debe coincidir con un cálculo independiente directo sobre diagnosticos y resultados.
  select * into r_global from qa.movilidad_ref(null);
  with c as (
    select d.participante_id, d.version, r.banda, r.puntaje_final
    from public.diagnosticos d join public.resultados r on r.diagnostico_id = d.id where d.estado = 'completo'),
  primera as (select distinct on (participante_id) participante_id, banda from c order by participante_id, version),
  ultima  as (select distinct on (participante_id) participante_id, banda from c order by participante_id, version desc),
  n as (select participante_id, count(*) as n from c group by 1)
  select count(*) filter (where p.banda = 'amarillo'),
         count(*) filter (where p.banda = 'amarillo' and n.n >= 2),
         count(*) filter (where p.banda = 'amarillo' and n.n >= 2 and u.banda = 'verde')
    into v_esp_amarillo, v_esp_rep, v_esp_verde
  from primera p join ultima u using (participante_id) join n using (participante_id);
  perform qa.check('con todos los datos, v_movilidad coincide con un cálculo independiente sobre diagnosticos y resultados',
    r_global.empezaron_amarillo = v_esp_amarillo and r_global.repitieron = v_esp_rep and r_global.llegaron_verde = v_esp_verde,
    format('vista %s/%s/%s, independiente %s/%s/%s', r_global.empezaron_amarillo, r_global.repitieron, r_global.llegaron_verde, v_esp_amarillo, v_esp_rep, v_esp_verde));
  perform qa.check('con todos los datos: 11 empezaron en amarillo, 3 repitieron, 1 llegó a verde (movilidad 33 %, repetición 27 %)',
    (r_global.empezaron_amarillo, r_global.repitieron, r_global.llegaron_verde, r_global.movilidad_pct, r_global.repeticion_pct) = (11, 3, 1, 33, 27),
    row_to_json(r_global)::text);
end $$;

-- =============================================================================
-- Criterio 4: detalles resueltos entre versiones consecutivas
-- =============================================================================
do $$
declare v_dif int; v_mal text; r record;
begin
  -- Cálculo independiente: para cada versión completa, la versión completa anterior de la misma persona;
  -- detalle resuelto = estaba antes y ya no está.
  create temp table _res_esperados on commit drop as
  select a.participante_id, b.version as version_nueva, x.detalle
  from public.diagnosticos b
  join public.resultados rb on rb.diagnostico_id = b.id
  join lateral (
    select a.id, a.participante_id, ra.detalles
    from public.diagnosticos a join public.resultados ra on ra.diagnostico_id = a.id
    where a.participante_id = b.participante_id and a.estado = 'completo' and a.version < b.version
    order by a.version desc limit 1) a on true
  cross join lateral (select jsonb_array_elements_text(a.detalles) as detalle) x
  where b.estado = 'completo'
    and not exists (select 1 from jsonb_array_elements_text(rb.detalles) y where y = x.detalle);

  select count(*) into v_dif from (
    (select participante_id, version_nueva, detalle from _res_esperados
     except select participante_id, version, detalle_id from public.v_detalles_resueltos)
    union all
    (select participante_id, version, detalle_id from public.v_detalles_resueltos
     except select participante_id, version_nueva, detalle from _res_esperados)) q;
  perform qa.check('criterio 4: v_detalles_resueltos coincide con la diferencia de resultados.detalles entre versiones consecutivas (todas las personas)',
    v_dif = 0 and (select count(*) from _res_esperados) = 5, v_dif || ' diferencias; esperados=' || (select count(*) from _res_esperados));

  perform qa.check('criterio 4: 3000000201 v1→v2 resolvió margen y rut',
    (select array_agg(detalle_id order by detalle_id) from public.v_detalles_resueltos where participante_id = qa.p('3000000201') and version = 2) = array['margen','rut']);
  perform qa.check('criterio 4: 3000000201 v2→v3 resolvió soportes (pagos_digitales es nuevo y no cuenta)',
    (select array_agg(detalle_id) from public.v_detalles_resueltos where participante_id = qa.p('3000000201') and version = 3) = array['soportes']);
  perform qa.check('criterio 4: la v4 en curso no genera detalles resueltos',
    not exists (select 1 from public.v_detalles_resueltos where participante_id = qa.p('3000000201') and version = 4));
  perform qa.check('criterio 4: la vista informa de qué diagnóstico y versión venían',
    (select (version_previa, diagnostico_previo = qa.d('3000000201', 1)) from public.v_detalles_resueltos
      where participante_id = qa.p('3000000201') and version = 2 and detalle_id = 'margen') = row(1, true));
  perform qa.check('criterio 4: quien solo tiene una versión (3000000103) no tiene detalles resueltos',
    not exists (select 1 from public.v_detalles_resueltos where participante_id = qa.p('3000000103')));

  -- Mismo resultado visto por admin (con RLS)
  perform qa.check('criterio 4 [admin]: ve los mismos 5 detalles resueltos',
    qa.n(qa.u('admin'), 'authenticated', 'select * from public.v_detalles_resueltos') = 5);
end $$;

-- v_uso_modelo_diario
do $$
declare t record;
begin
  perform qa.check('v_uso_modelo_diario (admin): 3 tareas, 1 falla, tokens de entrada sumados',
    qa.v(qa.u('admin'), 'authenticated', 'select sum(llamadas) || '',''|| sum(fallas) || '','' || sum(tokens_entrada) from public.v_uso_modelo_diario') = '3,1,1600');
end $$;

select qa.terminar();
rollback;
