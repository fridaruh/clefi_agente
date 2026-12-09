import type { Beneficiario } from "@/types/db";

const base = "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[12px] font-medium whitespace-nowrap border";

/** Etiquetas de la persona: Rechazado, Asesoría 1:1 y enlace pendiente. Siempre ícono y palabra. */
export function Etiquetas({ b }: { b: Pick<Beneficiario, "rechazado" | "requiere_asesoria" | "enlace_pendiente"> }) {
  if (!b.rechazado && !b.requiere_asesoria && !b.enlace_pendiente) return null;
  return (
    <span className="flex flex-wrap gap-1">
      {b.rechazado && (
        <span className={`${base} border-rojo bg-rojo/10 text-azul-oscuro`}>
          <span aria-hidden>✖</span> Rechazado
        </span>
      )}
      {b.requiere_asesoria && (
        <span className={`${base} border-azul-oscuro bg-azul-oscuro/10 text-azul-oscuro`}>
          <span aria-hidden>👥</span> Asesoría 1:1
        </span>
      )}
      {b.enlace_pendiente && (
        <span className={`${base} border-naranja bg-naranja/10 text-azul-oscuro`}>
          <span aria-hidden>⏳</span> Enlace pendiente
        </span>
      )}
    </span>
  );
}
