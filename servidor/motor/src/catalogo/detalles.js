// Detalles: aspectos por mejorar que se le muestran a la persona (PRD 7.4, 10.2 y Anexo B).
// Un detalle sale de una pregunta en 1 punto o de un requisito que le falta para un aliado.
// `enlace` queda vacío mientras el equipo no comparta el contenido (pendiente P6):
// el agente explica el paso a paso en el chat y nunca inventa enlaces.

export const DETALLES = {
  margen: {
    nombre: 'Margen del negocio',
    explicacion: 'Es la parte de lo que vendes que te queda después de reponer mercancía o insumos. Cuando casi todo se va en volver a comprar, queda poco para pagar una cuota. Un paso sencillo: durante una semana anota lo que vendes y lo que gastas en mercancía, y revisa si puedes comprar al por mayor o ajustar algún precio.',
    enlace: null,
  },
  deuda_atrasada: {
    nombre: 'Deuda atrasada',
    explicacion: 'Tener cuotas atrasadas hace que las entidades vean más riesgo. Lo mejor es hablar con la persona o entidad a la que le debes, contarle tu situación y acordar cómo ponerte al día, aunque sea con abonos pequeños. Pide que el acuerdo quede por escrito.',
    enlace: null,
  },
  tiempo: {
    nombre: 'Tiempo del negocio',
    explicacion: 'Las entidades miran cuánto tiempo lleva funcionando el negocio porque eso muestra constancia. Este detalle se gana con el tiempo: sigue trabajando en tu negocio y guarda pruebas de que está activo (fotos, recibos, mensajes con clientes o proveedores con fecha).',
    enlace: null,
  },
  lugar: {
    nombre: 'Lugar del negocio',
    explicacion: 'Tener un sitio donde te puedan encontrar ayuda a demostrar que el negocio es estable. Si hoy vendes en la calle, piensa si puedes tener un punto fijo, vender desde tu casa o acordar un sitio permanente, por ejemplo en una plaza o con un vecino.',
    enlace: null,
  },
  cambios: {
    nombre: 'Cambios de ubicación',
    explicacion: 'Cuando el negocio cambia de sitio muy seguido, es más difícil que una entidad lo ubique y lo verifique. Si puedes, quédate en un mismo lugar y cuéntales a tus clientes dónde encontrarte.',
    enlace: null,
  },
  soportes: {
    nombre: 'Soportes de ventas',
    explicacion: 'Los soportes son la forma de mostrar cuánto vendes. Basta con un cuaderno donde anotes cada día lo que vendes y lo que gastas. También sirven los comprobantes de pagos por Nequi, Daviplata o Bre-B y las facturas de tus proveedores.',
    enlace: null,
  },
  pagos_digitales: {
    nombre: 'Pagos digitales',
    explicacion: 'Recibir pagos por Bre-B o por una billetera digital (Nequi, Daviplata, Movii) deja un registro de tus ventas que las entidades pueden ver. Puedes abrir una billetera desde el celular con tu cédula y empezar a ofrecerla a tus clientes junto con el efectivo.',
    enlace: null,
  },
  referencias: {
    nombre: 'Referencias',
    explicacion: 'Una referencia es una persona que puede contar que eres cumplida y trabajadora: un proveedor, un vecino o el líder de la plaza. Pregúntale a alguien de confianza si te puede servir de referencia y ten a mano su nombre y número.',
    enlace: null,
  },
  rut: {
    nombre: 'RUT',
    explicacion: 'El RUT es gratis y les ayuda a las entidades a ver que tu negocio es formal. Puedes sacarlo desde tu celular con tu cédula en la página de la DIAN.',
    enlace: null,
  },
  documento: {
    nombre: 'Documento de identidad vigente',
    explicacion: 'Para cualquier solicitud necesitas tu documento original y vigente. Si lo perdiste o está vencido, puedes pedir el duplicado o la renovación en la Registraduría (cédula) o en Migración Colombia (cédula de extranjería o PPT).',
    enlace: null,
  },
  mora: {
    nombre: 'Qué hacer si no alcanza para la cuota',
    explicacion: 'Si un mes no te alcanza, lo mejor es llamar a la entidad y avisar al menos 3 días antes de la fecha de pago. Así puedes buscar una solución con ellos y cuidar tu historial.',
    enlace: null,
  },
  cuenta_bancaria: {
    nombre: 'Cuenta bancaria a tu nombre',
    explicacion: 'Algunos aliados piden una cuenta bancaria a tu nombre para consignar el dinero. Puedes abrir una cuenta de ahorros en cualquier banco con tu cédula; muchas se abren desde el celular y no cobran cuota de manejo.',
    enlace: null,
  },
  correo: {
    nombre: 'Correo electrónico',
    explicacion: 'Algunos aliados envían la información de la solicitud por correo. Puedes crear uno gratis desde tu celular (por ejemplo en Gmail) en pocos minutos. Anota bien la contraseña.',
    enlace: null,
  },
  tipo_documento: {
    nombre: 'Cédula de ciudadanía',
    explicacion: 'Este aliado por ahora solo recibe solicitudes con cédula de ciudadanía colombiana. Si tienes otro documento, en la asesoría te contamos qué opciones tienes.',
    enlace: null,
  },
  edad: {
    nombre: 'Edad',
    explicacion: 'Para solicitar un crédito hay que ser mayor de 18 años.',
    enlace: null,
  },
  ingresos: {
    nombre: 'Ingresos del negocio',
    explicacion: 'Para revisar una solicitud, la entidad necesita saber cuánto entra a tu negocio en un día bueno y en un día suave.',
    enlace: null,
  },
  capacidad: {
    nombre: 'Capacidad de pago',
    explicacion: 'Con tus ventas y tus costos se estima lo que le queda al negocio en el mes. Para calcularlo necesitamos tus ventas de un día bueno, de un día suave y cuánto se te va en mercancía o insumos.',
    enlace: null,
  },
};

// Pregunta con 1 punto -> detalle
export const DETALLE_POR_PREGUNTA = {
  3052: 'margen',
  3049: 'deuda_atrasada',
  3055: 'tiempo',
  3046: 'lugar',
  3064: 'cambios',
  3058: 'soportes',
  3053: 'pagos_digitales',
  3059: 'referencias',
  3057: 'rut',
  3056: 'documento',
  3065: 'mora',
};

// Requisito de aliado -> detalle (para unir sin duplicados en la Ruta 2)
export const DETALLE_POR_REQUISITO = {
  edad: 'edad',
  medio_pago: 'pagos_digitales',
  antiguedad: 'tiempo',
  lugar: 'lugar',
  cambio_ubicacion: 'cambios',
  capacidad: 'capacidad',
  tipo_documento: 'tipo_documento',
  correo: 'correo',
  cuenta_bancaria: 'cuenta_bancaria',
  ingresos: 'ingresos',
  celular: null,
};

export function nombreDetalle(clave) {
  return DETALLES[clave]?.nombre || clave;
}

// ---------------------------------------------------------------- contenidos desde la tabla
// El panel edita los contenidos en `contenidos_detalle`. Si la tabla no tiene un detalle
// (o no se pudo leer), se usa el texto de DETALLES. Con la semilla inicial el resultado es
// idéntico al de hoy, porque todo el texto está en `como_conseguirlo` y no hay enlaces.

/** Filas de `contenidos_detalle` -> { [detalle_id]: { nombre, explicacion, enlace } } */
export function contenidosDesdeFilas(filas) {
  const salida = {};
  for (const f of filas || []) {
    if (!f?.detalle_id || f.activo === false) continue;
    const explicacion = [f.que_es, f.por_que_importa, f.como_conseguirlo]
      .map((t) => String(t ?? '').trim()).filter(Boolean).join(' ');
    salida[f.detalle_id] = {
      nombre: String(f.nombre_persona || '').trim() || DETALLES[f.detalle_id]?.nombre || f.detalle_id,
      explicacion,
      enlace: String(f.enlace || '').trim() || null,
    };
  }
  return salida;
}

/** Contenido de un detalle: primero la tabla, si no el código. */
export function contenidoDetalle(clave, tabla = null) {
  const d = tabla?.[clave] || DETALLES[clave];
  return { nombre: d?.nombre || clave, explicacion: d?.explicacion || '', enlace: d?.enlace || null };
}

/** Texto que envía el agente para un detalle: la explicación y, si hay enlace, una línea más. */
export function textoDetalle(clave, tabla = null) {
  const d = contenidoDetalle(clave, tabla);
  return d.enlace ? `${d.explicacion}\n👉 Más información: ${d.enlace}` : d.explicacion;
}
