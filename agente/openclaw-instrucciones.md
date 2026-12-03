# Instrucciones para OpenClaw (canal de WhatsApp)

En este proyecto OpenClaw **solo es el canal**: recibe cada mensaje de WhatsApp, se lo pasa al motor del flujo (Railway) y entrega a la persona lo que el motor responde. OpenClaw **no** decide el orden de las preguntas, no calcula puntajes y no redacta respuestas propias (PRD, sección 4).

## Qué tiene que hacer OpenClaw con cada mensaje

1. Recibir el mensaje de WhatsApp (Baileys).
2. Llamar al motor:

```
POST https://<tu-servicio>.up.railway.app/v1/mensajes
Authorization: Bearer <MOTOR_TOKEN>
Content-Type: application/json

{
  "telefono": "573001234567",          // número del remitente, con o sin 57
  "texto": "pues como 150 mil",        // texto tal cual lo escribió la persona
  "mensaje_id": "wamid.HBgM...",       // id del mensaje de WhatsApp (evita duplicados)
  "recibido_en": "2026-12-01T15:04:05Z",
  "tipo": "texto"                      // "audio", "imagen", "sticker", "documento" si no es texto
}
```

3. El motor responde:

```json
{ "mensajes": [ { "texto": "..." }, { "texto": "..." } ], "estado": "en_curso" }
```

4. Enviar cada `texto` de `mensajes`, en orden, **sin cambiar ni una palabra**. Son máximo 3 por respuesta (para cuidar el número frente a bloqueos de WhatsApp). Conviene dejar 1 segundo entre uno y otro.

5. Si el motor no responde (error o más de 15 segundos), enviar: "Dame un momento, ya te respondo 🙏" y reintentar **una vez** con el mismo `mensaje_id` (el motor no lo registra dos veces).

## Cómo conectarlo

La forma recomendada es un **plugin de herramientas** de OpenClaw con una sola herramienta, `clefi_mensaje`, que hace la llamada de arriba. Es el mismo patrón de un plugin propio contra un backend en Railway.

Si se usa el agente de OpenClaw con un modelo, su instrucción de sistema debe ser corta y estricta:

> Eres un canal de mensajería. Por cada mensaje que recibas, llama a la herramienta `clefi_mensaje` con el número del remitente, el texto exacto, el id del mensaje y el tipo. Responde a la persona exactamente con los textos que devuelve la herramienta, en el mismo orden, sin agregar, quitar ni cambiar nada. No respondas nada por tu cuenta.

Si OpenClaw permite reenviar mensajes directamente a un webhook (sin pasar por un modelo), es todavía mejor: más rápido, más barato y sin riesgo de que el modelo cambie el texto.

## Mensajes que inicia el motor (opcional)

Para que el equipo pueda enviar desde el panel los enlaces que quedaron pendientes, OpenClaw debe exponer una dirección que reciba:

```
POST <OPENCLAW_ENVIO_URL>
Authorization: Bearer <OPENCLAW_ENVIO_TOKEN>
{ "telefono": "573001234567", "mensajes": [ { "texto": "..." } ] }
```

y envíe esos textos por WhatsApp. Mientras no exista, el equipo puede copiar el enlace y enviarlo a mano.

## El QR del taller

Cada taller tiene un código (ejemplo `TALLER-BOG-0412`, en la tabla `talleres` de Supabase). El QR debe abrir WhatsApp con el mensaje precargado:

```
https://wa.me/57<NUMERO_DEL_AGENTE>?text=Hola%20Clefi%20TALLER-BOG-0412
```

Cualquier generador de QR sirve para convertir ese enlace en imagen.
