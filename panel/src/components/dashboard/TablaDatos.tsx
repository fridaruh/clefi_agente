/** Vista de tabla de un gráfico (accesibilidad: la misma información sin depender del color). */
export function TablaDatos({
  resumen, columnas, filas, abierta = false,
}: {
  resumen: string;
  columnas: string[];
  filas: string[][];
  abierta?: boolean;
}) {
  if (!filas.length) return null;
  return (
    <details className="mt-4" open={abierta}>
      <summary className="cursor-pointer t-sub underline-offset-2 hover:underline">{resumen}</summary>
      <div className="overflow-x-auto mt-2">
        <table className="tabla">
          <thead>
            <tr>
              {columnas.map((c, i) => (
                <th key={c} scope="col" className={i > 0 ? "text-right" : undefined}>{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filas.map((f, i) => (
              <tr key={i}>
                {f.map((celda, j) => (
                  <td key={j} className={j > 0 ? "text-right cifra" : undefined}>{celda}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
