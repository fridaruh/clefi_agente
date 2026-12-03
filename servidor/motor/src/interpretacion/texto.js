// Utilidades de texto: normalizar, números en palabras y montos de dinero.

/** minúsculas, sin tildes, sin emojis ni signos raros, espacios simples. */
export function normalizar(texto) {
  return String(texto ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, ' ')
    .replace(/[¡!¿?"“”'`´*_~]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Mayúsculas y sin tildes (regla del nombre, PRD 5.4). */
export function mayusculasSinTildes(texto) {
  return String(texto ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\p{L}\s'-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}

const UNIDADES = {
  cero: 0, un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9,
  diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17,
  dieciocho: 18, diecinueve: 19, veinte: 20, veintiun: 21, veintiuno: 21, veintiuna: 21, veintidos: 22,
  veintitres: 23, veinticuatro: 24, veinticinco: 25, veintiseis: 26, veintisiete: 27, veintiocho: 28,
  veintinueve: 29, treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80,
  noventa: 90, cien: 100, ciento: 100, doscientos: 200, doscientas: 200, trescientos: 300, trescientas: 300,
  cuatrocientos: 400, cuatrocientas: 400, quinientos: 500, quinientas: 500, seiscientos: 600, seiscientas: 600,
  setecientos: 700, setecientas: 700, ochocientos: 800, ochocientas: 800, novecientos: 900, novecientas: 900,
  medio: 0.5,
};

/**
 * Reemplaza secuencias de números escritos en palabras por dígitos.
 * "ciento cincuenta mil" -> "150000"; "un millon doscientos mil" -> "1200000".
 * El texto debe venir normalizado.
 */
export function palabrasANumeros(texto) {
  const tokens = texto.split(' ');
  const salida = [];
  let i = 0;
  while (i < tokens.length) {
    const t = tokens[i];
    if (!(t in UNIDADES) || t === 'medio' || (t === 'una' && !esNumerica(tokens[i + 1]))) {
      salida.push(t);
      i += 1;
      continue;
    }
    let total = 0;
    let parcial = 0;
    let j = i;
    let usado = false;
    while (j < tokens.length) {
      const w = tokens[j];
      if (w in UNIDADES && w !== 'medio') { parcial += UNIDADES[w]; usado = true; j += 1; continue; }
      if (w === 'y' && usado && tokens[j + 1] in UNIDADES) { j += 1; continue; }
      if (w === 'mil' && usado) { total += (parcial || 1) * 1000; parcial = 0; j += 1; continue; }
      if ((w === 'millon' || w === 'millones') && usado) { total += (parcial || 1) * 1e6; parcial = 0; j += 1; continue; }
      break;
    }
    salida.push(String(total + parcial));
    i = j;
  }
  return salida.join(' ');
}

function esNumerica(t) {
  return t in UNIDADES || t === 'mil' || t === 'millon' || t === 'millones';
}

/** Interpreta "150.000", "1.500.000", "1,5", "150000". */
function aNumero(s) {
  if (/^\d{1,3}([.,]\d{3})+$/.test(s)) return Number(s.replace(/[.,]/g, ''));
  return Number(s.replace(',', '.'));
}

/**
 * Extrae montos de dinero de un texto libre. Devuelve un arreglo de números (pesos).
 * Acepta "150 mil", "150.000", "$150k", "ciento cincuenta mil", "1,5 millones",
 * "1 millon 200 mil", "200 lucas", "2 palos".
 */
export function extraerMontos(textoOriginal) {
  let t = normalizar(textoOriginal).replace(/\$/g, ' ');
  t = palabrasANumeros(t);
  t = t.replace(/(\d)\s*k\b/g, '$1 mil').replace(/(\d)\s*(lucas|luquitas)\b/g, '$1 mil');
  t = t.replace(/(\d)\s*(palos?|melones?)\b/g, '$1 millones');
  t = t.replace(/\bun\s+(millon|millones)/g, '1 $1');
  const re = /(\d+(?:[.,]\d+)*)(\s*(?:mil\b|millon(?:es)?\b|m\b))?(\s+(\d+(?:[.,]\d+)*)\s*mil\b)?/g;
  const montos = [];
  let m;
  while ((m = re.exec(t)) !== null) {
    let valor = aNumero(m[1]);
    const mult = (m[2] || '').trim();
    if (mult === 'mil') valor *= 1000;
    else if (mult.startsWith('millon') || mult === 'm') valor *= 1e6;
    if (m[3] && mult.startsWith('millon')) valor += aNumero(m[4]) * 1000;
    else if (m[3]) {
      // "150 200 mil" no tiene sentido como un solo monto: se registran por separado
      montos.push({ valor, conMultiplicador: Boolean(mult) });
      valor = aNumero(m[4]) * 1000;
      montos.push({ valor, conMultiplicador: true });
      continue;
    }
    if (!Number.isNaN(valor)) montos.push({ valor, conMultiplicador: Boolean(mult) });
  }
  // Rango "entre 100 y 200 mil": el multiplicador del último aplica a los que no lo tienen.
  const mults = montos.filter((x) => x.conMultiplicador);
  if (mults.length && mults.length < montos.length) {
    const ultimo = mults[mults.length - 1].valor;
    const factor = ultimo >= 1e6 && ultimo % 1e6 === 0 ? 1e6 : ultimo >= 1000 ? 1000 : 1;
    for (const x of montos) if (!x.conMultiplicador && x.valor < 1000 && factor > 1) x.valor *= factor;
  }
  return montos.map((x) => Math.round(x.valor));
}

/** Regla de extraerMenorValor: si hay rango, se toma el valor menor. */
export function extraerMenorMonto(texto) {
  const n = normalizar(texto);
  if (/^(0|cero|nada|nadita|ninguno|no vendo|no se vende)\b/.test(n)) return 0;
  const montos = extraerMontos(texto);
  if (!montos.length) return null;
  return Math.min(...montos);
}
