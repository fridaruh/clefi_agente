import Link from "next/link";
import { TarjetaBeneficiario } from "./TarjetaBeneficiario";
import type { EnvioPendiente, FilaEmbudo, OpcionAliado } from "./tipos";

export interface ColumnaTablero {
  orden: number;
  nombre: string;
  total: number;
  filas: FilaEmbudo[];
}

interface Props {
  columnas: ColumnaTablero[];
  aliados: OpcionAliado[];
  pendientes: Record<string, EnvioPendiente>;
  puedeActuar: boolean;
  hoy: string;
  limite: number;
  /** Parámetros de filtro actuales, para armar el enlace "ver todas en tabla". */
  params: Record<string, string>;
}

/** Tablero por etapas. En pantallas angostas las columnas se apilan como lista por etapa. */
export function Tablero({ columnas, aliados, pendientes, puedeActuar, hoy, limite, params }: Props) {
  const verTodas = (orden: number) => {
    const p = new URLSearchParams(params);
    p.set("vista", "tabla");
    p.set("etapa", String(orden));
    p.delete("pagina");
    return `/embudo?${p.toString()}`;
  };
  return (
    <div className="flex flex-col gap-6 md:flex-row md:items-start md:overflow-x-auto md:pb-4">
      {columnas.map((c) => (
        <section key={c.orden} aria-labelledby={`etapa-${c.orden}`} className="md:w-[290px] md:shrink-0 flex flex-col gap-3">
          <header className="flex items-center justify-between bg-azul-oscuro text-white rounded-xl px-4 py-2.5">
            <h2 id={`etapa-${c.orden}`} className="text-[15px] font-medium">
              {c.orden}. {c.nombre}
            </h2>
            <span className="cifra bg-white text-azul-oscuro rounded-full px-2.5 text-[14px] font-semibold" aria-label={`${c.total} personas`}>
              {c.total}
            </span>
          </header>
          {c.filas.length === 0 ? (
            <p className="t-pequeno px-1">Nadie en esta etapa con los filtros actuales.</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {c.filas.map((f) => (
                <TarjetaBeneficiario
                  key={f.participante_id}
                  fila={f}
                  aliados={aliados}
                  pendiente={pendientes[f.participante_id]}
                  puedeActuar={puedeActuar}
                  hoy={hoy}
                />
              ))}
            </ul>
          )}
          {c.total > limite && (
            <Link href={verTodas(c.orden)} className="boton-borde !text-[14px] self-start">
              Ver las {c.total} en tabla
            </Link>
          )}
        </section>
      ))}
    </div>
  );
}
