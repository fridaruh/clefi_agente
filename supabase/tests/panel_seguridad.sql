-- =============================================================================
-- Pruebas de seguridad del panel: permisos de Postgres, RLS por rol, enmascarado
-- del documento, consentimiento, auditoría y publicar_plantilla.
-- Criterio de aceptación 1 del PRD (sección 14) y verificaciones de 6.7 y 12.
--
-- Requiere: migraciones aplicadas y datos-prueba/panel_datos_prueba.sql cargado.
-- No deja rastro: todo ocurre dentro de una transacción que termina en rollback.
-- Si algo falla, termina con error (código de salida distinto de 0).
-- Debe correrse con un usuario que pueda hacer "set role" (postgres).
-- =============================================================================
\set ON_ERROR_STOP on
begin;
\ir _ayudas.sql

-- Roles de prueba: (nombre lógico, nombre del formador o null)
-- ¿Puede authenticated leer mensajes_log directamente? (Si se cierra y se ofrece mensajes_diagnostico(), se prueban otras cosas.)
create function qa.mensajes_abierto() returns boolean language sql stable as $f$
  select has_table_privilege('authenticated', 'public.mensajes_log', 'select')
$f$;

create temp table _roles (quien text primary key, formador text);
insert into _roles values ('admin', null), ('analista', null), ('formador1', 'Formadora Uno QA'), ('formador2', 'Formador Dos QA');

-- =============================================================================
-- A. PRD 6.7: consulta de verificación (debe devolver 0 filas)
-- =============================================================================
do $$
declare v int;
begin
  -- Consulta tal cual está en el PRD
  select count(*) into v from (
    select grantee, table_name, privilege_type
    from information_schema.role_table_grants
    where table_schema = 'public' and grantee in ('anon', 'public')) q;
  perform qa.check('6.7 la consulta de verificación del PRD devuelve 0 filas', v = 0, v || ' filas');

  -- Versión estricta: information_schema escribe PUBLIC en mayúsculas, así que la del PRD no lo vería.
  select count(*) into v from (
    select c.relname from pg_class c, lateral aclexplode(c.relacl) a
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('r','v','m','p','f','S')
      and (a.grantee = 0 or a.grantee = 'anon'::regrole)) q;
  perform qa.check('6.7 (estricta) ninguna tabla, vista o secuencia da permisos a anon ni a PUBLIC', v = 0, v || ' permisos');

  select count(*) into v from (
    select p.proname from pg_proc p, lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
    where p.pronamespace = 'public'::regnamespace and (a.grantee = 0 or a.grantee = 'anon'::regrole)) q;
  perform qa.check('6.7 (estricta) ninguna función de public se puede ejecutar por anon ni por PUBLIC', v = 0, v || ' funciones');

  select count(*) into v from pg_default_acl d, lateral aclexplode(d.defaclacl) a
   where d.defaclnamespace = 'public'::regnamespace and (a.grantee = 0 or a.grantee = 'anon'::regrole);
  perform qa.check('6.7 los permisos por defecto futuros no dan nada a anon ni a PUBLIC', v = 0, v || ' entradas');
end $$;

-- Objetos nuevos que se creen después nacen sin permisos para anon, PUBLIC ni authenticated (PRD 6.7)
do $$
declare v_mal text := '';
begin
  create table public.qa_tabla_nueva (id serial primary key, dato text);
  create view public.qa_vista_nueva as select * from public.qa_tabla_nueva;
  create function public.qa_funcion_nueva() returns int language sql as 'select 1';
  if has_table_privilege('anon', 'public.qa_tabla_nueva', 'select,insert,update,delete') then v_mal := v_mal || ' tabla/anon'; end if;
  if has_table_privilege('authenticated', 'public.qa_tabla_nueva', 'select,insert,update,delete') then v_mal := v_mal || ' tabla/authenticated'; end if;
  if has_table_privilege('anon', 'public.qa_vista_nueva', 'select') then v_mal := v_mal || ' vista/anon'; end if;
  if has_table_privilege('authenticated', 'public.qa_vista_nueva', 'select') then v_mal := v_mal || ' vista/authenticated'; end if;
  if has_sequence_privilege('anon', 'public.qa_tabla_nueva_id_seq', 'usage,select,update') then v_mal := v_mal || ' secuencia/anon'; end if;
  if has_sequence_privilege('authenticated', 'public.qa_tabla_nueva_id_seq', 'usage,select,update') then v_mal := v_mal || ' secuencia/authenticated'; end if;
  if has_function_privilege('anon', 'public.qa_funcion_nueva()', 'execute') then v_mal := v_mal || ' funcion/anon'; end if;
  if has_function_privilege('authenticated', 'public.qa_funcion_nueva()', 'execute') then v_mal := v_mal || ' funcion/authenticated'; end if;
  perform qa.check('6.7 una tabla, vista, secuencia y función nuevas nacen sin permisos para anon ni authenticated (default privileges)',
                   v_mal = '', nullif(v_mal, ''));
  drop view public.qa_vista_nueva; drop table public.qa_tabla_nueva; drop function public.qa_funcion_nueva();
end $$;

-- =============================================================================
-- B. anon: no lee, no escribe, no ejecuta nada de public
-- =============================================================================
do $$
declare r record; v_n int := 0; v_mal text := ''; v_res text; v_col text;
begin
  for r in select c.oid, c.relname, c.relkind from pg_class c
           where c.relnamespace = 'public'::regnamespace and c.relkind in ('r','v','m','p','f') order by 2 loop
    v_n := v_n + 1;
    -- columna que se pueda actualizar (no identidad ni generada), para que el error sea de permiso y no de sintaxis
    select attname into v_col from pg_attribute
     where attrelid = r.oid and attnum > 0 and not attisdropped and attidentity = '' and attgenerated = '' order by attnum limit 1;
    if has_table_privilege('anon', r.oid, 'select,insert,update,delete,truncate,references,trigger') then
      v_mal := v_mal || ' permiso:' || r.relname;
    end if;
    if qa.n(null, 'anon', format('select * from public.%I', r.relname)) <> -1 then v_mal := v_mal || ' leer:' || r.relname; end if;
    -- En vistas se comprueba solo el permiso (arriba): Postgres a veces responde con otro error antes de mirar permisos.
    continue when r.relkind <> 'r';
    v_res := qa.intenta(null, 'anon', format('insert into public.%I default values', r.relname));
    if v_res not like 'ERR:42501%' then v_mal := v_mal || ' insertar:' || r.relname || '(' || v_res || ')'; end if;
    v_res := qa.intenta(null, 'anon', format('update public.%I set %I = %I', r.relname, v_col, v_col));
    if v_res not like 'ERR:42501%' then v_mal := v_mal || ' actualizar:' || r.relname || '(' || v_res || ')'; end if;
    v_res := qa.intenta(null, 'anon', format('delete from public.%I', r.relname));
    if v_res not like 'ERR:42501%' then v_mal := v_mal || ' borrar:' || r.relname || '(' || v_res || ')'; end if;
  end loop;
  perform qa.check(format('anon no puede leer, insertar, actualizar ni borrar en ninguna de las %s tablas y vistas de public', v_n),
                   v_mal = '' and v_n >= 25, nullif(v_mal, ''));

  v_mal := ''; v_n := 0;
  for r in select p.oid, p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace loop
    v_n := v_n + 1;
    if has_function_privilege('anon', r.oid, 'execute') then v_mal := v_mal || ' ' || r.proname; end if;
  end loop;
  perform qa.check(format('anon no puede ejecutar ninguna de las %s funciones de public', v_n), v_mal = '' and v_n >= 8, nullif(v_mal, ''));

  v_mal := '';
  for r in select oid, relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'S' loop
    if has_sequence_privilege('anon', r.oid, 'usage,select,update') then v_mal := v_mal || ' ' || r.relname; end if;
  end loop;
  perform qa.check('anon no tiene permiso sobre ninguna secuencia', v_mal = '', nullif(v_mal, ''));

  perform qa.check('anon llamando rol_actual() recibe error de permiso', qa.v(null, 'anon', 'select public.rol_actual()') = 'ERR:42501');
  perform qa.check('anon llamando documento_participante() recibe error de permiso',
    qa.v(null, 'anon', format('select public.documento_participante(%L, true)', qa.p('3000000001'))) = 'ERR:42501');
  perform qa.check('anon llamando publicar_plantilla() recibe error de permiso',
    qa.intenta(null, 'anon', format('select public.publicar_plantilla(%L)', gen_random_uuid())) like 'ERR:42501%');
  perform qa.check('anon llamando conteo_sin_consentimiento() recibe error de permiso',
    qa.v(null, 'anon', 'select public.conteo_sin_consentimiento()') = 'ERR:42501');
end $$;

-- =============================================================================
-- C. Superficie de permisos de authenticated y configuración general
-- =============================================================================
do $$
declare r record; v_mal text; v_esp text[]; v_real text[];
begin
  -- RLS activo en todas las tablas
  select string_agg(relname, ' ') into v_mal from pg_class
   where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity;
  perform qa.check('RLS está activo en todas las tablas de public', v_mal is null, v_mal);

  -- Todas las vistas respetan RLS (security_invoker)
  select string_agg(relname, ' ') into v_mal from pg_class
   where relnamespace = 'public'::regnamespace and relkind = 'v'
     and not coalesce('security_invoker=true' = any (reloptions), false);
  perform qa.check('todas las vistas de public usan security_invoker = true', v_mal is null, v_mal);

  -- Funciones SECURITY DEFINER con search_path fijo
  select string_agg(proname, ' ') into v_mal from pg_proc
   where pronamespace = 'public'::regnamespace and prosecdef
     and not exists (select 1 from unnest(coalesce(proconfig, '{}')) c where c like 'search_path=%');
  perform qa.check('las funciones security definer fijan search_path', v_mal is null, v_mal);

  -- authenticated: nada de delete, truncate, references ni trigger
  select string_agg(c.relname || ':' || p, ' ') into v_mal
  from pg_class c cross join unnest(array['DELETE','TRUNCATE','REFERENCES','TRIGGER']) p
  where c.relnamespace = 'public'::regnamespace and c.relkind in ('r','v','p')
    and has_table_privilege('authenticated', c.oid, p);
  perform qa.check('authenticated no puede borrar, truncar ni crear triggers en ninguna tabla', v_mal is null, v_mal);

  select coalesce(array_agg(c.relname order by c.relname), '{}') into v_real from pg_class c
   where c.relnamespace = 'public'::regnamespace and c.relkind in ('r','v','p') and has_table_privilege('authenticated', c.oid, 'INSERT');
  v_esp := array['contenidos_detalle','costos_config','plantillas_resultado','requisitos_aliado','seguimiento_credito'];
  perform qa.check('authenticated solo puede insertar en las 5 tablas previstas', v_real = v_esp, array_to_string(v_real, ','));

  select coalesce(array_agg(c.relname order by c.relname), '{}') into v_real from pg_class c
   where c.relnamespace = 'public'::regnamespace and c.relkind in ('r','v','p') and has_table_privilege('authenticated', c.oid, 'UPDATE');
  v_esp := array['aliados','contenidos_detalle','costos_config','equipo','plantillas_resultado','preguntas','requisitos_aliado'];
  perform qa.check('authenticated solo puede actualizar en las 7 tablas previstas', v_real = v_esp, array_to_string(v_real, ','));

  select coalesce(array_agg(p.proname order by p.proname), '{}') into v_real from pg_proc p
   where p.pronamespace = 'public'::regnamespace and has_function_privilege('authenticated', p.oid, 'EXECUTE');
  v_esp := array['conteo_sin_consentimiento','documento_participante','publicar_plantilla','puede_ver_diagnostico',
                 'puede_ver_diagnostico_id','puede_ver_participante','rol_actual'];
  v_real := array_remove(v_real, 'mensajes_diagnostico');   -- función extra permitida (ver correcciones_propuestas.sql)
  perform qa.check('authenticated solo ejecuta las 7 funciones previstas (no los triggers ni las ayudas internas)', v_real = v_esp, array_to_string(v_real, ','));

  select string_agg(relname, ' ') into v_mal from pg_class
   where relnamespace = 'public'::regnamespace and relkind = 'r' and relname = 'mensajes_procesados'
     and has_table_privilege('authenticated', oid, 'SELECT');
  perform qa.check('authenticated no puede leer mensajes_procesados (solo el motor)', v_mal is null, v_mal);
end $$;

-- El motor (service_role) no pierde acceso: sigue leyendo todo y ejecutando funciones
do $$
declare r record; v_mal text := '';
begin
  for r in select relname from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r','v','p') order by 1 loop
    if qa.n(null, 'service_role', format('select * from public.%I', r.relname)) < 0 then v_mal := v_mal || ' ' || r.relname; end if;
  end loop;
  perform qa.check('el motor (service_role) sigue leyendo todas las tablas y vistas', v_mal = '', nullif(v_mal, ''));
  perform qa.check('el motor (service_role) puede insertar en tablas del flujo (mensajes_procesados)',
    qa.intenta(null, 'service_role', 'insert into public.mensajes_procesados (mensaje_id, respuesta) values (''qa-x'', ''{}'')') = 'ok:1');
end $$;

-- =============================================================================
-- D. Persona con sesión sin fila en equipo, y persona con fila inactiva
-- =============================================================================
do $$
declare quien text; r record; v bigint; v_mal text; v_res text;
begin
  foreach quien in array array['sin_equipo','inactivo'] loop
    v_mal := '';
    for r in select c.relname from pg_class c
             where c.relnamespace = 'public'::regnamespace and c.relkind in ('r','v','p') order by 1 loop
      v := qa.n(qa.u(quien), 'authenticated', format('select * from public.%I', r.relname));
      if v > 0 then v_mal := v_mal || format(' %s(%s filas)', r.relname, v); end if;
    end loop;
    perform qa.check(format('[%s] recibe 0 filas (o error de permiso) en todas las tablas y vistas', quien), v_mal = '', nullif(v_mal, ''));

    perform qa.check(format('[%s] rol_actual() es nulo', quien), qa.v(qa.u(quien), 'authenticated', 'select public.rol_actual()') is null);
    perform qa.check(format('[%s] conteo_sin_consentimiento() devuelve 0', quien), qa.v(qa.u(quien), 'authenticated', 'select public.conteo_sin_consentimiento()') = '0');
    perform qa.check(format('[%s] documento_participante() devuelve nulo', quien),
      qa.v(qa.u(quien), 'authenticated', format('select public.documento_participante(%L, true)', qa.p('3000000001'))) is null);
    v_res := qa.intenta(qa.u(quien), 'authenticated', format(
      'insert into public.seguimiento_credito (participante_id, aliado_id, etapa, registrado_por) values (%L, ''quipu'', ''postulo'', %L)',
      qa.p('3000000004'), qa.u(quien)));
    perform qa.check(format('[%s] no puede registrar seguimiento', quien), v_res like 'ERR:42501%', v_res);
    perform qa.check(format('[%s] no puede editar preguntas', quien),
      qa.intenta(qa.u(quien), 'authenticated', 'update public.preguntas set texto = texto || ''x''') = 'ok:0');
    perform qa.check(format('[%s] no puede publicar plantillas', quien),
      qa.intenta(qa.u(quien), 'authenticated', format('select public.publicar_plantilla(%L)', gen_random_uuid())) like 'ERR:P0001:Solo un administrador%');
  end loop;
end $$;

-- =============================================================================
-- E. Cada rol ve exactamente lo que le toca (cuenta independiente hecha como superusuario)
-- =============================================================================
do $$
declare ro record; t text; v bigint; e bigint; v_mal text;
  tablas text[] := array['participantes','diagnosticos','respuestas','resultados','match_aliados','ruta2','satisfaccion',
                         'mensajes_log','envios_enlace','seguimiento_credito','preguntas','aliados','talleres',
                         'requisitos_aliado','contenidos_detalle','plantillas_resultado','costos_config'];
begin
  for ro in select * from _roles order by 1 loop
    v_mal := '';
    foreach t in array tablas loop
      continue when t = 'mensajes_log' and not qa.mensajes_abierto();   -- se prueba aparte, por mensajes_diagnostico()
      v := qa.n(qa.u(ro.quien), 'authenticated', format('select * from public.%I', t));
      e := qa.esperado(t, ro.formador);
      if v <> e then v_mal := v_mal || format(' %s(ve %s, esperado %s)', t, v, e); end if;
    end loop;
    v := qa.n(qa.u(ro.quien), 'authenticated', 'select * from public.respuestas_vigentes');
    e := qa.esperado('respuestas_vigentes', ro.formador);
    if v <> e then v_mal := v_mal || format(' respuestas_vigentes(ve %s, esperado %s)', v, e); end if;
    perform qa.check(format('[%s] ve en cada tabla solo lo que le corresponde (%s tablas)', ro.quien, array_length(tablas, 1) + 1), v_mal = '', nullif(v_mal, ''));
  end loop;

  -- Cifras fijas de los datos de prueba, para que no dependa solo de la cuenta independiente
  perform qa.check('admin ve 25 personas (26 menos la que no dio consentimiento)', qa.n(qa.u('admin'), 'authenticated', 'select * from public.participantes') = 25);
  perform qa.check('analista ve 25 personas', qa.n(qa.u('analista'), 'authenticated', 'select * from public.participantes') = 25);
  perform qa.check('formador 1 ve 12 personas, todas de su taller', qa.n(qa.u('formador1'), 'authenticated', 'select * from public.participantes') = 12);
  perform qa.check('formador 2 ve 11 personas, todas de su taller', qa.n(qa.u('formador2'), 'authenticated', 'select * from public.participantes') = 11);
end $$;

-- Vistas por rol: (vista, admin, analista, formador1, formador2)
do $$
declare r record; v_mal text := ''; v bigint; i int; quien text[] := array['admin','analista','formador1','formador2'];
begin
  for r in select * from (values
      ('v_diagnostico_vigente', 24, 24, 12, 10),
      ('v_embudo',              24, 24, 12, 10),
      ('v_beneficiarios',       24, 24, 12, 10),
      ('v_movilidad',           23, 23, 12, 10),
      ('v_detalles_resueltos',   5,  5,  4,  1),
      ('v_uso_modelo_diario',    3,  0,  0,  0)) as x(vista, a, b, c, d) loop
    for i in 1..4 loop
      v := qa.n(qa.u(quien[i]), 'authenticated', format('select * from public.%I', r.vista));
      if v <> (array[r.a, r.b, r.c, r.d])[i] then
        v_mal := v_mal || format(' %s/%s(ve %s, esperado %s)', r.vista, quien[i], v, (array[r.a, r.b, r.c, r.d])[i]);
      end if;
    end loop;
  end loop;
  perform qa.check('las 6 vistas del panel devuelven a cada rol el número esperado de filas', v_mal = '', nullif(v_mal, ''));
end $$;

-- =============================================================================
-- F. Formador: solo su taller, sin documento, sin escribir seguimiento, sin canal/uso/auditoría
-- =============================================================================
do $$
declare f1 uuid := qa.u('formador1'); v_res text;
begin
  perform qa.check('formador 1 ve a una persona de su taller (3000000004)',
    qa.n(f1, 'authenticated', format('select * from public.participantes where id = %L', qa.p('3000000004'))) = 1);
  perform qa.check('formador 1 no ve a una persona del taller del otro formador (3000000013)',
    qa.n(f1, 'authenticated', format('select * from public.participantes where id = %L', qa.p('3000000013'))) = 0);
  perform qa.check('formador 1 no ve a la persona sin taller que declaró otro (3000000103)',
    qa.n(f1, 'authenticated', format('select * from public.participantes where id = %L', qa.p('3000000103'))) = 0);
  perform qa.check('formador 1 no ve diagnósticos, resultados ni respuestas de otro taller',
    qa.n(f1, 'authenticated', format('select 1 from public.diagnosticos where participante_id = %L', qa.p('3000000013'))) = 0
    and qa.n(f1, 'authenticated', format('select 1 from public.resultados where diagnostico_id = %L', qa.d('3000000013'))) = 0
    and qa.n(f1, 'authenticated', format('select 1 from public.respuestas where diagnostico_id = %L', qa.d('3000000013'))) = 0
    and qa.n(f1, 'authenticated', format('select 1 from public.seguimiento_credito where participante_id = %L', qa.p('3000000013'))) = 0
    and qa.n(f1, 'authenticated', format('select 1 from public.v_embudo where participante_id = %L', qa.p('3000000013'))) = 0);
  perform qa.check('formador 1 sí ve el seguimiento de su taller (3000000018)',
    qa.n(f1, 'authenticated', format('select 1 from public.seguimiento_credito where participante_id = %L', qa.p('3000000018'))) = 3);
  perform qa.check('formador 1 no ve a nadie de su taller en la ficha del otro formador (v_beneficiarios por taller)',
    qa.n(f1, 'authenticated', 'select 1 from public.v_beneficiarios where taller_id = ''bbbbbbbb-0000-4000-8000-000000000002''') = 0);

  perform qa.check('formador: documento_participante(…, false) devuelve nulo',
    qa.v(f1, 'authenticated', format('select public.documento_participante(%L, false)', qa.p('3000000004'))) is null);
  perform qa.check('formador: documento_participante(…, true) devuelve nulo',
    qa.v(f1, 'authenticated', format('select public.documento_participante(%L, true)', qa.p('3000000001'))) is null);

  v_res := qa.intenta(f1, 'authenticated', format(
    'insert into public.seguimiento_credito (participante_id, aliado_id, etapa, registrado_por) values (%L, ''quipu'', ''postulo'', %L)',
    qa.p('3000000004'), f1));
  perform qa.check('formador no puede insertar en seguimiento_credito', v_res like 'ERR:42501%', v_res);

  perform qa.check('formador no ve canal_estado', qa.n(f1, 'authenticated', 'select * from public.canal_estado') = 0);
  perform qa.check('formador no ve uso_modelo', qa.n(f1, 'authenticated', 'select * from public.uso_modelo') = 0);
  perform qa.check('formador no ve auditoria_config', qa.n(f1, 'authenticated', 'select * from public.auditoria_config') = 0);
  perform qa.check('formador no ve el conteo de registros sin consentimiento (devuelve 0)',
    qa.v(f1, 'authenticated', 'select public.conteo_sin_consentimiento()') = '0');
  perform qa.check('formador ve solo su propia fila de equipo',
    qa.n(f1, 'authenticated', 'select * from public.equipo') = 1);
  perform qa.check('formador no puede editar equipo, preguntas ni aliados (0 filas afectadas)',
    qa.intenta(f1, 'authenticated', 'update public.equipo set rol = ''admin''') = 'ok:0'
    and qa.intenta(f1, 'authenticated', 'update public.preguntas set texto = texto || ''x''') = 'ok:0'
    and qa.intenta(f1, 'authenticated', 'update public.aliados set url = ''https://x.example.test''') = 'ok:0');
  perform qa.check('formador no puede crear contenidos ni plantillas',
    qa.intenta(f1, 'authenticated', 'insert into public.contenidos_detalle (detalle_id, nombre_persona, como_conseguirlo) values (''x'', ''x'', ''x'')') like 'ERR:42501%'
    and qa.intenta(f1, 'authenticated', 'insert into public.plantillas_resultado (version, cuerpo_texto) values (99, ''x'')') like 'ERR:42501%');
  perform qa.check('formador no puede cambiarse el rol ni el nombre de formador (evita ver otro taller)',
    qa.intenta(f1, 'authenticated', 'update public.equipo set formador_nombre = ''Formador Dos QA'' where user_id = auth.uid()') = 'ok:0');
end $$;

-- =============================================================================
-- G. Analista: ve todo menos canal, uso y auditoría; registra seguimiento solo a su nombre
-- =============================================================================
do $$
declare a uuid := qa.u('analista'); v_res text; v_antes bigint; v_ahora bigint;
begin
  perform qa.check('analista no ve canal_estado', qa.n(a, 'authenticated', 'select * from public.canal_estado') = 0);
  perform qa.check('analista no ve uso_modelo', qa.n(a, 'authenticated', 'select * from public.uso_modelo') = 0);
  perform qa.check('analista no ve auditoria_config', qa.n(a, 'authenticated', 'select * from public.auditoria_config') = 0);
  perform qa.check('analista ve solo su propia fila de equipo (solo admin ve todas)', qa.n(a, 'authenticated', 'select * from public.equipo') = 1);

  v_res := qa.intenta(a, 'authenticated', format(
    'insert into public.seguimiento_credito (participante_id, aliado_id, etapa, registrado_por) values (%L, ''quipu'', ''postulo'', %L)',
    qa.p('3000000004'), a));
  perform qa.check('analista puede insertar seguimiento_credito con registrado_por = su uid', v_res = 'ok:1', v_res);

  v_res := qa.intenta(a, 'authenticated', format(
    'insert into public.seguimiento_credito (participante_id, aliado_id, etapa, registrado_por) values (%L, ''quipu'', ''postulo'', %L)',
    qa.p('3000000004'), qa.u('admin')));
  perform qa.check('analista NO puede insertar seguimiento a nombre de otra persona', v_res like 'ERR:42501%', v_res);

  v_res := qa.intenta(a, 'authenticated', format(
    'insert into public.seguimiento_credito (participante_id, aliado_id, etapa) values (%L, ''quipu'', ''postulo'')', qa.p('3000000004')));
  perform qa.check('analista NO puede insertar seguimiento sin registrado_por', v_res like 'ERR:42501%', v_res);

  perform qa.check('analista no puede editar preguntas (0 filas afectadas)',
    qa.intenta(a, 'authenticated', 'update public.preguntas set texto = texto || ''x''') = 'ok:0');
  perform qa.check('analista no puede editar aliados, requisitos, contenidos, plantillas ni costos',
    qa.intenta(a, 'authenticated', 'update public.aliados set url = ''https://x.example.test''') = 'ok:0'
    and qa.intenta(a, 'authenticated', 'update public.requisitos_aliado set nombre_persona = nombre_persona || ''x''') = 'ok:0'
    and qa.intenta(a, 'authenticated', 'update public.contenidos_detalle set que_es = ''x''') = 'ok:0'
    and qa.intenta(a, 'authenticated', 'update public.plantillas_resultado set cuerpo_texto = ''x''') = 'ok:0'
    and qa.intenta(a, 'authenticated', 'update public.costos_config set valor_usd = 1') = 'ok:0');
  perform qa.check('analista no puede crear requisitos, contenidos, plantillas ni costos',
    qa.intenta(a, 'authenticated', 'insert into public.contenidos_detalle (detalle_id, nombre_persona, como_conseguirlo) values (''x'', ''x'', ''x'')') like 'ERR:42501%'
    and qa.intenta(a, 'authenticated', 'insert into public.costos_config (concepto, tipo, valor_usd) values (''x'', ''fijo_mensual'', 1)') like 'ERR:42501%');
  perform qa.check('analista no puede editar equipo (no puede hacerse admin)',
    qa.intenta(a, 'authenticated', 'update public.equipo set rol = ''admin''') = 'ok:0');

  -- Documento
  perform qa.check('analista: documento_participante(p, false) devuelve ''•••••5678''',
    qa.v(a, 'authenticated', format('select public.documento_participante(%L, false)', qa.p('3000000001'))) = '•••••5678',
    qa.v(a, 'authenticated', format('select public.documento_participante(%L, false)', qa.p('3000000001'))));
  select count(*) into v_antes from public.auditoria_config where tabla = 'revelar_documento';
  perform qa.check('analista: enmascarado no deja fila de auditoría', v_antes = 0, v_antes::text);
  perform qa.check('analista: documento_participante(p, true) devuelve el número completo',
    qa.v(a, 'authenticated', format('select public.documento_participante(%L, true)', qa.p('3000000001'))) = 'C.C. 1012345678');
  select count(*) into v_ahora from public.auditoria_config
   where tabla = 'revelar_documento' and registro_id = qa.p('3000000001')::text and usuario = a;
  perform qa.check('analista: revelar el documento deja 1 fila en auditoria_config con su usuario', v_ahora = 1, v_ahora::text);
  perform qa.check('analista: documento de una persona sin respuesta #3010 devuelve nulo',
    qa.v(a, 'authenticated', format('select public.documento_participante(%L, true)', qa.p('3000000302'))) is null);
  select count(*) into v_ahora from public.auditoria_config where tabla = 'revelar_documento';
  perform qa.check('analista: un intento sin documento no deja auditoría de más', v_ahora = 1, v_ahora::text);
end $$;

-- =============================================================================
-- H. Admin: edita catálogos con auditoría y revela documento con rastro
-- =============================================================================
do $$
declare ad uuid := qa.u('admin'); v_res text; v_antes bigint; v_ahora bigint; r record; v_mal text := '';
begin
  perform qa.check('admin ve canal_estado (2 filas)', qa.n(ad, 'authenticated', 'select * from public.canal_estado') = 2);
  perform qa.check('admin ve uso_modelo (3 filas)', qa.n(ad, 'authenticated', 'select * from public.uso_modelo') = 3);
  perform qa.check('admin ve auditoria_config', qa.n(ad, 'authenticated', 'select * from public.auditoria_config') > 0);
  perform qa.check('admin ve todo el equipo (5 filas, incluida la inactiva)', qa.n(ad, 'authenticated', 'select * from public.equipo') = 5);

  -- Una actualización por catálogo: debe afectar 1 fila y dejar 1 fila de auditoría con el usuario admin
  for r in select * from (values
      ('preguntas',          'update public.preguntas set texto = texto || '' (QA)'' where id = ''3009''',                                 '3009'),
      ('aliados',            'update public.aliados set url = ''https://quipu.example.test'' where id = ''quipu''',                         'quipu'),
      ('requisitos_aliado',  'update public.requisitos_aliado set nombre_persona = nombre_persona || '' (QA)'' where id = ''quipu_edad''',  'quipu_edad'),
      ('contenidos_detalle', 'update public.contenidos_detalle set que_es = ''Texto de prueba'' where detalle_id = ''rut''',                'rut'),
      ('plantillas_resultado','update public.plantillas_resultado set cuerpo_texto = cuerpo_texto || '' (QA)'' where version = 1',          null),
      ('costos_config',      'update public.costos_config set valor_usd = 12 where concepto = ''Railway''',                                  null),
      ('equipo',             'update public.equipo set nombre = nombre || '' (QA)'' where user_id = ''aaaaaaaa-0000-4000-8000-000000000002''', 'aaaaaaaa-0000-4000-8000-000000000002')
    ) as x(tabla, sentencia, registro) loop
    select count(*) into v_antes from public.auditoria_config where tabla = r.tabla and usuario = ad;
    v_res := qa.intenta(ad, 'authenticated', r.sentencia, false);
    select count(*) into v_ahora from public.auditoria_config where tabla = r.tabla and usuario = ad and antes is not null and despues is not null and antes <> despues;
    if v_res <> 'ok:1' or v_ahora <> v_antes + 1 then
      v_mal := v_mal || format(' %s(resultado %s, auditoría +%s)', r.tabla, v_res, v_ahora - v_antes);
    end if;
  end loop;
  perform qa.check('admin edita los 7 catálogos y cada update deja 1 fila en auditoria_config con su usuario', v_mal = '', nullif(v_mal, ''));

  select count(*) into v_antes from public.auditoria_config;
  v_res := qa.intenta(ad, 'authenticated', 'update public.preguntas set texto = texto where id = ''3009''', false);
  select count(*) into v_ahora from public.auditoria_config;
  perform qa.check('un update que no cambia nada no genera auditoría', v_res = 'ok:1' and v_ahora = v_antes, v_res || ' +' || (v_ahora - v_antes));

  -- La auditoría guarda antes y después
  perform qa.check('la auditoría de preguntas guarda el valor anterior y el nuevo',
    exists (select 1 from public.auditoria_config where tabla = 'preguntas' and registro_id = '3009' and usuario = ad
            and (despues->>'texto') = (antes->>'texto') || ' (QA)'));

  -- Insertar en catálogos: queda sellado y auditado
  v_res := qa.intenta(ad, 'authenticated',
    'insert into public.contenidos_detalle (detalle_id, nombre_persona, como_conseguirlo) values (''qa_nuevo'', ''Detalle QA'', ''Paso a paso'')', false);
  perform qa.check('admin puede crear un contenido y queda sellado con su usuario',
    v_res = 'ok:1' and exists (select 1 from public.contenidos_detalle where detalle_id = 'qa_nuevo' and actualizado_por = ad), v_res);
  perform qa.check('admin no puede crear un contenido con enlace http (solo https)',
    qa.intenta(ad, 'authenticated', 'insert into public.contenidos_detalle (detalle_id, nombre_persona, como_conseguirlo, enlace) values (''qa2'', ''x'', ''x'', ''http://x.example.test'')') like 'ERR:23514%');

  perform qa.check('admin no puede borrar filas de catálogos',
    qa.intenta(ad, 'authenticated', 'delete from public.preguntas') like 'ERR:42501%'
    and qa.intenta(ad, 'authenticated', 'delete from public.auditoria_config') like 'ERR:42501%');
  perform qa.check('admin no puede escribir en auditoria_config, canal_estado ni uso_modelo (solo el motor)',
    qa.intenta(ad, 'authenticated', 'insert into public.auditoria_config (tabla, registro_id) values (''x'', ''x'')') like 'ERR:42501%'
    and qa.intenta(ad, 'authenticated', 'insert into public.canal_estado (conectado) values (true)') like 'ERR:42501%'
    and qa.intenta(ad, 'authenticated', 'update public.uso_modelo set ok = true') like 'ERR:42501%');

  -- Seguimiento
  v_res := qa.intenta(ad, 'authenticated', format(
    'insert into public.seguimiento_credito (participante_id, aliado_id, etapa, registrado_por) values (%L, ''quipu'', ''postulo'', %L)', qa.p('3000000004'), ad));
  perform qa.check('admin puede registrar seguimiento a su nombre', v_res = 'ok:1', v_res);
  v_res := qa.intenta(ad, 'authenticated', format(
    'insert into public.seguimiento_credito (participante_id, aliado_id, etapa, registrado_por) values (%L, ''quipu'', ''postulo'', %L)', qa.p('3000000004'), qa.u('analista')));
  perform qa.check('admin tampoco puede registrar seguimiento a nombre de otra persona', v_res like 'ERR:42501%', v_res);

  -- Documento
  perform qa.check('admin: documento_participante(p, false) devuelve ''•••••5678''',
    qa.v(ad, 'authenticated', format('select public.documento_participante(%L, false)', qa.p('3000000001'))) = '•••••5678');
  select count(*) into v_antes from public.auditoria_config where tabla = 'revelar_documento' and usuario = ad;
  perform qa.check('admin: documento_participante(p, true) devuelve el número',
    qa.v(ad, 'authenticated', format('select public.documento_participante(%L, true)', qa.p('3000000001'))) = 'C.C. 1012345678');
  select count(*) into v_ahora from public.auditoria_config where tabla = 'revelar_documento' and usuario = ad and registro_id = qa.p('3000000001')::text;
  perform qa.check('admin: revelar deja 1 fila de auditoría con su usuario', v_antes = 0 and v_ahora = 1, v_antes || '/' || v_ahora);
  perform qa.check('admin ve esa fila de auditoría por la API (auditoria_config)',
    qa.n(ad, 'authenticated', 'select * from public.auditoria_config where tabla = ''revelar_documento''') = 2);
  perform qa.check('admin: un documento sin consentimiento nunca se devuelve ni revelado',
    qa.v(ad, 'authenticated', format('select public.documento_participante(%L, true)', qa.p('3000000301'))) is null);
end $$;

-- =============================================================================
-- I. Consentimiento: nadie ve el diagnóstico sin consentimiento; solo hay un conteo
-- =============================================================================
do $$
declare ro record; v_mal text; t text; r record; v bigint;
begin
  for ro in select * from _roles order by 1 loop
    v_mal := '';
    foreach t in array array['participantes','diagnosticos','respuestas','mensajes_log','resultados','match_aliados',
                             'envios_enlace','seguimiento_credito','v_embudo','v_beneficiarios','v_diagnostico_vigente','respuestas_vigentes'] loop
      continue when t = 'mensajes_log' and not qa.mensajes_abierto();
      v := qa.n(qa.u(ro.quien), 'authenticated', format('select * from public.%I x where x::text ilike ''%%3000000301%%''
            or x::text ilike ''%%Sin Consentimiento%%'' or x::text ilike ''%%1099999999%%'' or x::text ilike %L', t, '%' || qa.d('3000000301')::text || '%'));
      if v <> 0 then v_mal := v_mal || ' ' || t; end if;
    end loop;
    perform qa.check(format('[%s] no ve nada del diagnóstico sin consentimiento (3000000301) en 12 tablas y vistas', ro.quien), v_mal = '', nullif(v_mal, ''));
    perform qa.check(format('[%s] no ve su diagnóstico por id ni su persona por id', ro.quien),
      qa.n(qa.u(ro.quien), 'authenticated', format('select * from public.diagnosticos where id = %L', qa.d('3000000301'))) = 0
      and qa.n(qa.u(ro.quien), 'authenticated', format('select * from public.participantes where id = %L', qa.p('3000000301'))) = 0);
  end loop;

  perform qa.check('conteo_sin_consentimiento() cuenta 1 para admin', qa.v(qa.u('admin'), 'authenticated', 'select public.conteo_sin_consentimiento()') = '1');
  perform qa.check('conteo_sin_consentimiento() cuenta 1 para analista', qa.v(qa.u('analista'), 'authenticated', 'select public.conteo_sin_consentimiento()') = '1');
  perform qa.check('conteo_sin_consentimiento() da 0 para formadores', qa.v(qa.u('formador1'), 'authenticated', 'select public.conteo_sin_consentimiento()') = '0'
    and qa.v(qa.u('formador2'), 'authenticated', 'select public.conteo_sin_consentimiento()') = '0');
  perform qa.check('el conteo coincide con la cuenta directa de estado sin_consentimiento',
    (select count(*) from public.diagnosticos where estado = 'sin_consentimiento') = 1);
end $$;

-- =============================================================================
-- J. El documento (#3010) no sale por ninguna tabla ni vista
-- =============================================================================
do $$
declare ro record; r record; v bigint; v_mal text;
begin
  for ro in select * from _roles order by 1 loop
    perform qa.check(format('[%s] respuestas nunca devuelve la pregunta 3010', ro.quien),
      qa.n(qa.u(ro.quien), 'authenticated', 'select * from public.respuestas where pregunta_id = ''3010''') = 0
      and qa.n(qa.u(ro.quien), 'authenticated', 'select * from public.respuestas_vigentes where pregunta_id = ''3010''') = 0
      and qa.n(qa.u(ro.quien), 'authenticated', format('select * from public.respuestas where diagnostico_id = %L and pregunta_id = ''3010''', qa.d('3000000001'))) = 0);
  end loop;

  -- Búsqueda del número en el texto de cualquier fila legible: ninguna tabla ni vista debe contenerlo.
  -- (La tabla preguntas se excluye para 1012345678 porque el texto de la pregunta #3010 lo usa de ejemplo.)
  for ro in select * from _roles order by 1 loop
    v_mal := '';
    for r in select c.relname, n.num from pg_class c
             cross join (values ('1012345678'), ('1000000004')) n(num)
             where c.relnamespace = 'public'::regnamespace and c.relkind in ('r','v','p')
               and not (c.relname = 'preguntas' and n.num = '1012345678') order by 1, 2 loop
      v := qa.n(qa.u(ro.quien), 'authenticated', format('select * from public.%I x where x::text like %L', r.relname, '%' || r.num || '%'));
      if v > 0 then v_mal := v_mal || format(' %s[%s](%s filas)', r.relname, r.num, v); end if;
    end loop;
    perform qa.check(format('[%s] el número de un documento no aparece en ninguna tabla ni vista legible', ro.quien),
      v_mal = '', nullif(v_mal, ''));
  end loop;
end $$;

-- Conversación: si se cerró mensajes_log, la función mensajes_diagnostico() respeta rol, taller y consentimiento y oculta números largos
do $$
declare ro record; v_n bigint; v_t text;
begin
  if qa.mensajes_abierto() then
    perform qa.check('conversación: mensajes_log se lee directo (ver las fallas de documento arriba); no se prueba mensajes_diagnostico()', true);
    return;
  end if;
  perform qa.check('conversación: existe mensajes_diagnostico() y anon no puede ejecutarla',
    to_regprocedure('public.mensajes_diagnostico(uuid)') is not null
    and qa.v(null, 'anon', format('select count(*) from public.mensajes_diagnostico(%L)', qa.d('3000000001'))) = 'ERR:42501');
  perform qa.check('conversación [admin]: ve los 3 mensajes de 3000000001, con el documento oculto',
    qa.n(qa.u('admin'), 'authenticated', format('select * from public.mensajes_diagnostico(%L)', qa.d('3000000001'))) = 3
    and qa.n(qa.u('admin'), 'authenticated', format('select * from public.mensajes_diagnostico(%L) where texto ~ ''[0-9]{6}''', qa.d('3000000001'))) = 0);
  perform qa.check('conversación [analista]: ve la conversación de 3000000004 con el documento oculto',
    qa.n(qa.u('analista'), 'authenticated', format('select * from public.mensajes_diagnostico(%L)', qa.d('3000000004'))) = 2
    and qa.n(qa.u('analista'), 'authenticated', format('select * from public.mensajes_diagnostico(%L) where texto ~ ''[0-9]{6}''', qa.d('3000000004'))) = 0);
  perform qa.check('conversación [formador1]: ve la de su taller (3000000004) pero no la del otro taller (3000000302)',
    qa.n(qa.u('formador1'), 'authenticated', format('select * from public.mensajes_diagnostico(%L)', qa.d('3000000004'))) = 2
    and qa.n(qa.u('formador1'), 'authenticated', format('select * from public.mensajes_diagnostico(%L)', qa.d('3000000302'))) = 0
    and qa.n(qa.u('formador2'), 'authenticated', format('select * from public.mensajes_diagnostico(%L)', qa.d('3000000302'))) = 2);
  perform qa.check('conversación: nadie ve los mensajes del diagnóstico sin consentimiento',
    qa.n(qa.u('admin'), 'authenticated', format('select * from public.mensajes_diagnostico(%L)', qa.d('3000000301'))) = 0
    and qa.n(qa.u('analista'), 'authenticated', format('select * from public.mensajes_diagnostico(%L)', qa.d('3000000301'))) = 0
    and qa.n(qa.u('formador1'), 'authenticated', format('select * from public.mensajes_diagnostico(%L)', qa.d('3000000301'))) = 0);
  perform qa.check('conversación: sin fila en equipo o inactivo, 0 mensajes',
    qa.n(qa.u('sin_equipo'), 'authenticated', format('select * from public.mensajes_diagnostico(%L)', qa.d('3000000001'))) = 0
    and qa.n(qa.u('inactivo'), 'authenticated', format('select * from public.mensajes_diagnostico(%L)', qa.d('3000000001'))) = 0);
end $$;

-- =============================================================================
-- K. publicar_plantilla: solo admin, y deja una sola publicada
-- =============================================================================
do $$
declare ad uuid := qa.u('admin'); v1 uuid; v2 uuid; v3 uuid; v_res text; v_pub int; q text;
begin
  select id into v1 from public.plantillas_resultado where version = 1;
  perform qa.check('hay una plantilla borrador v1 y ninguna publicada al empezar',
    v1 is not null and (select count(*) from public.plantillas_resultado where estado = 'publicada') = 0);

  v_res := qa.intenta(ad, 'authenticated', 'insert into public.plantillas_resultado (version, cuerpo_texto) values (2, ''Plantilla 2''), (3, ''Plantilla 3'')', false);
  perform qa.check('admin crea dos plantillas nuevas en borrador', v_res = 'ok:2', v_res);
  select id into v2 from public.plantillas_resultado where version = 2;
  select id into v3 from public.plantillas_resultado where version = 3;

  foreach q in array array['analista','formador1','formador2','sin_equipo','inactivo'] loop
    v_res := qa.intenta(qa.u(q), 'authenticated', format('select public.publicar_plantilla(%L)', v1), false);
    perform qa.check(format('[%s] no puede publicar una plantilla', q), v_res like 'ERR:P0001:Solo un administrador%', v_res);
  end loop;
  perform qa.check('tras los intentos no admin sigue sin haber plantillas publicadas',
    (select count(*) from public.plantillas_resultado where estado = 'publicada') = 0);

  v_res := qa.intenta(ad, 'authenticated', format('select public.publicar_plantilla(%L)', v1), false);
  select count(*) into v_pub from public.plantillas_resultado where estado = 'publicada';
  perform qa.check('admin publica v1: queda exactamente una publicada (v1)',
    v_res = 'ok:1' and v_pub = 1 and (select estado from public.plantillas_resultado where id = v1) = 'publicada'
    and (select publicada_en from public.plantillas_resultado where id = v1) is not null, v_res || '/' || v_pub);

  v_res := qa.intenta(ad, 'authenticated', format('select public.publicar_plantilla(%L)', v2), false);
  select count(*) into v_pub from public.plantillas_resultado where estado = 'publicada';
  perform qa.check('admin publica v2: v1 pasa a archivada y queda una sola publicada (v2)',
    v_res = 'ok:1' and v_pub = 1 and (select estado from public.plantillas_resultado where id = v2) = 'publicada'
    and (select estado from public.plantillas_resultado where id = v1) = 'archivada', v_res || '/' || v_pub);

  v_res := qa.intenta(ad, 'authenticated', format('select public.publicar_plantilla(%L)', v3), false);
  select count(*) into v_pub from public.plantillas_resultado where estado = 'publicada';
  perform qa.check('admin publica v3: v2 pasa a archivada y queda una sola publicada (v3)',
    v_res = 'ok:1' and v_pub = 1 and (select estado from public.plantillas_resultado where id = v3) = 'publicada'
    and (select estado from public.plantillas_resultado where id = v2) = 'archivada', v_res || '/' || v_pub);

  v_res := qa.intenta(ad, 'authenticated', format('select public.publicar_plantilla(%L)', v3), false);
  select count(*) into v_pub from public.plantillas_resultado where estado = 'publicada';
  perform qa.check('publicar otra vez la misma plantilla no rompe nada (sigue una publicada)', v_res = 'ok:1' and v_pub = 1, v_res || '/' || v_pub);

  perform qa.check('publicar una plantilla que no existe da error claro',
    qa.intenta(ad, 'authenticated', format('select public.publicar_plantilla(%L)', gen_random_uuid())) like 'ERR:P0001:Plantilla no encontrada%');

  v_res := qa.intenta(ad, 'authenticated', format('update public.plantillas_resultado set estado = ''publicada'' where id = %L', v1));
  perform qa.check('ni siquiera el admin puede dejar dos publicadas a la vez con un update directo', v_res like 'ERR:23505%', v_res);

  perform qa.check('el cuerpo de la plantilla no puede pasar de 4096 caracteres',
    qa.intenta(ad, 'authenticated', 'insert into public.plantillas_resultado (version, cuerpo_texto) values (50, repeat(''a'', 4097))') like 'ERR:23514%');
end $$;

select qa.terminar();
rollback;
