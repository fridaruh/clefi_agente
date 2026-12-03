// Aliados por defecto (PRD 9). En producción se leen de la tabla `aliados`.
// `url` vacío = enlace pendiente (P3). `prioridad` decide los empates (P4: Quipu primero).

export const ALIADOS = [
  { id: 'quipu', nombre: 'Quipu', url: null, prioridad: 1, activo: true, requisitos_version: '2026-12-01' },
  { id: 'plurall', nombre: 'Plurall', url: null, prioridad: 2, activo: true, requisitos_version: '2026-12-01' },
];

// Nombre corto de cada requisito, tal como aparece en el panel y en los mensajes.
export const NOMBRE_REQUISITO = {
  edad: 'Edad (18 o más)',
  medio_pago: 'Medio de pago digital',
  antiguedad: 'Antigüedad del negocio',
  lugar: 'Lugar del negocio',
  cambio_ubicacion: 'Cambio de ubicación',
  capacidad: 'Capacidad de pago calculada',
  tipo_documento: 'Cédula de ciudadanía',
  celular: 'Celular',
  correo: 'Correo electrónico',
  cuenta_bancaria: 'Cuenta bancaria',
  ingresos: 'Ingresos',
};
