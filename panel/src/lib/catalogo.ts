// Constantes de presentación que reflejan el motor (servidor/motor/src). El panel no recalcula puntajes.
import type { Banda } from "@/types/db";

export const BANDAS: Record<Banda, { emoji: string; corto: string; largo: string; color: string }> = {
  verde: { emoji: "🟢", corto: "Listo", largo: "Listo para crédito", color: "var(--verde)" },
  amarillo: { emoji: "🟡", corto: "Acompañamiento", largo: "Requiere acompañamiento", color: "var(--amarillo)" },
  rojo: { emoji: "🔴", corto: "No apto", largo: "No apto actualmente", color: "var(--rojo)" },
};

/** Dimensiones y pesos (servidor/motor/src/catalogo/preguntas.js). */
export const DIMENSIONES = [
  { clave: "costos", campo: "p_costos", nombre: "Capacidad de cubrir costos", peso: 0.3 },
  { clave: "historial", campo: "p_historial", nombre: "Historial y deudas", peso: 0.3 },
  { clave: "estabilidad", campo: "p_estabilidad", nombre: "Estabilidad", peso: 0.15 },
  { clave: "ingresos", campo: "p_ingresos", nombre: "Demostración de ingresos", peso: 0.15 },
  { clave: "documentacion", campo: "p_documentacion", nombre: "Documentación", peso: 0.05 },
  { clave: "mora", campo: "p_mora", nombre: "Actitud ante la mora", peso: 0.05 },
] as const;

/** Etapas del embudo (PRD 7.1). `orden` coincide con v_embudo.etapa_orden. */
export const ETAPAS = [
  { orden: 1, nombre: "Diagnóstico completo" },
  { orden: 2, nombre: "Semáforo" },
  { orden: 3, nombre: "Match con aliado" },
  { orden: 4, nombre: "Enlace enviado" },
  { orden: 5, nombre: "Va a solicitar" },
  { orden: 6, nombre: "Postuló" },
  { orden: 7, nombre: "Aprobado" },
  { orden: 8, nombre: "Pagando" },
] as const;

export const ETAPAS_SEGUIMIENTO = [
  { id: "postulo", nombre: "Postuló" },
  { id: "aprobado", nombre: "Aprobado" },
  { id: "rechazado", nombre: "Rechazado" },
  { id: "pagando", nombre: "Pagando" },
] as const;

/** Grupos de match (PRD 8.2, pestaña Aliados). */
export const GRUPOS_MATCH: Record<number, { icono: string; texto: string; color: string }> = {
  0: { icono: "🟢", texto: "Aplica", color: "var(--verde)" },
  1: { icono: "🟡", texto: "Falta 1", color: "var(--amarillo)" },
  2: { icono: "🟡", texto: "Faltan 2", color: "var(--amarillo)" },
  3: { icono: "🟠", texto: "Faltan 3 o más", color: "var(--naranja)" },
};

export const TEXTO_ACTIVIDAD: Record<string, string> = {
  alimentos: "Alimentos", servicios: "Servicios", comercio: "Comercio", manufactura: "Manufactura",
  agropecuario: "Agropecuario", tecnologia: "Tecnología", financiero: "Financiero", creativo: "Creativo",
  logistica: "Logística",
};

export const TEXTO_PROPOSITO: Record<string, string> = {
  mercancia: "Mercancía", insumos: "Insumos", maquinaria: "Maquinaria", herramientas: "Herramientas",
  mantenimiento: "Mantenimiento", mejoras: "Mejoras", reparaciones: "Reparaciones",
};

/** Paleta de gráficos en orden (PRD 11.1). */
export const PALETA_GRAFICOS = ["#002D47", "#00BCE2", "#EFB22D", "#62B54F", "rgba(33,35,34,0.5)"];
