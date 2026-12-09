# Pruebas de la base de datos del panel de seguimiento

Estas pruebas revisan que la base de datos del panel cumple el PRD (secciones 6.6, 6.7, 7.1, 9.1 y 12 y criterios de aceptación 1 a 4). Se escriben en SQL puro, no necesitan instalar nada más que `psql`, y salen con error si algo falla.

## Qué hay en esta carpeta

| Archivo | Para qué sirve |
|---|---|
| `correr.sh` | Hace todo de principio a fin en una base local: la crea limpia, aplica las migraciones, carga los datos de prueba y corre las pruebas. |
| `panel_seguridad.sql` | Permisos, RLS por rol, enmascarado del documento, consentimiento, auditoría y `publicar_plantilla`. Criterio de aceptación 1. |
| `panel_vistas.sql` | Embudo (criterio 2), movilidad y repetición (criterio 3), detalles resueltos (criterio 4) y la vista de tarjetas. |
| `_ayudas.sql` | Funciones de apoyo (simular a una persona, registrar pasa o falla). Las cargan los dos archivos anteriores y desaparecen al terminar. |
| `mock_supabase.sql` | Imita lo mínimo de Supabase (roles `anon`, `authenticated`, `service_role`, `auth.users`, `auth.uid()`). Solo para la base local. |
| `../datos-prueba/panel_datos_prueba.sql` | Datos ficticios que usan las pruebas (se pueden cargar solos para ver el panel con información). |

## Qué prueba cada archivo

### `panel_seguridad.sql`

- **Consulta de verificación de 6.7**: devuelve 0 filas. Se corre tal cual está en el PRD y también una versión más estricta (ver "Aviso sobre la consulta del PRD" abajo).
- **Persona sin sesión (`anon`)**: recorre todas las tablas, vistas, secuencias y funciones de `public` y comprueba que no puede leer, escribir ni ejecutar nada.
- **Objetos futuros**: crea una tabla, una vista, una secuencia y una función nuevas y comprueba que nacen sin permisos para `anon` ni `authenticated`.
- **Permisos de `authenticated`**: solo puede insertar, actualizar y ejecutar lo que el PRD prevé; no puede borrar nada. RLS activo en todas las tablas y todas las vistas con `security_invoker`.
- **El motor (`service_role`)** sigue leyendo todo.
- **Sin fila en `equipo` y con fila inactiva**: 0 filas en todas las tablas y vistas, `rol_actual()` nulo, no puede escribir ni publicar.
- **Cada rol ve lo que le toca**: para admin, analista y dos formadores, compara lo que devuelve cada tabla con una cuenta independiente hecha como superusuario.
- **Formador**: solo su taller, nunca el documento, no registra seguimiento, no ve canal, consumo ni auditoría.
- **Analista**: ve todo menos canal, consumo y auditoría; registra seguimiento solo a su nombre; no edita catálogos.
- **Admin**: edita los catálogos y cada cambio deja una fila en `auditoria_config` con su usuario; revela el documento con rastro (`•••••5678` sin revelar).
- **Consentimiento**: nadie ve el diagnóstico sin consentimiento en ninguna tabla ni vista; `conteo_sin_consentimiento()` lo cuenta.
- **Documento (#3010)**: `respuestas` nunca lo devuelve y el número no aparece en el texto de ninguna tabla ni vista legible.
- **`publicar_plantilla`**: solo admin, y siempre queda una sola publicada.

### `panel_vistas.sql`

- **Criterio 2, embudo**: 24 personas (20 casos del embudo, más las de movilidad y detalles) con la etapa esperada. Se comprueba como superusuario y como admin y analista (con RLS).
- **Criterio 3, movilidad**: con las 3 personas de movilidad, movilidad 50 % y repetición 67 %. Además compara con un cálculo independiente sobre todos los datos.
- **Criterio 4, detalles resueltos**: `v_detalles_resueltos` coincide con la diferencia de `resultados.detalles` entre versiones consecutivas.
- **Tarjeta del beneficiario** (`v_beneficiarios`): usa la respuesta vigente, el formador correcto y no trae documento.

### Consulta SQL de referencia para las cifras del dashboard

Está en `panel_vistas.sql` como la función `qa.movilidad_ref`. Es la consulta directa contra la que deben coincidir las cifras del dashboard (criterio "las cifras del dashboard coinciden con una consulta SQL directa"):

```sql
select count(*) filter (where banda_inicial = 'amarillo')                          as empezaron_amarillo,
       count(*) filter (where banda_inicial = 'amarillo' and versiones >= 2)       as repitieron,
       count(*) filter (where banda_inicial = 'amarillo' and versiones >= 2
                          and banda_actual = 'verde')                              as llegaron_verde,
       round(100.0 * count(*) filter (where banda_inicial = 'amarillo' and versiones >= 2 and banda_actual = 'verde')
             / nullif(count(*) filter (where banda_inicial = 'amarillo' and versiones >= 2), 0)) as movilidad_pct,
       round(100.0 * count(*) filter (where banda_inicial = 'amarillo' and versiones >= 2)
             / nullif(count(*) filter (where banda_inicial = 'amarillo'), 0))      as repeticion_pct,
       round(avg(puntaje_actual - puntaje_inicial)
             filter (where banda_inicial = 'amarillo' and versiones >= 2), 2)      as cambio_medio
from public.v_movilidad;
```

Con las 3 personas del criterio 3 da 50 %, 67 % y 0,70. Con todos los datos de prueba da 33 % y 27 % (11 personas empezaron en amarillo, 3 repitieron, 1 llegó a verde), porque los casos del embudo también cuentan.

## Cómo correrlas en una base local

Hace falta un Postgres 15 o más nuevo con un usuario que pueda crear bases y roles (por ejemplo `postgres`).

```bash
PGHOST=/tmp PGPORT=5433 PGUSER=postgres supabase/tests/correr.sh
```

Al final dice `RESULTADO: TODAS LAS PRUEBAS PASAN` o `RESULTADO: HAY PRUEBAS QUE FALLAN`, y el código de salida es 0 o distinto de 0. Cada comprobación imprime `PASA` o `FALLA` con una línea que explica qué pasó.

Variables útiles: `BASE_QA` (nombre de la base, por omisión `qa_panel`), `MIGRACIONES_DIR` (otra carpeta de migraciones).

## Cómo correrlas en una rama de Supabase antes de producción

Nunca en producción: los datos de prueba crean usuarios y personas ficticias.

1. Crea una rama de Supabase (Branching) a partir de producción o de la rama principal. Las migraciones de `supabase/migrations/` se aplican solas en la rama. Si la rama ya trae datos reales, ejecútalo igual: los datos de prueba usan teléfonos `3000000XXX` que no chocan, pero algunas comprobaciones de conteo suponen que solo existen los datos de prueba. Lo ideal es una rama vacía.
2. Copia la cadena de conexión de la rama (Project Settings > Database > Connection string, usuario `postgres`).
3. Carga los datos de prueba y corre las pruebas:

```bash
export RAMA="postgresql://postgres:CONTRASEÑA@HOST:5432/postgres"
psql "$RAMA" -v ON_ERROR_STOP=1 -f supabase/datos-prueba/panel_datos_prueba.sql
psql "$RAMA" -v ON_ERROR_STOP=1 -f supabase/tests/panel_seguridad.sql
psql "$RAMA" -v ON_ERROR_STOP=1 -f supabase/tests/panel_vistas.sql
```

   Se ejecuta desde la carpeta raíz del repositorio. Cada archivo de pruebas termina con `rollback`, así que no deja nada, salvo los datos de prueba del paso anterior.
4. Revisa que ambos terminen con `0 fallas`. Si alguno falla, `psql` sale con error.
5. Además, en la rama: Advisors > Security no debe mostrar alertas de tablas o vistas expuestas, y una consulta REST con la llave publicable y sin sesión a cualquier tabla debe devolver error de permiso (esto último no lo cubren estas pruebas, que trabajan directo sobre Postgres).
6. Borra la rama cuando termines. No ejecutes `panel_datos_prueba.sql` en producción.

No se usa `mock_supabase.sql` en la rama porque Supabase ya trae los roles y `auth`.

## Cosas que estas pruebas no cubren

- Criterios 5 a 9 (plantilla en el agente, configuración, canal, costos y diseño): no son de la base de datos.
- "No es posible crear una cuenta desde el formulario de ingreso" (capa 3, Supabase Auth): se revisa a mano en Authentication.
- Pruebas por la API REST de Supabase (PostgREST): estas corren directo en Postgres simulando el rol y el `sub` del token.

## Aviso sobre la consulta del PRD

La consulta de verificación de 6.7 filtra con `grantee in ('anon', 'public')`, pero `information_schema` escribe `PUBLIC` en mayúsculas, así que no detecta permisos dados a `PUBLIC`. Por eso `panel_seguridad.sql` agrega una versión estricta que lee las listas de permisos de Postgres.

## Hallazgos de la última corrida

Las 178 comprobaciones pasan con la migración actual (9 de diciembre de 2026). Los 3 errores que encontró la primera corrida (permiso de ejecución por defecto en funciones nuevas, fila propia de una persona inactiva en `equipo` y la cédula visible en `mensajes_log`) ya están corregidos dentro de la migración.
