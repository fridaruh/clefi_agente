import Link from "next/link";
import { Encabezado } from "@/components/ui/Encabezado";
import { SubNavAgente } from "@/components/agente/Confirmar";
import { ConfigPreguntas, ConfigPuntajes } from "@/components/agente/ConfigPreguntas";
import { ConfigAliados, ConfigRequisitos } from "@/components/agente/ConfigAliados";
import { exigirRol } from "@/lib/sesion";
import type { Aliado, OpcionPregunta, Pregunta, RequisitoAliado } from "@/types/db";

export const metadata = { title: "Configuración · Control del agente" };

const PESTANAS = [
  { id: "preguntas", texto: "Preguntas" },
  { id: "puntajes", texto: "Puntajes" },
  { id: "requisitos", texto: "Requisitos de aliados" },
  { id: "aliados", texto: "Aliados" },
  { id: "contenidos", texto: "Contenidos" },
] as const;
type Pestana = (typeof PESTANAS)[number]["id"];

export default async function PaginaConfiguracion({ searchParams }: { searchParams: Promise<{ pestana?: string }> }) {
  const { supabase } = await exigirRol(["admin"]);
  const { pestana: p } = await searchParams;
  const pestana: Pestana = PESTANAS.some((x) => x.id === p) ? (p as Pestana) : "preguntas";

  const [{ data: preguntas }, { data: aliados }, { data: requisitos }, { data: pendientes }] = await Promise.all([
    supabase.from("preguntas").select("*").order("orden"),
    supabase.from("aliados").select("*").order("prioridad"),
    pestana === "requisitos" ? supabase.from("requisitos_aliado").select("*").order("orden") : Promise.resolve({ data: [] }),
    pestana === "aliados"
      ? supabase.from("envios_enlace").select("aliado_id").eq("estado", "enlace_pendiente").limit(5000)
      : Promise.resolve({ data: [] }),
  ]);
  const listaPreguntas = (preguntas ?? []) as Pregunta[];
  const opciones: Record<string, OpcionPregunta[]> = Object.fromEntries(listaPreguntas.map((q) => [q.id, q.opciones ?? []]));
  const conteo: Record<string, number> = {};
  for (const e of (pendientes ?? []) as { aliado_id: string }[]) conteo[e.aliado_id] = (conteo[e.aliado_id] ?? 0) + 1;

  return (
    <>
      <Encabezado titulo="Control del agente" subtitulo="Cambia textos, puntajes, requisitos y aliados sin tocar el código. Todo cambio queda en el historial." />
      <SubNavAgente activa="configuracion" />
      <nav aria-label="Pestañas de configuración" className="flex flex-wrap gap-1 border-b border-linea mb-6">
        {PESTANAS.map((t) => (
          <Link
            key={t.id}
            href={`/agente/configuracion?pestana=${t.id}`}
            aria-current={pestana === t.id ? "page" : undefined}
            className={`px-4 py-2 -mb-px border-b-4 ${pestana === t.id ? "border-azul-claro text-azul-oscuro font-medium" : "border-transparent text-ceniza hover:text-azul-oscuro"}`}
          >
            {t.texto}
          </Link>
        ))}
      </nav>

      {pestana === "preguntas" && <ConfigPreguntas preguntas={listaPreguntas} />}
      {pestana === "puntajes" && <ConfigPuntajes preguntas={listaPreguntas} />}
      {pestana === "requisitos" && (
        <ConfigRequisitos aliados={(aliados ?? []) as Aliado[]} requisitos={(requisitos ?? []) as RequisitoAliado[]} opciones={opciones} />
      )}
      {pestana === "aliados" && <ConfigAliados aliados={(aliados ?? []) as Aliado[]} pendientes={conteo} />}
      {pestana === "contenidos" && (
        <div className="tarjeta space-y-3">
          <p>Los contenidos de cada detalle (qué es, por qué importa, cómo conseguirlo y enlace) se editan junto a su vista previa.</p>
          <Link href="/agente/plantilla#contenidos" className="boton-primario">Ir a contenidos por detalle</Link>
        </div>
      )}
    </>
  );
}
