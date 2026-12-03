# agente

La personalidad y las reglas del agente: instrucciones (prompt), flujo de la conversación del diagnóstico, tono y ejemplos de diálogos.

- `prompts/interpretar.md`: cómo el modelo convierte una respuesta libre en una opción válida.
- `prompts/dudas.md`: cómo responde dudas a mitad del diagnóstico (y lo que tiene prohibido decir).
- `prompts/clasificar.md`: clasifica respuestas cortas (por ejemplo, la razón de un "No").
- `openclaw-instrucciones.md`: cómo conectar OpenClaw (WhatsApp) con el motor del flujo.

El motor lee estos archivos al arrancar: si se cambian, hay que volver a desplegar en Railway.
