'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const { parse } = require('csv-parse/sync');
const { limpiarCatalogo, csvLimpio, csvRevision, informeHtml } = require('../src');

test('exportación de Shopify: columnas detectadas, filas de variantes e imágenes, columnas intactas', () => {
  const csv = [
    'Handle,Title,Body (HTML),Vendor,Type,Tags,Option1 Name,Option1 Value,Variant SKU,Variant Inventory Qty,Variant Price,Variant Barcode,Image Src',
    'camiseta-basica,Camiseta básica,<p>Algodón</p>,acme,camisetas,verano,Talla,S,CB-S,5,"19,90",8412345678905,https://cdn.example.com/cb.jpg',
    'camiseta-basica,,,,,,,M,CB-M,0,19.90,,',
    'camiseta-basica,,,,,,,,,,,,https://cdn.example.com/cb-2.jpg',
    'sudadera,SUDADERA CAPUCHA,,ACME,Camisetas,,Talla,L,SD-L,-1,0,8412345678901,ftp://x/y.jpg',
  ].join('\n');
  const r = limpiarCatalogo(Buffer.from(csv));
  assert.equal(r.delimitador, ',');
  assert.equal(r.mapa.handle, 'Handle');
  assert.equal(r.mapa.sku, 'Variant SKU');
  assert.equal(r.mapa.nombre, 'Title');
  assert.equal(r.mapa.marca, 'Vendor');
  assert.equal(r.mapa.categoria, 'Type');
  assert.equal(r.mapa.precio, 'Variant Price');
  assert.equal(r.mapa.ean, 'Variant Barcode');
  assert.equal(r.resumen.filasContinuacion, 2);
  const [primera, variante, imagen, sudadera] = r.resultados;
  assert.equal(primera.estado, 'OK');
  assert.equal(primera.salida[3], 'Acme', 'la marca en minúsculas se unifica con la grafía mixta');
  assert.equal(primera.salida[10], '19.90');
  assert.equal(variante.estado, 'OK', 'una fila de variante sin título no es un error');
  assert.equal(imagen.estado, 'OK', 'una fila solo de imagen no es un error');
  assert.equal(sudadera.estado, 'REVISAR');
  const textos = sudadera.incidencias.map(item => item.texto).join(' | ');
  for (const esperado of ['Stock negativo', 'Precio a cero', 'dígito de control', 'URL de imagen']) assert.match(textos, new RegExp(esperado));
  // Las columnas sin rol (Tags, Option1...) se copian sin cambios y el CSV conserva la cabecera.
  const salida = parse(csvLimpio(r), { bom: true });
  assert.deepEqual(salida[0], csv.split('\n')[0].split(','));
  assert.equal(salida[1][5], 'verano');
  assert.equal(salida[1][2], '<p>Algodón</p>');
});

test('WooCommerce en Windows-1252 con separador coma y SKU duplicado', () => {
  const texto = 'ID,SKU,Name,Categories,Regular price,Stock,Images\n' +
    '1,W-1,Pantalón niño,Ropa > Niños,"12,00",3,https://x.example/a.jpg\n' +
    '2,W-1,Pantalón niña,ropa>niños,15,2,https://x.example/b.jpg\n' +
    '3,,Gorra,Accesorios,,1,\n';
  const latin1 = Buffer.from(texto, 'latin1');
  const r = limpiarCatalogo(latin1);
  assert.equal(r.codificacion, 'Windows-1252');
  assert.equal(r.resultados[0].nombre, 'Pantalón niño');
  assert.equal(r.resultados[0].estado, 'ERROR');
  assert.match(r.resultados[0].errores[0], /SKU duplicado/);
  assert.equal(r.resultados[1].salida[3], 'Ropa > Niños', 'categorías jerárquicas unificadas');
  assert.equal(r.resultados[2].estado, 'ERROR');
  assert.ok(r.resultados[2].incidencias.some(item => item.texto === 'Campo vacío: precio'));
  assert.equal(r.resumen.error, 3);
  assert.equal(r.resumen.sinImagen, 1);
  const limpio = parse(csvLimpio(r, { excluirErrores: true }), { bom: true });
  assert.equal(limpio.length, 1, 'solo queda la cabecera');
});

test('errores claros con archivos que no son catálogos', () => {
  assert.throws(() => limpiarCatalogo(Buffer.from('')), /vacío/);
  assert.throws(() => limpiarCatalogo(Buffer.from('a;b\n1;2')), /ninguna columna de SKU ni de nombre/);
  assert.throws(() => limpiarCatalogo(Buffer.from('sku;sku\n1;2')), /repetidos/);
  assert.throws(() => limpiarCatalogo(Buffer.from('sku;nombre\n')), /no contiene filas/);
  assert.throws(() => limpiarCatalogo(Buffer.from('Mi ref;x\n1;2'), { columnas: { sku: 'No existe' } }), /no existe/);
  const r = limpiarCatalogo(Buffer.from('Mi ref;Texto\nA1;Uno'), { columnas: { sku: 'Mi ref', nombre: 'Texto' } });
  assert.equal(r.resultados[0].estado, 'OK');
});

test('variantes y nombres casi iguales se marcan para revisar', () => {
  const r = limpiarCatalogo(Buffer.from('sku;nombre;marca\nNX-041;Zapatilla Pulse Pro;Nivexo\nnx041-B;Zapatilla Pulse Pro;Nivexo\nZZ-9;Pulse Pro;Nivexo\nQQ-1;Otra cosa;Nivexo'));
  assert.match(r.resultados[1].avisos.join(), /Posible variante de NX-041/);
  assert.match(r.resultados[2].avisos.join(), /Nombre muy similar/);
  assert.equal(r.resultados[3].estado, 'OK');
});

test('catálogo grande: 20.000 filas en pocos segundos', () => {
  const filas = ['sku;nombre;marca;categoria;color;talla;precio'];
  for (let i = 0; i < 20000; i++) filas.push(['R-' + i, 'Producto modelo ' + (i % 500) + ' serie ' + i, 'marca' + (i % 30), 'cat ' + (i % 40), 'neg.', 'S-M-L', '9,95'].join(';'));
  const inicio = Date.now();
  const r = limpiarCatalogo(Buffer.from(filas.join('\n')));
  assert.equal(r.resumen.total, 20000);
  assert.ok(Date.now() - inicio < 15000, 'tardó ' + (Date.now() - inicio) + ' ms');
});

test('el informe HTML escapa los datos del catálogo', () => {
  const r = limpiarCatalogo(Buffer.from('sku;nombre\n<script>x</script>;normal\n;<img src=x onerror=alert(1)>'));
  const html = informeHtml(r, { archivo: '<b>a.csv</b>', empresa: '"Empresa"' });
  assert.ok(!html.includes('<script>x') && !html.includes('<img src=x') && !html.includes('<b>a.csv'));
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'));
  assert.match(csvRevision(r), /Falta SKU/);
});

test('la línea de comandos genera los cuatro archivos', () => {
  const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), 'ecc-'));
  const raiz = path.join(__dirname, '..');
  const salida = execFileSync(process.execPath, [path.join(raiz, 'bin/catalog-cleaner.js'),
    path.join(raiz, 'examples/catalogo_proveedor_original.csv'), '--config', path.join(raiz, 'examples/configuracion-demo.json'),
    '--salida', carpeta], { encoding: 'utf8' });
  assert.match(salida, /15 filas · OK 6 · REVISAR 8 · ERROR 1/);
  for (const sufijo of ['_limpio.csv', '_revision.csv', '_informe.html', '_informe.txt']) {
    assert.ok(fs.existsSync(path.join(carpeta, 'catalogo_proveedor_original' + sufijo)), sufijo);
  }
  fs.rmSync(carpeta, { recursive: true, force: true });
});
