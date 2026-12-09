import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { z } from "zod";
import { EncabezadoFicha } from "@/components/ficha/EncabezadoFicha";
import { Pestanas } from "@/components/ficha/Pestanas";
import { TabResumen } from "@/components/ficha/TabResumen";
import { TabRespuestas } from "@/components/ficha/TabRespuestas";
import { TabEvolucion } from "@/components/ficha/TabEvolucion";
import { TabAliados } from "@/components/ficha/TabAliados";
import { TabConversacion } from "@/components/ficha/TabConversacion";
import { PESTANAS, type IdPestana } from "@/components/ficha/detalles";
import {
  cargarAliados, cargarContenidos, cargarConversacion, cargarEvolucion, cargarRespuestas,
} from "@/components/ficha/datos";
import type { DiagnosticoFicha } from "@/components/ficha/tipos";
import { hoyBogota } from "@/lib/formato";
import { exigirEquipo } from "@/lib/sesion";
import type { Beneficiario } from "@/types/db";

export const metadata: Metadata = { title: "Ficha del beneficiario" };

type Params = Record<string, string | string[] | undefined>;
const uno = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function PaginaFicha({
  params,
  searchParams,
}: {
  params: Promise<{ participante_id: string }>;
  searchParams: Promise<Params>;
}) {
  const { supabase, rol } = await exigirEquipo();
  const { participante_id: id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const q = await searchParams;
  const pestana: IdPestana = PESTANAS.find((p) => p.id === uno(q.pestana))?.id ?? "resumen";
  const puedeActuar = rol === "admin" || rol === "analista";

  const [{ data: bdato }, { data: vdatos }, doc] = await Promise.all([
    supabase.from("v_beneficiarios").select("*").eq("participante_id", id).maybeSingle(),
    supabase.from("diagnosticos").select("*").eq("participante_id", id).order("version", { ascending: true }),
    puedeActuar ? supabase.rpc("documento_participante", { p_id: id, revelar: false }) : Promise.resolve({ data: null }),
  ]);
  // Si la persona no existe o la seguridad de la base no deja verla, no hay ficha.
  if (!bdato) notFound();
  const b = bdato as Beneficiario;
  const versiones = (vdatos ?? []) as DiagnosticoFicha[];
  const base = `/beneficiarios/${id}`;

  let panel: React.ReactNode;
  if (pestana === "resumen") {
    const contenidos = await cargarContenidos(supabase);
    panel = <TabResumen b={b} contenidos={contenidos} />;
  } else if (pestana === "respuestas") {
    const pedida = Number(uno(q.version));
    const elegida = versiones.find((v) => v.version === pedida) ?? versiones.find((v) => v.id === b.diagnostico_id) ?? versiones[versiones.length - 1];
    const { preguntas, respuestas } = await cargarRespuestas(supabase, elegida?.id ?? b.diagnostico_id);
    panel = (
      <TabRespuestas
        preguntas={preguntas}
        respuestas={respuestas}
        versiones={versiones}
        versionActiva={elegida?.version ?? b.version}
        base={base}
      />
    );
  } else if (pestana === "evolucion") {
    const [contenidos, ev] = await Promise.all([cargarContenidos(supabase), cargarEvolucion(supabase, id, versiones)]);
    panel = <TabEvolucion versiones={versiones} contenidos={contenidos} {...ev} />;
  } else if (pestana === "aliados") {
    const [contenidos, al] = await Promise.all([cargarContenidos(supabase), cargarAliados(supabase, id, versiones, b.diagnostico_id)]);
    panel = (
      <TabAliados
        participanteId={id}
        {...al}
        versionVigente={b.version}
        contenidos={contenidos}
        puedeActuar={puedeActuar}
        aliadoSugerido={b.aliado_top}
        hoy={hoyBogota()}
      />
    );
  } else {
    const mensajes = await cargarConversacion(supabase, versiones);
    panel = <TabConversacion mensajes={mensajes} />;
  }

  return (
    <div className="flex flex-col gap-6">
      <EncabezadoFicha b={b} documentoEnmascarado={(doc.data as string | null) ?? null} puedeRevelar={puedeActuar} />
      <div className="flex flex-col gap-4">
        <Pestanas activa={pestana} base={base} />
        <div id="panel-ficha" role="tabpanel" aria-labelledby={`pestana-${pestana}`} tabIndex={0}>
          {panel}
        </div>
      </div>
      <p className="t-pequeno">Los comentarios siguen en Google Sheets.</p>
    </div>
  );
}
