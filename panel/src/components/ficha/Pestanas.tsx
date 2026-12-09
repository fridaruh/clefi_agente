import Link from "next/link";
import { PESTANAS, type IdPestana } from "./detalles";

/** Pestañas por query (?pestana=). Cada una es un enlace, con roles ARIA de pestañas. */
export function Pestanas({ activa, base, extra }: { activa: IdPestana; base: string; extra?: Record<string, string> }) {
  return (
    <div role="tablist" aria-label="Secciones de la ficha" className="flex flex-wrap gap-1 border-b border-linea">
      {PESTANAS.map((p) => {
        const sel = p.id === activa;
        const q = new URLSearchParams({ pestana: p.id, ...(extra ?? {}) });
        return (
          <Link
            key={p.id}
            id={`pestana-${p.id}`}
            role="tab"
            aria-selected={sel}
            aria-controls="panel-ficha"
            href={`${base}?${q.toString()}`}
            scroll={false}
            className={`px-4 py-2.5 text-[15px] font-medium border-b-4 -mb-px ${
              sel ? "border-azul-claro text-azul-oscuro" : "border-transparent text-azul-oscuro/70 hover:text-azul-oscuro"
            }`}
          >
            {p.nombre}
          </Link>
        );
      })}
    </div>
  );
}
