// Genera el SQL de datos iniciales del panel a partir del código del motor,
// para que el comportamiento no cambie el día uno (PRD 6.5).
// Uso: node panel/scripts/generar-semilla-panel.mjs > salida.sql
import { DETALLES } from '../../servidor/motor/src/catalogo/detalles.js';
import { NOMBRE_REQUISITO } from '../../servidor/motor/src/catalogo/aliados.js';

const q = (v) => (v === null || v === undefined ? 'null' : `'${String(v).replace(/'/g, "''")}'`);
const j = (v) => `'${JSON.stringify(v).replace(/'/g, "''")}'::jsonb`;

// Traducción de las reglas de servidor/motor/src/dominio/aliados.js a filas.
const REQ = {
  quipu: [
    ['edad', '3011', [], 'edad_18'],
    ['medio_pago', '3053', ['breb', 'billetera', 'las_3', 'todas'], null],
    ['antiguedad', '3055', ['6m_1a', 'mas_1a'], null],
    ['lugar', '3046', ['punto_fijo', 'casa', 'campo'], null],
    ['cambio_ubicacion', '3064', ['no_cambio', 'remoto', 'cambie_poco'], null],
    ['capacidad', null, [], 'capacidad_mayor_0'],
  ],
  plurall: [
    ['tipo_documento', '3010', [], 'tipo_documento_cc'],
    ['edad', '3011', [], 'edad_18'],
    ['celular', null, [], 'telefono_registrado'],
    ['correo', '3012', [], 'correo_valido'],
    ['cuenta_bancaria', '3040', ['cuenta_bancaria', 'los_dos', 'todos'], null],
    ['ingresos', null, [], 'ingresos_mayor_0'],
    ['antiguedad', '3055', ['6m_1a', 'mas_1a'], null],
    ['cambio_ubicacion', '3064', ['no_cambio', 'remoto', 'cambie_poco'], null],
    ['capacidad', null, [], 'capacidad_mayor_0'],
  ],
};

const out = [];
out.push('-- Requisitos de aliados (mismo orden y reglas que dominio/aliados.js)');
out.push('insert into public.requisitos_aliado (id, aliado_id, clave, nombre_persona, pregunta_id, opciones_cumple, regla_especial, orden, activo) values');
const filas = [];
for (const [aliado, reqs] of Object.entries(REQ)) {
  reqs.forEach(([clave, preg, ops, regla], i) => {
    filas.push(`  (${q(`${aliado}_${clave}`)}, ${q(aliado)}, ${q(clave)}, ${q(NOMBRE_REQUISITO[clave])}, ${q(preg)}, ${j(ops)}, ${q(regla)}, ${i + 1}, true)`);
  });
}
out.push(filas.join(',\n') + '\non conflict (id) do nothing;\n');

out.push('-- Contenidos por detalle. El texto que hoy envía el agente va completo en como_conseguirlo;');
out.push('-- que_es y por_que_importa quedan vacíos para que el equipo los complete desde el panel.');
out.push('insert into public.contenidos_detalle (detalle_id, nombre_persona, que_es, por_que_importa, como_conseguirlo, enlace, activo) values');
out.push(Object.entries(DETALLES).map(([id, d]) =>
  `  (${q(id)}, ${q(d.nombre)}, '', '', ${q(d.explicacion)}, ${q(d.enlace)}, true)`).join(',\n') + '\non conflict (detalle_id) do nothing;\n');

const plantilla = [
  '📊 *Tu diagnóstico de Bienestar Financiero*, {{nombre}}',
  '🏪 Actividad del negocio: {{actividad}}\n🎯 Para qué quieres el crédito: {{proposito}}',
  '{{semaforo}}: {{puntaje}} de 5,00',
  'Tus puntos por tema (de 1 a 5):\n• Capacidad de cubrir costos: {{dim_costos}}\n• Historial y deudas: {{dim_historial}}\n• Estabilidad: {{dim_estabilidad}}\n• Demostración de ingresos: {{dim_ingresos}}\n• Documentación: {{dim_documentacion}}\n• Actitud ante la mora: {{dim_mora}}',
  '{{detalles}}',
  '{{aliados_aplica}}',
  '{{siguiente_paso}}',
].join('\n\n');
out.push('-- Plantilla v1 en borrador: replica el mensaje mínimo actual (flujo/plantillaResultado.js).');
out.push('-- Mientras no haya una plantilla publicada, el motor sigue usando el mensaje del código.');
out.push(`insert into public.plantillas_resultado (version, estado, cuerpo_texto, incluye_capacidad) values (1, 'borrador', ${q(plantilla)}, false)\non conflict (version) do nothing;\n`);

out.push('-- Costos de referencia en cero hasta definir tarifas (pendiente PS3)');
out.push(`insert into public.costos_config (concepto, tipo, valor_usd) values
  ('Ollama Cloud', 'fijo_mensual', 0), ('Railway', 'fijo_mensual', 0),
  ('VPS Hostinger', 'fijo_mensual', 0), ('Supabase', 'fijo_mensual', 0);`);
console.log(out.join('\n'));
