// Mapea varias opciones mencionadas a una sola opción válida (PRD 5.4).

const NEGATIVAS = new Set(['ninguno', 'ninguna', 'no_registro']);

/**
 * ids: opciones que mencionó la persona.
 * Devuelve { opcion_id, lista } o { preguntar: ids } cuando hay que pedir que elija una.
 */
export function combinarOpciones(pregunta, ids) {
  const opciones = pregunta.opciones || [];
  const orden = opciones.map((o) => o.id);
  let unicos = [...new Set(ids)].filter((id) => orden.includes(id));
  if (!unicos.length) return null;
  if (unicos.length > 1) unicos = unicos.filter((id) => !NEGATIVAS.has(id));
  if (unicos.length === 1) return { opcion_id: unicos[0], lista: unicos };

  // Expandir combinadas a sus componentes
  const atomicas = new Set();
  for (const id of unicos) {
    const op = opciones.find((o) => o.id === id);
    (op.componentes || [id]).forEach((c) => atomicas.add(c));
  }
  const lista = orden.filter((id) => atomicas.has(id));
  if (lista.length === 1) return { opcion_id: lista[0], lista };

  const combinadas = opciones.filter((o) => o.componentes);
  const exacta = combinadas.find(
    (o) => o.componentes.length === atomicas.size && o.componentes.every((c) => atomicas.has(c)),
  );
  if (exacta) return { opcion_id: exacta.id, lista };

  switch (pregunta.multiple) {
    case 'combinada': {
      const amplia = [...combinadas].sort((a, b) => b.componentes.length - a.componentes.length)[0];
      return amplia ? { opcion_id: amplia.id, lista } : { opcion_id: lista[0], lista };
    }
    case 'exacta':
    case 'primera':
      return { opcion_id: lista[0], lista };
    default:
      return { preguntar: lista };
  }
}
