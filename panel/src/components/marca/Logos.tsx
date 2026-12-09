/**
 * Logos del encabezado (PRD 11.3): Clefi horizontal | línea vertical | Puntos de Bienestar Financiero.
 * Mientras llegan los SVG originales (pendiente PS1) se muestra una versión tipográfica.
 * Cuando estén, guardarlos en public/marca/ y cambiar USAR_SVG a true.
 */
const USAR_SVG = false;

export function Logos({ blanco = false }: { blanco?: boolean }) {
  const color = blanco ? "#fff" : "var(--azul-oscuro)";
  if (USAR_SVG) {
    return (
      <div className="flex items-center gap-4 h-10">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={blanco ? "/marca/clefi-horizontal-blanco.svg" : "/marca/clefi-horizontal.svg"} alt="Clefi" className="h-10 w-auto" />
        <span className="h-10 w-px" style={{ background: color }} />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/marca/puntos-bienestar.svg" alt="Puntos de Bienestar Financiero" className="h-10 w-auto" />
      </div>
    );
  }
  return (
    <div className="flex items-center gap-4 h-10" aria-label="Clefi y Puntos de Bienestar Financiero">
      <span style={{ color, fontWeight: 800, fontSize: 26, letterSpacing: "-0.5px" }}>clefi</span>
      <span className="h-10 w-px" style={{ background: color }} />
      <span style={{ color, fontWeight: 500, fontSize: 12, lineHeight: "14px" }}>
        Puntos de<br />Bienestar Financiero
      </span>
    </div>
  );
}
