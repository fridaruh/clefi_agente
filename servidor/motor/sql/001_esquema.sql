-- Esquema de Supabase para el motor del flujo 1 (PRD sección 12).
-- Cómo usarlo: en Supabase > SQL Editor, pegar y ejecutar este archivo una sola vez.
-- Luego ejecutar 002_semilla.sql (catálogo de preguntas y aliados).
--
-- Diferencias frente a la tabla del PRD (necesarias para el funcionamiento):
--   diagnosticos.contexto           estado intermedio de la pregunta en curso (confirmaciones, repreguntas)
--   diagnosticos.actualizado_en     para detectar abandono (7 días)
--   diagnosticos.consentimiento_en  fecha del consentimiento
--   diagnosticos.requiere_asesoria  marca para la asesoría 1:1
--   mensajes_procesados             idempotencia por mensaje_id
--   envios_enlace.id                para que el panel pueda marcar envíos manuales

create extension if not exists pgcrypto;

create table if not exists talleres (
  id uuid primary key default gen_random_uuid(),
  codigo_qr text not null unique,          -- ejemplo: TALLER-BOG-0412
  fecha date,
  municipio text,
  departamento text,
  formador text,
  lider text,
  activo boolean not null default true,
  creado_en timestamptz not null default now()
);

create table if not exists participantes (
  id uuid primary key default gen_random_uuid(),
  telefono text not null unique check (telefono ~ '^[0-9]{10}$'),
  creado_en timestamptz not null default now()
);

create table if not exists diagnosticos (
  id uuid primary key default gen_random_uuid(),
  participante_id uuid not null references participantes(id),
  version integer not null,
  taller_id uuid references talleres(id),
  origen text not null default 'autonomo' check (origen in ('qr', 'declarado', 'autonomo')),
  taller_declarado text,
  consentimiento boolean not null default false,
  consentimiento_en timestamptz,
  menu_opcion text,
  estado text not null default 'en_curso' check (estado in ('en_curso', 'completo', 'abandonado', 'sin_consentimiento')),
  pregunta_actual text,
  intentos_pregunta_actual integer not null default 0,
  contexto jsonb not null default '{}'::jsonb,
  requiere_asesoria boolean not null default false,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  completado_en timestamptz,
  unique (participante_id, version)
);
create index if not exists diagnosticos_taller_idx on diagnosticos (taller_id);
create index if not exists diagnosticos_estado_idx on diagnosticos (estado, actualizado_en);

create table if not exists preguntas (
  id text primary key,                     -- ejemplo: '3052'
  orden integer not null,
  bloque text,
  texto text not null,
  tipo text not null,
  opciones jsonb,
  dimension text,
  detalle text,
  multiple text,
  reglas_puntaje jsonb,
  activa boolean not null default true
);

create table if not exists respuestas (
  id uuid primary key default gen_random_uuid(),
  diagnostico_id uuid not null references diagnosticos(id) on delete cascade,
  pregunta_id text not null,
  texto_crudo text,
  opcion_id text,                          -- 'NA' cuando no se pudo interpretar tras 3 intentos
  valor_numerico numeric,
  valor_texto text,
  confianza numeric,
  intento integer,
  secuencia bigint generated always as identity, -- orden exacto de llegada
  creado_en timestamptz not null default now()
);
create index if not exists respuestas_diag_idx on respuestas (diagnostico_id, pregunta_id, secuencia);

create table if not exists resultados (
  diagnostico_id uuid primary key references diagnosticos(id) on delete cascade,
  p_costos numeric, p_historial numeric, p_estabilidad numeric,
  p_ingresos numeric, p_documentacion numeric, p_mora numeric,
  puntaje_final numeric not null,
  banda text not null check (banda in ('verde', 'amarillo', 'rojo')),
  factor_margen numeric,
  capacidad_mensual numeric,
  detalles jsonb not null default '[]'::jsonb,
  tipo_documento text,
  es_menor boolean,
  reglas_version text not null default '2026-12-01',
  creado_en timestamptz not null default now()
);

create table if not exists aliados (
  id text primary key,                     -- 'quipu', 'plurall'
  nombre text not null,
  url text,                                -- vacío = enlace pendiente (P3)
  prioridad integer not null default 99,   -- desempate (P4)
  activo boolean not null default true,
  requisitos_version text
);

create table if not exists match_aliados (
  diagnostico_id uuid not null references diagnosticos(id) on delete cascade,
  aliado_id text not null references aliados(id),
  faltantes jsonb not null default '[]'::jsonb,
  n_faltantes integer not null,
  etiqueta text,
  mensaje text,
  grupo integer,
  primary key (diagnostico_id, aliado_id)
);

create table if not exists envios_enlace (
  id uuid primary key default gen_random_uuid(),
  participante_id uuid not null references participantes(id),
  aliado_id text not null references aliados(id),
  diagnostico_id uuid not null references diagnosticos(id),
  estado text not null check (estado in ('enviado', 'enlace_pendiente')),
  intencion text check (intencion in ('si', 'no')),
  razon_no text,
  enviado_en timestamptz not null default now(),
  -- Nadie recibe dos veces el enlace (o el aviso de enlace pendiente) del mismo aliado, en ninguna versión.
  unique (participante_id, aliado_id)
);

create table if not exists ruta2 (
  diagnostico_id uuid primary key references diagnosticos(id) on delete cascade,
  detalles jsonb,
  acepta_conversar boolean,
  puede_conseguir boolean,
  quiere_presentacion boolean,
  razon text,
  cerrado_en timestamptz
);

create table if not exists satisfaccion (
  diagnostico_id uuid primary key references diagnosticos(id) on delete cascade,
  calificacion_1a5 integer check (calificacion_1a5 between 1 and 5),
  mejora_texto text
);

create table if not exists mensajes_log (
  id bigint generated always as identity primary key,
  diagnostico_id uuid references diagnosticos(id) on delete cascade,
  direccion text not null check (direccion in ('entrada', 'salida')),
  texto text,
  mensaje_id text,
  creado_en timestamptz not null default now()
);
create index if not exists mensajes_log_diag_idx on mensajes_log (diagnostico_id, creado_en);

create table if not exists mensajes_procesados (
  mensaje_id text primary key,
  respuesta jsonb not null,
  creado_en timestamptz not null default now()
);

-- Seguridad a nivel de fila: activa en todas las tablas y sin políticas públicas.
-- Solo la llave de servicio (service_role) del motor puede leer y escribir.
alter table talleres enable row level security;
alter table participantes enable row level security;
alter table diagnosticos enable row level security;
alter table preguntas enable row level security;
alter table respuestas enable row level security;
alter table resultados enable row level security;
alter table aliados enable row level security;
alter table match_aliados enable row level security;
alter table envios_enlace enable row level security;
alter table ruta2 enable row level security;
alter table satisfaccion enable row level security;
alter table mensajes_log enable row level security;
alter table mensajes_procesados enable row level security;

-- Respuesta vigente por pregunta (la más reciente). La usa el motor.
create or replace view respuestas_vigentes with (security_invoker = true) as
select distinct on (diagnostico_id, pregunta_id) *
from respuestas
order by diagnostico_id, pregunta_id, secuencia desc;

-- Nadie fuera del motor (llave de servicio) accede por la API pública.
revoke all on all tables in schema public from anon, authenticated;

-- El motor (llave de servicio) sí necesita acceso. En proyectos nuevos de Supabase las
-- tablas creadas por SQL no siempre reciben permisos automáticos, por eso se dan aquí.
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
