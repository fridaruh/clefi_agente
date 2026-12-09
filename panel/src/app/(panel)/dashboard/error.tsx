"use client";

export default function ErrorDashboard({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="tarjeta text-center py-12">
      <p className="t-seccion">No pudimos cargar el dashboard</p>
      <p className="mt-2 text-ceniza">Intenta de nuevo en unos segundos. Si sigue pasando, avísale al equipo técnico.</p>
      <button type="button" className="boton-primario mt-4" onClick={reset}>Reintentar</button>
    </div>
  );
}
