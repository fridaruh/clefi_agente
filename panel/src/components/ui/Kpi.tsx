import { Ayuda } from "./Ayuda";

/** KPI (PRD 11.5): cifra grande, etiqueta, variación opcional y definición exacta en la ayuda. */
export function Kpi({
  etiqueta, valor, variacion, definicion, grande = false,
}: {
  etiqueta: string;
  valor: string;
  variacion?: { texto: string; positiva: boolean } | null;
  definicion?: string;
  grande?: boolean;
}) {
  return (
    <div className="tarjeta flex flex-col gap-1">
      <div className="flex items-center gap-1">
        <span className="t-pequeno text-ceniza">{etiqueta}</span>
        {definicion && <Ayuda texto={definicion} />}
      </div>
      <span className="t-kpi" style={grande ? { fontSize: 56, lineHeight: "60px" } : undefined}>{valor}</span>
      {variacion && (
        <span className="t-pequeno font-medium" style={{ color: variacion.positiva ? "var(--verde)" : "var(--rojo)" }}>
          {variacion.positiva ? "▲" : "▼"} {variacion.texto}
        </span>
      )}
    </div>
  );
}
