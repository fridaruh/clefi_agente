import Link from "next/link";

/** Selector Tablero / Tabla. Conserva los filtros y guarda la vista en la URL (?vista=). */
export function SelectorVista({ vista, params }: { vista: "tablero" | "tabla"; params: Record<string, string> }) {
  const href = (v: string) => {
    const p = new URLSearchParams(params);
    p.delete("pagina");
    if (v === "tablero") p.delete("vista");
    else p.set("vista", v);
    const s = p.toString();
    return s ? `/embudo?${s}` : "/embudo";
  };
  const clase = (activa: boolean) =>
    `px-4 py-2 text-[15px] font-medium rounded-lg ${activa ? "bg-azul-oscuro text-white" : "text-azul-oscuro hover:bg-azul-oscuro/10"}`;
  return (
    <nav aria-label="Tipo de vista" className="inline-flex gap-1 p-1 bg-white rounded-xl border border-linea">
      <Link href={href("tablero")} className={clase(vista === "tablero")} aria-current={vista === "tablero" ? "page" : undefined}>
        Tablero
      </Link>
      <Link href={href("tabla")} className={clase(vista === "tabla")} aria-current={vista === "tabla" ? "page" : undefined}>
        Tabla
      </Link>
    </nav>
  );
}
