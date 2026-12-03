# Decisiones de implementación del flujo 1

*1 de diciembre de 2026. Complementa el PRD `PRD-flujo-1-diagnostico-y-ruteo.md`.*

El PRD deja algunos casos abiertos. Esto es lo que se decidió al construir el motor; todo se puede cambiar.

## Pendiente antes del piloto

| Tema | Por qué importa | Qué hacer |
|---|---|---|
| Archivos `datos_limpios.gs`, `quipu.gs`, `plurall.gs` y la guía del taller | No estaban en el repositorio. El motor sigue las tablas del PRD, pero la paridad exacta (criterio 1) solo se confirma con los datos de "Cruda" | Correr `npm run paridad` con las hojas exportadas |
| Redondeo | El puntaje se redondea a 2 decimales sin errores de punto flotante (4,675 da 4,68). Las dimensiones se guardan redondeadas pero el puntaje final usa los valores completos. La capacidad se redondea al peso | Si la paridad muestra diferencias de 0,01, ajustar `redondear2` |
| Encabezados de Sheets | Se definieron en `servidor/motor/src/sheets/columnas.js` sin ver el libro real | Igualarlos a los encabezados actuales antes de la primera sincronización |
| Textos "Lo que explicas" de la guía | El agente responde dudas con `conocimiento/`. Se agregó un glosario (`diagnostico_glosario.md`), pero faltan los textos de la guía | Pegarlos en `conocimiento/diagnostico_glosario.md` |
| Ejemplo de Rosa y la nevera (#3048) | Se redactó uno propio porque no estaba el texto de la guía | Reemplazar en `servidor/motor/src/flujo/textos.js` (`animarInversion`) |

## Interpretación de respuestas

- **Primero reglas fijas, después el modelo.** Si la persona responde con el número o el texto exacto de una opción, no se llama al modelo (más rápido y gratis). El modelo entra solo con texto libre.
- **Datos personales nunca van al modelo.** Nombre, edad, documento y correo se interpretan solo con reglas fijas (PRD 14).
- **Si el modelo tarda más de 8 segundos o falla**, se buscan palabras clave de cada opción (por ejemplo "nequi" para billetera digital). Como esa búsqueda no entiende negaciones, el agente siempre confirma antes de avanzar.
- **Varias opciones mencionadas:**
  - #3040: combinación exacta ("Los dos anteriores", "Todos los anteriores"); si no existe (por ejemplo cuenta bancaria + crédito formal), se guarda la primera de la lista, que es la cuenta bancaria, y la lista completa.
  - #3041: igual que #3040.
  - #3053: combinación exacta; si no existe, pregunta cuál usa más (PRD).
  - #3058: "Las dos anteriores" si son libro y lista de gastos; cualquier otra combinación de dos o más va a "Todas las anteriores" (supuesto del PRD).
  - Preguntas con puntaje y una sola respuesta (#3046, #3055, etc.): si menciona dos, pregunta cuál es la principal.
- **N/A no genera detalle.** Cuenta como 1 en el puntaje (PRD 7.1), pero no aparece como "detalle en rojo" porque la persona no dio esa respuesta.
- **Edad también es dato indispensable.** Además de ventas y costos (PRD 6), si la edad queda en N/A se pide una vez más antes de calcular, porque sin edad nadie pasa al ruteo de aliados.
- **#3054 (centrales de riesgo)** se guarda y no suma, como dice el PRD.

## Conversación

- **"Sigamos donde íbamos"** se envía si la persona saluda después de 30 minutos o más sin escribir.
- **Volver al inicio** desde el cierre crea una versión nueva del diagnóstico y conserva el consentimiento ya dado.
- **Después de 7 días sin actividad** (en cualquier paso, también en el ruteo) la siguiente conversación es una versión nueva. Si ya había aceptado la política, va directo al menú.
- **Menú (P7):** se mantiene lo que asume el PRD: opción 1 = acompañamiento de pago, opción 2 = acompañamiento de solicitud. Las dos registran el interés y ofrecen finalizar o volver al inicio.
- **Máximo 3 mensajes por respuesta.** Si hay más, los últimos se unen en uno.

## Ruteo

- **"Detalles que son requisito del aliado" (Ruta 1)** = los requisitos que le faltan al aliado con más match.
- **El enlace (o el aviso de enlace pendiente) cuenta como envío.** Una persona no recibe dos veces ni el enlace ni el aviso del mismo aliado, en ninguna versión. La base lo garantiza con una restricción única por persona y aliado.
- **Después del enlace en la Ruta 2** también se pregunta "¿Vas a solicitarlo?", para tener la intención en el panel.
- **Razones del "No"** (PRD 10.1): se aceptan por número o en texto libre; el modelo las clasifica y, si no encaja ninguna, se guarda como "otra" con el texto.
- **Respuestas de la Ruta 1** ("¿puedes conseguirlo este mes?" y su razón) se guardan en la tabla `ruta2`, que es donde viven esos campos.

## Tablas y campos agregados al modelo de datos del PRD

| Campo o tabla | Para qué |
|---|---|
| `diagnosticos.contexto` | Lo que está pendiente en la pregunta actual (una confirmación, el tipo de documento, etc.) |
| `diagnosticos.actualizado_en` | Detectar abandono |
| `diagnosticos.consentimiento_en` | Fecha del consentimiento (el PRD pide "bool + fecha") |
| `diagnosticos.requiere_asesoria` | Marca para la asesoría 1:1 |
| `respuestas.secuencia` | Saber cuál es la respuesta más reciente cuando llegan dos en el mismo instante |
| `match_aliados.grupo` | Ordenar el panel (aplica, falta 1, faltan 2, faltan 3 o más) |
| `mensajes_procesados` | No registrar dos veces un mensaje reenviado |
| `resultados.reglas_version` | Trazabilidad: con qué versión de reglas se calculó |

## Lo que queda fuera de esta entrega

- Hoja de Vida en PDF (P2) y plantilla oficial del resultado (P1): el mensaje de resultado usa el contenido mínimo del PRD, en `servidor/motor/src/flujo/plantillaResultado.js`.
- Panel adicional (P5): hay rutas mínimas (avance por taller, enlaces pendientes, envío manual), sin pantalla.
- Enlaces de contenidos por detalle (P6): el agente explica el paso a paso en el chat y no inventa enlaces. Cuando existan, se agregan en `servidor/motor/src/catalogo/detalles.js` (campo `enlace`).
- Flujos 2 y 3.
