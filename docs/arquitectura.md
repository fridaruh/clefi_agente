# Agente de Bienestar Financiero de Clefi: por qué un agente y cómo funciona

*Documento para la dirección de Clefi. Noviembre 2026.*

## 1. Chatbot o agente: la diferencia en nuestra operación

Un **chatbot** sigue un guion fijo. Hace la pregunta 1, espera una respuesta de la lista, pasa a la pregunta 2. Si la persona responde algo fuera del guion, se traba o repite la pregunta.

Un **agente** entiende la conversación, decide qué hacer en cada momento y usa herramientas (calcular, consultar, guardar) para cumplir un objetivo: completar el diagnóstico y dejar a la persona con un siguiente paso claro.

**Ejemplo real.** Doña Marta tiene una tienda de barrio en Bucaramanga. El diagnóstico le pregunta cuánto vende al mes.

| | Chatbot | Agente |
|---|---|---|
| Doña Marta responde: *"Depende, en diciembre vendo el doble, el resto del año como 3 millones"* | No reconoce la respuesta. Muestra opciones: "a) menos de 1 millón b) 1 a 3 millones..." | Entiende que hay temporada alta, registra 3 millones como base y anota la estacionalidad para sus recomendaciones |
| Doña Marta pregunta a mitad del diagnóstico: *"¿Y qué es un CDT?"* | Repite la pregunta del diagnóstico | Explica qué es un CDT con palabras sencillas y regresa al punto donde iban |
| Doña Marta deja de responder y vuelve tres días después | Empieza de cero | Recuerda dónde quedaron y continúa |
| Al terminar | Muestra un puntaje | Calcula el puntaje, lo explica con ejemplos de su negocio y propone dos acciones concretas para el próximo mes |

Para nanoempresarias con poco tiempo, que escriben como hablan y mezclan temas, el agente completa más diagnósticos y deja mejores resultados.

## 2. Las seis piezas del agente

1. **Modelo.** El "cerebro" que lee y escribe. Lo contratamos a Ollama Cloud y podemos cambiarlo por otro sin rehacer el proyecto.
2. **Instrucciones.** El manual de trabajo: qué preguntas hacer, en qué orden, cómo se calculan los Puntos de Bienestar y qué temas evitar.
3. **Personalidad.** Cómo habla: cercana, paciente, con palabras colombianas cotidianas y sin tecnicismos financieros.
4. **Memoria.** Lo que recuerda de cada persona: en qué pregunta va, sus respuestas y su resultado, para retomar sin empezar de nuevo.
5. **Herramientas.** Acciones concretas que puede ejecutar: calcular el puntaje con la fórmula oficial de Clefi, consultar la guía de finanzas, guardar el resultado y avisar a una persona del equipo cuando haga falta.
6. **Canal.** WhatsApp, donde ya están nuestras usuarias. No tienen que descargar nada.

## 3. Cómo se conectan

```
   Nanoempresaria
        |
        |  escribe por WhatsApp
        v
  +--------------------------------------------------+
  |  SERVIDOR DE CLEFI (computadora rentada en       |
  |  Hostinger, encendida 24/7)                      |
  |                                                  |
  |   Conector de WhatsApp (Baileys)                 |
  |          |                                       |
  |          v                                       |
  |   Coordinador del agente (OpenClaw)              |
  |     - Instrucciones + Personalidad               |
  |     - Memoria de cada usuaria                    |
  |     - Herramientas:                              |
  |         calculadora de Puntos de Bienestar       |
  |         guía de finanzas Colombia                |
  |         registro de resultados                   |
  |         aviso al equipo Clefi                    |
  +--------------------------------------------------+
        |                         ^
        | pregunta qué responder  | respuesta redactada
        v                         |
  +--------------------------------------------------+
  |  MODELO DE IA (Ollama Cloud)                     |
  +--------------------------------------------------+
```

El puntaje lo calcula siempre la calculadora con la fórmula oficial. El modelo conversa y explica; los números salen de la herramienta.

## 4. Costos estimados para 500 usuarias al mes

Supuestos: cada diagnóstico tiene unos 25 intercambios de mensajes y la mitad de las usuarias vuelve una vez con dudas. Precios en dólares, consultados en noviembre de 2026.

| Concepto | Tipo | Costo mensual (USD) | Nota |
|---|---|---|---|
| Servidor Hostinger (plan KVM 2) | Fijo | 9 a 15 | 9 con pago a 24 meses; 15 al renovar |
| Plan Pro de Ollama Cloud | Fijo | 20 | Incluye 60 USD de uso del modelo cada mes |
| Línea celular colombiana dedicada | Fijo | 5 aprox. | Número exclusivo para el agente |
| Uso del modelo (500 usuarias) | Variable | 45 a 90 | Cubierto en su mayoría por los 60 incluidos; el excedente se paga aparte |
| Conexión a WhatsApp (Baileys) | Variable | 0 | Sin costo por mensaje |
| **Total estimado** | | **35 a 70** | Entre 0.07 y 0.14 USD por usuaria |

**Costo que no aparece en la tabla:** unas 4 horas semanales de una persona de Clefi para revisar conversaciones, atender casos que el agente escale y ajustar instrucciones.

Si crecemos a 2,000 usuarias al mes, el plan Max de Ollama (100 USD con 300 de uso incluido) mantiene el costo por usuaria en un rango similar.

## 5. Riesgos y cómo los mitigamos

| Riesgo | Qué podría pasar | Cómo lo mitigamos |
|---|---|---|
| **Bloqueo del número de WhatsApp** | Baileys es una conexión no oficial; WhatsApp puede suspender el número | Número dedicado, mensajes solo cuando la usuaria escribe primero, y plan B listo para migrar a la API oficial de WhatsApp Business (cobra por conversación) |
| **Respuestas incorrectas** | El modelo puede inventar un dato o explicar mal un concepto | El puntaje lo calcula la herramienta; las explicaciones se basan en la guía aprobada por Clefi; revisión semanal de una muestra de conversaciones |
| **Se percibe como asesoría financiera** | Una usuaria toma una decisión grande solo por lo que dijo el agente | Mensaje claro al inicio sobre el alcance educativo; ante temas delicados (deudas grandes, inversiones) el agente sugiere hablar con una persona |
| **Privacidad de datos** | Exposición de información financiera personal | Autorización explícita al inicio (Ley 1581 de 2012), guardar solo lo necesario, contraseñas fuera de los archivos del proyecto |
| **Costos mayores a lo previsto** | Conversaciones más largas de lo estimado | Alertas de consumo en Ollama, límite de mensajes por usuaria al día, revisión mensual del costo por diagnóstico |
| **Servidor caído** | El agente deja de responder | Reinicio automático, respaldos semanales y aviso al equipo si el agente no responde |
| **Dependencia de un proveedor** | Ollama sube precios o cambia condiciones | Las instrucciones y herramientas son nuestras; el modelo se puede cambiar por otro proveedor en días |

## Recomendación

Arrancar con un piloto de 50 usuarias durante un mes, medir cuántas completan el diagnóstico y cuánto cuesta cada uno, y con esos datos decidir el paso a 500.
