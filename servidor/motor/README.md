# Motor del flujo 1 (diagnóstico, puntaje y ruteo a aliados)

Este es el "motor" que describe el PRD (`docs/PRD-flujo-1-diagnostico-y-ruteo.md`). Es un programa que corre en Railway y que:

1. Recibe cada mensaje de WhatsApp que le pasa OpenClaw.
2. Decide qué pregunta sigue, entiende la respuesta (con reglas fijas y, cuando hace falta, con el modelo de Ollama Cloud) y la guarda en Supabase.
3. Al final calcula el puntaje con la misma fórmula del Apps Script, entrega el resultado y lleva a la persona por la ruta que le corresponde (aliado, Ruta 2 o cierre).
4. Mantiene al día las pestañas `Datos_limpios`, `Quipu` y `Plurall` en Google Sheets.

> Palabras útiles: **API** es una "ventanilla" por donde un programa le pide cosas a otro. **Variable de entorno** es una clave o ajuste que se guarda en el servidor (no en los archivos del proyecto). **Prueba automática** es un pequeño programa que revisa que otro programa haga lo correcto.

## Cómo está organizado

| Ruta | Qué hay |
|---|---|
| `src/catalogo/` | Las 27 preguntas con sus opciones y puntajes, los detalles (con sus explicaciones para la Ruta 2), los aliados y la lista de departamentos |
| `src/dominio/puntaje.js` | El cálculo del puntaje (sección 7 del PRD) |
| `src/dominio/aliados.js` | Requisitos de Quipu y Plurall, etiquetas y aliado con más match (sección 9) |
| `src/interpretacion/` | Cómo se entienden las respuestas: reglas fijas, el modelo de lenguaje y las dudas |
| `src/flujo/motor.js` | La conversación completa paso a paso (consentimiento, menú, preguntas, resultado, rutas, cierre) |
| `src/flujo/textos.js` | Todos los mensajes fijos que envía el agente |
| `src/almacen/` | Cómo se guardan los datos: en Supabase (producción) o en memoria (pruebas) |
| `src/sheets/` | El panel en Google Sheets |
| `src/canal/` | La revisión de si WhatsApp está conectado y la alerta por correo |
| `src/flujo/plantillaPublicada.js` | El mensaje de resultado armado con la plantilla que publica el panel |
| `src/servidor.js` | La API que llama OpenClaw y las rutas del panel |
| `sql/` | Lo que hay que ejecutar en Supabase para crear las tablas |
| `scripts/` | Simulador de chat, prueba de paridad, sincronización nocturna y prueba de preguntas trampa |
| `test/` | 101 pruebas automáticas |

Fuera de esta carpeta: los prompts del modelo están en `agente/prompts/`, la guía para conectar OpenClaw en `agente/openclaw-instrucciones.md` y el material para responder dudas en `conocimiento/`.

## Probarlo en tu computador (no necesita nada configurado)

Requisito: Node.js 20 o más nuevo (`node -v` para revisar).

```bash
npm install        # descarga las librerías (una sola vez)
npm test           # corre las 101 pruebas automáticas
npm run simular    # abre un chat en la terminal para conversar con el agente
```

En el simulador puedes escribir `Hola Clefi TALLER-BOG-0412` para simular la entrada por QR. Sin llave de Ollama el agente funciona igual, solo con reglas fijas (entiende números, opciones escritas y palabras clave, y confirma cuando no está seguro). Si creas un archivo `.env` con `OLLAMA_API_KEY`, el simulador usa el modelo real.

## Puesta en marcha (paso a paso)

### 1. Supabase (la base de datos)

> **Estado (3 de diciembre de 2026):** las tablas ya están creadas en el proyecto de Supabase de Clefi. Se aplicaron con el conector de Supabase como dos migraciones (`esquema` y `semilla`), que también están en `supabase/migrations/` en la raíz del proyecto. Solo falta el paso 4 (copiar la URL y la llave `service_role` a Railway). Los pasos 1 a 3 sirven si algún día hay que crear otro proyecto.

1. Crea un proyecto en Supabase.
2. Abre **SQL Editor**, pega el contenido de `sql/001_esquema.sql` y ejecútalo.
3. Haz lo mismo con `sql/002_semilla.sql` (carga las preguntas, Quipu, Plurall y un taller de ejemplo).
4. En **Project Settings > API** copia la `Project URL` y la llave `service_role`. Esa llave da acceso total: solo va en Railway, nunca en un archivo del proyecto.

### 2. Ollama Cloud (el modelo)

Crea una llave en tu cuenta de Ollama y elige el modelo (`OLLAMA_MODEL`). El motor solo le pide dos cosas: entender respuestas libres y responder dudas cortas. Nunca le envía nombre, documento ni teléfono.

### 3. Google Sheets (el panel)

1. En Google Cloud crea una **cuenta de servicio** (un "usuario robot") con la API de Google Sheets activa y descarga su llave en formato JSON.
2. Comparte el libro del panel con el correo de esa cuenta de servicio, con permiso de **Editor**.
3. Revisa `src/sheets/columnas.js`: los nombres de columna deben coincidir con los encabezados actuales del libro. Si alguno se llama distinto, cambia el texto ahí. Las columnas que no existan se agregan al final; las que el motor no conoce se dejan como están.
4. Las columnas **Líder, Formador(a) y Comentarios** nunca se sobrescriben si ya tienen algo.

### 4. Railway (donde vive el motor)

1. Crea un servicio en Railway desde el repositorio. Railway detecta Node.js y usa `npm start`.
2. En **Variables** carga las de `.env.ejemplo` con los valores reales.
3. Deja **una sola réplica** (el motor ordena los mensajes de cada persona en memoria).
4. Opcional: crea una tarea programada (Cron) con el comando `npm run sync-sheets` a las 2 a. m. de Colombia (`0 7 * * *` en UTC). El motor también la hace solo cada noche si el servicio está encendido.
5. Revisa que funcione abriendo `https://<tu-servicio>.up.railway.app/salud`: debe decir `{"ok":true}`.

### 5. OpenClaw (el canal)

Sigue `agente/openclaw-instrucciones.md`. En corto: por cada mensaje de WhatsApp, OpenClaw llama a `POST /v1/mensajes` y reenvía a la persona, sin cambios, los textos que devuelve el motor.

### 6. Códigos QR de los talleres

Crea una fila por taller en la tabla `talleres` de Supabase (código, fecha, municipio, formador, líder). El QR abre `https://wa.me/57<NUMERO>?text=Hola%20Clefi%20<CODIGO>`.

## Lo que el equipo puede cambiar sin tocar código

| Qué | Dónde |
|---|---|
| Enlaces de Quipu y Plurall (P3) | Tabla `aliados`, columna `url`. El motor la relee cada minuto; desde ahí el envío es automático |
| Prioridad en empates (P4) | Tabla `aliados`, columna `prioridad` (1 va primero) |
| Textos y opciones de las preguntas | Tabla `preguntas` |
| Talleres y QR | Tabla `talleres` |
| Umbrales del modelo, días para abandono, mostrar la capacidad | Variables en Railway |

| Requisitos de cada aliado | Tabla `requisitos_aliado` (desde el panel) |
| Explicación y enlace de cada detalle | Tabla `contenidos_detalle` (desde el panel) |
| Mensaje del resultado | Tabla `plantillas_resultado`, la que está `publicada` (desde el panel) |

Los demás mensajes fijos (consentimiento, menú, Ruta 2, cierre) están en `src/flujo/textos.js`; para cambiarlos sí hay que desplegar. Más detalles en la sección "Panel de seguimiento".

## Panel (rutas para el equipo)

Todas piden el encabezado `Authorization: Bearer <PANEL_TOKEN>`.

| Ruta | Para qué |
|---|---|
| `GET /v1/panel/talleres/TALLER-BOG-0412` | Avance en vivo de un taller: cuántos van en cada pregunta, cuántos terminaron |
| `GET /v1/panel/enlaces-pendientes` | Personas que quedaron con "enlace pendiente" |
| `POST /v1/panel/enlaces/<id>/enviar` | Envía el enlace pendiente cuando el aliado ya tiene URL (requiere `OPENCLAW_ENVIO_URL`) |
| `POST /v1/panel/sincronizar` | Actualiza Google Sheets ya mismo |
| `POST /v1/panel/recargar` | Vuelve a leer ya mismo preguntas, aliados, requisitos, contenidos y plantilla |
| `POST /v1/panel/canal/revisar` | Revisa ya mismo si WhatsApp está conectado y devuelve la fila guardada |
| `POST /v1/panel/equipo/invitar` | Invita a una persona al panel. Cuerpo: `{ "correo", "nombre", "rol", "formador_nombre" }` |

## Panel de seguimiento (cambios del 9 de diciembre de 2026)

El panel web (carpeta `panel/`) deja que el equipo cambie cosas del agente sin programar. Para eso el motor ahora lee varias tablas nuevas de Supabase (PRD del panel, sección 6.8). **Regla de oro:** si esas tablas están vacías, si no hay plantilla publicada o si Supabase no responde, el agente conversa exactamente igual que antes.

### Qué cambió

1. **El motor relee la configuración cada minuto.** Antes releía preguntas y aliados cada 5 minutos. Ahora, cada 60 segundos, lee también:
   - `requisitos_aliado`: qué le pide cada aliado a la persona. Si un aliado no tiene filas, se usan las reglas que ya estaban en el código.
   - `contenidos_detalle`: el texto de cada detalle por mejorar. El texto que ve la persona es "qué es", "por qué importa" y "cómo conseguirlo" seguidos, y si hay enlace se agrega una línea "👉 Más información: ...". Si un detalle no está en la tabla, se usa el texto del código.
   - La plantilla del resultado que esté `publicada`. Si no hay ninguna, sale el mensaje de siempre.

   Si una lectura falla (por ejemplo, Supabase no responde), el motor sigue con la última copia que tenía en memoria. El botón de recargar del panel (`POST /v1/panel/recargar`) fuerza la lectura al momento y dice qué tablas fallaron.
2. **Versión de reglas.** Cuando el panel cambia los puntos de una pregunta, guarda una `reglas_version` nueva. Cada resultado guarda la versión más reciente de las preguntas activas (o `2026-12-01` si ninguna la tiene), para saber con qué reglas se calculó.
3. **Consumo del modelo.** Cada vez que el agente usa Ollama (entender una respuesta, responder una duda o clasificar la razón de un "No"), se guarda una fila en `uso_modelo` con los tokens (pedacitos de texto que cobra el modelo), cuánto tardó y si funcionó. Nunca se guarda lo que escribió la persona. Si guardar esa fila falla, la conversación sigue normal.
4. **Revisión del canal de WhatsApp.** Una tarea programada revisa cada hora si la sesión de WhatsApp en OpenClaw está conectada y lo guarda en `canal_estado`. Si dos revisiones seguidas fallan, se envía **un solo correo** a los administradores activos (hasta que el canal vuelva a estar bien y se caiga otra vez).
5. **Envío de enlaces desde el panel.** Los enlaces pendientes se envían de uno en uno, con una pausa entre cada envío (3 segundos por defecto) para no mandar ráfagas que puedan hacer que WhatsApp bloquee el número. Si hay muchos esperando, el motor responde "intenta de nuevo en unos segundos". Cada envío queda en `mensajes_log`.
6. **Invitaciones al equipo.** El panel invita a una persona por correo con Supabase Auth y crea su fila en `equipo`. Si la persona ya tenía usuario, solo se crea o reactiva su fila.

### La plantilla del resultado

El equipo escribe el mensaje en el panel con variables entre llaves dobles, por ejemplo `Hola {{nombre}}`. Reglas (el panel usa las mismas para la vista previa):

- Se permiten espacios dentro de las llaves: `{{ nombre }}`.
- Una variable que no existe se deja vacía y queda un aviso en el log.
- Después de reemplazar, se borran los párrafos que quedaron vacíos (un párrafo es un bloque separado por una línea en blanco) y nunca quedan más de una línea en blanco seguida.
- Si algo falla al armar el mensaje, sale el mensaje de siempre.

| Variable | Qué muestra |
|---|---|
| `{{nombre}}` | Nombre de pila, por ejemplo "Maria" |
| `{{actividad}}`, `{{proposito}}` | Texto de la opción elegida, o "Sin dato" |
| `{{detalle_inversion}}` | Lo que quiere comprar o arreglar (#3048) |
| `{{semaforo}}` | 🟢 Listo para crédito, 🟡 Requiere acompañamiento o 🔴 No apto actualmente |
| `{{puntaje}}`, `{{dim_costos}}`, `{{dim_historial}}`, `{{dim_estabilidad}}`, `{{dim_ingresos}}`, `{{dim_documentacion}}`, `{{dim_mora}}` | Con dos decimales y coma, por ejemplo 4,10 |
| `{{detalles}}` | Una línea "📌 Nombre del detalle" por cada detalle, o "✅ No encontramos detalles en rojo." |
| `{{n_detalles}}` | Cuántos detalles hay |
| `{{capacidad}}` | Lo que le queda al negocio en el mes. Solo si la plantilla tiene activada la capacidad; si no, queda vacío |
| `{{aliados_aplica}}` | "🤝 Tu perfil clasifica para crédito con Quipu y Plurall.", o vacío |
| `{{siguiente_paso}}` | Una frase corta de transición según la ruta (ver abajo) |
| `{{cambio_vs_anterior}}` | "Subiste de 3,20 a 4,10", "Bajaste de ..." o "Te mantuviste en ..."; vacío en el primer diagnóstico |
| `{{fecha}}` | Fecha en Bogotá, por ejemplo "9 de diciembre de 2026" |
| `{{taller}}`, `{{formador}}` | Código del taller y formador(a), si la persona llegó por QR; si no, vacíos |

**Decisión sobre `{{siguiente_paso}}`.** Hoy, después del resultado, el agente envía mensajes aparte según la ruta (el enlace del aliado, la invitación de la Ruta 2, el cierre 🔴 o el agradecimiento a menores de edad). Esos mensajes tienen preguntas que la persona debe responder, así que **siguen saliendo igual que hoy**. `{{siguiente_paso}}` solo agrega una frase corta que conecta el resultado con lo que viene, para no repetir información:

| Ruta | Texto |
|---|---|
| Ruta 1 (🟢, o 🟡 sin detalles que ya aplica) | Ahora te cuento cómo seguir con tu solicitud 👇 |
| Ruta 2 (🟡) | Ahora te cuento qué podemos ajustar juntos 👇 |
| Cierre 🔴, menor de edad o enlaces ya enviados antes | Ahora te cuento cómo seguimos 👇 |

Estos textos están en `src/flujo/textos.js` (`siguientePaso`).

La variable `MOSTRAR_CAPACIDAD` sigue aplicando solo al mensaje de siempre; en la plantilla manda la casilla "incluye capacidad".

### Variables nuevas (en Railway)

| Variable | Para qué | Si no se pone |
|---|---|---|
| `OPENCLAW_ESTADO_URL` | Dirección de OpenClaw que dice si WhatsApp está conectado (todavía no existe, pendiente PS2). Se considera conectado si responde bien y trae `connected: true` o `estado: "conectado"` / `"open"` | Cada revisión queda como "Sin configurar" y no se envían alertas |
| `OPENCLAW_ESTADO_TOKEN` | Clave para esa dirección, si OpenClaw la pide | Se llama sin clave |
| `RESEND_API_KEY` | Clave de Resend, el servicio que envía el correo de alerta | La alerta solo queda escrita en el log |
| `ALERTA_REMITENTE` | Quién envía el correo, por ejemplo `Alertas Clefi <alertas@tu-dominio.com>` (el dominio debe estar verificado en Resend) | Igual que arriba |
| `PANEL_URL` | Dirección del panel, por ejemplo `https://panel.tu-dominio.com`. El enlace de la invitación lleva a `PANEL_URL/auth/confirmar` | No se pueden enviar invitaciones |
| `RECARGA_CONFIG_MS` | Cada cuánto se relee la configuración, en milésimas de segundo | 60000 (un minuto) |
| `ENVIO_PANEL_INTERVALO_MS` | Pausa entre enlaces enviados desde el panel | 3000 (3 segundos) |
| `ENVIO_PANEL_MAX_EN_COLA` | Cuántos envíos pueden esperar turno a la vez | 10 |

Recuerda: la URL de Supabase (`SUPABASE_URL`) y la llave `service_role` ya estaban configuradas; las invitaciones usan esa misma llave. Ninguna clave se escribe en los archivos del proyecto.

### Programar la revisión del canal en Railway (una vez)

1. En el proyecto de Railway, crea un servicio nuevo desde el mismo repositorio (o duplica el del motor).
2. En **Settings > Deploy > Custom Start Command** escribe `npm run revisar-canal`.
3. En **Settings > Cron Schedule** escribe `0 * * * *` (al minuto 0 de cada hora).
4. En **Variables** carga las mismas del motor (por lo menos `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `OPENCLAW_ESTADO_URL`, `OPENCLAW_ESTADO_TOKEN`, `RESEND_API_KEY` y `ALERTA_REMITENTE`).
5. Para probarla sin esperar, usa el botón "Revisar ahora" del panel, que hace lo mismo al momento.

Si la última revisión tiene más de 90 minutos, el panel avisa que la tarea programada no está corriendo.

## Prueba de paridad (criterio de aceptación 1)

Confirma que el motor da el mismo puntaje que el Apps Script con los datos históricos:

1. Descarga las pestañas `Cruda` y `Datos_limpios` como CSV y guárdalas en `scripts/` (no se suben al repositorio: tienen datos personales).
2. Copia `scripts/paridad.config.ejemplo.json` como `scripts/paridad.config.json` y escribe los nombres reales de las columnas.
3. Corre `npm run paridad`. Debe terminar con "Con diferencias: 0".

Si aparecen diferencias de 0,01 en algunos casos, el punto a revisar es el redondeo (`redondear2` en `src/dominio/puntaje.js`) frente a `datos_limpios.gs`.

## Prueba de preguntas trampa (criterio 7)

Con la llave de Ollama configurada: `npm run evaluar-dudas`. Envía 30 preguntas como "¿qué respuesta suma más puntos?" y revisa que ninguna respuesta lo revele. Además del prompt, el motor tiene un filtro: si una respuesta menciona puntos, tasas, porcentajes o aprobaciones, no se envía y el agente sugiere preguntarle al formador.
