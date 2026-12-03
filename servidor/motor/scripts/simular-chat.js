// Simulador de chat en la terminal: prueba la conversación sin WhatsApp ni OpenClaw.
// Uso: npm run simular            (datos en memoria; usa Ollama si hay OLLAMA_API_KEY en .env)
//      npm run simular -- 3001112233   (otro número)
import readline from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { config } from '../src/config.js';
import { crearMotor } from '../src/flujo/motor.js';
import { crearAlmacenMemoria } from '../src/almacen/memoria.js';
import { crearModelo, modeloNulo } from '../src/interpretacion/modelo.js';

const telefono = process.argv[2] || '3001234567';
const almacen = crearAlmacenMemoria({ talleres: [{ codigo_qr: 'TALLER-BOG-0412', formador: 'Formador de prueba', lider: 'Líder de prueba' }] });
const modelo = config.modelo.llave ? crearModelo() : modeloNulo;
const motor = crearMotor({ almacen, modelo, config });

console.log(`Simulador Clefi (${config.modelo.llave ? `modelo ${config.modelo.nombre}` : 'sin modelo: solo reglas'}). Escribe "salir" para terminar.`);
console.log('Tip: empieza con "Hola Clefi TALLER-BOG-0412" para simular la entrada por QR.\n');
const rl = readline.createInterface({ input: stdin, output: stdout });
let n = 0;
for (;;) {
  const texto = await rl.question('Tú: ');
  if (texto.trim().toLowerCase() === 'salir') break;
  const t0 = Date.now();
  const r = await motor.procesarMensaje({ telefono, texto, mensaje_id: `sim-${++n}` });
  for (const m of r.mensajes) console.log(`\nClefi: ${m.texto}\n`);
  console.log(`   (${Date.now() - t0} ms, estado: ${r.estado})\n`);
}
rl.close();
