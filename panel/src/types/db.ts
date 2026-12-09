// Tipos escritos a mano a partir de la migración 20261209174635_panel_seguimiento.sql.
// Después de aplicar la migración, generar los tipos oficiales con:
//   npx supabase gen types typescript --project-id grrtbkxtlrtykxfttsdy > src/types/supabase.ts

export type Rol = "admin" | "analista" | "formador";
export type Banda = "verde" | "amarillo" | "rojo";
export type EtapaSeguimiento = "postulo" | "aprobado" | "rechazado" | "pagando";

export interface MiembroEquipo {
  user_id: string;
  nombre: string;
  correo: string;
  rol: Rol;
  formador_nombre: string | null;
  activo: boolean;
  creado_en: string;
}

/** Vista v_beneficiarios: una fila por persona con su diagnóstico vigente. */
export interface Beneficiario {
  participante_id: string;
  diagnostico_id: string;
  version: number;
  taller_id: string | null;
  completado_en: string | null;
  banda: Banda | null;
  puntaje_final: number | null;
  aplica_a_aliado: boolean;
  enlace_enviado: boolean;
  enlace_pendiente: boolean;
  va_a_solicitar: boolean;
  rechazado: boolean;
  etapa_orden: number;
  ultimo_movimiento: string | null;
  telefono: string;
  alta_en: string;
  origen: "qr" | "declarado" | "autonomo";
  taller_declarado: string | null;
  requiere_asesoria: boolean;
  taller_codigo: string | null;
  taller_fecha: string | null;
  formador: string;
  municipio: string | null;
  departamento: string | null;
  nombre: string | null;
  edad: number | null;
  correo: string | null;
  actividad: string | null;
  proposito: string | null;
  detalle_inversion: string | null;
  aliado_top: string | null;
  aliado_top_faltantes: number | null;
  aliado_top_etiqueta: string | null;
  capacidad_mensual: number | null;
  detalles: string[] | null;
  p_costos: number | null;
  p_historial: number | null;
  p_estabilidad: number | null;
  p_ingresos: number | null;
  p_documentacion: number | null;
  p_mora: number | null;
  reglas_version: string | null;
}

export interface Diagnostico {
  id: string;
  participante_id: string;
  version: number;
  taller_id: string | null;
  origen: "qr" | "declarado" | "autonomo";
  taller_declarado: string | null;
  consentimiento: boolean;
  estado: "en_curso" | "completo" | "abandonado" | "sin_consentimiento";
  pregunta_actual: string | null;
  requiere_asesoria: boolean;
  creado_en: string;
  actualizado_en: string;
  completado_en: string | null;
}

export interface Resultado {
  diagnostico_id: string;
  p_costos: number | null;
  p_historial: number | null;
  p_estabilidad: number | null;
  p_ingresos: number | null;
  p_documentacion: number | null;
  p_mora: number | null;
  puntaje_final: number;
  banda: Banda;
  factor_margen: number | null;
  capacidad_mensual: number | null;
  detalles: string[];
  tipo_documento: string | null;
  es_menor: boolean | null;
  reglas_version: string;
  creado_en: string;
}

export interface Respuesta {
  id: string;
  diagnostico_id: string;
  pregunta_id: string;
  texto_crudo: string | null;
  opcion_id: string | null;
  valor_numerico: number | null;
  valor_texto: string | null;
  confianza: number | null;
  intento: number | null;
  secuencia: number;
  creado_en: string;
}

export interface OpcionPregunta {
  id: string;
  texto: string;
  puntos?: number;
  factor?: number;
  componentes?: string[];
  sinonimos?: string[];
}

export interface Pregunta {
  id: string;
  orden: number;
  bloque: string | null;
  texto: string;
  tipo: string;
  opciones: OpcionPregunta[] | null;
  dimension: string | null;
  detalle: string | null;
  multiple: string | null;
  reglas_puntaje: unknown;
  activa: boolean;
}

export interface MatchAliado {
  diagnostico_id: string;
  aliado_id: string;
  faltantes: string[];
  n_faltantes: number;
  etiqueta: string | null;
  mensaje: string | null;
  grupo: number | null;
}

export interface EnvioEnlace {
  id: string;
  participante_id: string;
  aliado_id: string;
  diagnostico_id: string;
  estado: "enviado" | "enlace_pendiente";
  intencion: "si" | "no" | null;
  razon_no: string | null;
  enviado_en: string;
}

export interface Ruta2 {
  diagnostico_id: string;
  detalles: unknown;
  acepta_conversar: boolean | null;
  puede_conseguir: boolean | null;
  quiere_presentacion: boolean | null;
  razon: string | null;
  cerrado_en: string | null;
}

export interface MensajeLog {
  id: number;
  diagnostico_id: string | null;
  direccion: "entrada" | "salida";
  texto: string | null;
  mensaje_id: string | null;
  creado_en: string;
}

export interface Taller {
  id: string;
  codigo_qr: string;
  fecha: string | null;
  municipio: string | null;
  departamento: string | null;
  formador: string | null;
  lider: string | null;
  activo: boolean;
}

export interface Aliado {
  id: string;
  nombre: string;
  url: string | null;
  prioridad: number;
  activo: boolean;
  requisitos_version: string | null;
}

export interface SeguimientoCredito {
  id: string;
  participante_id: string;
  aliado_id: string;
  etapa: EtapaSeguimiento;
  fecha: string;
  fuente: "manual" | "flujo2" | "flujo3" | "aliado";
  nota: string | null;
  registrado_por: string | null;
  creado_en: string;
}

export interface RequisitoAliado {
  id: string;
  aliado_id: string;
  clave: string;
  nombre_persona: string;
  pregunta_id: string | null;
  opciones_cumple: string[];
  regla_especial: string | null;
  orden: number;
  activo: boolean;
}

export interface ContenidoDetalle {
  detalle_id: string;
  nombre_persona: string;
  que_es: string;
  por_que_importa: string;
  como_conseguirlo: string;
  enlace: string | null;
  activo: boolean;
  actualizado_por: string | null;
  actualizado_en: string;
}

export interface PlantillaResultado {
  id: string;
  version: number;
  estado: "borrador" | "publicada" | "archivada";
  cuerpo_texto: string;
  incluye_capacidad: boolean;
  tarjeta_imagen: boolean;
  diseno: Record<string, unknown>;
  creada_por: string | null;
  creada_en: string;
  publicada_en: string | null;
}

export interface CanalEstado {
  id: number;
  revisado_en: string;
  conectado: boolean;
  latencia_ms: number | null;
  detalle: string | null;
  origen: "cron" | "manual";
}

export interface UsoModeloDiario {
  dia: string;
  modelo: string;
  tarea: string;
  llamadas: number;
  tokens_entrada: number;
  tokens_salida: number;
  fallas: number;
  p95_ms: number | null;
}

export interface CostoConfig {
  id: string;
  concepto: string;
  tipo: "fijo_mensual" | "usd_por_millon_entrada" | "usd_por_millon_salida";
  valor_usd: number;
  vigente_desde: string;
}

export interface AuditoriaConfig {
  id: number;
  tabla: string;
  registro_id: string;
  antes: Record<string, unknown> | null;
  despues: Record<string, unknown> | null;
  usuario: string | null;
  creado_en: string;
}

export interface Movilidad {
  participante_id: string;
  banda_inicial: Banda;
  puntaje_inicial: number;
  banda_actual: Banda;
  puntaje_actual: number;
  versiones: number;
}

export interface DetalleResuelto {
  participante_id: string;
  diagnostico_previo: string;
  version_previa: number;
  diagnostico_id: string;
  version: number;
  completado_en: string | null;
  detalle_id: string;
}
