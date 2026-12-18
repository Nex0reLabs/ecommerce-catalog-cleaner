'use strict';

// Lectura robusta de CSV reales: codificación, separador y columnas.

const DELIMITADORES = [';', ',', '\t', '|'];

/** Devuelve el texto y la codificación detectada (UTF-8 o Windows-1252, típico de Excel en español). */
function decodificar(buffer) {
  let bytes = buffer;
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) bytes = bytes.subarray(3);
  try {
    return { texto: new TextDecoder('utf-8', { fatal: true }).decode(bytes), codificacion: 'UTF-8' };
  } catch {
    return { texto: new TextDecoder('windows-1252').decode(bytes), codificacion: 'Windows-1252' };
  }
}

/** Elige el separador más frecuente fuera de comillas en la primera línea. */
function detectarDelimitador(texto) {
  let linea = '';
  let comillas = false;
  for (const caracter of texto) {
    if (caracter === '"') comillas = !comillas;
    if (!comillas && (caracter === '\n' || caracter === '\r')) break;
    if (!comillas) linea += caracter;
  }
  let mejor = ';';
  let maximo = 0;
  for (const delimitador of DELIMITADORES) {
    const veces = linea.split(delimitador).length - 1;
    if (veces > maximo) { maximo = veces; mejor = delimitador; }
  }
  return mejor;
}

function normalizarCabecera(nombre) {
  return String(nombre ?? '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
    .replace(/\(.*?\)/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
}

// Sinónimos habituales en archivos de proveedores, Shopify, WooCommerce y PrestaShop.
const SINONIMOS = {
  handle: ['handle', 'url handle'],
  sku: ['sku', 'variant sku', 'ref', 'referencia', 'ref prov', 'ref proveedor', 'referencia proveedor', 'reference',
    'reference #', 'codigo', 'cod', 'cod articulo', 'codigo articulo', 'code', 'product code', 'item code', 'articulo id'],
  nombre: ['nombre', 'name', 'title', 'titulo', 'articulo', 'producto', 'product', 'product name', 'nombre producto',
    'descripcion corta articulo', 'denominacion'],
  marca: ['marca', 'brand', 'brands', 'vendor', 'fabricante', 'manufacturer', 'proveedor marca'],
  categoria: ['categoria', 'categorias', 'category', 'categories', 'familia', 'product category', 'type', 'tipo',
    'seccion', 'subfamilia', 'product type'],
  color: ['color', 'colour', 'col', 'colores', 'color principal'],
  talla: ['talla', 'tallas', 'talla disp', 'tallas disponibles', 'size', 'sizes', 'medida'],
  descripcion: ['descripcion', 'description', 'detalle', 'body html', 'body', 'desc', 'descripcion larga', 'long description'],
  precio: ['precio', 'price', 'regular price', 'variant price', 'pvp', 'precio venta', 'price tax excluded',
    'price tax included', 'precio sin iva', 'precio con iva', 'pvp iva incluido', 'precio unitario'],
  stock: ['stock', 'cantidad', 'quantity', 'qty', 'existencias', 'variant inventory qty', 'inventario', 'unidades'],
  ean: ['ean', 'ean13', 'gtin', 'barcode', 'variant barcode', 'codigo barras', 'codigo de barras', 'upc', 'ean 13'],
  imagen: ['imagen', 'image', 'images', 'image src', 'imagen url', 'url imagen', 'foto', 'imagenes', 'image url', 'variant image'],
};

/**
 * Asocia cada rol (sku, nombre, precio...) con una columna del archivo.
 * `forzadas` permite indicar columnas concretas, p. ej. { sku: 'Mi Ref' }.
 */
function mapearColumnas(cabeceras, forzadas = {}) {
  const mapa = {};
  const usadas = new Set();
  for (const [rol, columna] of Object.entries(forzadas)) {
    if (!(rol in SINONIMOS)) throw new Error('Rol de columna desconocido en la configuración: ' + rol);
    if (!cabeceras.includes(columna)) throw new Error('La columna "' + columna + '" indicada para ' + rol + ' no existe en el CSV.');
    mapa[rol] = columna;
    usadas.add(columna);
  }
  const normalizadas = cabeceras.map(normalizarCabecera);
  for (const [rol, sinonimos] of Object.entries(SINONIMOS)) {
    if (mapa[rol]) continue;
    const lista = sinonimos.map(normalizarCabecera);
    let indice = normalizadas.findIndex((cabecera, i) => !usadas.has(cabeceras[i]) && lista.includes(cabecera));
    // Cabeceras como "Categories (x,y,z...)" o "Precio de venta (EUR)".
    if (indice === -1) indice = normalizadas.findIndex((cabecera, i) => !usadas.has(cabeceras[i]) &&
      lista.some(sinonimo => sinonimo.length >= 4 && cabecera.startsWith(sinonimo + ' ')));
    if (indice !== -1) { mapa[rol] = cabeceras[indice]; usadas.add(cabeceras[indice]); }
  }
  return mapa;
}

module.exports = { decodificar, detectarDelimitador, mapearColumnas, normalizarCabecera, SINONIMOS };
