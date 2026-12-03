# PRD: Flujo 1 del agente Clefi (diagnóstico, puntaje y ruteo a aliados)

| Campo | Valor |
|---|---|
| Proyecto | Clefi-agente (Market Maker de la Inclusión Financiera, LIF CAF) |
| Versión | 1.0 (borrador para implementación) |
| Fecha | 1 de diciembre de 2026 |
| Alcance | Flujo 1 "Quiero ver mi diagnóstico": consentimiento, menú, preguntas, puntaje, resultado, ruteo a aliados y Ruta 2 de acompañamiento |
| Fuera de alcance | Flujo 2 (acompañamiento de solicitud), flujo 3 (acompañamiento de pago), seguimiento después de postular |
| Fuentes | `Guia_taller_credito_Clefi.pdf`, `Tabla_de_puntajes_y_dimensiones.xlsx`, `datos_limpios.gs`, `quipu.gs`, `plurall.gs`, `contexto-proyecto.md`, diagrama "Flujo 1 Taller Perfilamiento chatbot en simultáneo" |

> **Regla de prioridad entre fuentes.** Si dos documentos se contradicen, se aplica este PRD. Si el PRD no cubre un caso, el orden es: decisiones de este PRD > guía del taller > tabla de puntajes > Apps Script > contexto del proyecto > diagrama.

---

## 1. Resumen

Un agente de WhatsApp aplica el diagnóstico de Puntos de Bienestar Financiero a nanoempresarios en Colombia, durante el taller presencial (75 minutos, 30 a 35 personas en paralelo) o por cuenta propia. La conversación es libre: el agente hace cada pregunta de la guía, interpreta lo que la persona escribe (respuesta exacta o aproximada) y lo convierte en una opción válida. Al final calcula el puntaje (1,00 a 5,00), entrega el resultado en una plantilla, revisa el match con Quipu y Plurall, y continúa con la ruta que corresponda (conexión con aliado o Ruta 2 de acompañamiento).

Hoy este cálculo se hace en Google Sheets con Apps Script a partir de una hoja "Cruda". Este proyecto lleva esa lógica a un servicio propio, con datos en Supabase, y conserva Google Sheets como panel del equipo.

## 2. Objetivos

1. Recoger las 22 preguntas del diagnóstico en el orden de la guía, sin botones, con interpretación de lenguaje natural.
2. Calcular el mismo puntaje que el Apps Script actual para las mismas respuestas (paridad exacta).
3. Entregar el resultado a la persona al terminar, dentro del tiempo del taller.
4. Clasificar a cada persona frente a Quipu y Plurall, con la lista de requisitos que le faltan.
5. Llevar a la persona por la ruta que corresponde (🟢, 🟡, 🔴) sin intervención manual.
6. Mantener el panel del equipo en Google Sheets (pestañas Quipu y Plurall) con las columnas manuales intactas.

### Métricas de éxito

| Métrica | Meta |
|---|---|
| Diagnósticos completos / consentimientos aceptados | ≥ 85% en taller |
| Paridad del puntaje contra Apps Script (datos históricos de "Cruda") | 100% de coincidencia a 2 decimales |
| Respuestas interpretadas sin repreguntar | ≥ 90% |
| Tiempo de respuesta del agente por mensaje | ≤ 5 s (p95) con 35 personas simultáneas |
| Resultado entregado antes de cerrar el bloque de diagnóstico (minuto 65 a 75) | ≥ 95% |

## 3. Usuarios y contexto

- **Participante**: nanoempresaria o nanoempresario activo, mayor de 18 años, de zona urbana o rural. Usa lenguaje cotidiano ("día suave", "fiado", "gota a gota", "estar colgado"). Puede escribir con errores, abreviaturas o cifras como "150 mil".
- **Formador(a)**: dirige el taller con la guía. Explica cada tema antes de la pregunta. El agente acompaña el ritmo del formador (ver 5.3).
- **Equipo Clefi (líder, formador, analistas)**: revisa el panel en Sheets, agrega comentarios y hace la asesoría 1:1 después del taller.

## 4. Arquitectura

```
WhatsApp ──► Baileys ──► OpenClaw (VPS Hostinger) ──► API "motor del flujo" (Railway) ──► Supabase
                                                            │
                                                            ├──► Ollama Cloud (modelo de lenguaje)
                                                            └──► Google Sheets (panel) / plantilla de resultado
```

| Pieza | Responsabilidad |
|---|---|
| **Baileys** | Conexión con el número de WhatsApp. |
| **OpenClaw** | Canal: recibe cada mensaje y lo envía al motor; entrega al participante los mensajes que el motor devuelve. No decide el orden de preguntas ni calcula puntajes. |
| **Motor del flujo (Railway)** | Máquina de estados del flujo, validaciones, cálculo de puntaje, ruteo a aliados, Ruta 2, sincronización con Sheets. Las reglas son código fijo y probado. |
| **Modelo de lenguaje (Ollama Cloud)** | Solo dos tareas: (a) interpretar el texto libre y mapearlo a una opción o valor; (b) responder dudas breves con base en el material de conocimiento. Nunca calcula puntajes ni decide rutas. |
| **Supabase** | Base de datos principal (Postgres) con acceso restringido. |
| **Google Sheets** | Panel del equipo, alimentado por el motor. |

**Principio de diseño:** el orden de las preguntas, los puntajes y el ruteo viven en reglas fijas del motor. El modelo de lenguaje entra solo donde hace falta entender o redactar texto. Así el resultado es reproducible y auditable.

### 4.1 Contrato entre OpenClaw y el motor

`POST /v1/mensajes`

```json
// Entrada
{ "telefono": "573001234567", "texto": "pues como 150 mil", "mensaje_id": "wamid...", "recibido_en": "2026-12-01T15:04:05Z" }

// Salida
{ "mensajes": [ { "texto": "..." }, { "texto": "..." } ], "estado": "en_curso" }
```

- `mensaje_id` hace la llamada idempotente: si OpenClaw reenvía el mismo mensaje, el motor no registra la respuesta dos veces.
- El motor normaliza el teléfono con la misma regla de `limpiarTelefono` (10 dígitos colombianos) y lo usa como llave del participante.
- Archivos, audios o stickers: el motor responde que por ahora solo puede leer texto y repite la pregunta pendiente.

## 5. Experiencia conversacional

### 5.1 Entrada e identificación del taller

1. **Con QR**: el QR abre WhatsApp con un mensaje precargado que incluye el código del taller (ejemplo: `Hola Clefi TALLER-BOG-0412`). El motor asocia el diagnóstico a ese taller y llena automáticamente Formador(a) y Líder.
2. **Sin QR**: después del consentimiento y antes del menú, el agente pregunta:
   > ¿Con qué formador(a) o en qué lugar estás haciendo el taller? Si estás respondiendo por tu cuenta, escribe "Por mi cuenta".

   La respuesta se guarda como texto (`origen = declarado` o `origen = autonomo`). El equipo puede corregir la asignación desde el panel.
3. Las personas sin taller pueden completar todo el diagnóstico.

### 5.2 Consentimiento y menú

- **#3005** consentimiento (texto de la guía). Sin "Sí" no se hace ninguna pregunta del diagnóstico.
- **No acepta → #3007**: mensaje de cierre con dos salidas: "Finalizar el chat 👋" o "Volver al inicio 🥳". Se guarda solo el teléfono y la negativa (necesario para no volver a insistir).
- **Acepta → menú "¿en qué parte del proceso estás hoy?"**:
  1. 💳 Ya me aprobaron el crédito → flujo de acompañamiento de pago (fuera de alcance: mensaje de "pronto te acompañaremos con esto" y registro del interés).
  2. 🔄 Quiero intentarlo con otro aliado → flujo de acompañamiento de solicitud (fuera de alcance: mismo tratamiento).
  3. 📊 Quiero ver mi diagnóstico → **flujo 1 (este PRD)**.

### 5.3 Ritmo (sincronización con el formador)

Decisión: **opción A**. El agente envía la siguiente pregunta en cuanto recibe una respuesta válida. El formador marca el ritmo de palabra ("esperen mi indicación para el siguiente bloque"). No existe un control de bloques desde el panel.

### 5.4 Interpretación de respuestas

- El agente muestra la pregunta con sus opciones como texto (lista numerada, como en la guía). La persona puede responder con el número, con el texto de la opción o con sus propias palabras.
- El modelo devuelve un JSON estructurado por pregunta: `{ opcion_id | valor, confianza (0 a 1), interpretacion_breve }`.
- **Confianza ≥ 0,75**: se acepta y se avanza.
- **Confianza entre 0,4 y 0,75**: el agente confirma en una línea ("Entiendo que vendes desde tu casa, ¿es así?").
- **Confianza < 0,4 o fuera de las opciones**: repregunta amable con las opciones. Máximo 2 repreguntas; al tercer intento se guarda `N/A` y se avanza (en el puntaje, `N/A` cuenta como 1, ver 7.1).
- Se guarda siempre el texto crudo, la opción normalizada y la confianza.

Reglas específicas:

| Pregunta | Regla |
|---|---|
| #3009 Nombre | El agente normaliza a mayúsculas y sin tildes (la persona puede escribirlo como quiera). Si escribe una sola palabra, pide el nombre completo una vez. |
| #3011 Edad | Número entre 14 y 100. Acepta "tengo 34 años". Si no es creíble, repregunta. |
| #3010 Documento | El agente extrae el **tipo** de lo que escribe la persona (C.C., cédula, CE, extranjería, PPT, permiso) y el **número** (solo dígitos). Si no indica el tipo, pregunta: "¿Ese número es de cédula de ciudadanía, cédula de extranjería o PPT?". El tipo declarado sustituye la heurística por número de dígitos del Apps Script. |
| #3012 Correo | Valida que tenga formato de correo. "No", "no tengo", "n/a" se guardan como sin correo. Si el formato es dudoso, confirma una vez. |
| #3006 / #3008 | Si la persona invierte departamento y municipio, el motor corrige con la lista de 32 departamentos + Bogotá (misma lista del Apps Script). |
| #3050 / #3051 Ventas | Acepta "150 mil", "150.000", "ciento cincuenta mil", "$150k". Si da un rango ("entre 100 y 200 mil"), se toma el **valor menor** (misma regla que `extraerMenorValor`). Se permite 0. Si el día suave queda mayor que el día bueno, el agente confirma una vez. |
| #3052 Costos | Si la persona responde con montos ("vendo 100 y gasto 60"), el agente calcula el porcentaje y lo ubica en el rango. |
| Opciones con combinaciones (#3040, #3041, #3053, #3058) | Si la persona menciona varias opciones, se mapea a la opción combinada que corresponda ("Los dos anteriores", "Las 3 anteriores", "Todas las anteriores"). En #3053 la pregunta es por el medio que **más** usa: si menciona dos medios sin que exista opción combinada exacta, el agente pregunta cuál usa más. En #3058, si menciona dos o más soportes, se guarda la lista y se mapea a "Todas las anteriores" o "Las dos anteriores" según corresponda. |
| #3048 Texto libre | Se guarda tal cual. Si queda vacío o es "no sé", el agente anima una vez con el ejemplo de la guía (Rosa y la nevera) y avanza con lo que responda. |

### 5.5 Dudas a mitad del flujo

- Si la persona pregunta algo ("¿qué es Bre-B?", "¿para qué quieren mi cédula?"), el agente responde en 1 a 3 frases con base en `conocimiento/` (los textos "Lo que explicas" de la guía, el glosario y el contexto) y vuelve a hacer la pregunta pendiente.
- **Prohibido en esas respuestas**: decir qué respuesta suma puntos, sugerir una respuesta, calificar una condición del negocio como buena o mala, prometer créditos, dar tasas o montos.
- Si la duda no está en el conocimiento, el agente lo dice con honestidad y sugiere preguntarle al formador o a la asesoría 1:1.

### 5.6 Abandono y reanudación

- Si la persona deja de responder y vuelve, el agente retoma en la pregunta pendiente ("Sigamos donde íbamos 💪").
- Un diagnóstico sin actividad por 7 días queda en estado `abandonado`. Si la persona escribe después, empieza una nueva versión.

### 5.7 Repetición del diagnóstico (versiones)

- Cada vez que una persona inicia un diagnóstico nuevo se crea una **versión** nueva. Las anteriores no se borran.
- El resultado, el panel y el ruteo usan siempre la **versión completa más reciente**.
- La regla "nadie se postula dos veces al mismo aliado" se revisa contra el historial de envíos de enlace de **todas** las versiones.

## 6. Guion del flujo (orden de la guía)

Textos completos en el Anexo A. Los IDs coinciden con la guía y el diagrama.

| # | ID | Bloque | Dato | Tipo | Uso |
|---|---|---|---|---|---|
| 1 | #3009 | Registro | Nombre completo | Texto | Hoja de Vida |
| 2 | #3011 | Registro | Edad | Número | Filtro de aliados y de ruteo |
| 3 | #3010 | Registro | Tipo y número de documento | Texto | Plurall (CC) |
| 4 | #3012 | Registro | Correo | Texto | Plurall |
| 5 | #3006 | Registro | Departamento | Texto | Caracterización |
| 6 | #3008 | Registro | Municipio | Texto | Caracterización |
| 7 | #3040 | Productos | Cuenta o crédito a su nombre | 6 opciones | Plurall (cuenta bancaria) |
| 8 | #3041 | Historial alternativo | Servicios a su nombre | 5 opciones | Caracterización |
| 9 | #3045 | Actividad | Sector del negocio | 9 opciones | Caracterización |
| 10 | #3046 | Estabilidad | Dónde funciona | 4 opciones | Puntaje + Quipu |
| 11 | #3055 | Estabilidad | Antigüedad | 3 opciones | Puntaje + Quipu + Plurall |
| 12 | #3064 | Estabilidad | Cambio de ubicación | 4 opciones | Puntaje + Quipu + Plurall |
| 13 | #3047 | Propósito | En qué invertiría | 7 opciones | Caracterización |
| 14 | #3048 | Propósito | Detalle de la inversión | Texto libre | Hoja de Vida |
| 15 | #3049 | Deudas | Deuda activa | 3 opciones | Puntaje |
| 16 | #3054 | Deudas | Reporte en centrales | 4 opciones | Caracterización (no suma) |
| 17 | #3050 | Ventas | Ventas día bueno | Número ($) | Capacidad + Plurall |
| 18 | #3051 | Ventas | Ventas día suave | Número ($) | Capacidad + Plurall |
| 19 | #3052 | Ventas | % que reinvierte | 4 rangos | Puntaje + capacidad |
| 20 | #3053 | Pagos | Medio de pago más usado | 6 opciones | Puntaje + Quipu |
| 21 | #3058 | Soportes | Soportes de ventas | 7 opciones | Puntaje |
| 22 | #3056 | Documentos | Documento vigente | 4 opciones | Puntaje |
| 23 | #3057 | Documentos | RUT | 4 opciones | Puntaje |
| 24 | #3059 | Documentos | Referencias | 3 opciones | Puntaje |
| 25 | #3065 | Mora | Qué haría si no alcanza | 4 opciones | Puntaje |
| 26 | #3023 | Medición | Calificación 1 a 5 | 5 opciones | Satisfacción |
| 27 | #3026 | Medición | Qué mejorar | Texto libre | Satisfacción |
| 28 | : | Cierre | Resultado (plantilla) | Mensaje | Ver 8 |
| 29 | : | Ruteo | Match con aliados / Ruta 2 / cierre 🔴 | Conversación | Ver 9 y 10 |
| 30 | #3060 | Cierre | Despedida (texto ajustado) | Mensaje | Ver 11 |

Antes de calcular, el motor verifica que tenga día bueno, día suave y % de costos. Si falta alguno (por ejemplo, tras 3 intentos fallidos), vuelve a pedir ese dato una vez más, porque sin él no hay capacidad de pago y la capacidad es requisito de los dos aliados.

## 7. Cálculo del puntaje

Implementación de referencia: `procesarPerfilamiento()` en `datos_limpios.gs` y la hoja "Tabla". La nueva implementación debe dar el mismo número para las mismas respuestas.

### 7.1 Reglas generales

- Cada pregunta puntuable da 1, 3, 4 o 5 puntos según las tablas de abajo.
- Si una dimensión tiene varias preguntas, su puntaje es el **promedio simple** de esas preguntas. Una respuesta `N/A` dentro de una dimensión cuenta como **1** en el promedio.
- Si **todas** las preguntas de una dimensión son `N/A`, la dimensión vale **1** en el puntaje final.
- Puntaje final redondeado a 2 decimales.

```
Puntaje final = Costos × 0,30 + Historial × 0,30 + Estabilidad × 0,15
              + Ingresos × 0,15 + Documentación × 0,05 + Actitud ante mora × 0,05
```

| Resultado | Rango | Ruta |
|---|---|---|
| 🟢 Listo para crédito | ≥ 4,00 | Conexión con aliado (Ruta 1) |
| 🟡 Requiere acompañamiento | 2,50 a 3,99 | Ruta 2 |
| 🔴 No apto actualmente | < 2,50 | Cierre con agradecimiento e invitación |

### 7.2 Tablas por dimensión

**1. Capacidad de cubrir costos (30%)**: pregunta #3052

| Respuesta | Puntaje | Factor de margen |
|---|---|---|
| 49% o menos | 5 | 0,51 |
| Entre 50% y 65% | 4 | 0,425 |
| Entre 66% y 80% | 3 | 0,27 |
| 81% o más | 1 | 0,19 |

**2. Historial y deudas (30%)**: pregunta #3049 (la #3054 se guarda pero no suma)

| Respuesta | Puntaje |
|---|---|
| 🌱 Sí, estoy al día | 5 |
| ❌ No tengo | 4 |
| 📉 Sí, estoy colgado | 1 |

**3. Estabilidad (15%)**: promedio de #3055, #3046 y #3064

| #3055 Antigüedad | Pts | #3046 Lugar | Pts | #3064 Cambio | Pts |
|---|---|---|---|---|---|
| Más de 1 año | 5 | Punto fijo / casa / campo | 5 | 🔒 No cambio / 🌐 Es remoto | 5 |
| 6 meses y 1 año | 3 | En la calle | 1 | 🔄 Cambié hace poco | 3 |
| Menos de 6 meses | 1 | | | ♻️ Constantemente | 1 |

**4. Demostración de ingresos (15%)**: promedio de #3058 y #3053

| #3058 Soportes | Pts | #3053 Medio de pago | Pts |
|---|---|---|---|
| Las dos anteriores / Todas las anteriores | 5 | Las 3 anteriores / Todas las anteriores | 5 |
| Libro de cuentas / Lista de gastos / Comprobantes / Facturas | 4 | Bre-B / Billetera digital / Datáfono | 4 |
| 🚫 No tengo registro | 1 | 💵 Efectivo | 1 |

**5. Documentación (5%)**: promedio de #3056, #3057 y #3059

| #3056 Documento | Pts | #3057 RUT | Pts | #3059 Referencias | Pts |
|---|---|---|---|---|---|
| La tengo vigente | 5 | Lo tengo | 5 | ¡Sí! Varios | 5 |
| En trámite | 3 | En trámite | 3 | Una o dos | 3 |
| No la tengo / No vigente | 1 | No lo tengo / No lo sé | 1 | Prefiero no | 1 |

**6. Actitud ante la mora (5%)**: pregunta #3065

| Respuesta | Puntaje |
|---|---|
| 🤝 Llamar y avisar | 5 |
| 🍀 Usar mis ahorros | 5 |
| 💸 Pedir prestado | 3 |
| 📞 Esperar llamada | 1 |

### 7.3 Capacidad de pago mensual estimada

```
Capacidad mensual = ((Día bueno + Día suave) ÷ 2) × 30 × Factor de margen
```

- Es lo que le queda al negocio en el mes. Es una referencia interna: el agente no la presenta como monto de crédito ni como cuota aprobada.
- Si en un registro guardado falta la capacidad, el motor la recalcula a partir de las respuestas almacenadas (#3050, #3051, #3052). Si aun así no se puede calcular, el requisito de capacidad queda como "falta" en el match de aliados.

### 7.4 Detalles (preguntas en 1 punto)

Cada pregunta con 1 punto genera un **detalle**. Los detalles alimentan la Hoja de Vida, el mensaje de la Ruta 2 y la explicación por detalle.

| Pregunta | Respuesta que da 1 | Nombre del detalle para la persona |
|---|---|---|
| #3052 | 81% o más | Margen del negocio |
| #3049 | Sí, estoy colgado | Deuda atrasada |
| #3055 | Menos de 6 meses | Tiempo del negocio |
| #3046 | En la calle | Lugar del negocio |
| #3064 | Constantemente | Cambios de ubicación |
| #3058 | No tengo registro | Soportes de ventas |
| #3053 | Efectivo | Pagos digitales |
| #3059 | Prefiero no | Referencias |
| #3057 | No lo tengo / No lo sé | RUT |
| #3056 | No la tengo / No vigente | Documento de identidad vigente |
| #3065 | Esperar llamada | Qué hacer si no alcanza para la cuota |

## 8. Entrega del resultado

- Al terminar #3026, el motor calcula el puntaje y envía el resultado usando una **plantilla** que el equipo compartirá más adelante (pendiente P1).
- Mientras llega la plantilla, el contenido mínimo es: nombre, actividad del negocio, propósito del crédito, semáforo y puntaje, puntaje por dimensión, detalles (en rojo) y siguiente paso. La capacidad mensual estimada se muestra solo si la plantilla la incluye, acompañada de la aclaración de la guía (compararla con sus registros y obligaciones).
- El resultado se explica en palabras sencillas, sin fórmulas ni pesos.
- La Hoja de Vida Financiera en PDF sigue la ruta que el equipo defina (Looker o generación propia, pendiente P2).

## 9. Ruteo a aliados

### 9.1 Quién se evalúa

| Caso | ¿Se evalúa con aliados? | Qué recibe |
|---|---|---|
| Menor de 18 años | No | Diagnóstico y resultado. No pasa a la parte de solicitud de crédito. |
| 🔴 No apto actualmente | No | Resultado, agradecimiento e invitación a una próxima convocatoria. Sin acompañamiento ni enlace. |
| 🟡 o 🟢, mayor de edad | Sí | Ver 9.3 y 10. |

### 9.2 Requisitos por aliado

**Quipu**

| Requisito | Cumple | Falta |
|---|---|---|
| Edad | 18 o más | Menor de 18 o sin dato |
| Medio de pago (#3053) | Bre-B, billetera digital, Las 3 anteriores, Todas las anteriores | Solo efectivo, solo datáfono o sin dato |
| Antigüedad (#3055) | 6 meses y 1 año, Más de 1 año | Menos de 6 meses |
| Lugar (#3046) | Punto fijo, casa o campo | En la calle |
| Cambio de ubicación (#3064) | No cambio, Es remoto, Cambié hace poco | Constantemente |
| Capacidad de pago calculada | Capacidad mensual > 0 | No se pudo calcular o es 0 |

**Plurall**

| Requisito | Cumple | Falta |
|---|---|---|
| Tipo de documento | CC | CE, PPT u otro |
| Edad | 18 o más | Menor de 18 o sin dato |
| Celular | Tiene número (siempre, por ser WhatsApp) | : |
| Correo | Tiene correo válido | Sin correo |
| Cuenta bancaria (#3040) | Cuenta bancaria, Los dos anteriores, Todos los anteriores | Solo billetera, crédito formal o ninguno |
| Ingresos | Día bueno o día suave > 0 | Los dos en 0 |
| Antigüedad (#3055) | 6 meses o más | Menos de 6 meses |
| Cambio de ubicación (#3064) | No cambio, Es remoto, Cambié hace poco | Constantemente |
| Capacidad de pago calculada | Capacidad mensual > 0 | No se pudo calcular o es 0 |

> **Cambio frente a `plurall.gs`:** el lugar "En la calle" ya **no** cuenta como requisito faltante para Plurall. Solo pierde quien cambia de sitio constantemente (regla del contexto del proyecto).
> **Cambio frente a `quipu.gs` y `plurall.gs`:** nadie se descarta por número de faltantes (ver 9.3).

### 9.3 Clasificación (sin descartes)

Para cada aliado, el motor cuenta los requisitos que faltan y guarda la lista. **Nadie se descarta** por tener 3 o más faltantes: todos los evaluados aparecen en el panel, ordenados así:

1. Cumple todo → `🟢 Aplica para [aliado].`
2. Le falta 1 → `🟡 Le falta 1 requisito ([cuál]).`
   - Caso especial Plurall: si lo único que falta es la cuenta bancaria → `🟡 La cuenta bancaria es lo único que le falta para aplicar a Plurall.`
3. Le faltan 2 → `🟡 Le faltan 2 requisitos ([cuáles]).`
4. Le faltan 3 o más → `🟠 Le faltan N requisitos ([cuáles]).`

Dentro de cada grupo, orden por fecha de registro (más antiguo primero), igual que hoy.

### 9.4 Aliado con más match

- El "aliado con más match" es el que tiene **menos requisitos faltantes**.
- Empate: se usa el campo `prioridad` de la tabla de aliados. Valor inicial: Quipu 1, Plurall 2 (según el final del diagrama). Pendiente de confirmar (P4).
- Si una persona ya recibió el enlace de un aliado en cualquier versión anterior, ese aliado se excluye y se pasa al siguiente.

### 9.5 Enlaces

- El agente envía el enlace **en el momento**, dentro del chat, sin revisión previa del equipo.
- Por ahora **no hay enlaces** configurados (pendiente P3). Mientras el campo `url` del aliado esté vacío, el agente envía:
  > ¡Tu perfil coincide con [aliado]! 🎉 En los próximos días nuestro equipo te compartirá por este chat el enlace para que puedas presentar tu solicitud.

  y el registro queda marcado `enlace_pendiente` para que el equipo lo envíe desde el panel. Al cargar las URL, el envío pasa a ser automático sin cambiar código.
- Para Plurall, el agente recuerda usar **el mismo número de celular en todo el proceso**.
- El mensaje de la Hoja de Vida incluye: "Tu perfil clasifica para crédito con [aliados que aplican]". Banco W no aparece hasta que el equipo confirme la alianza.

## 10. Rutas después del resultado

### 10.1 🟢 Ruta 1: conexión con aliado

1. El agente identifica el aliado con más match (9.4).
2. **Si la persona tiene detalles que son requisito de ese aliado** (por ejemplo, vende en la calle y el aliado es Quipu), primero le explica el detalle y pregunta si puede conseguirlo este mes:
   - Sí → envía el enlace (9.5).
   - No → pregunta con amabilidad por qué, agradece, invita a una próxima convocatoria y revisa si el otro aliado aplica sin ese requisito.
3. **Si no hay detalles que sean requisito del aliado**, envía el enlace directamente.
4. Tras el enlace: "¿Vas a solicitarlo?"
   - Sí → se registra la intención. Fin del flujo 1.
   - No → el agente pregunta con tranquilidad por qué y registra la razón (opciones del diagrama, interpretadas desde texto libre):
     - Estaba probando, no quiero un crédito.
     - Quiero un crédito con un monto diferente.
     - No me funciona el plazo.
     - La cuota no se ajusta a mi capacidad de pago.
     - Quiero ver otra entidad.
     - Quiero otro tipo de crédito (vivienda, educación, etc.).
     - Me interesa, pero quiero hablar con un asesor.

     Si elige "Quiero ver otra entidad" y el otro aliado aplica, se le ofrece. Si quiere hablar con un asesor, queda marcado para la asesoría 1:1.

### 10.2 🟡 Ruta 2: acompañamiento del agente

**Lista de detalles** = preguntas en 1 punto (7.4) + requisitos faltantes del aliado con más match (9.2), sin duplicados.

1. **Resumen de detalles**:
   > ¡Gracias por completar la información, [Nombre]! 💛
   > Vemos que tu negocio tiene un potencial enorme. Para que nuestros aliados puedan revisar tu solicitud, nos hace falta ajustar [cantidad] detalles:
   > 📌 [Detalle 1]
   > 📌 [Detalle 2]
   >
   > ¿Te gustaría conversar unos minutos conmigo para ver cómo conseguirlos?
   > 1. ¡Sí! 🚀
   > 2. ¡No! 👋
2. **No** → agradecimiento e invitación a una próxima convocatoria. Fin.
3. **Sí** → el agente explica **detalle por detalle**: qué es, por qué importa, cómo conseguirlo y un contenido corto (guía o video). Mientras no exista el enlace del contenido (Anexo B), explica el paso a paso en el chat y **no inventa enlaces**. Ejemplo:
   > El RUT es gratis y les ayuda a las entidades a ver que tu negocio es formal. Puedes sacarlo desde tu celular con tu cédula en la página de la DIAN.
4. **Pregunta de verificación** (una sola, al final): "¿Te es posible conseguir estos detalles este mes?"
   - **Sí** → "¿Quieres que te presentemos con nuestros aliados para solicitar un crédito?"
     - Sí → enlace del aliado con más match (9.5).
     - No → pregunta con amabilidad por qué, agradece y cierra.
   - **No** → "Con toda tranquilidad, cuéntanos, ¿por qué crees que no podrías conseguirlos?" El agente escucha, registra la razón, agradece e invita a una próxima convocatoria. Fin.

Si la persona 🟡 no tiene ningún detalle (por ejemplo, puntajes de 3 y 4 en todo) y cumple los requisitos de un aliado, se trata como Ruta 1 desde el paso 3.

### 10.3 🔴 No apto actualmente

Mensaje de resultado, agradecimiento e invitación a una próxima convocatoria. Sin Ruta 2 y sin enlace.

### 10.4 Menores de 18

Reciben el resultado del diagnóstico y un mensaje de agradecimiento. No reciben información de aliados ni enlaces.

## 11. Mensaje de cierre (#3060 ajustado)

El texto original prometía que el equipo se comunicaría para presentar una opción de crédito. Como ahora la persona recibe su resultado y, cuando aplica, el enlace en el mismo chat, el cierre queda así:

> ¡Gracias por tu tiempo y por la información que compartiste! 💛 Ya tienes tu diagnóstico de Bienestar Financiero.
> Recuerda: en Clefi te orientamos y, cuando tu perfil coincide con una entidad aliada, te conectamos para que presentes tu solicitud. La entidad hace su propia evaluación y toma la decisión sobre el crédito; te acompañaremos con el resultado que sea. 🤝
> Si tienes dudas sobre tu resultado, [acércate a tu formador(a) | escríbenos por aquí]. ¡Buen día para ti! 🌅
>
> 1. Finalizar el chat 👋
> 2. Volver al inicio 🥳

- La frase entre corchetes cambia según el origen: con taller (QR o declarado) "acércate a tu formador(a)"; por cuenta propia "escríbenos por aquí".
- "Volver al inicio" lleva al menú (5.2).

## 12. Modelo de datos (Supabase)

| Tabla | Campos principales |
|---|---|
| `talleres` | id, codigo_qr (único), fecha, municipio, departamento, formador, lider, activo |
| `participantes` | id, telefono (único, 10 dígitos), creado_en |
| `diagnosticos` | id, participante_id, version, taller_id (nulo si no aplica), origen (`qr` / `declarado` / `autonomo`), taller_declarado (texto), consentimiento (bool + fecha), menu_opcion, estado (`en_curso` / `completo` / `abandonado` / `sin_consentimiento`), pregunta_actual, intentos_pregunta_actual, creado_en, completado_en |
| `preguntas` | id (ej. `3052`), orden, bloque, texto, tipo (`opcion` / `numero` / `texto`), opciones (JSON), dimension, reglas_puntaje (JSON), activa |
| `respuestas` | id, diagnostico_id, pregunta_id, texto_crudo, opcion_id, valor_numerico, valor_texto, confianza, intento, creado_en |
| `resultados` | diagnostico_id, p_costos, p_historial, p_estabilidad, p_ingresos, p_documentacion, p_mora, puntaje_final, banda, factor_margen, capacidad_mensual, detalles (JSON), tipo_documento, es_menor |
| `aliados` | id, nombre, url (nulo = pendiente), prioridad, activo, requisitos_version |
| `match_aliados` | diagnostico_id, aliado_id, faltantes (JSON), n_faltantes, etiqueta, mensaje |
| `envios_enlace` | participante_id, aliado_id, diagnostico_id, estado (`enviado` / `enlace_pendiente`), intencion (`si` / `no` / nulo), razon_no, enviado_en |
| `ruta2` | diagnostico_id, detalles (JSON), acepta_conversar, puede_conseguir, quiere_presentacion, razon, cerrado_en |
| `satisfaccion` | diagnostico_id, calificacion_1a5, mejora_texto |
| `mensajes_log` | diagnostico_id, direccion (`entrada` / `salida`), texto, mensaje_id, creado_en |

- Restricción única `(participante_id, aliado_id)` con estado `enviado` en `envios_enlace`, para que nadie reciba dos veces el enlace del mismo aliado.
- Seguridad a nivel de fila (RLS) activa. El motor usa una llave de servicio guardada en variables de entorno de Railway, nunca en el repositorio.

## 13. Panel del equipo (Google Sheets + panel adicional)

- El motor escribe en el mismo libro de Sheets tres pestañas con los encabezados actuales: `Datos_limpios`, `Quipu`, `Plurall`.
- Una persona que aplica a los dos aliados aparece en ambas pestañas.
- **Columnas manuales** (Líder, Formador(a), Comentarios): el motor nunca las sobrescribe si ya tienen contenido. Si el diagnóstico tiene taller asociado y la celda está vacía, llena Líder y Formador(a) desde `talleres`.
- Las pestañas Quipu y Plurall se ordenan según 9.3 (aplica, falta 1, faltan 2, faltan 3 o más) y por fecha.
- Columnas nuevas en Quipu y Plurall: "Requisitos faltantes", "N° faltantes", "Estado del enlace", "¿Va a solicitar?", "Razón".
- Actualización: cada vez que se completa un diagnóstico o cambia el estado de un envío, más una sincronización completa cada noche.
- **Panel adicional**: alcance por definir con el equipo (pendiente P5). Como mínimo se espera la vista por taller (avance en vivo de los participantes) y el envío manual de enlaces pendientes.

## 14. Privacidad y seguridad

- Sin consentimiento (Ley 1581 de 2012) no se guarda ninguna respuesta del diagnóstico.
- Teléfonos, documentos, correos y municipios se guardan con acceso restringido y se usan solo para la Hoja de Vida y para enviar el perfil a los aliados con permiso.
- Los textos que se envían al modelo de lenguaje para interpretar una respuesta incluyen solo la pregunta y la respuesta en curso, sin nombre, documento ni teléfono.
- Contraseñas, llaves y tokens solo en `.env` o en variables de entorno de Railway. La sesión de Baileys no se sube a ningún repositorio.
- El agente orienta y educa; no da asesoría financiera personalizada.

## 15. Requisitos no funcionales

| Tema | Requisito |
|---|---|
| Concurrencia | 35 personas respondiendo a la vez por taller, con varios talleres en paralelo. |
| Latencia | ≤ 5 s por respuesta (p95). Si el modelo tarda más de 8 s, el motor usa la regla de coincidencia por texto (como el Apps Script) y, si no alcanza, repregunta. |
| Idempotencia | Mensajes duplicados no generan respuestas duplicadas. |
| Riesgo de bloqueo de WhatsApp | Baileys es una conexión no oficial. Se limitan ráfagas de mensajes (máximo 2 a 3 mensajes seguidos por persona) y se monitorea la sesión. |
| Trazabilidad | Cada puntaje se puede reconstruir desde `respuestas` + versión de reglas. |
| Configuración | Textos de preguntas, opciones, puntajes, requisitos y URL de aliados se editan en tablas, sin desplegar código. |

## 16. Criterios de aceptación

1. **Paridad**: con los datos históricos de la hoja "Cruda", el motor reproduce `Datos_limpios` (puntajes por dimensión, puntaje final, banda y capacidad) con 0 diferencias.
2. **Aliados**: para los mismos datos, las etiquetas de Quipu y Plurall coinciden con los scripts actuales, salvo los cambios documentados (calle permitida en Plurall, sin descartes, tipo de documento declarado).
3. **Conversación**: un set de 100 respuestas reales de texto libre se mapea a la opción correcta en ≥ 90% sin repreguntar.
4. **Rutas**: hay pruebas de punta a punta para 🟢 con y sin detalle-requisito, 🟡 con Sí y con No en cada paso, 🔴, menor de edad, sin consentimiento, sin QR y repetición con nueva versión.
5. **Sin duplicados**: una persona que repite el diagnóstico no recibe por segunda vez el enlace de un aliado.
6. **Sheets**: las columnas Líder, Formador(a) y Comentarios conservan lo escrito por el equipo después de cada sincronización.
7. **Dudas**: ninguna respuesta a dudas revela qué opción suma puntos (prueba con 30 preguntas trampa).

## 17. Plan de entrega sugerido

| Fase | Contenido |
|---|---|
| 1 | Tablas en Supabase, catálogo de preguntas y motor de puntaje con prueba de paridad contra "Cruda". |
| 2 | Máquina de estados del flujo, interpretación con el modelo, conexión con OpenClaw. Piloto interno. |
| 3 | Ruteo a aliados, Ruta 1, Ruta 2 y cierre. |
| 4 | Sincronización con Sheets, códigos QR por taller, panel adicional. |
| 5 | Piloto en un taller real y ajustes. |

## 18. Pendientes

| ID | Tema | Responsable |
|---|---|---|
| P1 | Plantilla del resultado que ve la persona | Equipo Clefi |
| P2 | Generación y entrega de la Hoja de Vida en PDF (Looker por celular o generación propia) | Equipo Clefi |
| P3 | Enlaces de postulación de Quipu y Plurall | Equipo Clefi |
| P4 | Confirmar prioridad en empate (inicial: Quipu primero) | Equipo Clefi |
| P5 | Alcance del panel adicional | Equipo Clefi |
| P6 | Enlaces de contenidos por detalle (Anexo B) | Equipo Clefi |
| P7 | Confirmar a qué flujo lleva cada opción del menú (el diagrama muestra la Opción 1 hacia "acompañamiento de solicitud" y la Opción 2 hacia "acompañamiento de pago"; este PRD asume lo contrario por el sentido de cada opción) | Equipo Clefi |
| P8 | Tiempo para marcar un diagnóstico como abandonado (propuesta: 7 días) | Equipo Clefi |

### Supuestos tomados en este PRD (corregibles)

- Menores de 18 y perfiles 🔴 se quedan sin evaluación de aliados.
- La lista de detalles de la Ruta 2 suma las preguntas en 1 punto y los requisitos faltantes del aliado con más match.
- En #3058, dos o más soportes mencionados se mapean a la opción combinada (5 puntos).
- Umbrales de confianza del modelo: 0,75 y 0,4.
- Máximo 2 repreguntas por pregunta antes de guardar `N/A`.

---

## Anexo A. Textos de las preguntas (según la guía)

**#3005 Consentimiento**
Hola! 👋 Qué gusto tenerte por aquí. Soy tu guía virtual Clefi. En los próximos 20 minutos vamos a recopilar información clave que será vital para el perfilamiento de tu negocio en la solicitud de crédito productivo. 🚀 Para poder acompañarte y proteger tu información, necesito tu autorización. ¿Aceptas nuestra política de tratamiento de datos personales? Puedes leerla aquí: https://bit.ly/politica-tratamiento-de-datos-clefi-
1. ✅ Sí, acepto · 2. ❌ No acepto

**#3007 No acepta**
Entiendo completamente. Sin esta autorización no podemos continuar. Si cambias de opinión en el futuro, ¡aquí estaré! Que tengas un excelente día.
1. Finalizar el chat 👋 · 2. Volver al inicio 🥳

**Menú**
¡Excelente! Empecemos. Cuéntanos, ¿en qué parte del proceso estás hoy? 🚀
1. 💳 Ya me aprobaron el crédito · 2. 🔄 Quiero intentarlo con otro aliado · 3. 📊 Quiero ver mi diagnóstico

**#3009** 👉 ¿Cuál es tu nombre completo? ✍️✨

**#3011** 👉 ¿Cuál es tu edad? 🎂📊✨ (Por favor digita solo el número)

**#3010** 👉 ¿Cuál es tu documento de identidad? Cuéntame si es cédula de ciudadanía (C.C.), cédula de extranjería (C.E.) o Permiso por Protección Temporal (P.P.T.) y su número. 🆔✨ Ejemplo: C.C. 1012345678
*(Ajuste frente a la guía: se pide tipo y número juntos, como ya indica el formador.)*

**#3012** 👉 ¿Cuál es tu correo electrónico? 📧✨ (Si no tienes, por favor escribe "No")

**#3006** Vamos con el registro 👉 ¿En qué departamento te encuentras? 🗺️🌱

**#3008** 👉 ¿Cuál es tu municipio de residencia? 🏡📍✨

**#3040** 💪 Hablemos de cómo te mueves financieramente hoy en día. ¿Tienes alguna cuenta o crédito activo a tu nombre? 💳 Pdt. Billetera digital hace referencia a Nequi, Daviplata, Movii.
1. Cuenta bancaria · 2. Billetera digital · 3. Los dos anteriores · 4. Crédito formal · 5. Todos los anteriores · 6. Ninguno

**#3041** Hay cosas del día a día que también nos ayudan a construir un historial y abrir puertas. ¿Tienes a tu nombre alguno de estos servicios? 📋
1. 📱 Plan de celular · 2. 🌐 Plan de internet · 3. 📔 Vendo por catálogo · 4. Todas las anteriores · 5. 🚫 Ninguno

**#3045** Vamos con la sección para crear tu perfil financiero y conectarte con los mejores aliados que pueden apoyar tu préstamo. ¿A qué se dedica principalmente tu negocio o emprendimiento? 🛒🌾
1. 🍎 Alimentos · 2. 👤 Servicios · 3. 🛒 Comercio · 4. 🏭 Manufactura · 5. 🌱 Agropecuario · 6. 💻 Tecnología · 7. 💰 Financiero · 8. 🎨 Creativo · 9. 🚚 Logística

**#3046** 💪 ¡Excelente! Cada negocio tiene su espacio. ¿Dónde se mueve o funciona principalmente el tuyo? 📍
1. En la calle · 2. En un punto fijo · 3. Desde mi casa · 4. En el campo

**#3055** 💪 La antigüedad de tu negocio demuestra tu berraquera. ¿Cuánto tiempo llevas trabajando en este negocio o vendiendo en este punto? ⏳
1. Menos de 6 meses · 2. Entre 6 meses y 1 año · 3. Más de 1 año

**#3064** 💪 En la economía popular, tu palabra y tu permanencia valen oro. Cuéntame cada cuánto cambias de ubicación tu negocio: 🏪
1. 🔒 No cambio · 2. 🔄 Cambié hace poco · 3. ♻️ Constantemente · 4. 🌐 Es remoto

**#3047** Cuéntame, si hoy recibieras un préstamo para tu negocio, ¿en qué lo invertirías principalmente?
1. 📦 Mercancía · 2. 🧴 Insumos · 3. 🏭 Maquinaria · 4. 🛠️ Herramientas · 5. 🔧 Mantenimiento · 6. ✨ Mejoras · 7. 🩹 Reparaciones

**#3048** 💪 Cuéntame brevemente en un texto corto: ¿Qué mercancía o máquina específica quieres comprar o arreglar? y ¿Cómo te ayudará a ganar más dinero? 📝

**#3049** 💪 Entendido. Para cuidarte y buscarte el mejor aliado, necesitamos saber tu situación actual. ¿Tienes hoy alguna deuda activa con proveedores, familiares o un préstamo en la calle ("gota a gota")? 🤔
1. ❌ No tengo · 2. 🌱 Sí, estoy al día · 3. 📉 Sí, estoy colgado

**#3054** 💪 Con total confianza, cuéntame: ¿Sabes si tienes algún reporte negativo en centrales de riesgo (como Datacrédito o Procrédito)? 🕵️
1. 💵 No tengo · 2. 💰 Sí, uno pequeño · 3. 💎 Sí, uno grande · 4. 🤷 No lo sé

**#3050** 💪 Hablemos de tus ventas cotidianas. En un día BUENO (donde tienes muchos clientes y ventas), ¿cuánto dinero entra en total a la caja? 💰 (Escribe solo el número, por ejemplo: 150000)

**#3051** 💪 En un día flojo o suave (esos días donde no se vende mucho), ¿cuánto es lo mínimo que entra en total? 📉 (Escribe solo el número, por ejemplo: 40000)

**#3052** 💪 De todo eso que vendes, ¿cuánta plata se te va volviendo a comprar la mercancía o los insumos para trabajar? (A ojo, cuéntame cuál es tu caso) 🛒
1. 49% o menos · 2. Entre 50% y 65% · 3. Entre 66% y 80% · 4. 81% o más

**#3053** 💪 Hoy en día hay muchas formas de manejar el dinero. ¿Cuál es la opción que más usas actualmente para que tus clientes te paguen tus ventas? 📱💳 Pdt. Billetera digital hace referencia a Nequi, Daviplata, Movii.
1. 💵 Efectivo · 2. 🧾 Bre-B · 3. 📱 Billetera digital · 4. Las 3 anteriores · 5. 💳 Datáfono · 6. Todas las anteriores

**#3058** 💪 ¡Perfecto! A veces los aliados financieros necesitan ver cómo se mueve tu negocio para conocerte mejor. Si pasaras a la asesoría hoy, ¿con qué soportes cuentas actualmente? 📓
1. 📘 Libro de cuentas · 2. 📑 Lista de gastos · 3. Las dos anteriores · 4. 📂 Comprobantes · 5. 🧾 Facturas · 6. Todas las anteriores · 7. 🚫 No tengo registro

**#3056** 💪 Para conectarte con el aliado financiero ideal, cuéntame: ¿Tienes tu documento de identidad (Cédula de Ciudadanía, Extranjería o PPT) original y vigente? 🪪
1. 📄 La tengo vigente · 2. ⏳ En trámite · 3. ❌ No la tengo · 4. 🕒 No vigente

**#3057** 💪 En algunos casos puede ser relevante contar con información adicional como tu RUT. ¿Tu negocio cuenta con este documento? 🪪
1. ✅ Lo tengo · 2. ❌ No lo tengo · 3. ⏳ En trámite · 4. 🤷 No lo sé

**#3059** 💪 Si un aliado financiero quisiera verificar que eres una persona cumplida y trabajadora en la zona, ¿tienes algún vecino, líder de la plaza o proveedor que pueda dar una buena referencia tuya? 🤝
1. ¡Sí! Varios · 2. Una o dos · 3. Prefiero no

**#3065** 💪 Sabemos que en la vida siempre pueden aparecer imprevistos: a veces la cosecha se daña o las ventas bajan, y se hace difícil pagar la cuota de ese mes… ¿Qué es lo mejor que puedes hacer en esta situación? 💼💡
1. 🤝 Llamar y avisar · 2. 📞 Esperar llamada · 3. 💸 Pedir prestado · 4. 🍀 Usar mis ahorros

**#3023** Para terminar, cuéntame del 1 al 5: ¿Cómo calificarías este espacio? 📚
5 😍 · 4 😀 · 3 😐 · 2 🙁 · 1 😡

**#3026** Antes de terminar, una última pregunta: ¿Qué crees que deberíamos mejorar para una siguiente ocasión?

**#3060** Ver sección 11.

## Anexo B. Contenidos por detalle (enlaces pendientes)

| Detalle | Contenido | Enlace |
|---|---|---|
| Margen del negocio (costos ≥ 81%) | Cómo calcular y mejorar el margen | Pendiente |
| Deuda atrasada | Cómo ponerse al día y negociar con el acreedor | Pendiente |
| Tiempo, lugar o cambios de ubicación | Cómo demostrar estabilidad del negocio | Pendiente |
| Soportes de ventas | Cómo llevar un cuaderno de cuentas | Pendiente |
| Pagos digitales | Cómo recibir pagos por Bre-B o billetera | Pendiente |
| Referencias | Cómo pedir una referencia | Pendiente |
| RUT | Cómo sacar el RUT gratis en la página de la DIAN | Pendiente |
| Documento de identidad | Cómo renovar o tramitar el documento | Pendiente |
| Qué hacer si no alcanza para la cuota | Avisar a la entidad al menos 3 días antes del vencimiento | Pendiente |
| Cuenta bancaria (Plurall) | Cómo abrir una cuenta bancaria a tu nombre | Pendiente |
| Correo electrónico (Plurall) | Cómo crear un correo | Pendiente |
