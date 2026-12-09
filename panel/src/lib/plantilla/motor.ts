// Motor de variables y validación de la plantilla del resultado (PRD 10.1).
// Funciones puras, sin dependencias de Next ni de Supabase, para poder probarlas
// con `npx -y tsx scripts/probar-plantilla.ts`.
//
// CONTRATO con servidor/motor/src/flujo/plantillaPublicada.js (debe coincidir exacto):
//  1. Saltos de línea: "\r\n" y "\r" se normalizan a "\n" antes de todo.
//  2. Variable: /\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g en una sola pasada. Se reemplaza por su valor;
//     una variable desconocida se reemplaza por "" (igual que el motor; la validación impide publicarla).
//  3. Párrafos: el texto se parte con /\n[ \t]*\n/; se eliminan los bloques cuyo trim() es "";
//     se unen con "\n\n".
//  4. Se colapsan 3 o más saltos seguidos a 2 (/\n{3,}/g -> "\n\n") y se aplica trim() final.

import type { Banda } from "@/types/db";
import {
  LIMITE_CARACTERES,
  NOMBRES_VARIABLES,
  VARIABLES_OBLIGATORIAS,
  type NombreVariable,
  type ValoresPlantilla,
} from "./variables";

export const PATRON_VARIABLE = /\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g;

export function normalizarSaltos(texto: string): string {
  return texto.replace(/\r\n?/g, "\n");
}

/** Reemplaza variables y limpia párrafos vacíos (pasos 1 a 4 del contrato). */
export function renderizarPlantilla(cuerpo: string, valores: Partial<ValoresPlantilla>): string {
  const reemplazado = normalizarSaltos(cuerpo).replace(PATRON_VARIABLE, (_completo, nombre: string) =>
    NOMBRES_VARIABLES.has(nombre) ? (valores[nombre as NombreVariable] ?? "") : "",
  );
  return reemplazado
    .split(/\n[ \t]*\n/)
    .filter((p) => p.trim() !== "")
    .join("\n\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Largo en caracteres tal como lo cuenta Postgres (char_length): un emoji simple cuenta 1. */
export function largoCaracteres(texto: string): number {
  return Array.from(texto).length;
}

export interface ErrorPlantilla {
  tipo: "desconocida" | "mal_escrita" | "largo" | "falta" | "vacia";
  mensaje: string;
}

/** Variables usadas en el texto (en orden de aparición, sin repetir). */
export function variablesUsadas(cuerpo: string): string[] {
  const vistas = new Set<string>();
  for (const m of normalizarSaltos(cuerpo).matchAll(PATRON_VARIABLE)) vistas.add(m[1]);
  return [...vistas];
}

/**
 * Validación para publicar: sin variables desconocidas ni mal escritas, máximo 4.096
 * caracteres en el texto crudo y con {{nombre}}, {{semaforo}} y {{siguiente_paso}}.
 */
export function validarPlantilla(cuerpo: string): ErrorPlantilla[] {
  const texto = normalizarSaltos(cuerpo);
  const errores: ErrorPlantilla[] = [];
  if (texto.trim() === "") {
    return [{ tipo: "vacia", mensaje: "La plantilla está vacía. Escribe el mensaje que recibirá la persona." }];
  }

  const usadas = variablesUsadas(texto);
  for (const v of usadas) {
    if (!NOMBRES_VARIABLES.has(v)) {
      errores.push({
        tipo: "desconocida",
        mensaje: `La variable {{${v}}} no existe. Revisa cómo está escrita o elígela de la lista de variables.`,
      });
    }
  }

  // Llaves que no forman una variable válida: "{{ nombre completo }}", "{{nombre}" o "{{" suelto.
  const sinValidas = texto.replace(PATRON_VARIABLE, "");
  const malas = sinValidas.match(/\{\{[^{}\n]{0,40}\}?\}?|\}\}/g) ?? [];
  for (const m of new Set(malas)) {
    errores.push({
      tipo: "mal_escrita",
      mensaje: `Hay llaves que no forman una variable válida: "${m}". Las variables se escriben así: {{nombre}}.`,
    });
  }

  const largo = largoCaracteres(texto);
  if (largo > LIMITE_CARACTERES) {
    errores.push({
      tipo: "largo",
      mensaje: `El texto tiene ${largo.toLocaleString("es-CO")} caracteres y WhatsApp permite máximo ${LIMITE_CARACTERES.toLocaleString("es-CO")}. Acórtalo un poco.`,
    });
  }

  for (const o of VARIABLES_OBLIGATORIAS) {
    if (!usadas.includes(o)) {
      errores.push({ tipo: "falta", mensaje: `Falta la variable obligatoria {{${o}}}.` });
    }
  }
  return errores;
}

// ----------------------------------------------------------------------------- formatos

const MESES = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

/** 4.1 -> "4,10". null o no numérico -> "". */
export function decimalComa(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(Number(n))) return "";
  return Number(n).toFixed(2).replace(".", ",");
}

/** 150000 -> "$150.000" (mismo formato que formatoPesos del motor; agrupación manual sin depender del ICU). */
export function pesosCO(n: number): string {
  const r = Math.round(n);
  const signo = r < 0 ? "-" : "";
  return `${signo}$${String(Math.abs(r)).replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;
}

/** Fecha en America/Bogota: "9 de diciembre de 2026". */
export function fechaLargaBogota(f: Date | string): string {
  const d = typeof f === "string" ? new Date(f) : f;
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Bogota", year: "numeric", month: "numeric", day: "numeric",
  }).formatToParts(d);
  const val = (t: string) => Number(partes.find((p) => p.type === t)?.value);
  return `${val("day")} de ${MESES[val("month") - 1]} de ${val("year")}`;
}

/**
 * "MARÍA JOSÉ PÉREZ" -> "María". Igual que nombrePila() del motor (flujo/plantillaResultado.js):
 * primera palabra separada por espacio, primera letra tal cual y el resto en minúscula.
 * El motor guarda el nombre en mayúsculas, así que la primera letra queda en mayúscula.
 */
export function nombrePila(nombreCompleto: string | null | undefined): string {
  const primero = String(nombreCompleto || "").split(" ")[0] || "";
  return primero.charAt(0) + primero.slice(1).toLowerCase();
}

export const SEMAFORO: Record<Banda, string> = {
  verde: "🟢 Listo para crédito",
  amarillo: "🟡 Requiere acompañamiento",
  rojo: "🔴 No apto actualmente",
};

export const SIN_DETALLES = "✅ No encontramos detalles en rojo.";

export function textoCapacidad(capacidad: number): string {
  return `💰 Lo que le queda a tu negocio en el mes (estimado): ${pesosCO(capacidad)}. Compáralo con tus registros y con las obligaciones que ya tienes.`;
}

export function textoAliados(nombres: string[]): string {
  return nombres.length ? `🤝 Tu perfil clasifica para crédito con ${nombres.join(" y ")}.` : "";
}

/** Compara con el puntaje de la versión completa anterior (redondeados a 2 decimales). */
export function textoCambio(anterior: number | null | undefined, actual: number): string {
  if (anterior === null || anterior === undefined || !Number.isFinite(Number(anterior))) return "";
  const a = Math.round(Number(anterior) * 100);
  const b = Math.round(actual * 100);
  if (b > a) return `Subiste de ${decimalComa(anterior)} a ${decimalComa(actual)}`;
  if (b < a) return `Bajaste de ${decimalComa(anterior)} a ${decimalComa(actual)}`;
  return `Te mantuviste en ${decimalComa(actual)}`;
}

// ----------------------------------------------------------------------------- variables

export interface DatosResultado {
  nombreCompleto: string | null;
  /** Texto de la opción elegida en #3045; null si no hay dato. */
  actividad: string | null;
  /** Texto de la opción elegida en #3047; null si no hay dato. */
  proposito: string | null;
  /** Texto libre de #3048. */
  detalleInversion: string | null;
  banda: Banda;
  puntaje: number;
  dimensiones: {
    costos: number | null; historial: number | null; estabilidad: number | null;
    ingresos: number | null; documentacion: number | null; mora: number | null;
  };
  /** Nombres para la persona de cada detalle en rojo, en orden. */
  detalles: string[];
  capacidad: number | null;
  /** Nombres de los aliados con 0 faltantes, en orden de prioridad. */
  aliadosAplica: string[];
  siguientePaso: string;
  /** Puntaje final de la versión completa anterior; null si es la primera. */
  puntajeAnterior: number | null;
  fecha: Date | string;
  taller: string | null;
  formador: string | null;
}

export function construirVariables(d: DatosResultado, opciones: { incluyeCapacidad: boolean }): ValoresPlantilla {
  return {
    nombre: nombrePila(d.nombreCompleto),
    actividad: d.actividad?.trim() || "Sin dato",
    proposito: d.proposito?.trim() || "Sin dato",
    detalle_inversion: d.detalleInversion?.trim() || "",
    semaforo: SEMAFORO[d.banda],
    puntaje: decimalComa(d.puntaje),
    dim_costos: decimalComa(d.dimensiones.costos),
    dim_historial: decimalComa(d.dimensiones.historial),
    dim_estabilidad: decimalComa(d.dimensiones.estabilidad),
    dim_ingresos: decimalComa(d.dimensiones.ingresos),
    dim_documentacion: decimalComa(d.dimensiones.documentacion),
    dim_mora: decimalComa(d.dimensiones.mora),
    detalles: d.detalles.length ? d.detalles.map((n) => `📌 ${n}`).join("\n") : SIN_DETALLES,
    n_detalles: String(d.detalles.length),
    capacidad:
      opciones.incluyeCapacidad && typeof d.capacidad === "number" && Number.isFinite(d.capacidad)
        ? textoCapacidad(d.capacidad)
        : "",
    aliados_aplica: textoAliados(d.aliadosAplica),
    siguiente_paso: d.siguientePaso,
    cambio_vs_anterior: textoCambio(d.puntajeAnterior, d.puntaje),
    fecha: fechaLargaBogota(d.fecha),
    taller: d.taller?.trim() || "",
    formador: d.formador?.trim() || "",
  };
}

// ----------------------------------------------------------------------------- contenidos por detalle

/**
 * Mensaje de la Ruta 2 para un detalle (mismo criterio que usará el motor):
 * [que_es, por_que_importa, como_conseguirlo] con trim(), sin los vacíos, unidos con un espacio;
 * si hay enlace (trim() no vacío), se agrega "\n👉 Más información: <enlace>".
 */
export function mensajeContenido(c: {
  que_es: string | null; por_que_importa: string | null; como_conseguirlo: string | null; enlace: string | null;
}): string {
  const cuerpo = [c.que_es, c.por_que_importa, c.como_conseguirlo]
    .map((t) => (t ?? "").trim())
    .filter(Boolean)
    .join(" ");
  const enlace = (c.enlace ?? "").trim();
  return enlace ? `${cuerpo}\n👉 Más información: ${enlace}` : cuerpo;
}

/** Enlace válido para contenidos y aliados: URL https bien formada. */
export function esUrlHttps(texto: string): boolean {
  if (!/^https:\/\//i.test(texto)) return false;
  try {
    const u = new URL(texto);
    return u.protocol === "https:" && Boolean(u.hostname) && u.hostname.includes(".");
  } catch {
    return false;
  }
}
