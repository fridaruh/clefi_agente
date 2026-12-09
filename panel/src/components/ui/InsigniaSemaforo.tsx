import { BANDAS } from "@/lib/catalogo";
import { decimal } from "@/lib/formato";
import type { Banda } from "@/types/db";

/** Píldora del semáforo: siempre ícono + palabra, nunca solo color (PRD 11.1 y 11.5). */
export function InsigniaSemaforo({ banda, puntaje, largo = false }: { banda: Banda | null; puntaje?: number | null; largo?: boolean }) {
  if (!banda) return <span className="t-pequeno">Sin resultado</span>;
  const b = BANDAS[banda];
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[13px] font-medium whitespace-nowrap"
      style={{
        background: `color-mix(in srgb, ${b.color} 15%, white)`,
        border: `1px solid ${b.color}`,
        color: "var(--azul-oscuro)",
      }}
    >
      <span aria-hidden>{b.emoji}</span>
      {largo ? b.largo : b.corto}
      {puntaje !== undefined && puntaje !== null && <span className="cifra">· {decimal(puntaje)}</span>}
    </span>
  );
}
