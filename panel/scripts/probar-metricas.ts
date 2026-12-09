// Prueba rápida de las métricas puras. Ejecutar con: npx -y tsx scripts/probar-metricas.ts
import assert from "node:assert/strict";
import {
  agruparRazonesNo, bloquesACsv, calcularMovilidad, codigoRazonNo, conteoAcumuladoEtapas, conversionEnlace,
  distribucionSemaforo, mesBogota, pasoEtapas, resumenDiagnosticos, tendenciaMensual, type FilaMovilidad,
} from "../src/lib/metricas";

const fila = (id: string, bi: FilaMovilidad["banda_inicial"], pi: number, ba: FilaMovilidad["banda_actual"], pa: number, v: number): FilaMovilidad => ({
  participante_id: id, banda_inicial: bi, puntaje_inicial: pi, banda_actual: ba, puntaje_actual: pa, versiones: v,
});

// Criterio de aceptación 3: amarillo a verde, amarillo a amarillo, amarillo sin repetir.
const tres = [fila("a", "amarillo", 3, "verde", 4.2, 2), fila("b", "amarillo", 3, "amarillo", 3.4, 2), fila("c", "amarillo", 3.1, "amarillo", 3.1, 1)];
const r = calcularMovilidad(tres);
assert.equal(r.movilidad, 0.5);
assert.equal(Math.round((r.repeticion ?? 0) * 100), 67);
assert.equal(r.empezaronAmarillo, 3);
assert.equal(r.repitieron, 2);
assert.ok(Math.abs((r.cambioMedioPuntaje ?? 0) - 0.8) < 1e-9); // (1,2 + 0,4) / 2
assert.equal(calcularMovilidad([]).movilidad, null);
// Quien empezó en verde no entra en ninguna base.
assert.equal(calcularMovilidad([fila("d", "verde", 4, "verde", 4.5, 3)]).empezaronAmarillo, 0);

// Tendencia mensual
const t = tendenciaMensual(tres, new Map([["a", "2026-11"], ["b", "2026-11"], ["c", "2026-11"]]));
assert.deepEqual(t, [{ mes: "2026-11", base: 2, verdes: 1, movilidad: 0.5 }]);
assert.equal(mesBogota("2026-12-01T03:00:00Z"), "2026-11"); // 22:00 del 30 de noviembre en Bogotá

// Embudo: Ruta 2 salta la etapa 3
const emb = [
  { etapa_orden: 5, aplica_a_aliado: true }, // verde que va a solicitar
  { etapa_orden: 4, aplica_a_aliado: false }, // amarillo por Ruta 2 con enlace
  { etapa_orden: 2, aplica_a_aliado: false },
  { etapa_orden: 3, aplica_a_aliado: true },
];
assert.deepEqual(conteoAcumuladoEtapas(emb), [4, 4, 2, 2, 1, 0, 0, 0]);
const pasos = pasoEtapas(emb, Array.from({ length: 8 }, (_, i) => ({ orden: i + 1, nombre: `E${i + 1}` })));
assert.equal(pasos[3].paso, 2 / 3); // etapa 4: 2 / (2 que llegaron a la 3 + 1 que la saltó)

// Conversión enlace a intención
const c = conversionEnlace([
  { participante_id: "p1", estado: "enviado", intencion: "si", razon_no: null },
  { participante_id: "p2", estado: "enviado", intencion: "no", razon_no: "cuota" },
  { participante_id: "p3", estado: "enviado", intencion: null, razon_no: null },
  { participante_id: "p4", estado: "enlace_pendiente", intencion: null, razon_no: null },
]);
assert.equal(c.conversion, 1 / 3);
assert.equal(c.pendientes, 1);
assert.equal(c.sinRespuesta, 1);

// Razones
assert.equal(codigoRazonNo("otra: no tengo tiempo"), "otra");
assert.equal(codigoRazonNo(null), "sin_razon");
assert.deepEqual(agruparRazonesNo([
  { participante_id: "p2", estado: "enviado", intencion: "no", razon_no: "cuota" },
  { participante_id: "p5", estado: "enviado", intencion: "no", razon_no: "cuota" },
  { participante_id: "p6", estado: "enviado", intencion: "no", razon_no: "otra: x" },
]), [{ codigo: "cuota", n: 2 }, { codigo: "otra", n: 1 }]);

// Semáforo
const s = distribucionSemaforo([{ banda: "verde", grupo: "A" }, { banda: "rojo", grupo: "A" }, { banda: null, grupo: "B" }]);
assert.deepEqual(s.grupos, [{ grupo: "A", verde: 1, amarillo: 0, rojo: 1, total: 2 }]);

// Diagnósticos
const d = resumenDiagnosticos([
  { estado: "completo", consentimiento: true, pregunta_actual: "fin", creado_en: "2026-12-01T10:00:00Z", completado_en: "2026-12-01T10:12:00Z" },
  { estado: "abandonado", consentimiento: true, pregunta_actual: "3020", creado_en: "2026-12-01T10:00:00Z", completado_en: null },
]);
assert.equal(d.minutosMedio, 12);
assert.equal(d.tasaCompletado, 0.5);
assert.deepEqual(d.abandonoPorPregunta, [{ pregunta: "3020", n: 1 }]);

// CSV
const csv = bloquesACsv([{ titulo: "Prueba", columnas: ["a", "b"], filas: [["x;y", 1.5], ["=1+1", null]] }]);
assert.ok(csv.startsWith("﻿"));
assert.ok(csv.includes('"x;y";1,5'));
assert.ok(csv.includes("'=1+1;"));

console.log("Métricas: todas las pruebas pasaron");
