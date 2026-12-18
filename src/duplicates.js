'use strict';

const { sinAcentos } = require('./normalize');

// Detección conservadora de duplicados y variantes. Usa índices en lugar de comparar
// todos los pares, para que funcione con catálogos de decenas de miles de filas.

const claveSku = sku => String(sku).toUpperCase().replace(/[-_.\s/]/g, '');

const GENERICAS = new Set([
  'camis', 'camiseta', 'camisetas', 'zap', 'zapa', 'zapas', 'zapatilla', 'zapatillas', 'run', 'running',
  'pantalon', 'pantalones', 'sud', 'sudadera', 'sudaderas', 'h', 'hombre', 'mujer', 'unisex', 'nino', 'nina',
  'de', 'del', 'la', 'el', 'los', 'las', 'para', 'con', 'sin', 'y', 'en', 'the', 'and', 'for', 'with',
  'mc', 'ml', 'manga', 'corta', 'corto', 'larga', 'largo', 'talla', 'pack',
  'neg', 'negro', 'negra', 'black', 'bco', 'blanco', 'blanca', 'white', 'az', 'azul', 'mar', 'marino', 'blue',
  'gris', 'grey', 'gray', 'rojo', 'roja', 'red', 'verde', 'green', 'rosa', 'pink', 'amarillo',
]);

function palabras(titulo) {
  const lista = sinAcentos(String(titulo).toLowerCase()).match(/[\p{L}\p{N}]+/gu) ?? [];
  return new Set(lista.filter(palabra => !GENERICAS.has(palabra)));
}

/**
 * filas: [{ sku, nombre, marca, categoria, color, continuacion }]
 * Devuelve un array de avisos por fila y, aparte, los índices con SKU idéntico.
 */
function detectarDuplicados(filas, { maxPorPalabra = 200 } = {}) {
  const avisos = filas.map(() => []);
  const errores = filas.map(() => []);
  const ref = i => filas[i].sku || 'fila ' + filas[i].numero;
  const anotar = (lista, i, texto) => { if (!lista[i].includes(texto)) lista[i].push(texto); };

  // 1. SKU idéntico (error) o igual salvo mayúsculas y separadores (revisar).
  const exactos = new Map();
  const parecidos = new Map();
  filas.forEach((fila, i) => {
    if (!fila.sku) return;
    const exacto = fila.sku.toUpperCase();
    if (!exactos.has(exacto)) exactos.set(exacto, []);
    exactos.get(exacto).push(i);
    const parecido = claveSku(fila.sku);
    if (!parecidos.has(parecido)) parecidos.set(parecido, []);
    parecidos.get(parecido).push(i);
  });
  for (const grupo of exactos.values()) {
    if (grupo.length < 2) continue;
    for (const i of grupo) anotar(errores, i, 'SKU duplicado: ' + filas[i].sku + ' aparece ' + grupo.length + ' veces');
  }
  for (const grupo of parecidos.values()) {
    const distintos = new Set(grupo.map(i => filas[i].sku.toUpperCase()));
    if (distintos.size < 2) continue;
    for (const i of grupo) for (const j of grupo) {
      if (filas[i].sku.toUpperCase() !== filas[j].sku.toUpperCase()) anotar(avisos, i, 'SKU muy similar a ' + ref(j));
    }
  }

  // 2. Variantes: SKU = SKU base + sufijo corto (NX-041-B, NX-041-42).
  for (const [i, fila] of filas.entries()) {
    const partes = fila.sku.match(/^(.+?)[-_.\s/]+([a-z0-9]{1,3})$/i);
    if (!partes) continue;
    const base = claveSku(partes[1]);
    if (base.length < 4) continue;
    for (const j of parecidos.get(base) ?? []) {
      if (j === i) continue;
      anotar(avisos, i, 'Posible variante de ' + ref(j));
      anotar(avisos, j, 'Posible variante asociada: ' + ref(i));
    }
  }

  // 3. Nombres casi iguales con la misma marca, categoría y color (si constan).
  const conjuntos = filas.map(fila => fila.continuacion ? new Set() : palabras(fila.nombre));
  const indice = new Map();
  conjuntos.forEach((conjunto, i) => {
    for (const palabra of conjunto) {
      if (!indice.has(palabra)) indice.set(palabra, []);
      indice.get(palabra).push(i);
    }
  });
  const util = palabra => { const lista = indice.get(palabra); return lista.length >= 2 && lista.length <= maxPorPalabra; };
  for (const [palabra, lista] of indice) {
    if (!util(palabra)) continue;
    for (let x = 0; x < lista.length; x++) for (let y = x + 1; y < lista.length; y++) {
      const i = lista[x], j = lista[y];
      // Cada par se evalúa una sola vez: desde la primera palabra útil que comparten.
      const primera = [...conjuntos[i]].filter(otra => conjuntos[j].has(otra) && util(otra)).sort()[0];
      if (primera !== palabra) continue;
      const a = filas[i], b = filas[j];
      if (a.sku && b.sku && claveSku(a.sku) === claveSku(b.sku)) continue;
      if (['marca', 'categoria', 'color'].some(campo => a[campo] && b[campo] && a[campo] !== b[campo])) continue;
      const comunes = [...conjuntos[i]].filter(palabra => conjuntos[j].has(palabra)).length;
      if (comunes < 2) continue;
      const similitud = (2 * comunes) / (conjuntos[i].size + conjuntos[j].size);
      const umbral = a.marca && a.categoria && a.marca === b.marca && a.categoria === b.categoria ? 0.9 : 0.95;
      if (similitud < umbral) continue;
      anotar(avisos, i, 'Nombre muy similar al de ' + ref(j));
      anotar(avisos, j, 'Nombre muy similar al de ' + ref(i));
    }
  }
  return { avisos, errores };
}

module.exports = { detectarDuplicados, claveSku, palabras };
