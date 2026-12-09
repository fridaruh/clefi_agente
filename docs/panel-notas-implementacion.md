# Panel de seguimiento: notas de implementación

Fecha: 9 de diciembre de 2026. Complementa `PRD-panel-seguimiento.md` (v1.1). Aquí quedan las decisiones tomadas al construir el panel y lo que cambia frente al PRD.

## Qué se construyó

| Pieza | Dónde |
|---|---|
| Migración (tablas, seguridad, vistas, datos iniciales) | `supabase/migrations/20261209174635_panel_seguimiento.sql` |
| Pruebas de seguridad y de vistas (178 comprobaciones) | `supabase/tests/` (correr con `supabase/tests/correr.sh`) |
| Datos ficticios de prueba | `supabase/datos-prueba/panel_datos_prueba.sql` |
| Panel web (Next.js) | `panel/` |
| Cambios del motor (PRD 6.8) | `servidor/motor/` (ver su README) |
| Guía de despliegue | `docs/guia-despliegue-panel.md` |

Estado (9 de diciembre de 2026): la migración `20261209174635_panel_seguimiento` **ya está aplicada en producción**, sin pasar por una rama (decisión del equipo). La verificación de 6.7 dio 0 filas y el motor conserva su acceso. El código está en `main` en GitHub.

## Diferencias frente al SQL del PRD

1. **Política de `participantes`.** En el PRD, `d.participante_id = id` dentro de la subconsulta comparaba con `d.id`. Se corrigió con funciones auxiliares (`puede_ver_participante`).
2. **Consentimiento.** Solo se ven diagnósticos con `consentimiento = true`. El conteo de los demás sale de `conteo_sin_consentimiento()`.
3. **Número de documento (#3010).** RLS no deja leerlo de `respuestas`. Sale enmascarado con `documento_participante(p_id, revelar)`; revelar deja una fila en `auditoria_config`. El formador nunca lo recibe.
4. **Conversación.** `mensajes_log` no se lee directo, porque la persona escribe ahí su cédula. El panel usa `mensajes_diagnostico()`, que enmascara solo los mensajes que contienen los dígitos del documento. Además, desde ahora el motor guarda esos mensajes con el número oculto (`•••••5678`).
5. **`requisitos_aliado.clave`.** Columna nueva con el nombre corto del requisito (edad, medio_pago, ...) que usa el motor. Se agregó la regla especial `telefono_registrado` (requisito "celular" de Plurall).
6. **Vistas nuevas:** `v_beneficiarios` (una fila por persona con todo lo de la tarjeta y los filtros) y `v_detalles_resueltos`.
7. **Permisos por defecto.** Además de lo que pide 6.7, se quita el permiso de ejecución que Postgres da a todos en funciones nuevas. La consulta de verificación de 6.7 compara con `'public'` en minúscula, pero Postgres escribe `PUBLIC`: conviene usar `grantee in ('anon', 'PUBLIC')`.
8. **Una persona desactivada** deja de ver incluso su propia fila en `equipo`.
9. **`publicar_plantilla(id)`**: función que archiva la publicada y publica la nueva en un solo paso.

## Datos iniciales

- `requisitos_aliado`: 15 filas que reproducen exactamente las reglas del código (probado con 600 perfiles).
- `contenidos_detalle`: 17 detalles. El texto que hoy envía el agente quedó completo en `como_conseguirlo`; `que_es` y `por_que_importa` están vacíos para que el equipo los complete. El mensaje no cambia hasta que alguien los llene.
- `plantillas_resultado`: versión 1 en **borrador** que replica el mensaje actual. Mientras no se publique ninguna, el motor sigue usando el mensaje del código.
- `costos_config`: cuatro conceptos en 0 hasta tener las tarifas (PS3).

## Contrato de la plantilla (panel y motor)

El panel (`panel/src/lib/plantilla/motor.ts`) y el motor (`servidor/motor/src/flujo/plantillaPublicada.js`) producen el mismo texto; hay una prueba de paridad.

- Variables `{{nombre}}` con espacios internos permitidos. Una variable desconocida queda vacía.
- Después de reemplazar se borran los párrafos vacíos y se colapsan los saltos de línea de más.
- `{{capacidad}}` usa el formato actual del motor: `$150.000` (sin espacio).
- `{{siguiente_paso}}` es una frase corta de transición. Los mensajes de cada ruta (enlace, Ruta 2, cierre) siguen saliendo aparte, igual que hoy, porque llevan preguntas que la persona responde.
- `{{taller}}` y `{{formador}}` solo se llenan si la persona llegó por QR.

## Puntajes y `reglas_version`

Los puntos viven en `preguntas.opciones[].puntos`. Cuando el panel cambia puntos (cambio protegido, pide escribir "CAMBIAR PUNTAJES"), guarda en esa pregunta `reglas_puntaje = {"reglas_version": "AAAA-MM-DD-hhmm", "cambiado_por": ...}`. El motor guarda en `resultados.reglas_version` la versión más alta, o `2026-12-01` si nadie ha cambiado puntajes.

## Riesgos y pendientes

| Tema | Detalle |
|---|---|
| Estado del canal (PS2) | Sin `OPENCLAW_ESTADO_URL` cada revisión queda como "desconectado (sin configurar)" y el panel muestra 🔴. No se envían alertas en ese estado. |
| Alertas por correo | Usan Resend si existe `RESEND_API_KEY`; si no, quedan solo en el registro del motor. |
| Invitar desde el motor | La ruta solo exige el token del panel; el panel verifica que quien invita sea admin. |
| Teléfono | Todos los roles lo ven en la ficha (el PRD lo permite). Solo admin lo exporta en CSV. |
| Personas solo con versiones abandonadas | No aparecen en el embudo ni tienen ficha (el embudo empieza en "Diagnóstico completo"). |
| Rendimiento | No se midió con 10.000 diagnósticos. Si el dashboard pasa de 3 s, convertir `v_embudo` y `v_movilidad` en vistas materializadas (PRD 6.6). |
| Logos (PS1) | Se muestra una versión tipográfica hasta tener los SVG. Sello B Corp pendiente de archivo y URL. |
| Comentarios (PS4) | Siguen en Google Sheets; la ficha no tiene enlace a la fila todavía. |
| Prueba de punta a punta | Falta probar el panel contra Supabase real con un usuario de cada rol (lista en la guía de despliegue, sección final). |
