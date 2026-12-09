-- =============================================================================
-- Panel de seguimiento de beneficiarios (PRD-panel-seguimiento.md v1.1)
-- Secciones 6.5 (tablas), 6.6 (funciones, políticas, vistas) y 6.7 (permisos).
--
-- Diferencias frente al SQL del PRD (corregibles, ver docs/panel-notas-implementacion.md):
--   1. La política de `participantes` del PRD comparaba d.participante_id = id, y dentro de la
--      subconsulta `id` se resolvía como d.id. Aquí se usa participantes.id.
--   2. Solo se ven diagnósticos con consentimiento = true (PRD 12). El conteo de registros sin
--      consentimiento sale de la función conteo_sin_consentimiento().
--   3. El número de documento (#3010) no se lee directo de `respuestas`: sale enmascarado con
--      documento_participante(), y revelarlo deja rastro en auditoria_config (PRD 12).
--   4. requisitos_aliado lleva la columna `clave` (edad, medio_pago, ...) que usa el motor.
--   5. Vistas extra para el panel: v_beneficiarios y v_detalles_resueltos.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 6.5 Tablas nuevas
-- -----------------------------------------------------------------------------

create table public.equipo (
  user_id uuid primary key references auth.users(id) on delete cascade,
  nombre text not null,
  correo text not null,
  rol text not null check (rol in ('admin','analista','formador')),
  formador_nombre text,
  activo boolean not null default true,
  creado_en timestamptz not null default now()
);

create table public.seguimiento_credito (
  id uuid primary key default gen_random_uuid(),
  participante_id uuid not null references public.participantes(id),
  aliado_id text not null references public.aliados(id),
  etapa text not null check (etapa in ('postulo','aprobado','rechazado','pagando')),
  fecha date not null default current_date,
  fuente text not null default 'manual' check (fuente in ('manual','flujo2','flujo3','aliado')),
  nota text,
  registrado_por uuid references auth.users(id),
  creado_en timestamptz not null default now()
);
create index seguimiento_credito_participante_idx on public.seguimiento_credito (participante_id);
create index seguimiento_credito_aliado_idx on public.seguimiento_credito (aliado_id);

create table public.requisitos_aliado (
  id text primary key,
  aliado_id text not null references public.aliados(id),
  clave text not null,
  nombre_persona text not null,
  pregunta_id text references public.preguntas(id),
  opciones_cumple jsonb not null default '[]'::jsonb,
  regla_especial text check (regla_especial in
    ('edad_18','capacidad_mayor_0','correo_valido','tipo_documento_cc','ingresos_mayor_0','telefono_registrado')),
  orden int not null default 0,
  activo boolean not null default true,
  unique (aliado_id, clave)
);
create index requisitos_aliado_aliado_idx on public.requisitos_aliado (aliado_id);
create index requisitos_aliado_pregunta_idx on public.requisitos_aliado (pregunta_id);

create table public.contenidos_detalle (
  detalle_id text primary key,
  nombre_persona text not null,
  que_es text not null default '',
  por_que_importa text not null default '',
  como_conseguirlo text not null,
  enlace text check (enlace is null or enlace ~ '^https://'),
  activo boolean not null default true,
  actualizado_por uuid references auth.users(id),
  actualizado_en timestamptz not null default now()
);

create table public.plantillas_resultado (
  id uuid primary key default gen_random_uuid(),
  version int not null unique,
  estado text not null default 'borrador' check (estado in ('borrador','publicada','archivada')),
  cuerpo_texto text not null check (char_length(cuerpo_texto) <= 4096),
  incluye_capacidad boolean not null default false,
  tarjeta_imagen boolean not null default false,
  diseno jsonb not null default '{}'::jsonb,
  creada_por uuid references auth.users(id),
  creada_en timestamptz not null default now(),
  publicada_en timestamptz
);
create unique index una_publicada on public.plantillas_resultado (estado) where estado = 'publicada';

create table public.canal_estado (
  id bigint generated always as identity primary key,
  revisado_en timestamptz not null default now(),
  conectado boolean not null,
  latencia_ms int,
  detalle text,
  origen text not null default 'cron' check (origen in ('cron','manual'))
);
create index canal_estado_revisado_idx on public.canal_estado (revisado_en desc);

create table public.uso_modelo (
  id bigint generated always as identity primary key,
  diagnostico_id uuid references public.diagnosticos(id),
  tarea text not null check (tarea in ('interpretar','duda','clasificar_razon','otra')),
  modelo text not null,
  tokens_entrada int not null default 0,
  tokens_salida int not null default 0,
  duracion_ms int,
  ok boolean not null default true,
  creado_en timestamptz not null default now()
);
create index uso_modelo_creado_idx on public.uso_modelo (creado_en);
create index uso_modelo_diagnostico_idx on public.uso_modelo (diagnostico_id);

create table public.costos_config (
  id uuid primary key default gen_random_uuid(),
  concepto text not null,
  tipo text not null check (tipo in ('fijo_mensual','usd_por_millon_entrada','usd_por_millon_salida')),
  valor_usd numeric not null check (valor_usd >= 0),
  vigente_desde date not null default current_date
);

create table public.auditoria_config (
  id bigint generated always as identity primary key,
  tabla text not null,
  registro_id text not null,
  antes jsonb,
  despues jsonb,
  usuario uuid references auth.users(id),
  creado_en timestamptz not null default now()
);
create index auditoria_config_creado_idx on public.auditoria_config (creado_en desc);

-- Índices de rendimiento (PRD 13) sobre tablas existentes
create index if not exists diagnosticos_participante_version_idx on public.diagnosticos (participante_id, version);
create index if not exists diagnosticos_taller_idx on public.diagnosticos (taller_id);
create index if not exists respuestas_diagnostico_idx on public.respuestas (diagnostico_id);
create index if not exists mensajes_log_diag_creado_idx on public.mensajes_log (diagnostico_id, creado_en);
create index if not exists envios_enlace_participante_idx on public.envios_enlace (participante_id);
create index if not exists match_aliados_diagnostico_idx on public.match_aliados (diagnostico_id);

alter table public.equipo enable row level security;
alter table public.seguimiento_credito enable row level security;
alter table public.requisitos_aliado enable row level security;
alter table public.contenidos_detalle enable row level security;
alter table public.plantillas_resultado enable row level security;
alter table public.canal_estado enable row level security;
alter table public.uso_modelo enable row level security;
alter table public.costos_config enable row level security;
alter table public.auditoria_config enable row level security;

-- -----------------------------------------------------------------------------
-- 6.6 Funciones auxiliares
-- -----------------------------------------------------------------------------

create or replace function public.rol_actual() returns text
language sql stable security definer set search_path = public as $$
  select rol from public.equipo where user_id = auth.uid() and activo
$$;

create or replace function public.puede_ver_diagnostico(d_taller uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select case public.rol_actual()
    when 'admin' then true
    when 'analista' then true
    when 'formador' then exists (
      select 1 from public.talleres t join public.equipo e on e.user_id = auth.uid()
      where t.id = d_taller and t.formador = e.formador_nombre)
    else false end
$$;

-- Atajo usado por las políticas de tablas hijas: consentimiento + taller visible.
create or replace function public.puede_ver_diagnostico_id(d_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.diagnosticos d
    where d.id = d_id and d.consentimiento and public.puede_ver_diagnostico(d.taller_id))
$$;

create or replace function public.puede_ver_participante(p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.diagnosticos d
    where d.participante_id = p_id and d.consentimiento and public.puede_ver_diagnostico(d.taller_id))
$$;

-- Conteo total de registros sin consentimiento (PRD 12: solo un conteo).
create or replace function public.conteo_sin_consentimiento() returns bigint
language sql stable security definer set search_path = public as $$
  select case when public.rol_actual() in ('admin','analista')
    then (select count(*) from public.diagnosticos where estado = 'sin_consentimiento' or not consentimiento)
    else 0 end
$$;

-- Documento de identidad (#3010). Enmascarado por defecto; revelar deja rastro.
-- Formador nunca lo ve. Devuelve null si no hay acceso.
create or replace function public.documento_participante(p_id uuid, revelar boolean default false)
returns text
language plpgsql volatile security definer set search_path = public as $$
declare
  v_rol text := public.rol_actual();
  v_doc text;
begin
  if v_rol not in ('admin','analista') or not public.puede_ver_participante(p_id) then
    return null;
  end if;
  select r.valor_texto into v_doc
  from public.respuestas r
  join public.diagnosticos d on d.id = r.diagnostico_id
  where d.participante_id = p_id and d.consentimiento and r.pregunta_id = '3010'
  order by d.version desc, r.secuencia desc
  limit 1;
  if v_doc is null then return null; end if;
  if revelar then
    insert into public.auditoria_config (tabla, registro_id, antes, despues, usuario)
    values ('revelar_documento', p_id::text, null, jsonb_build_object('accion','revelar'), auth.uid());
    return v_doc;
  end if;
  return repeat('•', 5) || right(regexp_replace(v_doc, '\D', '', 'g'), 4);
end $$;

-- Conversación de un diagnóstico con el número de documento enmascarado (PRD 12).
-- Solo se ocultan los mensajes que contienen los dígitos del documento declarado en #3010,
-- para no tapar montos de dinero en el resto de la conversación.
create or replace function public.mensajes_diagnostico(p_diagnostico uuid)
returns table (id bigint, direccion text, texto text, creado_en timestamptz)
language sql stable security definer set search_path = public as $$
  with doc as (
    select nullif(regexp_replace(coalesce(max(r.valor_texto), ''), '\D', '', 'g'), '') as digitos
    from public.respuestas r
    where r.diagnostico_id = p_diagnostico and r.pregunta_id = '3010')
  select m.id, m.direccion,
         case when doc.digitos is not null and length(doc.digitos) >= 5
                   and position(doc.digitos in regexp_replace(coalesce(m.texto, ''), '\D', '', 'g')) > 0
              then regexp_replace(m.texto, '[0-9][0-9. ]{3,}[0-9]', '•••••', 'g')
              else m.texto end,
         m.creado_en
  from public.mensajes_log m cross join doc
  where m.diagnostico_id = p_diagnostico
    and public.puede_ver_diagnostico_id(p_diagnostico)
  order by m.creado_en, m.id
$$;

-- Publicar una plantilla: archiva la publicada actual y publica la indicada (solo admin).
create or replace function public.publicar_plantilla(p_id uuid) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  if public.rol_actual() is distinct from 'admin' then
    raise exception 'Solo un administrador puede publicar la plantilla';
  end if;
  if not exists (select 1 from public.plantillas_resultado where id = p_id) then
    raise exception 'Plantilla no encontrada';
  end if;
  update public.plantillas_resultado set estado = 'archivada'
    where estado = 'publicada' and id <> p_id;
  update public.plantillas_resultado set estado = 'publicada', publicada_en = now()
    where id = p_id;
end $$;

-- Auditoría de cambios de configuración (PRD 6.6 y 10.3)
create or replace function public.auditar_config() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_antes jsonb := case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end;
  v_despues jsonb := case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end;
  v_fila jsonb := coalesce(v_despues, v_antes);
begin
  if tg_op = 'UPDATE' and v_antes = v_despues then return new; end if;
  insert into public.auditoria_config (tabla, registro_id, antes, despues, usuario)
  values (tg_table_name,
          coalesce(v_fila->>'id', v_fila->>'user_id', v_fila->>'detalle_id', '?'),
          v_antes, v_despues, auth.uid());
  return coalesce(new, old);
end $$;

do $$
declare t text;
begin
  foreach t in array array['preguntas','aliados','requisitos_aliado','contenidos_detalle',
                           'plantillas_resultado','costos_config','equipo']
  loop
    execute format('create trigger auditar_%1$s after insert or update or delete on public.%1$I
                    for each row execute function public.auditar_config()', t);
  end loop;
end $$;

-- Sello de quién y cuándo en contenidos_detalle
create or replace function public.sellar_contenido() returns trigger
language plpgsql set search_path = public as $$
begin
  new.actualizado_en := now();
  new.actualizado_por := coalesce(auth.uid(), new.actualizado_por);
  return new;
end $$;
create trigger sellar_contenidos_detalle before insert or update on public.contenidos_detalle
  for each row execute function public.sellar_contenido();

-- -----------------------------------------------------------------------------
-- 6.6 Políticas (solo `authenticated`; ninguna para `anon`)
-- -----------------------------------------------------------------------------

-- Datos del agente
create policy panel_lee on public.diagnosticos for select to authenticated
  using (consentimiento and public.puede_ver_diagnostico(taller_id));

-- El documento (#3010) nunca se lee directo: sale por documento_participante().
create policy panel_lee on public.respuestas for select to authenticated
  using (pregunta_id <> '3010' and public.puede_ver_diagnostico_id(diagnostico_id));

create policy panel_lee on public.resultados for select to authenticated
  using (public.puede_ver_diagnostico_id(diagnostico_id));
create policy panel_lee on public.match_aliados for select to authenticated
  using (public.puede_ver_diagnostico_id(diagnostico_id));
create policy panel_lee on public.ruta2 for select to authenticated
  using (public.puede_ver_diagnostico_id(diagnostico_id));
create policy panel_lee on public.satisfaccion for select to authenticated
  using (public.puede_ver_diagnostico_id(diagnostico_id));
-- mensajes_log no se lee directo: puede contener la cédula que la persona escribió (#3010).
-- El panel usa mensajes_diagnostico(), que la enmascara.
create policy panel_lee on public.envios_enlace for select to authenticated
  using (public.puede_ver_diagnostico_id(diagnostico_id));

create policy panel_lee on public.participantes for select to authenticated
  using (public.puede_ver_participante(participantes.id));

create policy panel_lee on public.seguimiento_credito for select to authenticated
  using (public.rol_actual() in ('admin','analista')
         or public.puede_ver_participante(participante_id));
create policy registra on public.seguimiento_credito for insert to authenticated
  with check (public.rol_actual() in ('admin','analista') and registrado_por = auth.uid());

-- Catálogos: todo el equipo lee, solo admin escribe
do $$
declare t text;
begin
  foreach t in array array['preguntas','aliados','talleres','requisitos_aliado',
                           'contenidos_detalle','plantillas_resultado','costos_config']
  loop
    execute format('create policy equipo_lee on public.%I for select to authenticated
                    using (public.rol_actual() is not null)', t);
    execute format('create policy admin_edita on public.%I for update to authenticated
                    using (public.rol_actual() = ''admin'') with check (public.rol_actual() = ''admin'')', t);
  end loop;
  foreach t in array array['requisitos_aliado','contenidos_detalle','plantillas_resultado','costos_config']
  loop
    execute format('create policy admin_crea on public.%I for insert to authenticated
                    with check (public.rol_actual() = ''admin'')', t);
  end loop;
end $$;

-- Canal, consumo y auditoría: solo admin lee; solo el motor escribe
create policy admin_lee on public.canal_estado for select to authenticated using (public.rol_actual() = 'admin');
create policy admin_lee on public.uso_modelo for select to authenticated using (public.rol_actual() = 'admin');
create policy admin_lee on public.auditoria_config for select to authenticated using (public.rol_actual() = 'admin');

-- Equipo: cada quien ve su fila; admin ve y edita todas
create policy propia on public.equipo for select to authenticated
  using ((user_id = auth.uid() and activo) or public.rol_actual() = 'admin');
create policy admin_edita on public.equipo for update to authenticated
  using (public.rol_actual() = 'admin') with check (public.rol_actual() = 'admin');

-- -----------------------------------------------------------------------------
-- 6.6 Vistas (todas con security_invoker = true para respetar RLS)
-- -----------------------------------------------------------------------------

create view public.v_diagnostico_vigente with (security_invoker = true) as
select distinct on (d.participante_id) d.*
from public.diagnosticos d
where d.estado = 'completo'
order by d.participante_id, d.version desc;

create view public.v_embudo with (security_invoker = true) as
with m as (
  select diagnostico_id, bool_or(n_faltantes = 0) as aplica
  from public.match_aliados group by 1),
e as (
  select participante_id,
         bool_or(estado = 'enviado') as enviado,
         bool_or(estado = 'enlace_pendiente') as pendiente,
         bool_or(intencion = 'si') as va_a_solicitar,
         max(enviado_en) as ultimo_envio
  from public.envios_enlace group by 1),
s as (
  select participante_id,
         bool_or(etapa = 'postulo') as postulo,
         bool_or(etapa = 'aprobado') as aprobado,
         bool_or(etapa = 'rechazado') as rechazado,
         bool_or(etapa = 'pagando') as pagando,
         max(creado_en) as ultimo_seguimiento
  from public.seguimiento_credito group by 1)
select v.participante_id, v.id as diagnostico_id, v.version, v.taller_id, v.completado_en,
       r.banda, r.puntaje_final, coalesce(m.aplica, false) as aplica_a_aliado,
       coalesce(e.enviado, false) as enlace_enviado, coalesce(e.pendiente, false) as enlace_pendiente,
       coalesce(e.va_a_solicitar, false) as va_a_solicitar,
       coalesce(s.rechazado, false) as rechazado,
       case
         when s.pagando then 8
         when s.aprobado then 7
         when s.postulo or s.rechazado then 6
         when e.va_a_solicitar then 5
         when e.enviado or e.pendiente then 4
         when m.aplica then 3
         when r.banda is not null then 2
         else 1
       end as etapa_orden,
       greatest(v.completado_en, e.ultimo_envio, s.ultimo_seguimiento) as ultimo_movimiento
from public.v_diagnostico_vigente v
left join public.resultados r on r.diagnostico_id = v.id
left join m on m.diagnostico_id = v.id
left join e on e.participante_id = v.participante_id
left join s on s.participante_id = v.participante_id;

-- Una fila por beneficiario con los datos de la tarjeta y de los filtros (PRD 7.2 y 8.1).
-- Toma nombre, edad, correo, ubicación, actividad y propósito de respuestas_vigentes (PRD 6.4).
create view public.v_beneficiarios with (security_invoker = true) as
with rv as (
  select r.diagnostico_id,
         max(r.valor_texto) filter (where r.pregunta_id = '3009') as nombre,
         max(r.valor_numerico) filter (where r.pregunta_id = '3011') as edad,
         max(r.valor_texto) filter (where r.pregunta_id = '3012') as correo,
         max(coalesce(r.valor_texto, r.opcion_id)) filter (where r.pregunta_id = '3006') as departamento,
         max(coalesce(r.valor_texto, r.opcion_id)) filter (where r.pregunta_id = '3008') as municipio,
         max(r.opcion_id) filter (where r.pregunta_id = '3045') as actividad,
         max(r.opcion_id) filter (where r.pregunta_id = '3047') as proposito,
         max(r.valor_texto) filter (where r.pregunta_id = '3048') as detalle_inversion
  from public.respuestas_vigentes r
  group by r.diagnostico_id),
top as (
  select distinct on (ma.diagnostico_id) ma.diagnostico_id, ma.aliado_id, ma.n_faltantes, ma.etiqueta
  from public.match_aliados ma join public.aliados a on a.id = ma.aliado_id
  where a.activo
  order by ma.diagnostico_id, ma.n_faltantes, a.prioridad)
select e.*,
       p.telefono, p.creado_en as alta_en,
       d.origen, d.taller_declarado, d.requiere_asesoria,
       t.codigo_qr as taller_codigo, t.fecha as taller_fecha,
       case when d.origen = 'autonomo' then 'Por su cuenta'
            when d.origen = 'declarado' then coalesce(d.taller_declarado, 'Declarado')
            else coalesce(t.formador, 'Sin formador') end as formador,
       coalesce(rv.municipio, t.municipio) as municipio,
       coalesce(rv.departamento, t.departamento) as departamento,
       rv.nombre, rv.edad, rv.correo, rv.actividad, rv.proposito, rv.detalle_inversion,
       top.aliado_id as aliado_top, top.n_faltantes as aliado_top_faltantes, top.etiqueta as aliado_top_etiqueta,
       res.capacidad_mensual, res.detalles, res.p_costos, res.p_historial, res.p_estabilidad,
       res.p_ingresos, res.p_documentacion, res.p_mora, res.reglas_version
from public.v_embudo e
join public.participantes p on p.id = e.participante_id
join public.diagnosticos d on d.id = e.diagnostico_id
left join public.talleres t on t.id = d.taller_id
left join rv on rv.diagnostico_id = e.diagnostico_id
left join top on top.diagnostico_id = e.diagnostico_id
left join public.resultados res on res.diagnostico_id = e.diagnostico_id;

create view public.v_movilidad with (security_invoker = true) as
with c as (
  select d.participante_id, r.banda, r.puntaje_final,
         row_number() over (partition by d.participante_id order by d.version) as n_asc,
         row_number() over (partition by d.participante_id order by d.version desc) as n_desc,
         count(*) over (partition by d.participante_id) as versiones
  from public.diagnosticos d join public.resultados r on r.diagnostico_id = d.id
  where d.estado = 'completo')
select participante_id,
       max(banda) filter (where n_asc = 1) as banda_inicial,
       max(puntaje_final) filter (where n_asc = 1) as puntaje_inicial,
       max(banda) filter (where n_desc = 1) as banda_actual,
       max(puntaje_final) filter (where n_desc = 1) as puntaje_actual,
       max(versiones) as versiones
from c group by participante_id;

-- Detalles que estaban en una versión completa y ya no aparecen en la siguiente (PRD 8.2 y 9.1)
create view public.v_detalles_resueltos with (security_invoker = true) as
with c as (
  select d.participante_id, d.id as diagnostico_id, d.version, d.completado_en, r.detalles,
         lag(r.detalles) over (partition by d.participante_id order by d.version) as detalles_previos,
         lag(d.id) over (partition by d.participante_id order by d.version) as diagnostico_previo,
         lag(d.version) over (partition by d.participante_id order by d.version) as version_previa
  from public.diagnosticos d join public.resultados r on r.diagnostico_id = d.id
  where d.estado = 'completo')
select c.participante_id, c.diagnostico_previo, c.version_previa,
       c.diagnostico_id, c.version, c.completado_en, x.detalle_id
from c
cross join lateral jsonb_array_elements_text(coalesce(c.detalles_previos, '[]'::jsonb)) as x(detalle_id)
where c.diagnostico_previo is not null
  and not (coalesce(c.detalles, '[]'::jsonb) ? x.detalle_id);

create view public.v_uso_modelo_diario with (security_invoker = true) as
select date_trunc('day', creado_en at time zone 'America/Bogota') as dia, modelo, tarea,
       count(*) as llamadas, sum(tokens_entrada) as tokens_entrada, sum(tokens_salida) as tokens_salida,
       count(*) filter (where not ok) as fallas,
       percentile_cont(0.95) within group (order by duracion_ms) as p95_ms
from public.uso_modelo group by 1, 2, 3;

-- -----------------------------------------------------------------------------
-- Datos iniciales: los mismos valores que hoy viven en el código del motor
-- (servidor/motor/src/catalogo/detalles.js y servidor/motor/src/dominio/aliados.js)
-- -----------------------------------------------------------------------------
-- Requisitos de aliados (mismo orden y reglas que dominio/aliados.js)
insert into public.requisitos_aliado (id, aliado_id, clave, nombre_persona, pregunta_id, opciones_cumple, regla_especial, orden, activo) values
  ('quipu_edad', 'quipu', 'edad', 'Edad (18 o más)', '3011', '[]'::jsonb, 'edad_18', 1, true),
  ('quipu_medio_pago', 'quipu', 'medio_pago', 'Medio de pago digital', '3053', '["breb","billetera","las_3","todas"]'::jsonb, null, 2, true),
  ('quipu_antiguedad', 'quipu', 'antiguedad', 'Antigüedad del negocio', '3055', '["6m_1a","mas_1a"]'::jsonb, null, 3, true),
  ('quipu_lugar', 'quipu', 'lugar', 'Lugar del negocio', '3046', '["punto_fijo","casa","campo"]'::jsonb, null, 4, true),
  ('quipu_cambio_ubicacion', 'quipu', 'cambio_ubicacion', 'Cambio de ubicación', '3064', '["no_cambio","remoto","cambie_poco"]'::jsonb, null, 5, true),
  ('quipu_capacidad', 'quipu', 'capacidad', 'Capacidad de pago calculada', null, '[]'::jsonb, 'capacidad_mayor_0', 6, true),
  ('plurall_tipo_documento', 'plurall', 'tipo_documento', 'Cédula de ciudadanía', '3010', '[]'::jsonb, 'tipo_documento_cc', 1, true),
  ('plurall_edad', 'plurall', 'edad', 'Edad (18 o más)', '3011', '[]'::jsonb, 'edad_18', 2, true),
  ('plurall_celular', 'plurall', 'celular', 'Celular', null, '[]'::jsonb, 'telefono_registrado', 3, true),
  ('plurall_correo', 'plurall', 'correo', 'Correo electrónico', '3012', '[]'::jsonb, 'correo_valido', 4, true),
  ('plurall_cuenta_bancaria', 'plurall', 'cuenta_bancaria', 'Cuenta bancaria', '3040', '["cuenta_bancaria","los_dos","todos"]'::jsonb, null, 5, true),
  ('plurall_ingresos', 'plurall', 'ingresos', 'Ingresos', null, '[]'::jsonb, 'ingresos_mayor_0', 6, true),
  ('plurall_antiguedad', 'plurall', 'antiguedad', 'Antigüedad del negocio', '3055', '["6m_1a","mas_1a"]'::jsonb, null, 7, true),
  ('plurall_cambio_ubicacion', 'plurall', 'cambio_ubicacion', 'Cambio de ubicación', '3064', '["no_cambio","remoto","cambie_poco"]'::jsonb, null, 8, true),
  ('plurall_capacidad', 'plurall', 'capacidad', 'Capacidad de pago calculada', null, '[]'::jsonb, 'capacidad_mayor_0', 9, true)
on conflict (id) do nothing;

-- Contenidos por detalle. El texto que hoy envía el agente va completo en como_conseguirlo;
-- que_es y por_que_importa quedan vacíos para que el equipo los complete desde el panel.
insert into public.contenidos_detalle (detalle_id, nombre_persona, que_es, por_que_importa, como_conseguirlo, enlace, activo) values
  ('margen', 'Margen del negocio', '', '', 'Es la parte de lo que vendes que te queda después de reponer mercancía o insumos. Cuando casi todo se va en volver a comprar, queda poco para pagar una cuota. Un paso sencillo: durante una semana anota lo que vendes y lo que gastas en mercancía, y revisa si puedes comprar al por mayor o ajustar algún precio.', null, true),
  ('deuda_atrasada', 'Deuda atrasada', '', '', 'Tener cuotas atrasadas hace que las entidades vean más riesgo. Lo mejor es hablar con la persona o entidad a la que le debes, contarle tu situación y acordar cómo ponerte al día, aunque sea con abonos pequeños. Pide que el acuerdo quede por escrito.', null, true),
  ('tiempo', 'Tiempo del negocio', '', '', 'Las entidades miran cuánto tiempo lleva funcionando el negocio porque eso muestra constancia. Este detalle se gana con el tiempo: sigue trabajando en tu negocio y guarda pruebas de que está activo (fotos, recibos, mensajes con clientes o proveedores con fecha).', null, true),
  ('lugar', 'Lugar del negocio', '', '', 'Tener un sitio donde te puedan encontrar ayuda a demostrar que el negocio es estable. Si hoy vendes en la calle, piensa si puedes tener un punto fijo, vender desde tu casa o acordar un sitio permanente, por ejemplo en una plaza o con un vecino.', null, true),
  ('cambios', 'Cambios de ubicación', '', '', 'Cuando el negocio cambia de sitio muy seguido, es más difícil que una entidad lo ubique y lo verifique. Si puedes, quédate en un mismo lugar y cuéntales a tus clientes dónde encontrarte.', null, true),
  ('soportes', 'Soportes de ventas', '', '', 'Los soportes son la forma de mostrar cuánto vendes. Basta con un cuaderno donde anotes cada día lo que vendes y lo que gastas. También sirven los comprobantes de pagos por Nequi, Daviplata o Bre-B y las facturas de tus proveedores.', null, true),
  ('pagos_digitales', 'Pagos digitales', '', '', 'Recibir pagos por Bre-B o por una billetera digital (Nequi, Daviplata, Movii) deja un registro de tus ventas que las entidades pueden ver. Puedes abrir una billetera desde el celular con tu cédula y empezar a ofrecerla a tus clientes junto con el efectivo.', null, true),
  ('referencias', 'Referencias', '', '', 'Una referencia es una persona que puede contar que eres cumplida y trabajadora: un proveedor, un vecino o el líder de la plaza. Pregúntale a alguien de confianza si te puede servir de referencia y ten a mano su nombre y número.', null, true),
  ('rut', 'RUT', '', '', 'El RUT es gratis y les ayuda a las entidades a ver que tu negocio es formal. Puedes sacarlo desde tu celular con tu cédula en la página de la DIAN.', null, true),
  ('documento', 'Documento de identidad vigente', '', '', 'Para cualquier solicitud necesitas tu documento original y vigente. Si lo perdiste o está vencido, puedes pedir el duplicado o la renovación en la Registraduría (cédula) o en Migración Colombia (cédula de extranjería o PPT).', null, true),
  ('mora', 'Qué hacer si no alcanza para la cuota', '', '', 'Si un mes no te alcanza, lo mejor es llamar a la entidad y avisar al menos 3 días antes de la fecha de pago. Así puedes buscar una solución con ellos y cuidar tu historial.', null, true),
  ('cuenta_bancaria', 'Cuenta bancaria a tu nombre', '', '', 'Algunos aliados piden una cuenta bancaria a tu nombre para consignar el dinero. Puedes abrir una cuenta de ahorros en cualquier banco con tu cédula; muchas se abren desde el celular y no cobran cuota de manejo.', null, true),
  ('correo', 'Correo electrónico', '', '', 'Algunos aliados envían la información de la solicitud por correo. Puedes crear uno gratis desde tu celular (por ejemplo en Gmail) en pocos minutos. Anota bien la contraseña.', null, true),
  ('tipo_documento', 'Cédula de ciudadanía', '', '', 'Este aliado por ahora solo recibe solicitudes con cédula de ciudadanía colombiana. Si tienes otro documento, en la asesoría te contamos qué opciones tienes.', null, true),
  ('edad', 'Edad', '', '', 'Para solicitar un crédito hay que ser mayor de 18 años.', null, true),
  ('ingresos', 'Ingresos del negocio', '', '', 'Para revisar una solicitud, la entidad necesita saber cuánto entra a tu negocio en un día bueno y en un día suave.', null, true),
  ('capacidad', 'Capacidad de pago', '', '', 'Con tus ventas y tus costos se estima lo que le queda al negocio en el mes. Para calcularlo necesitamos tus ventas de un día bueno, de un día suave y cuánto se te va en mercancía o insumos.', null, true)
on conflict (detalle_id) do nothing;

-- Plantilla v1 en borrador: replica el mensaje mínimo actual (flujo/plantillaResultado.js).
-- Mientras no haya una plantilla publicada, el motor sigue usando el mensaje del código.
insert into public.plantillas_resultado (version, estado, cuerpo_texto, incluye_capacidad) values (1, 'borrador', '📊 *Tu diagnóstico de Bienestar Financiero*, {{nombre}}

🏪 Actividad del negocio: {{actividad}}
🎯 Para qué quieres el crédito: {{proposito}}

{{semaforo}}: {{puntaje}} de 5,00

Tus puntos por tema (de 1 a 5):
• Capacidad de cubrir costos: {{dim_costos}}
• Historial y deudas: {{dim_historial}}
• Estabilidad: {{dim_estabilidad}}
• Demostración de ingresos: {{dim_ingresos}}
• Documentación: {{dim_documentacion}}
• Actitud ante la mora: {{dim_mora}}

{{detalles}}

{{aliados_aplica}}

{{siguiente_paso}}', false)
on conflict (version) do nothing;

-- Costos de referencia en cero hasta definir tarifas (pendiente PS3)
insert into public.costos_config (concepto, tipo, valor_usd) values
  ('Ollama Cloud', 'fijo_mensual', 0), ('Railway', 'fijo_mensual', 0),
  ('VPS Hostinger', 'fijo_mensual', 0), ('Supabase', 'fijo_mensual', 0);

-- -----------------------------------------------------------------------------
-- 6.7 Capa 1. Permisos: nada para anon ni public; authenticated solo lo necesario.
-- Los permisos de service_role (motor) no se tocan.
-- -----------------------------------------------------------------------------
revoke all on all tables    in schema public from anon, public;
revoke all on all sequences in schema public from anon, public;
revoke all on all functions in schema public from anon, public;
alter default privileges for role postgres in schema public revoke all on tables    from anon, public;
alter default privileges for role postgres in schema public revoke all on sequences from anon, public;
alter default privileges for role postgres in schema public revoke all on functions from anon, public;
-- Postgres da EXECUTE a PUBLIC en toda función nueva; esto lo quita también fuera del esquema.
alter default privileges for role postgres revoke execute on functions from public;

revoke all on all tables in schema public from authenticated;
revoke all on all functions in schema public from authenticated;
alter default privileges for role postgres in schema public revoke all on tables from authenticated;
alter default privileges for role postgres in schema public revoke all on functions from authenticated;

grant usage on schema public to authenticated;

grant select on
  participantes, diagnosticos, respuestas, respuestas_vigentes, preguntas, resultados,
  match_aliados, envios_enlace, ruta2, satisfaccion, talleres, aliados,
  equipo, seguimiento_credito, requisitos_aliado, contenidos_detalle, plantillas_resultado,
  canal_estado, uso_modelo, costos_config, auditoria_config,
  v_diagnostico_vigente, v_embudo, v_beneficiarios, v_movilidad, v_detalles_resueltos, v_uso_modelo_diario
to authenticated;

grant update on preguntas, aliados, requisitos_aliado, contenidos_detalle,
  plantillas_resultado, costos_config, equipo to authenticated;
grant insert on seguimiento_credito, plantillas_resultado, costos_config,
  requisitos_aliado, contenidos_detalle to authenticated;

grant execute on function
  public.rol_actual(), public.puede_ver_diagnostico(uuid), public.puede_ver_diagnostico_id(uuid),
  public.puede_ver_participante(uuid), public.conteo_sin_consentimiento(),
  public.documento_participante(uuid, boolean), public.publicar_plantilla(uuid),
  public.mensajes_diagnostico(uuid)
to authenticated;

-- El motor (service_role) también lee y escribe las tablas nuevas.
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- respuestas_vigentes ya existe con security_invoker = true (revisado el 9 de diciembre de 2026).
alter view public.respuestas_vigentes set (security_invoker = true);
