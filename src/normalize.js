'use strict';

// Normalizadores de valores individuales. Cada uno devuelve { valor, avisos } y nunca
// inventa datos: lo que no puede interpretar con seguridad se conserva y se señala.

const sinAcentos = texto => texto.normalize('NFD').replace(/\p{M}/gu, '');
const clave = texto => sinAcentos(String(texto).toLowerCase()).replace(/[.\s]+/g, ' ').trim();
const espacios = texto => String(texto ?? '').replace(/[\u00a0\s]+/g, ' ').trim();

const COLORES = new Map(Object.entries({
  negro: 'Negro', negra: 'Negro', neg: 'Negro', black: 'Negro', nero: 'Negro', noir: 'Negro',
  blanco: 'Blanco', blanca: 'Blanco', bco: 'Blanco', blc: 'Blanco', white: 'Blanco', bianco: 'Blanco', blanc: 'Blanco',
  gris: 'Gris', grey: 'Gris', gray: 'Gris', 'gris osc': 'Gris oscuro', 'gris oscuro': 'Gris oscuro', 'dark grey': 'Gris oscuro',
  'dark gray': 'Gris oscuro', 'gris claro': 'Gris claro', 'light grey': 'Gris claro', 'light gray': 'Gris claro',
  'gris cl': 'Gris claro', antracita: 'Antracita',
  azul: 'Azul', blue: 'Azul', az: 'Azul', 'azul marino': 'Azul marino', 'az mar': 'Azul marino', marino: 'Azul marino',
  navy: 'Azul marino', 'azul claro': 'Azul claro', 'light blue': 'Azul claro', celeste: 'Celeste', 'azul cielo': 'Celeste',
  turquesa: 'Turquesa', 'azul royal': 'Azul royal', royal: 'Azul royal',
  rojo: 'Rojo', roja: 'Rojo', red: 'Rojo', granate: 'Granate', burdeos: 'Burdeos', 'bordeaux': 'Burdeos',
  verde: 'Verde', green: 'Verde', 'verde oliva': 'Verde oliva', oliva: 'Verde oliva', olive: 'Verde oliva',
  kaki: 'Caqui', khaki: 'Caqui', caqui: 'Caqui', 'verde militar': 'Verde militar', menta: 'Menta', mint: 'Menta',
  amarillo: 'Amarillo', amarilla: 'Amarillo', yellow: 'Amarillo', mostaza: 'Mostaza',
  naranja: 'Naranja', orange: 'Naranja', coral: 'Coral',
  rosa: 'Rosa', pink: 'Rosa', fucsia: 'Fucsia', fuchsia: 'Fucsia', magenta: 'Magenta',
  morado: 'Morado', morada: 'Morado', purple: 'Morado', lila: 'Lila', lilac: 'Lila', violeta: 'Violeta', violet: 'Violeta',
  marron: 'Marrón', brown: 'Marrón', chocolate: 'Chocolate', camel: 'Camel', cuero: 'Cuero', tostado: 'Tostado',
  beige: 'Beige', crema: 'Crema', cream: 'Crema', arena: 'Arena', sand: 'Arena', crudo: 'Crudo', ecru: 'Crudo', hueso: 'Hueso',
  dorado: 'Dorado', gold: 'Dorado', oro: 'Dorado', plateado: 'Plateado', silver: 'Plateado', plata: 'Plateado',
  bronce: 'Bronce', cobre: 'Cobre', transparente: 'Transparente', 'multicolor': 'Multicolor', multi: 'Multicolor',
  varios: 'Varios', surtido: 'Varios', 'surtidos': 'Varios',
}));

const TALLAS_LETRA = /^(?:XXS|XS|S|M|L|XL|XXL|XXXL|[2-6]XL)$/;

function capitalizar(texto) {
  return texto ? texto[0].toLocaleUpperCase('es') + texto.slice(1) : texto;
}

function normalizarSku(valor) {
  const texto = espacios(valor);
  // No se modifica el contenido del SKU: es la clave que enlaza con el proveedor y la tienda.
  return { valor: texto, avisos: /\s/.test(texto) ? ['SKU con espacios internos: "' + texto + '"'] : [] };
}

function normalizarColor(valor, extra = new Map()) {
  const texto = espacios(valor);
  if (!texto) return { valor: '', avisos: [], reconocido: true };
  // Combinaciones como "blanco/negro" o "Negro - Rojo".
  const partes = texto.split(/\s*(?:\/|-|\+|,|&| y )\s*/i).filter(Boolean);
  const traducir = parte => extra.get(clave(parte)) ?? COLORES.get(clave(parte));
  const traducidas = partes.map(traducir);
  if (traducidas.every(Boolean)) {
    const resultado = [...new Set(traducidas)].join('/');
    const avisos = resultado === 'Varios' ? ['Confirmar color: "' + texto + '" no indica un color concreto'] : [];
    return { valor: resultado, avisos, reconocido: true };
  }
  return { valor: capitalizar(texto), avisos: [], reconocido: false };
}

function normalizarTallas(valor) {
  const texto = espacios(valor);
  const avisos = [];
  if (!texto) return { valor: '', avisos };
  if (/^(?:t\.?\s*u\.?|talla unica|unica|one size|os|u)$/i.test(sinAcentos(texto))) return { valor: 'Talla única', avisos };

  // "42,5" es media talla, no la lista "42, 5".
  const partes = texto.replace(/(\b\d{2}),5(?!\d)/g, '$1.5').split(/\s*[,/|;]\s*/).filter(Boolean).flatMap(parte => {
    if (/^\d+(?:[.,]5)?(?:\s+\d+(?:[.,]5)?)+$/.test(parte)) return parte.split(/\s+/);
    if (/^(?:XXS|XS|S|M|L|XL|XXL|XXXL|[2-6]XL)(?:[\s-]+(?:XXS|XS|S|M|L|XL|XXL|XXXL|[2-6]XL))+$/i.test(parte)) {
      return parte.split(/[\s-]+/);
    }
    return [parte];
  });

  const tallas = partes.map(parte => {
    const talla = parte.toUpperCase().replace(/\s+/g, ' ');
    if (['MEDIANA', 'GRANDE', 'PEQUEÑA', 'PEQUENA'].includes(talla)) {
      avisos.push('Confirmar equivalencia de talla: ' + parte);
      return capitalizar(parte.toLowerCase());
    }
    if (TALLAS_LETRA.test(talla)) return talla;
    if (/^(?:EU\s*)?\d{1,2}(?:[.,]5)?$/.test(talla)) return talla.replace(/^EU\s*/, 'EU ').replace(',', '.');
    if (/^\d{1,2}\s*(?:A|AÑOS|ANOS|M|MESES)$/.test(talla)) {
      return talla.replace(/\s*(?:A|AÑOS|ANOS)$/, ' años').replace(/\s*(?:M|MESES)$/, ' meses');
    }
    if (/^\d{1,3}-\d{1,3}$/.test(talla)) {
      avisos.push('Confirmar significado del rango de tallas: ' + talla);
      return talla;
    }
    avisos.push('Formato de talla sin reconocer: ' + parte);
    return parte;
  });
  return { valor: [...new Set(tallas)].join(', '), avisos };
}

/** Interpreta precios como "12,50 €", "1.234,56", "1,234.56" o "12.5". Devuelve "12.50". */
function normalizarPrecio(valor) {
  let texto = espacios(valor).replace(/(?:€|eur|euros?|\$|usd|£)/gi, '').replace(/\s+/g, '');
  const avisos = [];
  if (!texto) return { valor: '', avisos, numero: null };
  const negativo = /^-/.test(texto);
  texto = texto.replace(/^[-+]/, '');
  if (!/^[\d.,]+$/.test(texto)) return { valor: espacios(valor), avisos: ['Precio no numérico: ' + espacios(valor)], numero: null };
  const ultimoPunto = texto.lastIndexOf('.');
  const ultimaComa = texto.lastIndexOf(',');
  let numero;
  if (ultimoPunto !== -1 && ultimaComa !== -1) {
    const decimal = ultimoPunto > ultimaComa ? '.' : ',';
    const miles = decimal === '.' ? ',' : '.';
    numero = Number(texto.split(miles).join('').replace(decimal, '.'));
  } else {
    const separador = ultimoPunto !== -1 ? '.' : ultimaComa !== -1 ? ',' : null;
    if (!separador) numero = Number(texto);
    else {
      const trozos = texto.split(separador);
      const final = trozos[trozos.length - 1];
      if (trozos.length > 2 || final.length === 3) {
        // "1.234" o "1,234": en España suele ser separador de miles, pero no es seguro.
        numero = Number(trozos.join(''));
        if (trozos.length === 2) avisos.push('Confirmar precio: "' + espacios(valor) + '" se interpretó como ' + numero.toFixed(2));
      } else numero = Number(trozos.join('.'));
    }
  }
  if (!Number.isFinite(numero)) return { valor: espacios(valor), avisos: ['Precio no numérico: ' + espacios(valor)], numero: null };
  if (negativo) numero = -numero;
  if (numero < 0) avisos.push('Precio negativo: ' + espacios(valor));
  else if (numero === 0) avisos.push('Precio a cero');
  return { valor: numero.toFixed(2), avisos, numero };
}

function normalizarStock(valor) {
  const texto = espacios(valor).replace(/\s+/g, '');
  if (!texto) return { valor: '', avisos: [] };
  const numero = Number(texto.replace(/[.,]0+$/, ''));
  if (!Number.isInteger(numero)) return { valor: texto, avisos: ['Stock no numérico: ' + texto] };
  return { valor: String(numero), avisos: numero < 0 ? ['Stock negativo: ' + numero] : [] };
}

function digitoControlGtin(digitos) {
  const cuerpo = digitos.slice(0, -1);
  let suma = 0;
  for (let i = 0; i < cuerpo.length; i++) {
    const peso = (cuerpo.length - i) % 2 === 1 ? 3 : 1;
    suma += Number(cuerpo[i]) * peso;
  }
  return (10 - (suma % 10)) % 10;
}

function normalizarEan(valor) {
  const texto = espacios(valor);
  if (!texto) return { valor: '', avisos: [] };
  if (/^\d+(?:[.,]\d+)?E\+?\d+$/i.test(texto)) {
    return { valor: texto, avisos: ['EAN dañado por Excel (notación científica): ' + texto + '. Recupéralo del archivo original'] };
  }
  const digitos = texto.replace(/[\s-]/g, '');
  if (!/^\d+$/.test(digitos)) return { valor: texto, avisos: ['EAN con caracteres no válidos: ' + texto] };
  if (![8, 12, 13, 14].includes(digitos.length)) return { valor: digitos, avisos: ['EAN con longitud no válida (' + digitos.length + ' dígitos): ' + digitos] };
  if (digitoControlGtin(digitos) !== Number(digitos.at(-1))) return { valor: digitos, avisos: ['EAN con dígito de control incorrecto: ' + digitos] };
  return { valor: digitos, avisos: [] };
}

function normalizarImagen(valor) {
  const texto = espacios(valor);
  if (!texto) return { valor: '', avisos: [] };
  const urls = texto.split(/\s*[,|]\s*/).filter(Boolean);
  const malas = urls.filter(url => { try { return !/^https?:$/.test(new URL(url).protocol); } catch { return true; } });
  return { valor: urls.join(', '), avisos: malas.length ? ['URL de imagen no válida: ' + malas[0]] : [] };
}

module.exports = {
  clave, espacios, capitalizar, sinAcentos, COLORES,
  normalizarSku, normalizarColor, normalizarTallas, normalizarPrecio, normalizarStock, normalizarEan, normalizarImagen,
  digitoControlGtin,
};
