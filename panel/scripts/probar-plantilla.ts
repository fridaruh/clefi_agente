// Pruebas de las funciones puras del módulo Control del agente.
// Ejecutar: npx -y tsx scripts/probar-plantilla.ts
import assert from "node:assert/strict";
import {
  renderizarPlantilla, validarPlantilla, construirVariables, mensajeContenido, esUrlHttps,
  pesosCO, decimalComa, fechaLargaBogota, nombrePila, textoCambio, largoCaracteres,
} from "../src/lib/plantilla/motor";
import { VARIABLES } from "../src/lib/plantilla/variables";
import { segmentosWhatsApp } from "../src/lib/plantilla/whatsapp";
import { casosPrueba } from "../src/lib/plantilla/casos";
import { siguientePasoPrevio } from "../src/lib/plantilla/textosRuta";
import { perfilDesde, faltantesDe, impactoCambio, grupoDe, type ReglaRequisito } from "../src/lib/requisitos";
import { resumenCostos, filaVigente, fijosProrrateados, proporcionConectado, diasDelMes } from "../src/lib/costos";

let n = 0;
function prueba(nombre: string, fn: () => void) {
  try { fn(); n++; console.log(`ok  ${nombre}`); }
  catch (e) { console.error(`FALLA  ${nombre}`); throw e; }
}

// ------------------------------------------------------------ plantilla
prueba("21 variables del contrato", () => {
  assert.deepEqual(VARIABLES.map((v) => v.nombre), [
    "nombre", "actividad", "proposito", "detalle_inversion", "semaforo", "puntaje",
    "dim_costos", "dim_historial", "dim_estabilidad", "dim_ingresos", "dim_documentacion", "dim_mora",
    "detalles", "n_detalles", "capacidad", "aliados_aplica", "siguiente_paso", "cambio_vs_anterior",
    "fecha", "taller", "formador",
  ]);
});

prueba("reemplazo con espacios internos; desconocidas quedan vacías", () => {
  assert.equal(renderizarPlantilla("Hola {{ nombre }} {{nombre}} {{otra}}", { nombre: "Ana" }), "Hola Ana Ana");
});

prueba("párrafos vacíos se eliminan y se colapsan saltos", () => {
  const t = "A {{nombre}}\r\n\r\n{{capacidad}}\n\n\n{{aliados_aplica}}\n  \nB\n\n\n\nC";
  assert.equal(renderizarPlantilla(t, { nombre: "Ana", capacidad: "", aliados_aplica: "" }), "A Ana\n\n  \nB\n\nC"); // "  \nB" no es un bloque vacío (contrato)
});

prueba("línea vacía dentro de un párrafo se conserva (solo bloques completos)", () => {
  assert.equal(renderizarPlantilla("X\n{{taller}}\nY", { taller: "" }), "X\n\nY");
});

prueba("validación: obligatorias, desconocidas, mal escritas y largo", () => {
  assert.deepEqual(validarPlantilla("{{nombre}} {{semaforo}} {{siguiente_paso}}"), []);
  const e = validarPlantilla("{{nombre}} {{puntos}} {{ nombre completo }} {{semaforo}");
  const tipos = e.map((x) => x.tipo).sort();
  assert.deepEqual(tipos, ["desconocida", "falta", "falta", "mal_escrita", "mal_escrita"]);
  const largo = "{{nombre}}{{semaforo}}{{siguiente_paso}}" + "x".repeat(4096);
  assert.ok(validarPlantilla(largo).some((x) => x.tipo === "largo"));
  const justo = "{{nombre}}{{semaforo}}{{siguiente_paso}}";
  assert.deepEqual(validarPlantilla(justo + "🟢".repeat(4096 - justo.length)), []);
  assert.equal(validarPlantilla("   ")[0].tipo, "vacia");
});

prueba("formatos", () => {
  assert.equal(decimalComa(4.1), "4,10");
  assert.equal(decimalComa(3), "3,00");
  assert.equal(pesosCO(150000), "$150.000");
  assert.equal(pesosCO(5000), "$5.000");
  assert.equal(pesosCO(1275000.4), "$1.275.000");
  assert.equal(fechaLargaBogota("2026-12-10T03:00:00Z"), "9 de diciembre de 2026");
  assert.equal(nombrePila("MARÍA JOSÉ PÉREZ"), "María");
  assert.equal(nombrePila("ÁNGELA"), "Ángela");
  assert.equal(nombrePila(null), "");
  assert.equal(textoCambio(3.2, 4.1), "Subiste de 3,20 a 4,10");
  assert.equal(textoCambio(4.1, 3.2), "Bajaste de 4,10 a 3,20");
  assert.equal(textoCambio(4.1, 4.1), "Te mantuviste en 4,10");
  assert.equal(textoCambio(null, 4.1), "");
  assert.equal(largoCaracteres("🟢a"), 2);
});

const nombreDetalle = (id: string) => ({ soportes: "Soportes de ventas", rut: "RUT", referencias: "Referencias" } as Record<string, string>)[id] ?? id;

prueba("construirVariables: capacidad solo con la casilla y textos fijos", () => {
  const [verde, amarillo] = casosPrueba(nombreDetalle);
  const v = construirVariables(verde.datos, { incluyeCapacidad: true });
  assert.equal(v.nombre, "María");
  assert.equal(v.semaforo, "🟢 Listo para crédito");
  assert.equal(v.puntaje, "4,35");
  assert.equal(v.capacidad, "💰 Lo que le queda a tu negocio en el mes (estimado): $1.275.000. Compáralo con tus registros y con las obligaciones que ya tienes.");
  assert.equal(v.aliados_aplica, "🤝 Tu perfil clasifica para crédito con Quipu y Plurall.");
  assert.equal(v.detalles, "✅ No encontramos detalles en rojo.");
  assert.equal(v.n_detalles, "0");
  assert.equal(v.cambio_vs_anterior, "Subiste de 3,20 a 4,35");
  assert.equal(construirVariables(verde.datos, { incluyeCapacidad: false }).capacidad, "");
  const a = construirVariables(amarillo.datos, { incluyeCapacidad: false });
  assert.equal(a.detalles, "📌 Soportes de ventas\n📌 RUT\n📌 Referencias");
  assert.equal(a.n_detalles, "3");
  assert.equal(a.semaforo, "🟡 Requiere acompañamiento");
  assert.equal(a.aliados_aplica, "");
  assert.equal(a.cambio_vs_anterior, "");
});

prueba("plantilla v1 sembrada se renderiza sin párrafos vacíos", () => {
  const v1 = "📊 *Tu diagnóstico de Bienestar Financiero*, {{nombre}}\n\n{{semaforo}}: {{puntaje}} de 5,00\n\n{{detalles}}\n\n{{aliados_aplica}}\n\n{{siguiente_paso}}";
  const [, amarillo] = casosPrueba(nombreDetalle);
  const t = renderizarPlantilla(v1, construirVariables(amarillo.datos, { incluyeCapacidad: false }));
  assert.ok(!t.includes("\n\n\n"));
  assert.ok(t.startsWith("📊 *Tu diagnóstico de Bienestar Financiero*, José\n\n🟡 Requiere acompañamiento: 3,10 de 5,00"));
});

prueba("mensaje de contenido Ruta 2", () => {
  assert.equal(mensajeContenido({ que_es: "", por_que_importa: " ", como_conseguirlo: "Paso a paso.", enlace: null }), "Paso a paso.");
  assert.equal(
    mensajeContenido({ que_es: "Qué.", por_que_importa: "Por qué.", como_conseguirlo: "Cómo.", enlace: "https://clefi.co/rut" }),
    "Qué. Por qué. Cómo.\n👉 Más información: https://clefi.co/rut",
  );
  assert.ok(esUrlHttps("https://clefi.co/x"));
  assert.ok(!esUrlHttps("http://clefi.co"));
  assert.ok(!esUrlHttps("https://"));
  assert.ok(!esUrlHttps("clefi.co"));
});

prueba("formato WhatsApp", () => {
  assert.deepEqual(segmentosWhatsApp("📊 *Hola*, _tú_ y ~no~"), [
    { texto: "📊 " }, { texto: "Hola", negrita: true }, { texto: ", " }, { texto: "tú", cursiva: true },
    { texto: " y " }, { texto: "no", tachado: true },
  ]);
  assert.deepEqual(segmentosWhatsApp("5 * 3 = 15"), [{ texto: "5 * 3 = 15" }]);
  assert.deepEqual(segmentosWhatsApp("*_ambos_*"), [{ texto: "ambos", negrita: true, cursiva: true }]);
});

prueba("siguiente paso: frases de transición", () => {
  const base = { nombrePila: "Ana", detalles: [] as string[], nombreDetalle };
  const q = { id: "quipu", nombre: "Quipu", url: null, faltantes: [] as string[] };
  assert.equal(siguientePasoPrevio({ ...base, banda: "verde", edad: 17, mejor: q }), "Ahora te cuento cómo seguimos 👇");
  assert.equal(siguientePasoPrevio({ ...base, banda: "rojo", edad: 30, mejor: null }), "Ahora te cuento cómo seguimos 👇");
  assert.equal(siguientePasoPrevio({ ...base, banda: "verde", edad: 30, mejor: q }), "Ahora te cuento cómo seguir con tu solicitud 👇");
  assert.equal(siguientePasoPrevio({ ...base, banda: "amarillo", edad: 30, detalles: ["rut"], mejor: q }), "Ahora te cuento qué podemos ajustar juntos 👇");
  assert.equal(siguientePasoPrevio({ ...base, banda: "amarillo", edad: 30, mejor: q }), "Ahora te cuento cómo seguir con tu solicitud 👇");
});

prueba("regex del contrato: dígitos permitidos y saltos con espacios", () => {
  assert.equal(renderizarPlantilla("{{ 1x }}|{{nombre}}", { nombre: "A" }), "|A");
  assert.ok(validarPlantilla("{{nombre}}{{semaforo}}{{siguiente_paso}}{{3abc}}").some((e) => e.tipo === "desconocida"));
  assert.equal(renderizarPlantilla("A\n \t\n{{taller}}\n\nB", { taller: "" }), "A\n\nB");
});

// ------------------------------------------------------------ requisitos (igual que dominio/aliados.js)
const REQ: ReglaRequisito[] = [
  ["quipu_edad", "edad", "3011", [], "edad_18"],
  ["quipu_medio_pago", "medio_pago", "3053", ["breb", "billetera", "las_3", "todas"], null],
  ["quipu_antiguedad", "antiguedad", "3055", ["6m_1a", "mas_1a"], null],
  ["quipu_lugar", "lugar", "3046", ["punto_fijo", "casa", "campo"], null],
  ["quipu_cambio_ubicacion", "cambio_ubicacion", "3064", ["no_cambio", "remoto", "cambie_poco"], null],
  ["quipu_capacidad", "capacidad", null, [], "capacidad_mayor_0"],
].map(([id, clave, pregunta_id, opciones_cumple, regla_especial], i) => ({
  id: id as string, aliado_id: "quipu", clave: clave as string, pregunta_id: pregunta_id as string | null,
  opciones_cumple: opciones_cumple as string[], regla_especial: regla_especial as string | null, orden: i + 1, activo: true,
}));
const PLURALL: ReglaRequisito[] = [
  ["tipo_documento", "3010", [], "tipo_documento_cc"], ["edad", "3011", [], "edad_18"], ["celular", null, [], "telefono_registrado"],
  ["correo", "3012", [], "correo_valido"], ["cuenta_bancaria", "3040", ["cuenta_bancaria", "los_dos", "todos"], null],
  ["ingresos", null, [], "ingresos_mayor_0"],
].map(([clave, pregunta_id, opciones_cumple, regla_especial], i) => ({
  id: `plurall_${clave}`, aliado_id: "plurall", clave: clave as string, pregunta_id: pregunta_id as string | null,
  opciones_cumple: opciones_cumple as string[], regla_especial: regla_especial as string | null, orden: i + 1, activo: true,
}));

const r = (pregunta_id: string, opcion_id: string | null, valor_numerico: number | string | null = null, valor_texto: string | null = null) =>
  ({ pregunta_id, opcion_id, valor_numerico, valor_texto });

prueba("requisitos: perfil y faltantes como el motor", () => {
  const perfil = perfilDesde({
    telefono: "3001234567",
    capacidad: "450000",
    respuestas: [r("3011", null, "34"), r("3053", "efectivo"), r("3055", "mas_1a"), r("3046", "calle"), r("3064", "NA"), r("3010", "CC"), r("3012", null, null, "a@b.co"), r("3040", "NA"), r("3050", null, 0), r("3051", null, 20000)],
  });
  assert.equal(perfil.edad, 34);
  assert.equal(perfil.capacidad, 450000);
  assert.deepEqual(faltantesDe(REQ, perfil), ["medio_pago", "lugar", "cambio_ubicacion"]);
  assert.deepEqual(faltantesDe(PLURALL, perfil), ["cuenta_bancaria"]);
  const sin = perfilDesde({ telefono: "", capacidad: null, respuestas: [r("3010", "CE"), r("3011", null, 17)] });
  assert.deepEqual(faltantesDe(PLURALL, sin), ["tipo_documento", "edad", "celular", "correo", "cuenta_bancaria", "ingresos"]);
  // Requisito inactivo no cuenta
  assert.deepEqual(faltantesDe(REQ.map((x) => (x.clave === "lugar" ? { ...x, activo: false } : x)), perfil), ["medio_pago", "cambio_ubicacion"]);
  assert.equal(grupoDe(0), 0); assert.equal(grupoDe(5), 3);
});

prueba("requisitos: impacto de un cambio", () => {
  const p1 = perfilDesde({ telefono: "1", capacidad: 1, respuestas: [r("3011", null, 30), r("3053", "efectivo"), r("3055", "mas_1a"), r("3046", "casa"), r("3064", "no_cambio")] });
  const p2 = perfilDesde({ telefono: "1", capacidad: 1, respuestas: [r("3011", null, 30), r("3053", "breb"), r("3055", "mas_1a"), r("3046", "casa"), r("3064", "no_cambio")] });
  const personas = [
    { diagnostico_id: "a", perfil: p1, nFaltantesActual: faltantesDe(REQ, p1).length },
    { diagnostico_id: "b", perfil: p2, nFaltantesActual: faltantesDe(REQ, p2).length },
  ];
  assert.equal(impactoCambio(personas, REQ).cambian, 0);
  const conEfectivo = REQ.map((x) => (x.clave === "medio_pago" ? { ...x, opciones_cumple: [...x.opciones_cumple, "efectivo"] } : x));
  assert.deepEqual(impactoCambio(personas, conEfectivo), { evaluadas: 2, cambian: 1, empiezanAAplicar: 1, dejanDeAplicar: 0, movimientos: { "1->0": 1 } });
});

// ------------------------------------------------------------ costos
const COSTOS = [
  { concepto: "Ollama Cloud", tipo: "usd_por_millon_entrada" as const, valor_usd: 1, vigente_desde: "2026-11-01" },
  { concepto: "Ollama Cloud", tipo: "usd_por_millon_entrada" as const, valor_usd: 2, vigente_desde: "2026-12-16" },
  { concepto: "Ollama Cloud", tipo: "usd_por_millon_salida" as const, valor_usd: 4, vigente_desde: "2026-11-01" },
  { concepto: "Railway", tipo: "fijo_mensual" as const, valor_usd: 31, vigente_desde: "2026-01-01" },
  { concepto: "Railway", tipo: "fijo_mensual" as const, valor_usd: 62, vigente_desde: "2027-01-01" },
];

prueba("costos: tarifas vigentes y prorrateo", () => {
  assert.equal(filaVigente(COSTOS, "Ollama Cloud", "usd_por_millon_entrada", "2026-12-15")?.valor_usd, 1);
  assert.equal(filaVigente(COSTOS, "Ollama Cloud", "usd_por_millon_entrada", "2026-12-16")?.valor_usd, 2);
  assert.equal(diasDelMes("2026-12"), 31);
  assert.equal(diasDelMes("2028-02"), 29);
  assert.equal(fijosProrrateados(COSTOS, "2026-12", "2026-12-10").total, 10);
  assert.equal(fijosProrrateados(COSTOS, "2026-12", "2027-03-01").total, 31);
  const res = resumenCostos({
    costos: COSTOS, mes: "2026-12", hoy: "2026-12-31", completos: 41, iniciados: 82,
    uso: [
      { dia: "2026-12-01T00:00:00", tokens_entrada: 1_000_000, tokens_salida: 500_000 }, // 1 + 2 = 3
      { dia: "2026-12-20T00:00:00", tokens_entrada: "2000000", tokens_salida: "0" }, // 4
    ],
  });
  assert.equal(res.variable, 7);
  assert.equal(res.fijos, 31);
  assert.equal(res.porUsuario, 38 / 41);
  assert.equal(res.porIniciado, 38 / 82);
  assert.equal(resumenCostos({ costos: [], uso: [], mes: "2026-12", hoy: "2026-12-31", completos: 0, iniciados: 0 }).porUsuario, null);
});

prueba("canal: proporción conectado", () => {
  const ahora = new Date("2026-12-09T12:00:00Z");
  const rev = [
    { revisado_en: "2026-12-09T11:00:00Z", conectado: true },
    { revisado_en: "2026-12-08T11:00:00Z", conectado: false },
    { revisado_en: "2026-11-01T11:00:00Z", conectado: false },
  ];
  assert.equal(proporcionConectado(rev, new Date(ahora.getTime() - 7 * 864e5)), 0.5);
  assert.equal(proporcionConectado([], ahora), null);
});

console.log(`\n${n} pruebas aprobadas.`);
