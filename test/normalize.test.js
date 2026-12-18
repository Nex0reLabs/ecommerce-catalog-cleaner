'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const n = require('../src/normalize');

test('precios en formatos españoles e ingleses', () => {
  const precio = valor => n.normalizarPrecio(valor);
  assert.equal(precio('12,5 €').valor, '12.50');
  assert.equal(precio('1.234,56').valor, '1234.56');
  assert.equal(precio('1,234.56').valor, '1234.56');
  assert.equal(precio('EUR 19.99').valor, '19.99');
  assert.equal(precio('').valor, '');
  assert.deepEqual(precio('1.234').avisos, ['Confirmar precio: "1.234" se interpretó como 1234.00']);
  assert.deepEqual(precio('0').avisos, ['Precio a cero']);
  assert.match(precio('-5').avisos[0], /negativo/);
  assert.match(precio('consultar').avisos[0], /no numérico/);
  assert.equal(precio('consultar').valor, 'consultar');
});

test('EAN: dígito de control, longitud y notación científica de Excel', () => {
  assert.deepEqual(n.normalizarEan('8412345678905'), { valor: '8412345678905', avisos: [] });
  assert.deepEqual(n.normalizarEan('841 2345 678905').avisos, []);
  assert.match(n.normalizarEan('8412345678901').avisos[0], /dígito de control/);
  assert.match(n.normalizarEan('8,41235E+12').avisos[0], /notación científica/);
  assert.match(n.normalizarEan('12345').avisos[0], /longitud/);
  assert.match(n.normalizarEan('84123ABC').avisos[0], /caracteres/);
});

test('colores: abreviaturas, inglés, combinaciones y valores desconocidos', () => {
  assert.equal(n.normalizarColor('neg.').valor, 'Negro');
  assert.equal(n.normalizarColor('NAVY').valor, 'Azul marino');
  assert.equal(n.normalizarColor('blanco/negro').valor, 'Blanco/Negro');
  assert.equal(n.normalizarColor('Rojo - White').valor, 'Rojo/Blanco');
  const raro = n.normalizarColor('verde agua cristalino');
  assert.equal(raro.reconocido, false);
  assert.equal(raro.valor, 'Verde agua cristalino');
  assert.equal(n.normalizarColor('azulón', new Map([['azulon', 'Azul eléctrico']])).valor, 'Azul eléctrico');
  assert.equal(n.normalizarColor('varios').avisos.length, 1);
});

test('tallas: letras, números, medias tallas, infantiles, talla única y rangos dudosos', () => {
  assert.equal(n.normalizarTallas('s-m-l').valor, 'S, M, L');
  assert.equal(n.normalizarTallas('40/41/42,5').valor, '40, 41, 42.5');
  assert.equal(n.normalizarTallas('EU 37, EU38').valor, 'EU 37, EU 38');
  assert.equal(n.normalizarTallas('2XL | 3XL').valor, '2XL, 3XL');
  assert.equal(n.normalizarTallas('T.U.').valor, 'Talla única');
  assert.equal(n.normalizarTallas('4 años, 6A').valor, '4 años, 6 años');
  assert.deepEqual(n.normalizarTallas('40-43').avisos, ['Confirmar significado del rango de tallas: 40-43']);
  assert.match(n.normalizarTallas('gigante').avisos[0], /sin reconocer/);
});

test('stock, imágenes y SKU', () => {
  assert.deepEqual(n.normalizarStock('12'), { valor: '12', avisos: [] });
  assert.deepEqual(n.normalizarStock('3,00'), { valor: '3', avisos: [] });
  assert.match(n.normalizarStock('-2').avisos[0], /negativo/);
  assert.match(n.normalizarStock('mucho').avisos[0], /no numérico/);
  assert.deepEqual(n.normalizarImagen('https://cdn.example.com/a.jpg').avisos, []);
  assert.match(n.normalizarImagen('img/a.jpg').avisos[0], /no válida/);
  assert.deepEqual(n.normalizarSku('  AB-1  '), { valor: 'AB-1', avisos: [] });
  assert.match(n.normalizarSku('AB 1').avisos[0], /espacios internos/);
});
