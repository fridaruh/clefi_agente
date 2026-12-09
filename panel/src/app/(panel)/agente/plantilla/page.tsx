import { Encabezado } from "@/components/ui/Encabezado";
import { SubNavAgente } from "@/components/agente/Confirmar";
import { EditorPlantilla } from "@/components/agente/EditorPlantilla";
import { EditorContenidos } from "@/components/agente/EditorContenidos";
import { exigirRol } from "@/lib/sesion";
import type { ContenidoDetalle, PlantillaResultado } from "@/types/db";

export const metadata = { title: "Plantilla y contenidos · Control del agente" };

export default async function PaginaPlantilla() {
  const { supabase } = await exigirRol(["admin"]);
  const [{ data: plantillas }, { data: contenidos }, { data: equipo }] = await Promise.all([
    supabase.from("plantillas_resultado").select("*").order("version", { ascending: false }),
    supabase.from("contenidos_detalle").select("*").order("detalle_id"),
    supabase.from("equipo").select("user_id, nombre"),
  ]);
  const autores: Record<string, string> = Object.fromEntries(
    ((equipo ?? []) as { user_id: string; nombre: string }[]).map((e) => [e.user_id, e.nombre]),
  );
  const listaContenidos = (contenidos ?? []) as ContenidoDetalle[];
  const nombresDetalle = Object.fromEntries(listaContenidos.map((c) => [c.detalle_id, c.nombre_persona]));
  const versiones = ((plantillas ?? []) as PlantillaResultado[]).map((p) => ({
    ...p,
    autor: p.creada_por ? (autores[p.creada_por] ?? null) : null,
  }));

  return (
    <>
      <Encabezado titulo="Control del agente" subtitulo="Mensaje de resultado que recibe cada persona y contenidos de cada detalle por mejorar." />
      <SubNavAgente activa="plantilla" />
      <div className="space-y-10">
        <EditorPlantilla plantillas={versiones} nombresDetalle={nombresDetalle} />
        <EditorContenidos contenidos={listaContenidos} autores={autores} />
      </div>
    </>
  );
}
