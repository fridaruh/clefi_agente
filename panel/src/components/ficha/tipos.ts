import type { ContenidoDetalle, Diagnostico, Resultado } from "@/types/db";

export type DiagnosticoFicha = Diagnostico;
export type ResultadoFicha = Resultado;
export type ContenidoFicha = Pick<ContenidoDetalle, "detalle_id" | "nombre_persona" | "que_es" | "por_que_importa" | "como_conseguirlo" | "enlace">;

export function nombreDetalle(mapa: Record<string, ContenidoFicha>, id: string): string {
  return mapa[id]?.nombre_persona ?? id.replace(/_/g, " ");
}
