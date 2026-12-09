-- Ayudas compartidas por las pruebas. Se cargan dentro de la transacción de cada prueba
-- (con \ir) y desaparecen al final, porque cada prueba termina con rollback.

create schema qa;
grant usage on schema qa to anon, authenticated;

create table qa.resultados (n serial primary key, nombre text not null, ok boolean not null, detalle text);

-- Registra una comprobación. No detiene la prueba: al final se cuentan las fallas.
create function qa.check(p_nombre text, p_ok boolean, p_detalle text default null) returns void
language plpgsql as $$
begin
  insert into qa.resultados (nombre, ok, detalle) values (p_nombre, coalesce(p_ok, false), p_detalle);
  if coalesce(p_ok, false) then
    raise notice 'PASA   %', p_nombre;
  else
    raise notice 'FALLA  %', p_nombre || coalesce('  -> ' || p_detalle, '');
  end if;
end $$;

-- Cierra la prueba: si hubo alguna falla, termina con error (psql sale con código distinto de 0).
create function qa.terminar() returns void language plpgsql as $$
declare v_total int; v_fallas int;
begin
  select count(*), count(*) filter (where not ok) into v_total, v_fallas from qa.resultados;
  raise notice '--- % comprobaciones, % fallas', v_total, v_fallas;
  if v_fallas > 0 then
    raise exception '% de % comprobaciones fallaron', v_fallas, v_total;
  end if;
end $$;

-- Usuarios de prueba (los crea datos-prueba/panel_datos_prueba.sql)
create function qa.u(p_quien text) returns uuid language sql immutable as $$
  select case p_quien
    when 'admin'      then 'aaaaaaaa-0000-4000-8000-000000000001'
    when 'analista'   then 'aaaaaaaa-0000-4000-8000-000000000002'
    when 'formador1'  then 'aaaaaaaa-0000-4000-8000-000000000003'
    when 'formador2'  then 'aaaaaaaa-0000-4000-8000-000000000004'
    when 'sin_equipo' then 'aaaaaaaa-0000-4000-8000-000000000005'
    when 'inactivo'   then 'aaaaaaaa-0000-4000-8000-000000000006'
  end::uuid
$$;

-- Identificadores calculados a partir del teléfono (igual que en los datos de prueba)
create function qa.p(p_tel text) returns uuid language sql immutable as $$ select md5('qa-p-' || p_tel)::uuid $$;
create function qa.d(p_tel text, p_ver int default 1) returns uuid language sql immutable as $$ select md5('qa-d-' || p_tel || '-' || p_ver)::uuid $$;

-- Simula a una persona. p_uid null = sin sesión (anon).
create function qa.entrar(p_uid uuid, p_rol text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(p_uid::text, ''), true);
  perform set_config('request.jwt.claims',
    case when p_uid is null then '' else json_build_object('sub', p_uid, 'role', p_rol)::text end, true);
  execute format('set local role %I', p_rol);
end $$;

-- Cuenta filas de una consulta como esa persona. Devuelve -1 si Postgres niega el permiso (42501).
create function qa.n(p_uid uuid, p_rol text, p_sql text) returns bigint language plpgsql as $$
declare v bigint;
begin
  begin
    perform qa.entrar(p_uid, p_rol);
    execute 'select count(*) from (' || p_sql || ') q' into v;
  exception when insufficient_privilege then
    v := -1;
  end;
  reset role;
  return v;
end $$;

-- Devuelve la primera columna de la primera fila, como texto. 'ERR:<codigo>' si falla.
create function qa.v(p_uid uuid, p_rol text, p_sql text) returns text language plpgsql as $$
declare v text;
begin
  begin
    perform qa.entrar(p_uid, p_rol);
    execute p_sql into v;
  exception when others then
    v := 'ERR:' || sqlstate;
  end;
  reset role;
  return v;
end $$;

-- Ejecuta una sentencia como esa persona. Devuelve 'ok:<filas>' o 'ERR:<codigo>:<mensaje>'.
-- Con p_deshacer = true (por omisión) no deja rastro; con false conserva los cambios hasta el rollback final.
create function qa.intenta(p_uid uuid, p_rol text, p_sql text, p_deshacer boolean default true) returns text
language plpgsql as $$
declare v_res text; v_n bigint;
begin
  begin
    perform qa.entrar(p_uid, p_rol);
    execute p_sql;
    get diagnostics v_n = row_count;
    v_res := 'ok:' || v_n;
    if p_deshacer then
      raise exception 'deshacer' using errcode = 'QA999';
    end if;
  exception
    when sqlstate 'QA999' then null;
    when others then v_res := 'ERR:' || sqlstate || ':' || sqlerrm;
  end;
  reset role;
  return v_res;
end $$;

-- Cuántas filas debería ver cada rol según una cuenta independiente hecha como superusuario.
-- p_formador null = ve todo (admin y analista). Solo cuenta diagnósticos con consentimiento.
create function qa.esperado(p_tabla text, p_formador text) returns bigint language plpgsql as $$
declare v bigint; v_filtro text;
begin
  v_filtro := case when p_formador is null then 'true'
                   else format('t.formador = %L', p_formador) end;
  if p_tabla in ('resultados','match_aliados','ruta2','satisfaccion','envios_enlace') then
    execute format('select count(*) from public.%I x join public.diagnosticos d on d.id = x.diagnostico_id
                    left join public.talleres t on t.id = d.taller_id where d.consentimiento and %s', p_tabla, v_filtro) into v;
  elsif p_tabla = 'mensajes_log' then
    execute format('select count(*) from public.mensajes_log x join public.diagnosticos d on d.id = x.diagnostico_id
                    left join public.talleres t on t.id = d.taller_id where d.consentimiento and %s', v_filtro) into v;
  elsif p_tabla = 'respuestas' then
    execute format('select count(*) from public.respuestas x join public.diagnosticos d on d.id = x.diagnostico_id
                    left join public.talleres t on t.id = d.taller_id where d.consentimiento and x.pregunta_id <> ''3010'' and %s', v_filtro) into v;
  elsif p_tabla = 'respuestas_vigentes' then
    execute format('select count(*) from (select distinct x.diagnostico_id, x.pregunta_id from public.respuestas x
                    join public.diagnosticos d on d.id = x.diagnostico_id left join public.talleres t on t.id = d.taller_id
                    where d.consentimiento and x.pregunta_id <> ''3010'' and %s) z', v_filtro) into v;
  elsif p_tabla = 'diagnosticos' then
    execute format('select count(*) from public.diagnosticos d left join public.talleres t on t.id = d.taller_id
                    where d.consentimiento and %s', v_filtro) into v;
  elsif p_tabla = 'participantes' then
    execute format('select count(*) from public.participantes p where exists (select 1 from public.diagnosticos d
                    left join public.talleres t on t.id = d.taller_id where d.participante_id = p.id and d.consentimiento and %s)', v_filtro) into v;
  elsif p_tabla = 'seguimiento_credito' then
    if p_formador is null then
      select count(*) into v from public.seguimiento_credito;
    else
      execute format('select count(*) from public.seguimiento_credito s where exists (select 1 from public.diagnosticos d
                      left join public.talleres t on t.id = d.taller_id where d.participante_id = s.participante_id and d.consentimiento and %s)', v_filtro) into v;
    end if;
  elsif p_tabla in ('canal_estado','uso_modelo','auditoria_config') then
    if p_formador is null then execute format('select count(*) from public.%I', p_tabla) into v; else v := 0; end if;
  else
    execute format('select count(*) from public.%I', p_tabla) into v;  -- catálogos: todo el equipo ve todo
  end if;
  return v;
end $$;
