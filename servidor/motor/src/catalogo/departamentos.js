// 32 departamentos + Bogotá D.C. (misma lista del Apps Script).
// `alias` en forma normalizada (minúsculas, sin tildes).

export const DEPARTAMENTOS = [
  ['Amazonas', []], ['Antioquia', []], ['Arauca', []],
  ['Atlántico', ['atlantico']], ['Bolívar', ['bolivar']], ['Boyacá', ['boyaca']],
  ['Caldas', []], ['Caquetá', ['caqueta']], ['Casanare', []], ['Cauca', []],
  ['Cesar', []], ['Chocó', ['choco']], ['Córdoba', ['cordoba']],
  ['Cundinamarca', ['cundi']], ['Guainía', ['guainia']], ['Guaviare', []],
  ['Huila', []], ['La Guajira', ['guajira', 'la guajira']], ['Magdalena', []], ['Meta', []],
  ['Nariño', ['narino']], ['Norte de Santander', ['norte de santander', 'nte de santander']],
  ['Putumayo', []], ['Quindío', ['quindio']], ['Risaralda', []],
  ['San Andrés y Providencia', ['san andres', 'san andres y providencia', 'san andres providencia y santa catalina']],
  ['Santander', []], ['Sucre', []], ['Tolima', []],
  ['Valle del Cauca', ['valle', 'valle del cauca']], ['Vaupés', ['vaupes']], ['Vichada', []],
  ['Bogotá D.C.', ['bogota', 'bogota dc', 'bogota d c', 'distrito capital', 'bogota distrito capital']],
].map(([nombre, alias]) => ({
  nombre,
  claves: [nombre.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(), ...alias],
}));
