// Textos fijos de la conversación (Anexo A, secciones 5, 9, 10 y 11 del PRD).

export const T = {
  consentimiento:
    'Hola! 👋 Qué gusto tenerte por aquí. Soy tu guía virtual Clefi. En los próximos 20 minutos vamos a recopilar información clave que será vital para el perfilamiento de tu negocio en la solicitud de crédito productivo. 🚀 Para poder acompañarte y proteger tu información, necesito tu autorización. ¿Aceptas nuestra política de tratamiento de datos personales? Puedes leerla aquí: https://bit.ly/politica-tratamiento-de-datos-clefi-\n1. ✅ Sí, acepto\n2. ❌ No acepto',
  consentimientoRepetir:
    'Para continuar necesito tu respuesta: escribe 1 si aceptas la política de tratamiento de datos o 2 si no la aceptas.\n1. ✅ Sí, acepto\n2. ❌ No acepto',
  noAcepta:
    'Entiendo completamente. Sin esta autorización no podemos continuar. Si cambias de opinión en el futuro, ¡aquí estaré! Que tengas un excelente día.\n1. Finalizar el chat 👋\n2. Volver al inicio 🥳',
  opcionesCierre: '1. Finalizar el chat 👋\n2. Volver al inicio 🥳',
  despedidaFinal: '¡Gracias por escribirnos! Que tengas un excelente día 👋',
  taller: '¿Con qué formador(a) o en qué lugar estás haciendo el taller? Si estás respondiendo por tu cuenta, escribe "Por mi cuenta".',
  menu:
    '¡Excelente! Empecemos. Cuéntanos, ¿en qué parte del proceso estás hoy? 🚀\n1. 💳 Ya me aprobaron el crédito\n2. 🔄 Quiero intentarlo con otro aliado\n3. 📊 Quiero ver mi diagnóstico',
  menuRepetir: 'Escribe el número de la opción, por favor 🙏\n1. 💳 Ya me aprobaron el crédito\n2. 🔄 Quiero intentarlo con otro aliado\n3. 📊 Quiero ver mi diagnóstico',
  holaDeNuevo: '¡Hola de nuevo! 👋 Qué bueno tenerte otra vez por aquí.',
  fueraDeAlcance:
    '¡Gracias por contarnos! 💛 Muy pronto te acompañaremos con esto por este mismo chat. Ya dejamos registrado tu interés.',
  soloTexto: 'Por ahora solo puedo leer mensajes de texto 🙏 ¿Me ayudas escribiendo tu respuesta?',
  sigamos: 'Sigamos donde íbamos 💪',
  noEntendi: 'No logré entenderte bien 🙏 ¿Me ayudas respondiendo con el número de la opción o con tus palabras?',
  noEntendiValor: 'No logré entenderte bien 🙏 ¿Me ayudas con el dato?',
  confirmar: (interp) => `Entiendo que ${interp}, ¿es así? (Sí / No)`,
  elegirUna: (lista) => `Mencionaste varias. ¿Cuál es la que más usas o la principal?\n${lista}`,
  nombreCompleto: '¿Me compartes tu nombre completo, con apellidos? ✍️',
  pedirTipoDoc: '¿Ese número es de cédula de ciudadanía, cédula de extranjería o PPT?\n1. Cédula de ciudadanía (C.C.)\n2. Cédula de extranjería (C.E.)\n3. PPT',
  pedirNumeroDoc: '¿Me compartes también el número del documento? Solo los dígitos, por favor.',
  edadRepregunta: '¿Me confirmas tu edad en números? Por ejemplo: 34',
  correoRepregunta: 'No logré leer el correo 🙏 Escríbelo completo, por ejemplo: nombre@gmail.com. Si no tienes, escribe "No".',
  dineroRepregunta: 'Cuéntame el valor en pesos, por ejemplo: 150000 o "150 mil".',
  animarInversion:
    'Cuéntanos con tus palabras, no importa si es corto 😊 Por ejemplo: "Rosa vende jugos y quiere comprar una nevera más grande para guardar más fruta y vender más en los días de calor". ¿Qué quieres comprar o arreglar tú y cómo te ayudará a vender más?',
  suaveMayor: (suave, bueno) =>
    `Me dijiste que en un día suave entran ${suave} y en un día bueno ${bueno}. ¿Es correcto? (Sí / No)`,
  suaveCorregir: '¡Gracias! Entonces cuéntame de nuevo: en un día flojo o suave, ¿cuánto es lo mínimo que entra en total? 📉',
  sinInfoDuda:
    'Esa es una muy buena pregunta 🙌 No tengo esa información a la mano. Puedes preguntarle a tu formador(a) o resolverla en la asesoría 1:1.',
  volvamos: 'Sigamos 👉',
  datoIndispensable: 'Antes de mostrarte tu resultado necesito un dato más, porque sin él no puedo calcular tu capacidad de pago 🙏',
  edadIndispensable: 'Antes de mostrarte tu resultado necesito confirmar tu edad 🙏',

  // Ruteo y rutas
  enlacePendiente: (aliado) =>
    `¡Tu perfil coincide con ${aliado}! 🎉 En los próximos días nuestro equipo te compartirá por este chat el enlace para que puedas presentar tu solicitud.`,
  enlaceListo: (aliado, url) => `¡Tu perfil coincide con ${aliado}! 🎉 Aquí puedes presentar tu solicitud: ${url}`,
  mismoCelular: 'Recuerda usar el mismo número de celular en todo el proceso 📱',
  vasASolicitar: '¿Vas a solicitarlo? (Sí / No)',
  intencionSi: '¡Qué buena noticia! 🙌 Mucho éxito con tu solicitud.',
  razonesNoSolicitar:
    'Con toda tranquilidad, cuéntame, ¿por qué no?\n1. Estaba probando, no quiero un crédito\n2. Quiero un crédito con un monto diferente\n3. No me funciona el plazo\n4. La cuota no se ajusta a mi capacidad de pago\n5. Quiero ver otra entidad\n6. Quiero otro tipo de crédito (vivienda, educación, etc.)\n7. Me interesa, pero quiero hablar con un asesor',
  graciasRazon: '¡Gracias por contarnos! 💛 Esto nos ayuda a acompañarte mejor.',
  asesor: 'Listo 🤝 Le avisamos a nuestro equipo para que te acompañe en una asesoría 1:1.',
  ofrecerOtro: (aliado) => `Revisé tu perfil y también coincide con ${aliado}. ¿Quieres que te comparta cómo solicitarlo? (Sí / No)`,
  yaEnviados:
    'Ya te habíamos compartido la información de nuestros aliados en una ocasión anterior. Si tienes dudas sobre tu solicitud, con gusto te acompañamos 🤝',
  requisitoAliado: (aliado, detalles) =>
    `Tu perfil está muy cerca de ${aliado} 🙌 Para presentar la solicitud te hace falta:\n${detalles}\n\n¿Te es posible conseguirlo este mes? (Sí / No)`,
  porQueNoPuede: 'Con toda tranquilidad, cuéntanos, ¿por qué crees que no podrías conseguirlo?',
  invitacion: '¡Gracias por tu tiempo y tu confianza! 💛 Te invitamos a participar en una próxima convocatoria de Clefi.',

  ruta2Resumen: (nombre, detalles) =>
    `¡Gracias por completar la información, ${nombre}! 💛\nVemos que tu negocio tiene un potencial enorme. Para que nuestros aliados puedan revisar tu solicitud, nos hace falta ajustar ${detalles.length} ${detalles.length === 1 ? 'detalle' : 'detalles'}:\n${detalles.map((d) => `📌 ${d}`).join('\n')}\n\n¿Te gustaría conversar unos minutos conmigo para ver cómo conseguirlos?\n1. ¡Sí! 🚀\n2. ¡No! 👋`,
  ruta2Verificar: '¿Te es posible conseguir estos detalles este mes? (Sí / No)',
  ruta2Presentar: '¿Quieres que te presentemos con nuestros aliados para solicitar un crédito? (Sí / No)',
  ruta2PorQueNo: 'Con toda tranquilidad, cuéntanos, ¿por qué crees que no podrías conseguirlos?',
  porQueNoPresentar: 'Con toda tranquilidad, cuéntanos, ¿por qué no?',
  siONo: 'Respóndeme Sí o No, por favor 🙏',

  // {{siguiente_paso}} de la plantilla publicada: solo una transición breve. Los mensajes
  // de la ruta (enlace, Ruta 2, cierre) siguen saliendo después, igual que hoy.
  siguientePaso: {
    ruta1: 'Ahora te cuento cómo seguir con tu solicitud 👇',
    ruta2: 'Ahora te cuento qué podemos ajustar juntos 👇',
    rojo: 'Ahora te cuento cómo seguimos 👇',
    menor: 'Ahora te cuento cómo seguimos 👇',
    ya_enviados: 'Ahora te cuento cómo seguimos 👇',
  },

  rojo: 'Por ahora tu negocio todavía no cumple las condiciones para presentar una solicitud con nuestros aliados.',
  menor: '¡Gracias por participar y por la información que compartiste! 💛',

  cierre: (conTaller) =>
    `¡Gracias por tu tiempo y por la información que compartiste! 💛 Ya tienes tu diagnóstico de Bienestar Financiero.\nRecuerda: en Clefi te orientamos y, cuando tu perfil coincide con una entidad aliada, te conectamos para que presentes tu solicitud. La entidad hace su propia evaluación y toma la decisión sobre el crédito; te acompañaremos con el resultado que sea. 🤝\nSi tienes dudas sobre tu resultado, ${conTaller ? 'acércate a tu formador(a)' : 'escríbenos por aquí'}. ¡Buen día para ti! 🌅\n\n1. Finalizar el chat 👋\n2. Volver al inicio 🥳`,
};

// Razones de "No" después del enlace (PRD 10.1)
export const RAZONES_NO_SOLICITAR = {
  probando: 'Estaba probando, no quiero un crédito',
  monto: 'Quiero un crédito con un monto diferente',
  plazo: 'No me funciona el plazo',
  cuota: 'La cuota no se ajusta a mi capacidad de pago',
  otra_entidad: 'Quiero ver otra entidad',
  otro_tipo: 'Quiero otro tipo de crédito (vivienda, educación, etc.)',
  asesor: 'Me interesa, pero quiero hablar con un asesor',
};
