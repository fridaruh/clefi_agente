// Catálogo de preguntas del flujo 1 (PRD secciones 6, 7 y Anexo A).
//
// Este archivo es la versión "por defecto" del catálogo. En producción el motor
// puede leer la tabla `preguntas` de Supabase (misma forma) para que el equipo
// edite textos y opciones sin desplegar código. La semilla SQL se genera desde
// aquí con `npm run semilla-sql`.
//
// Campos de cada pregunta:
//   id         ID de la guía (sin "#")
//   orden      posición en el guion
//   bloque     bloque de la guía
//   tipo       nombre | edad | documento | correo | departamento | municipio |
//              opcion | dinero | costos | texto | calificacion
//   texto      texto que ve la persona (sin la lista de opciones)
//   opciones   [{ id, texto, puntos?, factor?, componentes?, sinonimos? }]
//   dimension  dimensión del puntaje (o null si no suma)
//   detalle    nombre del detalle para la persona cuando la respuesta da 1 punto
//   multiple   regla cuando la persona menciona varias opciones (PRD 5.4):
//                combinada  -> combinación exacta; si no existe, la combinada más amplia (#3058)
//                exacta     -> combinación exacta; si no existe, la primera de la lista (#3040, #3041)
//                preguntar  -> combinación exacta; si no existe, preguntar cuál usa más (#3053)
//                primera    -> la primera de la lista (preguntas de caracterización)
//              Sin regla: si menciona varias, se pregunta cuál es la principal.
//              En todos los casos se guarda la lista completa de lo mencionado.
//   numerada   si la lista se muestra con números (por defecto true)

export const DIMENSIONES = {
  costos: { nombre: 'Capacidad de cubrir costos', peso: 0.3 },
  historial: { nombre: 'Historial y deudas', peso: 0.3 },
  estabilidad: { nombre: 'Estabilidad', peso: 0.15 },
  ingresos: { nombre: 'Demostración de ingresos', peso: 0.15 },
  documentacion: { nombre: 'Documentación', peso: 0.05 },
  mora: { nombre: 'Actitud ante la mora', peso: 0.05 },
};

export const PREGUNTAS = [
  {
    id: '3009', orden: 1, bloque: 'Registro', tipo: 'nombre', dimension: null,
    texto: '👉 ¿Cuál es tu nombre completo? ✍️✨',
  },
  {
    id: '3011', orden: 2, bloque: 'Registro', tipo: 'edad', dimension: null,
    texto: '👉 ¿Cuál es tu edad? 🎂📊✨ (Por favor digita solo el número)',
  },
  {
    id: '3010', orden: 3, bloque: 'Registro', tipo: 'documento', dimension: null,
    texto: '👉 ¿Cuál es tu documento de identidad? Cuéntame si es cédula de ciudadanía (C.C.), cédula de extranjería (C.E.) o Permiso por Protección Temporal (P.P.T.) y su número. 🆔✨ Ejemplo: C.C. 1012345678',
  },
  {
    id: '3012', orden: 4, bloque: 'Registro', tipo: 'correo', dimension: null,
    texto: '👉 ¿Cuál es tu correo electrónico? 📧✨ (Si no tienes, por favor escribe "No")',
  },
  {
    id: '3006', orden: 5, bloque: 'Registro', tipo: 'departamento', dimension: null,
    texto: 'Vamos con el registro 👉 ¿En qué departamento te encuentras? 🗺️🌱',
  },
  {
    id: '3008', orden: 6, bloque: 'Registro', tipo: 'municipio', dimension: null,
    texto: '👉 ¿Cuál es tu municipio de residencia? 🏡📍✨',
  },
  {
    id: '3040', orden: 7, bloque: 'Productos', tipo: 'opcion', dimension: null, multiple: 'exacta',
    texto: '💪 Hablemos de cómo te mueves financieramente hoy en día. ¿Tienes alguna cuenta o crédito activo a tu nombre? 💳 Pdt. Billetera digital hace referencia a Nequi, Daviplata, Movii.',
    opciones: [
      { id: 'cuenta_bancaria', texto: 'Cuenta bancaria', sinonimos: ['cuenta de ahorros', 'cuenta en el banco', 'cuenta de ahorro', 'cuenta corriente', 'bancolombia', 'banco'] },
      { id: 'billetera', texto: 'Billetera digital', sinonimos: ['nequi', 'daviplata', 'movii', 'billetera'] },
      { id: 'los_dos', texto: 'Los dos anteriores', componentes: ['cuenta_bancaria', 'billetera'] },
      { id: 'credito_formal', texto: 'Crédito formal', sinonimos: ['credito', 'prestamo del banco', 'tarjeta de credito'] },
      { id: 'todos', texto: 'Todos los anteriores', componentes: ['cuenta_bancaria', 'billetera', 'credito_formal'] },
      { id: 'ninguno', texto: 'Ninguno', sinonimos: ['ninguna', 'nada', 'no tengo'] },
    ],
  },
  {
    id: '3041', orden: 8, bloque: 'Historial alternativo', tipo: 'opcion', dimension: null, multiple: 'exacta',
    texto: 'Hay cosas del día a día que también nos ayudan a construir un historial y abrir puertas. ¿Tienes a tu nombre alguno de estos servicios? 📋',
    opciones: [
      { id: 'plan_celular', texto: '📱 Plan de celular', sinonimos: ['celular', 'plan del celular', 'postpago'] },
      { id: 'plan_internet', texto: '🌐 Plan de internet', sinonimos: ['internet', 'wifi'] },
      { id: 'catalogo', texto: '📔 Vendo por catálogo', sinonimos: ['catalogo', 'yanbal', 'esika', 'avon', 'natura'] },
      { id: 'todas', texto: 'Todas las anteriores', componentes: ['plan_celular', 'plan_internet', 'catalogo'] },
      { id: 'ninguno', texto: '🚫 Ninguno', sinonimos: ['ninguna', 'nada', 'no tengo'] },
    ],
  },
  {
    id: '3045', orden: 9, bloque: 'Actividad', tipo: 'opcion', dimension: null, multiple: 'primera',
    texto: 'Vamos con la sección para crear tu perfil financiero y conectarte con los mejores aliados que pueden apoyar tu préstamo. ¿A qué se dedica principalmente tu negocio o emprendimiento? 🛒🌾',
    opciones: [
      { id: 'alimentos', texto: '🍎 Alimentos', sinonimos: ['comida', 'empanadas', 'arepas', 'restaurante', 'frutas', 'tamales', 'panaderia'] },
      { id: 'servicios', texto: '👤 Servicios', sinonimos: ['peluqueria', 'manicure', 'belleza', 'reparacion', 'lavanderia'] },
      { id: 'comercio', texto: '🛒 Comercio', sinonimos: ['tienda', 'vendo ropa', 'miscelanea', 'venta de', 'reventa'] },
      { id: 'manufactura', texto: '🏭 Manufactura', sinonimos: ['confeccion', 'costura', 'fabrico', 'taller'] },
      { id: 'agropecuario', texto: '🌱 Agropecuario', sinonimos: ['cultivo', 'gallinas', 'finca', 'cosecha', 'ganado', 'campo'] },
      { id: 'tecnologia', texto: '💻 Tecnología', sinonimos: ['celulares', 'computadores', 'tecnologia'] },
      { id: 'financiero', texto: '💰 Financiero', sinonimos: ['corresponsal', 'chance', 'giros'] },
      { id: 'creativo', texto: '🎨 Creativo', sinonimos: ['artesanias', 'arte', 'diseno', 'fotografia'] },
      { id: 'logistica', texto: '🚚 Logística', sinonimos: ['domicilios', 'transporte', 'mensajeria', 'acarreos'] },
    ],
  },
  {
    id: '3046', orden: 10, bloque: 'Estabilidad', tipo: 'opcion', dimension: 'estabilidad', detalle: 'Lugar del negocio',
    texto: '💪 ¡Excelente! Cada negocio tiene su espacio. ¿Dónde se mueve o funciona principalmente el tuyo? 📍',
    opciones: [
      { id: 'calle', texto: 'En la calle', puntos: 1, sinonimos: ['ambulante', 'carreta', 'carrito', 'puesto en la calle', 'en la via'] },
      { id: 'punto_fijo', texto: 'En un punto fijo', puntos: 5, sinonimos: ['local', 'punto fijo', 'plaza', 'en la plaza de mercado'] },
      { id: 'casa', texto: 'Desde mi casa', puntos: 5, sinonimos: ['casa', 'mi hogar', 'desde la casa', 'en la casa'] },
      { id: 'campo', texto: 'En el campo', puntos: 5, sinonimos: ['finca', 'vereda', 'campo'] },
    ],
  },
  {
    id: '3055', orden: 11, bloque: 'Estabilidad', tipo: 'opcion', dimension: 'estabilidad', detalle: 'Tiempo del negocio',
    texto: '💪 La antigüedad de tu negocio demuestra tu berraquera. ¿Cuánto tiempo llevas trabajando en este negocio o vendiendo en este punto? ⏳',
    opciones: [
      { id: 'menos_6m', texto: 'Menos de 6 meses', puntos: 1 },
      { id: '6m_1a', texto: 'Entre 6 meses y 1 año', puntos: 3 },
      { id: 'mas_1a', texto: 'Más de 1 año', puntos: 5 },
    ],
  },
  {
    id: '3064', orden: 12, bloque: 'Estabilidad', tipo: 'opcion', dimension: 'estabilidad', detalle: 'Cambios de ubicación',
    texto: '💪 En la economía popular, tu palabra y tu permanencia valen oro. Cuéntame cada cuánto cambias de ubicación tu negocio: 🏪',
    opciones: [
      { id: 'no_cambio', texto: '🔒 No cambio', puntos: 5, sinonimos: ['nunca', 'siempre en el mismo sitio', 'no me muevo'] },
      { id: 'cambie_poco', texto: '🔄 Cambié hace poco', puntos: 3, sinonimos: ['hace poco', 'me cambie'] },
      { id: 'constantemente', texto: '♻️ Constantemente', puntos: 1, sinonimos: ['siempre', 'todo el tiempo', 'cada rato', 'seguido'] },
      { id: 'remoto', texto: '🌐 Es remoto', puntos: 5, sinonimos: ['virtual', 'por internet', 'online', 'en linea', 'redes sociales'] },
    ],
  },
  {
    id: '3047', orden: 13, bloque: 'Propósito', tipo: 'opcion', dimension: null, multiple: 'primera',
    texto: 'Cuéntame, si hoy recibieras un préstamo para tu negocio, ¿en qué lo invertirías principalmente?',
    opciones: [
      { id: 'mercancia', texto: '📦 Mercancía', sinonimos: ['surtir', 'surtido', 'productos'] },
      { id: 'insumos', texto: '🧴 Insumos', sinonimos: ['materia prima', 'materiales'] },
      { id: 'maquinaria', texto: '🏭 Maquinaria', sinonimos: ['maquina', 'nevera', 'horno', 'congelador', 'estufa'] },
      { id: 'herramientas', texto: '🛠️ Herramientas', sinonimos: ['herramienta'] },
      { id: 'mantenimiento', texto: '🔧 Mantenimiento' },
      { id: 'mejoras', texto: '✨ Mejoras', sinonimos: ['mejorar el local', 'remodelar', 'adecuar'] },
      { id: 'reparaciones', texto: '🩹 Reparaciones', sinonimos: ['arreglar', 'reparar'] },
    ],
  },
  {
    id: '3048', orden: 14, bloque: 'Propósito', tipo: 'texto', dimension: null,
    texto: '💪 Cuéntame brevemente en un texto corto: ¿Qué mercancía o máquina específica quieres comprar o arreglar? y ¿Cómo te ayudará a ganar más dinero? 📝',
  },
  {
    id: '3049', orden: 15, bloque: 'Deudas', tipo: 'opcion', dimension: 'historial', detalle: 'Deuda atrasada',
    texto: '💪 Entendido. Para cuidarte y buscarte el mejor aliado, necesitamos saber tu situación actual. ¿Tienes hoy alguna deuda activa con proveedores, familiares o un préstamo en la calle ("gota a gota")? 🤔',
    opciones: [
      { id: 'no_tengo', texto: '❌ No tengo', puntos: 4, sinonimos: ['no debo', 'ninguna', 'no'] },
      { id: 'al_dia', texto: '🌱 Sí, estoy al día', puntos: 5, sinonimos: ['al dia', 'pago puntual', 'voy bien'] },
      { id: 'colgado', texto: '📉 Sí, estoy colgado', puntos: 1, sinonimos: ['colgado', 'atrasado', 'en mora', 'debo cuotas', 'me atrase'] },
    ],
  },
  {
    id: '3054', orden: 16, bloque: 'Deudas', tipo: 'opcion', dimension: null,
    texto: '💪 Con total confianza, cuéntame: ¿Sabes si tienes algún reporte negativo en centrales de riesgo (como Datacrédito o Procrédito)? 🕵️',
    opciones: [
      { id: 'no_tengo', texto: '💵 No tengo', sinonimos: ['no', 'limpio', 'no estoy reportado'] },
      { id: 'pequeno', texto: '💰 Sí, uno pequeño', sinonimos: ['pequeno', 'poquito'] },
      { id: 'grande', texto: '💎 Sí, uno grande', sinonimos: ['grande'] },
      { id: 'no_se', texto: '🤷 No lo sé', sinonimos: ['no se', 'ni idea', 'no tengo idea'] },
    ],
  },
  {
    id: '3050', orden: 17, bloque: 'Ventas', tipo: 'dinero', dimension: null,
    texto: '💪 Hablemos de tus ventas cotidianas. En un día BUENO (donde tienes muchos clientes y ventas), ¿cuánto dinero entra en total a la caja? 💰 (Escribe solo el número, por ejemplo: 150000)',
  },
  {
    id: '3051', orden: 18, bloque: 'Ventas', tipo: 'dinero', dimension: null,
    texto: '💪 En un día flojo o suave (esos días donde no se vende mucho), ¿cuánto es lo mínimo que entra en total? 📉 (Escribe solo el número, por ejemplo: 40000)',
  },
  {
    id: '3052', orden: 19, bloque: 'Ventas', tipo: 'costos', dimension: 'costos', detalle: 'Margen del negocio',
    texto: '💪 De todo eso que vendes, ¿cuánta plata se te va volviendo a comprar la mercancía o los insumos para trabajar? (A ojo, cuéntame cuál es tu caso) 🛒',
    opciones: [
      { id: 'hasta_49', texto: '49% o menos', puntos: 5, factor: 0.51, sinonimos: ['menos de la mitad', 'poquito'] },
      { id: '50_65', texto: 'Entre 50% y 65%', puntos: 4, factor: 0.425, sinonimos: ['la mitad', 'mitad'] },
      { id: '66_80', texto: 'Entre 66% y 80%', puntos: 3, factor: 0.27, sinonimos: ['casi todo', 'la mayoria'] },
      { id: '81_mas', texto: '81% o más', puntos: 1, factor: 0.19, sinonimos: ['todo se va', 'se me va todo', 'se va todo'] },
    ],
  },
  {
    id: '3053', orden: 20, bloque: 'Pagos', tipo: 'opcion', dimension: 'ingresos', detalle: 'Pagos digitales', multiple: 'preguntar',
    texto: '💪 Hoy en día hay muchas formas de manejar el dinero. ¿Cuál es la opción que más usas actualmente para que tus clientes te paguen tus ventas? 📱💳 Pdt. Billetera digital hace referencia a Nequi, Daviplata, Movii.',
    opciones: [
      { id: 'efectivo', texto: '💵 Efectivo', puntos: 1, sinonimos: ['efectivo', 'billete', 'plata en mano', 'cash'] },
      { id: 'breb', texto: '🧾 Bre-B', puntos: 4, sinonimos: ['bre b', 'breb', 'llave', 'llaves'] },
      { id: 'billetera', texto: '📱 Billetera digital', puntos: 4, sinonimos: ['nequi', 'daviplata', 'movii', 'transferencia', 'billetera'] },
      { id: 'las_3', texto: 'Las 3 anteriores', puntos: 5, componentes: ['efectivo', 'breb', 'billetera'] },
      { id: 'datafono', texto: '💳 Datáfono', puntos: 4, sinonimos: ['datafono', 'tarjeta', 'bold', 'datáfono'] },
      { id: 'todas', texto: 'Todas las anteriores', puntos: 5, componentes: ['efectivo', 'breb', 'billetera', 'datafono'] },
    ],
  },
  {
    id: '3058', orden: 21, bloque: 'Soportes', tipo: 'opcion', dimension: 'ingresos', detalle: 'Soportes de ventas', multiple: 'combinada',
    texto: '💪 ¡Perfecto! A veces los aliados financieros necesitan ver cómo se mueve tu negocio para conocerte mejor. Si pasaras a la asesoría hoy, ¿con qué soportes cuentas actualmente? 📓',
    opciones: [
      { id: 'libro', texto: '📘 Libro de cuentas', puntos: 4, sinonimos: ['cuaderno', 'libreta', 'anoto en un cuaderno', 'libro'] },
      { id: 'lista_gastos', texto: '📑 Lista de gastos', puntos: 4, sinonimos: ['lista', 'excel', 'apunto los gastos'] },
      { id: 'las_dos', texto: 'Las dos anteriores', puntos: 5, componentes: ['libro', 'lista_gastos'] },
      { id: 'comprobantes', texto: '📂 Comprobantes', puntos: 4, sinonimos: ['recibos', 'comprobante', 'pantallazos'] },
      { id: 'facturas', texto: '🧾 Facturas', puntos: 4, sinonimos: ['factura', 'facturacion electronica'] },
      { id: 'todas', texto: 'Todas las anteriores', puntos: 5, componentes: ['libro', 'lista_gastos', 'comprobantes', 'facturas'] },
      { id: 'no_registro', texto: '🚫 No tengo registro', puntos: 1, sinonimos: ['no tengo', 'nada', 'ninguno', 'no anoto', 'de cabeza'] },
    ],
  },
  {
    id: '3056', orden: 22, bloque: 'Documentos', tipo: 'opcion', dimension: 'documentacion', detalle: 'Documento de identidad vigente',
    texto: '💪 Para conectarte con el aliado financiero ideal, cuéntame: ¿Tienes tu documento de identidad (Cédula de Ciudadanía, Extranjería o PPT) original y vigente? 🪪',
    opciones: [
      { id: 'vigente', texto: '📄 La tengo vigente', puntos: 5, sinonimos: ['si', 'si la tengo', 'vigente', 'al dia'] },
      { id: 'tramite', texto: '⏳ En trámite', puntos: 3, sinonimos: ['tramite', 'tramitando', 'sacandola'] },
      { id: 'no_tengo', texto: '❌ No la tengo', puntos: 1, sinonimos: ['no', 'la perdi', 'me la robaron'] },
      { id: 'no_vigente', texto: '🕒 No vigente', puntos: 1, sinonimos: ['vencida', 'vencido'] },
    ],
  },
  {
    id: '3057', orden: 23, bloque: 'Documentos', tipo: 'opcion', dimension: 'documentacion', detalle: 'RUT',
    texto: '💪 En algunos casos puede ser relevante contar con información adicional como tu RUT. ¿Tu negocio cuenta con este documento? 🪪',
    opciones: [
      { id: 'lo_tengo', texto: '✅ Lo tengo', puntos: 5, sinonimos: ['si', 'si lo tengo', 'tengo rut'] },
      { id: 'no_tengo', texto: '❌ No lo tengo', puntos: 1, sinonimos: ['no'] },
      { id: 'tramite', texto: '⏳ En trámite', puntos: 3, sinonimos: ['tramite', 'sacandolo'] },
      { id: 'no_se', texto: '🤷 No lo sé', puntos: 1, sinonimos: ['no se', 'que es eso', 'ni idea'] },
    ],
  },
  {
    id: '3059', orden: 24, bloque: 'Documentos', tipo: 'opcion', dimension: 'documentacion', detalle: 'Referencias',
    texto: '💪 Si un aliado financiero quisiera verificar que eres una persona cumplida y trabajadora en la zona, ¿tienes algún vecino, líder de la plaza o proveedor que pueda dar una buena referencia tuya? 🤝',
    opciones: [
      { id: 'varios', texto: '¡Sí! Varios', puntos: 5, sinonimos: ['varios', 'muchos', 'claro'] },
      { id: 'una_dos', texto: 'Una o dos', puntos: 3, sinonimos: ['una', 'dos', 'uno', 'pocos'] },
      { id: 'prefiero_no', texto: 'Prefiero no', puntos: 1, sinonimos: ['no', 'nadie', 'no tengo'] },
    ],
  },
  {
    id: '3065', orden: 25, bloque: 'Mora', tipo: 'opcion', dimension: 'mora', detalle: 'Qué hacer si no alcanza para la cuota',
    texto: '💪 Sabemos que en la vida siempre pueden aparecer imprevistos: a veces la cosecha se daña o las ventas bajan, y se hace difícil pagar la cuota de ese mes… ¿Qué es lo mejor que puedes hacer en esta situación? 💼💡',
    opciones: [
      { id: 'llamar', texto: '🤝 Llamar y avisar', puntos: 5, sinonimos: ['avisar', 'llamar', 'hablar con la entidad', 'informar'] },
      { id: 'esperar', texto: '📞 Esperar llamada', puntos: 1, sinonimos: ['esperar', 'que me llamen'] },
      { id: 'prestado', texto: '💸 Pedir prestado', puntos: 3, sinonimos: ['prestado', 'pedir plata', 'prestamo'] },
      { id: 'ahorros', texto: '🍀 Usar mis ahorros', puntos: 5, sinonimos: ['ahorros', 'ahorro', 'guardado'] },
    ],
  },
  {
    id: '3023', orden: 26, bloque: 'Medición', tipo: 'calificacion', dimension: null, numerada: false,
    texto: 'Para terminar, cuéntame del 1 al 5: ¿Cómo calificarías este espacio? 📚',
    opciones: [
      { id: '5', texto: '5 😍' },
      { id: '4', texto: '4 😀' },
      { id: '3', texto: '3 😐' },
      { id: '2', texto: '2 🙁' },
      { id: '1', texto: '1 😡' },
    ],
  },
  {
    id: '3026', orden: 27, bloque: 'Medición', tipo: 'texto', dimension: null,
    texto: 'Antes de terminar, una última pregunta: ¿Qué crees que deberíamos mejorar para una siguiente ocasión?',
  },
];

export function preguntaPorId(id, catalogo = PREGUNTAS) {
  return catalogo.find((p) => p.id === String(id)) || null;
}

export function opcionPorId(pregunta, opcionId) {
  return (pregunta?.opciones || []).find((o) => o.id === opcionId) || null;
}

export function siguientePregunta(idActual, catalogo = PREGUNTAS) {
  const ordenadas = [...catalogo].sort((a, b) => a.orden - b.orden);
  if (!idActual) return ordenadas[0];
  const i = ordenadas.findIndex((p) => p.id === String(idActual));
  return i >= 0 && i < ordenadas.length - 1 ? ordenadas[i + 1] : null;
}

// Texto que se envía: pregunta + lista de opciones (numerada como en la guía).
export function formatearPregunta(pregunta) {
  if (!pregunta.opciones || pregunta.tipo === 'calificacion') {
    if (pregunta.tipo === 'calificacion') {
      return `${pregunta.texto}\n${pregunta.opciones.map((o) => o.texto).join('\n')}`;
    }
    return pregunta.texto;
  }
  const lista = pregunta.opciones.map((o, i) => `${i + 1}. ${o.texto}`).join('\n');
  return `${pregunta.texto}\n${lista}`;
}
