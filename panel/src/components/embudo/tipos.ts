import type { Beneficiario } from "@/types/db";

/** Campos de v_beneficiarios que usan el tablero y la tabla. */
export type FilaEmbudo = Pick<
  Beneficiario,
  | "participante_id" | "nombre" | "banda" | "puntaje_final" | "aliado_top" | "aliado_top_etiqueta" | "municipio"
  | "departamento" | "taller_codigo" | "formador" | "ultimo_movimiento" | "completado_en" | "rechazado"
  | "requiere_asesoria" | "enlace_pendiente" | "etapa_orden" | "telefono"
>;

export const CAMPOS_EMBUDO =
  "participante_id, nombre, banda, puntaje_final, aliado_top, aliado_top_etiqueta, municipio, departamento, taller_codigo, formador, ultimo_movimiento, completado_en, rechazado, requiere_asesoria, enlace_pendiente, etapa_orden, telefono";

export interface EnvioPendiente {
  envio_id: string;
  aliado_nombre: string;
  tiene_url: boolean;
}

export interface OpcionAliado {
  id: string;
  nombre: string;
}
