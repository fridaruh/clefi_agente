import Link from "next/link";
import { InsigniaSemaforo } from "@/components/ui/InsigniaSemaforo";
import { diasDesde, nombrePropio } from "@/lib/formato";
import { Etiquetas } from "./Etiquetas";
import { RegistrarEtapa } from "./RegistrarEtapa";
import { BotonEnviarEnlace } from "./BotonEnviarEnlace";
import type { EnvioPendiente, FilaEmbudo, OpcionAliado } from "./tipos";

interface Props {
  fila: FilaEmbudo;
  aliados: OpcionAliado[];
  pendiente?: EnvioPendiente;
  puedeActuar: boolean;
  hoy: string;
}

export function textoDias(iso: string | null): string {
  const d = diasDesde(iso);
  if (d === null) return "Sin movimiento";
  if (d <= 0) return "Hoy";
  return d === 1 ? "Hace 1 día" : `Hace ${d} días`;
}

/** Tarjeta del tablero (PRD 7.2). No se arrastra: la etapa sale de los datos. */
export function TarjetaBeneficiario({ fila, aliados, pendiente, puedeActuar, hoy }: Props) {
  const nombreAliado = aliados.find((a) => a.id === fila.aliado_top)?.nombre ?? fila.aliado_top;
  const lugar = [fila.municipio, fila.departamento].filter(Boolean).join(", ");
  return (
    <li className="tarjeta !p-4 flex flex-col gap-2">
      <Link href={`/beneficiarios/${fila.participante_id}`} className="t-sub hover:underline">
        {nombrePropio(fila.nombre)}
      </Link>
      <InsigniaSemaforo banda={fila.banda} puntaje={fila.puntaje_final} />
      <dl className="t-pequeno flex flex-col gap-0.5">
        {nombreAliado && (
          <div>
            <dt className="sr-only">Aliado con más match</dt>
            <dd>
              {fila.aliado_top_etiqueta ? `${fila.aliado_top_etiqueta} ` : ""}
              {nombreAliado}
            </dd>
          </div>
        )}
        {lugar && (
          <div>
            <dt className="sr-only">Municipio</dt>
            <dd>{lugar}</dd>
          </div>
        )}
        <div>
          <dt className="sr-only">Taller y formador</dt>
          <dd>{[fila.taller_codigo, fila.formador].filter(Boolean).join(" · ")}</dd>
        </div>
        <div>
          <dt className="sr-only">Último movimiento</dt>
          <dd>{textoDias(fila.ultimo_movimiento)}</dd>
        </div>
      </dl>
      <Etiquetas b={fila} />
      {puedeActuar && (
        <div className="flex flex-col gap-2 pt-1 border-t border-linea">
          {pendiente && (
            <BotonEnviarEnlace
              envioId={pendiente.envio_id}
              participanteId={fila.participante_id}
              aliadoNombre={pendiente.aliado_nombre}
              habilitado={pendiente.tiene_url}
            />
          )}
          <RegistrarEtapa participanteId={fila.participante_id} aliados={aliados} aliadoInicial={fila.aliado_top} hoy={hoy} />
        </div>
      )}
    </li>
  );
}
