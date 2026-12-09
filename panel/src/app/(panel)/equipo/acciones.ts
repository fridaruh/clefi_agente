"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { llamarMotor } from "@/lib/motor";
import { sesionAdmin, SIN_PERMISO, type ResultadoAccion } from "../agente/admin";
import type { Sesion } from "@/lib/sesion";

const RUTA = "/equipo";
const rol = z.enum(["admin", "analista", "formador"]);

const esquemaInvitar = z
  .object({
    nombre: z.string().trim().min(2, "Escribe el nombre de la persona.").max(120),
    correo: z.string().trim().toLowerCase().email("El correo no es válido.").max(200),
    rol,
    formador_nombre: z.string().trim().max(120).optional(),
  })
  .refine((d) => d.rol !== "formador" || Boolean(d.formador_nombre), {
    message: "Para el rol formador, escribe el nombre tal como aparece en los talleres.",
  });

/** Invitar: el motor crea el usuario en Supabase Auth y su fila en `equipo`. El motor no valida rol: se exige aquí. */
export async function invitarMiembro(entrada: z.input<typeof esquemaInvitar>): Promise<ResultadoAccion> {
  const s = await sesionAdmin();
  if (!s) return SIN_PERMISO;
  const p = esquemaInvitar.safeParse(entrada);
  if (!p.success) return { ok: false, mensaje: p.error.issues[0]?.message ?? "Revisa los datos." };
  const d = p.data;
  const { data: existe } = await s.supabase.from("equipo").select("user_id").ilike("correo", d.correo).maybeSingle();
  if (existe) return { ok: false, mensaje: "Ese correo ya está en el equipo." };
  const r = await llamarMotor("/v1/panel/equipo/invitar", {
    cuerpo: { correo: d.correo, nombre: d.nombre, rol: d.rol, formador_nombre: d.rol === "formador" ? d.formador_nombre : null },
  });
  if (!r.ok) return { ok: false, mensaje: `No se pudo enviar la invitación: ${r.error}` };
  revalidatePath(RUTA);
  return { ok: true, mensaje: `Invitación enviada a ${d.correo}. Le llegará un correo para entrar al panel.` };
}

async function adminsActivos(s: Sesion): Promise<string[]> {
  const { data } = await s.supabase.from("equipo").select("user_id").eq("rol", "admin").eq("activo", true);
  return ((data ?? []) as { user_id: string }[]).map((x) => x.user_id);
}

const esquemaRol = z
  .object({ user_id: z.string().uuid(), rol, formador_nombre: z.string().trim().max(120).optional() })
  .refine((d) => d.rol !== "formador" || Boolean(d.formador_nombre), {
    message: "Para el rol formador, escribe el nombre tal como aparece en los talleres.",
  });

export async function cambiarRol(entrada: z.input<typeof esquemaRol>): Promise<ResultadoAccion> {
  const s = await sesionAdmin();
  if (!s) return SIN_PERMISO;
  const p = esquemaRol.safeParse(entrada);
  if (!p.success) return { ok: false, mensaje: p.error.issues[0]?.message ?? "Revisa los datos." };
  const d = p.data;
  if (d.rol !== "admin") {
    const admins = await adminsActivos(s);
    if (admins.includes(d.user_id) && admins.length <= 1) {
      return { ok: false, mensaje: "Debe quedar al menos un administrador activo. Nombra a otra persona como admin primero." };
    }
  }
  const { error, count } = await s.supabase
    .from("equipo")
    .update({ rol: d.rol, formador_nombre: d.rol === "formador" ? d.formador_nombre : null }, { count: "exact" })
    .eq("user_id", d.user_id);
  if (error || !count) return { ok: false, mensaje: "No se pudo cambiar el rol." };
  revalidatePath(RUTA);
  return { ok: true, mensaje: "Rol actualizado." };
}

const esquemaActivo = z.object({ user_id: z.string().uuid(), activo: z.boolean() });

export async function cambiarActivo(entrada: z.input<typeof esquemaActivo>): Promise<ResultadoAccion> {
  const s = await sesionAdmin();
  if (!s) return SIN_PERMISO;
  const p = esquemaActivo.safeParse(entrada);
  if (!p.success) return { ok: false, mensaje: "Datos no válidos." };
  const d = p.data;
  if (!d.activo) {
    if (d.user_id === s.userId) return { ok: false, mensaje: "No puedes desactivarte a ti misma(o). Pide a otro administrador que lo haga." };
    const admins = await adminsActivos(s);
    if (admins.includes(d.user_id) && admins.length <= 1) return { ok: false, mensaje: "Debe quedar al menos un administrador activo." };
  }
  const { error, count } = await s.supabase.from("equipo").update({ activo: d.activo }, { count: "exact" }).eq("user_id", d.user_id);
  if (error || !count) return { ok: false, mensaje: "No se pudo guardar el cambio." };
  revalidatePath(RUTA);
  return { ok: true, mensaje: d.activo ? "La persona puede volver a entrar al panel." : "Acceso desactivado. Su sesión se cierra en su próxima acción en el panel." };
}
