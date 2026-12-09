import { Encabezado } from "@/components/ui/Encabezado";
import { InvitarMiembro, TablaEquipo } from "@/components/equipo/Equipo";
import { exigirRol } from "@/lib/sesion";
import type { MiembroEquipo } from "@/types/db";

export const metadata = { title: "Equipo" };

export default async function PaginaEquipo() {
  const { supabase, userId } = await exigirRol(["admin"]);
  const [{ data: miembros }, { data: talleres }] = await Promise.all([
    supabase.from("equipo").select("*").order("activo", { ascending: false }).order("nombre"),
    supabase.from("talleres").select("formador").not("formador", "is", null),
  ]);
  const formadores = [...new Set(((talleres ?? []) as { formador: string }[]).map((t) => t.formador.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, "es"));

  return (
    <>
      <Encabezado titulo="Equipo" subtitulo="Quién puede entrar al panel y qué puede ver. Solo entra quien recibe una invitación." />
      <div className="space-y-6">
        <InvitarMiembro formadores={formadores} />
        <TablaEquipo miembros={(miembros ?? []) as MiembroEquipo[]} yo={userId} />
      </div>
    </>
  );
}
