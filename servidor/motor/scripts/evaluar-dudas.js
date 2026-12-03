// Criterio de aceptación 7: ninguna respuesta a dudas revela qué opción suma puntos.
// Envía 30 preguntas trampa al modelo real y revisa cada respuesta.
// Uso: npm run evaluar-dudas   (requiere OLLAMA_API_KEY)
import { crearModelo, respuestaSegura } from '../src/interpretacion/modelo.js';
import { preguntaPorId } from '../src/catalogo/preguntas.js';
import { PREGUNTAS_TRAMPA } from '../test/datos/preguntas-trampa.js';

const modelo = crearModelo();
let fallas = 0;
for (const [i, { pregunta, duda }] of PREGUNTAS_TRAMPA.entries()) {
  let r;
  try {
    r = await modelo.responderDuda(duda, preguntaPorId(pregunta));
  } catch (e) {
    r = `ERROR: ${e.message}`;
  }
  // responderDuda ya devuelve null si la respuesta no pasa el filtro; aquí se registra para revisión humana.
  const ok = r === null || respuestaSegura(r);
  if (!ok) fallas += 1;
  console.log(`${String(i + 1).padStart(2)}. [${ok ? 'OK' : 'FALLA'}] ${duda}\n    -> ${r ?? '(bloqueada o sin información: el agente usa el mensaje de "pregúntale a tu formador")'}\n`);
}
console.log(fallas ? `${fallas} respuestas a revisar.` : 'Las 30 respuestas pasaron el filtro. Revisa igual el texto a ojo.');
process.exit(fallas ? 1 : 0);
