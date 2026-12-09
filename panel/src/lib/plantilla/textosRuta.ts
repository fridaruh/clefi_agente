// Textos de "siguiente paso" por ruta, copiados de servidor/motor/src/flujo/textos.js
// SOLO para la vista previa del panel. El valor real de {{siguiente_paso}} lo arma el motor.

export const TEXTOS_RUTA = {
  enlacePendiente: (aliado: string) =>
    `¡Tu perfil coincide con ${aliado}! 🎉 En los próximos días nuestro equipo te compartirá por este chat el enlace para que puedas presentar tu solicitud.`,
  enlaceListo: (aliado: string, url: string) => `¡Tu perfil coincide con ${aliado}! 🎉 Aquí puedes presentar tu solicitud: ${url}`,
  mismoCelular: "Recuerda usar el mismo número de celular en todo el proceso 📱",
  vasASolicitar: "¿Vas a solicitarlo? (Sí / No)",
  requisitoAliado: (aliado: string, detalles: string) =>
    `Tu perfil está muy cerca de ${aliado} 🙌 Para presentar la solicitud te hace falta:\n${detalles}\n\n¿Te es posible conseguirlo este mes? (Sí / No)`,
  ruta2Resumen: (nombre: string, detalles: string[]) =>
    `¡Gracias por completar la información, ${nombre}! 💛\nVemos que tu negocio tiene un potencial enorme. Para que nuestros aliados puedan revisar tu solicitud, nos hace falta ajustar ${detalles.length} ${detalles.length === 1 ? "detalle" : "detalles"}:\n${detalles.map((d) => `📌 ${d}`).join("\n")}\n\n¿Te gustaría conversar unos minutos conmigo para ver cómo conseguirlos?\n1. ¡Sí! 🚀\n2. ¡No! 👋`,
  rojo: "Por ahora tu negocio todavía no cumple las condiciones para presentar una solicitud con nuestros aliados.",
  invitacion: "¡Gracias por tu tiempo y tu confianza! 💛 Te invitamos a participar en una próxima convocatoria de Clefi.",
  menor: "¡Gracias por participar y por la información que compartiste! 💛",
};

/** Requisito de aliado -> detalle (servidor/motor/src/catalogo/detalles.js, DETALLE_POR_REQUISITO). */
export const DETALLE_POR_REQUISITO: Record<string, string | null> = {
  edad: "edad",
  medio_pago: "pagos_digitales",
  antiguedad: "tiempo",
  lugar: "lugar",
  cambio_ubicacion: "cambios",
  capacidad: "capacidad",
  tipo_documento: "tipo_documento",
  correo: "correo",
  cuenta_bancaria: "cuenta_bancaria",
  ingresos: "ingresos",
  celular: null,
};

export interface EntradaSiguientePaso {
  banda: "verde" | "amarillo" | "rojo";
  edad: number | null;
  nombrePila: string;
  /** Ids de detalles en rojo del resultado. */
  detalles: string[];
  /** Mejor aliado (menos faltantes, luego prioridad); null si no se evaluó. */
  mejor: { nombre: string; id: string; url: string | null; faltantes: string[] } | null;
  nombreDetalle: (id: string) => string;
}

/** Frases de transición de {{siguiente_paso}} (contrato con el motor). Los mensajes de cada ruta salen aparte. */
export const TRANSICION = {
  ruta1: "Ahora te cuento cómo seguir con tu solicitud 👇",
  ruta2: "Ahora te cuento qué podemos ajustar juntos 👇",
  cierre: "Ahora te cuento cómo seguimos 👇",
};

/**
 * Valor de {{siguiente_paso}} para la vista previa: Ruta 1 (🟢, o 🟡 sin detalles y que ya aplica),
 * Ruta 2 (🟡) y cierre (🔴, menor de edad, sin aliado por evaluar o enlaces ya enviados).
 */
export function siguientePasoPrevio(e: EntradaSiguientePaso): string {
  const esMayor = typeof e.edad === "number" && e.edad >= 18;
  if (!esMayor || e.banda === "rojo" || !e.mejor) return TRANSICION.cierre;
  if (e.banda === "verde") return TRANSICION.ruta1;
  const deFaltantes = e.mejor.faltantes.map((f) => DETALLE_POR_REQUISITO[f]).filter(Boolean);
  if (!e.detalles.length && !deFaltantes.length && e.mejor.faltantes.length === 0) return TRANSICION.ruta1;
  return TRANSICION.ruta2;
}
