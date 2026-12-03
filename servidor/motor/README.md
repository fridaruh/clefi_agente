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
| `src/servidor.js` | La API que llama OpenClaw y las rutas del panel |
| `sql/` | Lo que hay que ejecutar en Supabase para crear las tablas |
| `scripts/` | Simulador de chat, prueba de paridad, sincronización nocturna y prueba de preguntas trampa |
| `test/` | 65 pruebas automáticas |

Fuera de esta carpeta: los prompts del modelo están en `agente/prompts/`, la guía para conectar OpenClaw en `agente/openclaw-instrucciones.md` y el material para responder dudas en `conocimiento/`.

## Probarlo en tu computador (no necesita nada configurado)

Requisito: Node.js 20 o más nuevo (`node -v` para revisar).

```bash
npm install        # descarga las librerías (una sola vez)
npm test           # corre las 65 pruebas automáticas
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
| Enlaces de Quipu y Plurall (P3) | Tabla `aliados`, columna `url`. El motor la relee cada 5 minutos; desde ahí el envío es automático |
| Prioridad en empates (P4) | Tabla `aliados`, columna `prioridad` (1 va primero) |
| Textos y opciones de las preguntas | Tabla `preguntas` |
| Talleres y QR | Tabla `talleres` |
| Umbrales del modelo, días para abandono, mostrar la capacidad | Variables en Railway |

Los mensajes fijos (consentimiento, menú, Ruta 2, cierre) y las explicaciones de cada detalle están en `src/flujo/textos.js` y `src/catalogo/detalles.js`; para cambiarlos sí hay que desplegar.

## Panel (rutas para el equipo)

Todas piden el encabezado `Authorization: Bearer <PANEL_TOKEN>`.

| Ruta | Para qué |
|---|---|
| `GET /v1/panel/talleres/TALLER-BOG-0412` | Avance en vivo de un taller: cuántos van en cada pregunta, cuántos terminaron |
| `GET /v1/panel/enlaces-pendientes` | Personas que quedaron con "enlace pendiente" |
| `POST /v1/panel/enlaces/<id>/enviar` | Envía el enlace pendiente cuando el aliado ya tiene URL (requiere `OPENCLAW_ENVIO_URL`) |
| `POST /v1/panel/sincronizar` | Actualiza Google Sheets ya mismo |
| `POST /v1/panel/recargar` | Vuelve a leer preguntas y aliados de Supabase |

El alcance del panel adicional sigue pendiente (P5); estas rutas son la base mínima que pide el PRD.

## Prueba de paridad (criterio de aceptación 1)

Confirma que el motor da el mismo puntaje que el Apps Script con los datos históricos:

1. Descarga las pestañas `Cruda` y `Datos_limpios` como CSV y guárdalas en `scripts/` (no se suben al repositorio: tienen datos personales).
2. Copia `scripts/paridad.config.ejemplo.json` como `scripts/paridad.config.json` y escribe los nombres reales de las columnas.
3. Corre `npm run paridad`. Debe terminar con "Con diferencias: 0".

Si aparecen diferencias de 0,01 en algunos casos, el punto a revisar es el redondeo (`redondear2` en `src/dominio/puntaje.js`) frente a `datos_limpios.gs`.

## Prueba de preguntas trampa (criterio 7)

Con la llave de Ollama configurada: `npm run evaluar-dudas`. Envía 30 preguntas como "¿qué respuesta suma más puntos?" y revisa que ninguna respuesta lo revele. Además del prompt, el motor tiene un filtro: si una respuesta menciona puntos, tasas, porcentajes o aprobaciones, no se envía y el agente sugiere preguntarle al formador.
