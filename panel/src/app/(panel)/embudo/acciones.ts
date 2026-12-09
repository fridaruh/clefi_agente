"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirEquipo } from "@/lib/sesion";
import { llamarMotor } from "@/lib/motor";
import { hoyBogota } from "@/lib/formato";

export interface ResultadoAccion {
  ok: boolean;
  mensaje: string;
}

const esquemaEtapa = z.object({
  participante_id: z.string().uuid(),
  aliado_id: z.string().min(1).max(60),
  etapa: z.enum(["postulo", "aprobado", "rechazado", "pagando"]),
  fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  nota: z.string().max(500).optional(),
});

function refrescar(participanteId: string) {
  revalidatePath("/embudo");
  revalidatePath("/beneficiarios");
  revalidatePath(`/beneficiarios/${participanteId}`);
}

/** Registrar etapa (PRD 7.3). Solo admin y analista; la política de la base también lo exige. */
export async function registrarEtapa(_previo: ResultadoAccion | null, datos: FormData): Promise<ResultadoAccion> {
  const { userId, rol, supabase } = await exigirEquipo();
  if (rol !== "admin" && rol !== "analista") return { ok: false, mensaje: "Tu rol no permite registrar etapas." };

  const analizado = esquemaEtapa.safeParse({
    participante_id: datos.get("participante_id"),
    aliado_id: datos.get("aliado_id"),
    etapa: datos.get("etapa"),
    fecha: datos.get("fecha") || hoyBogota(),
    nota: (datos.get("nota") as string | null)?.trim() || undefined,
  });
  if (!analizado.success) return { ok: false, mensaje: "Revisa los datos: falta el aliado, la etapa o la fecha." };
  const d = analizado.data;

  const { error } = await supabase.from("seguimiento_credito").insert({
    participante_id: d.participante_id,
    aliado_id: d.aliado_id,
    etapa: d.etapa,
    fecha: d.fecha,
    nota: d.nota ?? null,
    registrado_por: userId,
    fuente: "manual",
  });
  if (error) return { ok: false, mensaje: "No se pudo guardar el registro. Intenta de nuevo." };

  refrescar(d.participante_id);
  return { ok: true, mensaje: "Etapa registrada." };
}

/** Enviar enlace pendiente (PRD 7.3): solo si el aliado ya tiene URL. El envío lo hace el motor. */
export async function enviarEnlacePendiente(envioId: string, participanteId: string): Promise<ResultadoAccion> {
  const { rol, supabase } = await exigirEquipo();
  if (rol !== "admin" && rol !== "analista") return { ok: false, mensaje: "Tu rol no permite enviar enlaces." };
  if (!z.string().uuid().safeParse(envioId).success) return { ok: false, mensaje: "Envío no válido." };

  const { data: envio } = await supabase
    .from("envios_enlace")
    .select("id, estado, participante_id, aliados(url)")
    .eq("id", envioId)
    .maybeSingle();
  if (!envio) return { ok: false, mensaje: "No se encontró el envío pendiente." };
  if (envio.estado !== "enlace_pendiente") return { ok: false, mensaje: "Este enlace ya fue enviado." };
  const aliado = Array.isArray(envio.aliados) ? envio.aliados[0] : envio.aliados;
  if (!aliado?.url) return { ok: false, mensaje: "El aliado todavía no tiene enlace. Cárgalo primero en la configuración." };

  const r = await llamarMotor(`/v1/panel/enlaces/${encodeURIComponent(envioId)}/enviar`);
  if (!r.ok) return { ok: false, mensaje: `No se pudo enviar: ${r.error}` };

  refrescar(participanteId);
  return { ok: true, mensaje: "Enlace enviado por WhatsApp." };
}
