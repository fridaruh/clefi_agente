// Variables de la plantilla del resultado (PRD 10.1).
// Contrato compartido con el motor (servidor/motor/src/flujo/plantillaPublicada.js):
// la lista, los nombres y el formato de cada valor deben coincidir exactamente.

export const VARIABLES = [
  { nombre: "nombre", descripcion: "Nombre de pila de la persona, con mayúscula inicial" },
  { nombre: "actividad", descripcion: "Actividad del negocio (respuesta #3045)" },
  { nombre: "proposito", descripcion: "Para qué quiere el crédito (respuesta #3047)" },
  { nombre: "detalle_inversion", descripcion: "Qué quiere comprar o arreglar (respuesta #3048)" },
  { nombre: "semaforo", descripcion: "🟢 Listo para crédito, 🟡 Requiere acompañamiento o 🔴 No apto actualmente" },
  { nombre: "puntaje", descripcion: "Puntaje final de 1,00 a 5,00" },
  { nombre: "dim_costos", descripcion: "Puntos en capacidad de cubrir costos" },
  { nombre: "dim_historial", descripcion: "Puntos en historial y deudas" },
  { nombre: "dim_estabilidad", descripcion: "Puntos en estabilidad" },
  { nombre: "dim_ingresos", descripcion: "Puntos en demostración de ingresos" },
  { nombre: "dim_documentacion", descripcion: "Puntos en documentación" },
  { nombre: "dim_mora", descripcion: "Puntos en actitud ante la mora" },
  { nombre: "detalles", descripcion: "Lista de detalles en rojo, uno por línea con 📌" },
  { nombre: "n_detalles", descripcion: "Cantidad de detalles en rojo" },
  { nombre: "capacidad", descripcion: "Lo que le queda al negocio en el mes. Solo aparece si activas la casilla de capacidad" },
  { nombre: "aliados_aplica", descripcion: "Aliados para los que su perfil clasifica (vacío si ninguno)" },
  { nombre: "siguiente_paso", descripcion: "Frase de transición según la ruta (los mensajes de la ruta salen aparte)" },
  { nombre: "cambio_vs_anterior", descripcion: "Si repitió el diagnóstico: \"Subiste de 3,20 a 4,10\" (vacío la primera vez)" },
  { nombre: "fecha", descripcion: "Fecha del diagnóstico, por ejemplo \"9 de diciembre de 2026\"" },
  { nombre: "taller", descripcion: "Código del taller si llegó por QR (vacío si lo declaró o lo hizo por su cuenta)" },
  { nombre: "formador", descripcion: "Formador(a) del taller si llegó por QR (vacío en otro caso)" },
] as const;

export type NombreVariable = (typeof VARIABLES)[number]["nombre"];
export type ValoresPlantilla = Record<NombreVariable, string>;

export const NOMBRES_VARIABLES: ReadonlySet<string> = new Set(VARIABLES.map((v) => v.nombre));
export const VARIABLES_OBLIGATORIAS: readonly NombreVariable[] = ["nombre", "semaforo", "siguiente_paso"];
export const LIMITE_CARACTERES = 4096;

export function esVariable(n: string): n is NombreVariable {
  return NOMBRES_VARIABLES.has(n);
}
