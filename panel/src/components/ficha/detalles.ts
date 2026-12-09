/**
 * Detalle -> pregunta que lo origina (copia de DETALLE_POR_PREGUNTA en
 * servidor/motor/src/catalogo/detalles.js, invertida). Los detalles que vienen de un
 * requisito de aliado (edad, capacidad, correo...) no tienen pregunta propia.
 */
const DETALLE_POR_PREGUNTA: Record<string, string> = {
  "3052": "margen",
  "3049": "deuda_atrasada",
  "3055": "tiempo",
  "3046": "lugar",
  "3064": "cambios",
  "3058": "soportes",
  "3053": "pagos_digitales",
  "3059": "referencias",
  "3057": "rut",
  "3056": "documento",
  "3065": "mora",
};

export const PREGUNTA_POR_DETALLE: Record<string, string> = Object.fromEntries(
  Object.entries(DETALLE_POR_PREGUNTA).map(([p, d]) => [d, p]),
);

export const PESTANAS = [
  { id: "resumen", nombre: "Resumen" },
  { id: "respuestas", nombre: "Respuestas" },
  { id: "evolucion", nombre: "Evolución" },
  { id: "aliados", nombre: "Aliados" },
  { id: "conversacion", nombre: "Conversación" },
] as const;

export type IdPestana = (typeof PESTANAS)[number]["id"];

export const ESTADO_VERSION: Record<string, string> = {
  completo: "Completo",
  abandonado: "Abandonado",
  en_curso: "En curso",
  sin_consentimiento: "Sin consentimiento",
};
