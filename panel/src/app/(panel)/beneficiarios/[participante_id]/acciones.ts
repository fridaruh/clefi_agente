"use server";
import { z } from "zod";
import { exigirEquipo } from "@/lib/sesion";

/**
 * Revela el documento completo. Solo admin y analista. La función de la base deja
 * rastro en auditoria_config cada vez que se revela (PRD 12).
 */
export async function revelarDocumento(participanteId: string): Promise<{ ok: boolean; documento?: string; mensaje?: string }> {
  const { rol, supabase } = await exigirEquipo();
  if (rol !== "admin" && rol !== "analista") return { ok: false, mensaje: "Tu rol no permite ver el documento." };
  if (!z.string().uuid().safeParse(participanteId).success) return { ok: false, mensaje: "Persona no válida." };
  const { data, error } = await supabase.rpc("documento_participante", { p_id: participanteId, revelar: true });
  if (error || !data) return { ok: false, mensaje: "No se pudo mostrar el documento." };
  return { ok: true, documento: data as string };
}
