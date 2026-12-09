// Etiquetas legibles para códigos que guarda el motor (servidor/motor/src/flujo/textos.js).

/** Razones del "No" después del enlace (PRD 10.1 del flujo 1) más "otra" y "sin razón". */
export const ETIQUETA_RAZON_NO: Record<string, string> = {
  probando: "Estaba probando, no quiere un crédito",
  monto: "Quiere un crédito con un monto diferente",
  plazo: "No le funciona el plazo",
  cuota: "La cuota no se ajusta a su capacidad de pago",
  otra_entidad: "Quiere ver otra entidad",
  otro_tipo: "Quiere otro tipo de crédito (vivienda, educación, etc.)",
  asesor: "Le interesa, pero quiere hablar con un asesor",
  otra: "Otra razón (texto libre)",
  sin_razon: "Sin razón registrada",
};

/** Pasos de la conversación que no son preguntas del diagnóstico (valores de diagnosticos.pregunta_actual). */
export const ETIQUETA_PASO_FLUJO: Record<string, string> = {
  consentimiento: "Autorización de datos",
  taller: "Código del taller",
  menu: "Menú inicial",
  cierre: "Cierre",
  fin: "Fin de la conversación",
  fuera_alcance: "Fuera de alcance",
  rechazo: "No autorizó el tratamiento de datos",
  r1_solicitar: "¿Va a solicitar el crédito?",
  r1_razon_no_solicita: "Razón de no solicitar",
  r1_otro_aliado: "Ofrecimiento de otro aliado",
  r1_requisito: "¿Puede conseguir el requisito?",
  r1_razon_no_puede: "Razón de no poder conseguir el requisito",
  r2_ofrece: "Ruta 2: ¿quiere conversar?",
  r2_verifica: "Ruta 2: ¿puede conseguir los detalles?",
  r2_razon: "Ruta 2: razón de no conseguirlos",
  r2_presentar: "Ruta 2: ¿quiere que lo presentemos?",
  sin_dato: "Sin dato",
};
