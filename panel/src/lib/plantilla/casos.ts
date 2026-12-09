// Tres casos fijos para la vista previa de la plantilla (PRD 10.1): 🟢, 🟡 con 3 detalles y 🔴.
import type { DatosResultado } from "./motor";
import { TRANSICION } from "./textosRuta";

export interface CasoPrueba {
  id: string;
  etiqueta: string;
  datos: DatosResultado;
}

const hoy = () => new Date();

export function casosPrueba(nombreDetalle: (id: string) => string): CasoPrueba[] {
  return [
    {
      id: "verde",
      etiqueta: "🟢 Listo para crédito",
      datos: {
        nombreCompleto: "MARÍA FERNANDA LÓPEZ",
        actividad: "🍲 Alimentos",
        proposito: "📦 Mercancía",
        detalleInversion: "Quiero comprar una nevera más grande para guardar más fruta.",
        banda: "verde",
        puntaje: 4.35,
        dimensiones: { costos: 5, historial: 4.5, estabilidad: 4.33, ingresos: 3.5, documentacion: 3.67, mora: 4 },
        detalles: [],
        capacidad: 1_275_000,
        aliadosAplica: ["Quipu", "Plurall"],
        siguientePaso: TRANSICION.ruta1,
        puntajeAnterior: 3.2,
        fecha: hoy(),
        taller: "BOG-1209",
        formador: "Ana Rodríguez",
      },
    },
    {
      id: "amarillo",
      etiqueta: "🟡 Acompañamiento, 3 detalles",
      datos: {
        nombreCompleto: "JOSÉ LUIS MARTÍNEZ",
        actividad: "🛍️ Comercio",
        proposito: "🔧 Herramientas",
        detalleInversion: "Comprar herramientas para el taller de motos.",
        banda: "amarillo",
        puntaje: 3.1,
        dimensiones: { costos: 3, historial: 4, estabilidad: 2.67, ingresos: 2.5, documentacion: 2.33, mora: 3 },
        detalles: ["soportes", "rut", "referencias"].map(nombreDetalle),
        capacidad: 450_000,
        aliadosAplica: [],
        siguientePaso: TRANSICION.ruta2,
        puntajeAnterior: null,
        fecha: hoy(),
        taller: "MED-0412",
        formador: "Carlos Gómez",
      },
    },
    {
      id: "rojo",
      etiqueta: "🔴 No apto actualmente",
      datos: {
        nombreCompleto: "LUZ MARINA CASTRO",
        actividad: null,
        proposito: null,
        detalleInversion: null,
        banda: "rojo",
        puntaje: 2.05,
        dimensiones: { costos: 1, historial: 1, estabilidad: 3, ingresos: 2, documentacion: 3, mora: 4 },
        detalles: ["margen", "deuda_atrasada", "soportes", "pagos_digitales"].map(nombreDetalle),
        capacidad: 90_000,
        aliadosAplica: [],
        siguientePaso: TRANSICION.cierre,
        puntajeAnterior: 2.4,
        fecha: hoy(),
        taller: null,
        formador: null,
      },
    },
  ];
}
