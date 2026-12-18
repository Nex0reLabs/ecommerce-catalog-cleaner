'use strict';

const { parse } = require('csv-parse/sync');
const { decodificar, detectarDelimitador, mapearColumnas } = require('./detect');
const n = require('./normalize');
const { detectarDuplicados } = require('./duplicates');

const NOMBRES_ROL = {
  handle: 'handle', sku: 'SKU', nombre: 'nombre', marca: 'marca', categoria: 'categoría', color: 'color', talla: 'tallas',
  descripcion: 'descripción', precio: 'precio', stock: 'stock', ean: 'EAN', imagen: 'imagen',
};

const TIPOS = [
  ['obligatorio', /^Falta /], ['vacio', /^Campo vacío/], ['duplicado', /^SKU duplicado|^SKU muy similar|^Nombre muy similar/],
  ['variante', /^Posible variante/], ['sku', /^SKU con/], ['talla', /talla/i], ['color', /color/i],
  ['precio', /^Precio|^Confirmar precio/], ['stock', /^Stock/], ['ean', /^EAN/], ['imagen', /imagen/i], ['formato', /./],
];
const tipoDe = texto => TIPOS.find(([, patron]) => patron.test(texto))[0];

function diccionario(objeto = {}) {
  return new Map(Object.entries(objeto).map(([desde, hacia]) => [n.clave(desde), hacia]));
}

const esMayusculas = texto => /\p{Lu}/u.test(texto) && texto === texto.toLocaleUpperCase('es');
const esMinusculas = texto => /\p{Ll}/u.test(texto) && texto === texto.toLocaleLowerCase('es');
const PEQUENAS = new Set(['de', 'del', 'la', 'el', 'y', 'e', 'en', 'para', 'con', 'a', 'of', 'and', 'the']);
const tituloPalabras = texto => texto.toLocaleLowerCase('es').split(' ')
  .map((palabra, i) => i > 0 && PEQUENAS.has(palabra) ? palabra : n.capitalizar(palabra)).join(' ');

/**
 * Unifica las distintas grafías de un mismo valor (marca, categoría) dentro del archivo.
 * Prioridad: diccionario de configuración > grafía más frecuente > grafía con mayúsculas y minúsculas.
 */
function formasCanonicas(valores, dic, { jerarquia = false } = {}) {
  const limpiar = valor => {
    const texto = n.espacios(valor);
    return jerarquia ? texto.split(/\s*>\s*/).filter(Boolean).join(' > ') : texto;
  };
  const grupos = new Map();
  for (const valor of valores) {
    const texto = limpiar(valor);
    if (!texto) continue;
    const k = n.clave(texto);
    if (!grupos.has(k)) grupos.set(k, new Map());
    grupos.get(k).set(texto, (grupos.get(k).get(texto) || 0) + 1);
  }
  const canon = new Map();
  for (const [k, formas] of grupos) {
    if (dic.has(k)) { canon.set(k, dic.get(k)); continue; }
    const mixta = forma => !esMayusculas(forma) && !esMinusculas(forma);
    const [mejor] = [...formas].sort((a, b) => b[1] - a[1] || Number(mixta(b[0])) - Number(mixta(a[0])))[0];
    // Si solo hay grafías en minúsculas, se capitaliza; las mayúsculas se respetan (pueden ser siglas).
    canon.set(k, esMinusculas(mejor) || (formas.size > 1 && esMayusculas(mejor)) ? tituloPalabras(mejor) : mejor);
  }
  return valor => {
    const texto = limpiar(valor);
    return texto ? canon.get(n.clave(texto)) ?? texto : '';
  };
}

/**
 * Limpia un catálogo CSV.
 * @param {Buffer|string} entrada contenido del archivo
 * @param {object} config { columnas, obligatorias, marcas, categorias, colores, delimitador }
 */
function limpiarCatalogo(entrada, config = {}) {
  const { texto, codificacion } = Buffer.isBuffer(entrada) ? decodificar(entrada) : { texto: String(entrada).replace(/^\ufeff/, ''), codificacion: 'UTF-8' };
  if (!texto.trim()) throw new Error('El archivo está vacío.');
  const delimitador = config.delimitador || detectarDelimitador(texto);
  const registros = parse(texto, {
    delimiter: delimitador, bom: true, skip_empty_lines: true, relax_column_count: true, relax_quotes: true,
  });
  const cabeceras = registros.shift().map(cabecera => n.espacios(cabecera));
  if (cabeceras.some(cabecera => !cabecera)) throw new Error('La primera fila tiene columnas sin nombre. Revisa la cabecera del CSV.');
  const repetidas = cabeceras.filter((cabecera, i) => cabeceras.indexOf(cabecera) !== i);
  if (repetidas.length) throw new Error('El CSV contiene encabezados repetidos: ' + [...new Set(repetidas)].join(', '));
  const filasCsv = registros.filter(fila => fila.some(celda => n.espacios(celda)));
  if (filasCsv.length === 0) throw new Error('El CSV no contiene filas de productos.');

  const mapa = mapearColumnas(cabeceras, config.columnas);
  if (!mapa.sku && !mapa.nombre) {
    throw new Error('No se encontró ninguna columna de SKU ni de nombre de producto. Indica las columnas con --config ' +
      '(ver README). Cabeceras encontradas: ' + cabeceras.join(', '));
  }
  const obligatorias = (config.obligatorias ?? ['sku', 'nombre']).filter(rol => mapa[rol]);
  // Campos vacíos que dejan la ficha incompleta (REVISAR). Configurable con "recomendadas".
  const recomendadas = (config.recomendadas ?? ['categoria', 'precio']).filter(rol => mapa[rol] && !obligatorias.includes(rol));
  for (const rol of [...(config.obligatorias ?? []), ...(config.recomendadas ?? [])]) {
    if (!(rol in NOMBRES_ROL)) throw new Error('Campo desconocido en la configuración: ' + rol);
  }
  const indiceDe = Object.fromEntries(Object.entries(mapa).map(([rol, columna]) => [rol, cabeceras.indexOf(columna)]));
  const valor = (fila, rol) => indiceDe[rol] === undefined ? '' : String(fila[indiceDe[rol]] ?? '');

  const marca = formasCanonicas(filasCsv.map(fila => valor(fila, 'marca')), diccionario(config.marcas));
  const categoria = formasCanonicas(filasCsv.map(fila => valor(fila, 'categoria')), diccionario(config.categorias), { jerarquia: true });
  const colores = diccionario(config.colores);

  const vistos = new Set();
  const noReconocidos = new Map();
  const estadisticas = { sinPrecio: 0, sinImagen: 0, sinDescripcion: 0, nombresMayusculas: 0, columnasDeMas: 0 };
  const procesadas = filasCsv.map((original, i) => {
    const numero = i + 2; // Número de fila en el archivo, contando la cabecera.
    const salida = cabeceras.map((_, c) => String(original[c] ?? ''));
    const avisos = [];
    const errores = [];
    if (original.length > cabeceras.length && original.slice(cabeceras.length).some(celda => n.espacios(celda))) {
      avisos.push('La fila tiene más columnas que la cabecera; revisa separadores o comillas');
      estadisticas.columnasDeMas++;
    }
    const handle = n.espacios(valor(original, 'handle'));
    const continuacion = Boolean(handle && vistos.has(handle));
    if (handle) vistos.add(handle);
    const poner = (rol, nuevo) => { if (indiceDe[rol] !== undefined) salida[indiceDe[rol]] = nuevo; };
    const aplicar = (rol, resultado) => { poner(rol, resultado.valor); avisos.push(...resultado.avisos); return resultado.valor; };

    const sku = mapa.sku ? aplicar('sku', n.normalizarSku(valor(original, 'sku'))) : '';
    const nombre = n.espacios(valor(original, 'nombre'));
    poner('nombre', nombre);
    if (nombre.length > 4 && esMayusculas(nombre)) estadisticas.nombresMayusculas++;
    const marcaFinal = marca(valor(original, 'marca'));
    poner('marca', marcaFinal);
    const categoriaFinal = categoria(valor(original, 'categoria'));
    poner('categoria', categoriaFinal);
    let colorFinal = '';
    if (mapa.color) {
      const color = n.normalizarColor(valor(original, 'color'), colores);
      colorFinal = aplicar('color', color);
      if (!color.reconocido) noReconocidos.set(color.valor, (noReconocidos.get(color.valor) || 0) + 1);
    }
    if (mapa.talla) aplicar('talla', n.normalizarTallas(valor(original, 'talla')));
    if (mapa.precio) aplicar('precio', n.normalizarPrecio(valor(original, 'precio')));
    if (mapa.stock) aplicar('stock', n.normalizarStock(valor(original, 'stock')));
    if (mapa.ean) aplicar('ean', n.normalizarEan(valor(original, 'ean')));
    if (mapa.imagen) aplicar('imagen', n.normalizarImagen(valor(original, 'imagen')));
    if (mapa.descripcion) poner('descripcion', valor(original, 'descripcion').trim());

    if (!continuacion) {
      for (const rol of obligatorias) if (!n.espacios(valor(original, rol))) errores.push('Falta ' + NOMBRES_ROL[rol]);
      for (const rol of recomendadas) if (!n.espacios(valor(original, rol))) avisos.push('Campo vacío: ' + NOMBRES_ROL[rol]);
      if (mapa.precio && !n.espacios(valor(original, 'precio'))) estadisticas.sinPrecio++;
      if (mapa.imagen && !n.espacios(valor(original, 'imagen'))) estadisticas.sinImagen++;
      if (mapa.descripcion && !n.espacios(valor(original, 'descripcion'))) estadisticas.sinDescripcion++;
    }
    const cambios = cabeceras.map((columna, c) => ({ columna, antes: String(original[c] ?? ''), despues: salida[c] }))
      .filter(cambio => cambio.antes !== cambio.despues);
    return { numero, salida, avisos, errores, cambios, continuacion,
      clave: { numero, sku, nombre, marca: marcaFinal, categoria: categoriaFinal, color: colorFinal, continuacion } };
  });

  const duplicados = detectarDuplicados(procesadas.map(fila => fila.clave));
  const resultados = procesadas.map((fila, i) => {
    const errores = [...fila.errores, ...duplicados.errores[i]];
    const avisos = [...new Set([...fila.avisos, ...duplicados.avisos[i]])];
    const estado = errores.length ? 'ERROR' : avisos.length ? 'REVISAR' : 'OK';
    return { numero: fila.numero, sku: fila.clave.sku, nombre: fila.clave.nombre, estado, errores, avisos,
      incidencias: [...errores, ...avisos].map(texto => ({ tipo: tipoDe(texto), texto })),
      cambios: fila.cambios, salida: fila.salida, continuacion: fila.continuacion };
  });

  const contar = estado => resultados.filter(fila => fila.estado === estado).length;
  const porTipo = {};
  for (const fila of resultados) for (const tipo of new Set(fila.incidencias.map(item => item.tipo))) porTipo[tipo] = (porTipo[tipo] || 0) + 1;
  const celdasModificadas = {};
  for (const fila of resultados) for (const cambio of fila.cambios) celdasModificadas[cambio.columna] = (celdasModificadas[cambio.columna] || 0) + 1;
  return {
    cabeceras, delimitador, codificacion, mapa, resultados,
    resumen: {
      total: resultados.length, ok: contar('OK'), revisar: contar('REVISAR'), error: contar('ERROR'),
      filasContinuacion: resultados.filter(fila => fila.continuacion).length,
      porTipo, celdasModificadas, filasModificadas: resultados.filter(fila => fila.cambios.length).length,
      coloresNoReconocidos: [...noReconocidos].sort((a, b) => b[1] - a[1]).slice(0, 20),
      columnasSinUsar: cabeceras.filter(cabecera => !Object.values(mapa).includes(cabecera)),
      obligatoriasSinColumna: (config.obligatorias ?? ['sku', 'nombre']).filter(rol => !mapa[rol]),
      ...estadisticas,
    },
  };
}

module.exports = { limpiarCatalogo, formasCanonicas, NOMBRES_ROL };
