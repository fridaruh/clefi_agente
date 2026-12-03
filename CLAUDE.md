# Proyecto Clefi-agente

## Qué estamos construyendo

Un agente de IA que conversa por WhatsApp con nanoempresarios en Colombia y les aplica el diagnóstico de **Puntos de Bienestar Financiero** de Clefi. El agente hace las preguntas del diagnóstico, interpreta las respuestas, calcula el resultado y le explica a la persona su situación con recomendaciones claras.

## Piezas técnicas

| Pieza | Qué es | Para qué la usamos |
|---|---|---|
| **OpenClaw** | Plataforma para correr agentes de IA | Es el "cerebro organizador": recibe mensajes, decide qué hacer y responde |
| **VPS de Hostinger** | Una computadora rentada en internet, encendida 24/7 | Ahí vive el agente para que funcione aunque nuestras computadoras estén apagadas |
| **Ollama Cloud** | Servicio que da acceso a modelos de lenguaje | Es el modelo que entiende y redacta los mensajes |
| **Baileys** | Librería que conecta con WhatsApp | Permite que el agente envíe y reciba mensajes de WhatsApp |

## Quiénes somos

Somos un equipo **no técnico**. Por eso, al trabajar en este proyecto:

- Explica cada paso en lenguaje sencillo, evitando jerga. Si una palabra técnica es inevitable, defínela la primera vez.
- Antes de cualquier acción difícil de deshacer (borrar archivos, cambiar configuración del servidor, reiniciar servicios, conectar o desconectar el número de WhatsApp), explica qué va a pasar y pide confirmación.
- Al terminar una tarea, resume qué cambió y qué sigue.
- Escribe todo en español.

## Estructura de carpetas

| Carpeta | Qué guarda |
|---|---|
| `docs/` | Documentos del proyecto: PRD, decisiones, guías paso a paso, notas de reuniones |
| `conocimiento/` | Material que el agente consulta: el diagnóstico de Puntos de Bienestar Financiero, guías de finanzas, preguntas frecuentes |
| `agente/` | La "personalidad" y reglas del agente: instrucciones (prompt), flujo de conversación, tono, ejemplos de diálogos |
| `servidor/` | Todo lo del VPS: instalación de OpenClaw, conexión con Ollama Cloud y Baileys, scripts y configuración |
| `servidor/motor/` | Motor del flujo 1 (corre en Railway): preguntas, puntaje, ruteo a aliados, Supabase y panel en Sheets. Ver su README |

## Reglas importantes

- **Nunca** guardar contraseñas, claves de API ni tokens dentro de los archivos del proyecto. Van en un archivo `.env` aparte que no se comparte.
- La sesión de WhatsApp (los archivos que genera Baileys al escanear el QR) es privada: no se sube a ningún repositorio ni se comparte.
- Los datos de los nanoempresarios son información financiera personal. Se tratan con cuidado y se guarda solo lo necesario.
- El agente orienta y educa; no da asesoría financiera personalizada como si fuera un asesor certificado.

## Pendientes por definir

- Documento oficial del diagnóstico de Puntos de Bienestar Financiero (preguntas, puntajes, rangos de resultado).
- Tono y personalidad del agente.
- Qué pasa al terminar el diagnóstico (¿se guarda el resultado? ¿se envía a alguien de Clefi?).
- Número de WhatsApp que usará el agente.
