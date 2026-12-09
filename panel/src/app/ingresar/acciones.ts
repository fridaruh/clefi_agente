"use server";
import { headers } from "next/headers";
import { crearClienteServidor } from "@/lib/supabase/server";

export type EstadoIngreso = { ok?: boolean; error?: string };

/**
 * Envía el enlace mágico. shouldCreateUser: false para que un correo desconocido
 * no cree cuenta (PRD 6.7 capa 3). La respuesta es la misma exista o no el correo.
 */
export async function enviarEnlace(_previo: EstadoIngreso, datos: FormData): Promise<EstadoIngreso> {
  const correo = String(datos.get("correo") ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) return { error: "Escribe un correo válido." };
  const h = await headers();
  const origen = h.get("origin") ?? `https://${h.get("host")}`;
  const supabase = await crearClienteServidor();
  const { error } = await supabase.auth.signInWithOtp({
    email: correo,
    options: { shouldCreateUser: false, emailRedirectTo: `${origen}/auth/confirmar` },
  });
  if (error && error.status === 429) return { error: "Pediste muchos enlaces seguidos. Espera un minuto e intenta de nuevo." };
  return { ok: true };
}
