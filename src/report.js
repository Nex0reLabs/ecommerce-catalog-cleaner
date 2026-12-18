'use strict';

const { NOMBRES_ROL } = require('./clean');

const TIPOS = {
  obligatorio: 'Faltan datos obligatorios', vacio: 'Fichas con campos vacíos', duplicado: 'SKU o nombre duplicado', variante: 'Posibles variantes sin agrupar',
  sku: 'SKU con formato dudoso', talla: 'Tallas por confirmar', color: 'Colores por confirmar', precio: 'Precios por revisar',
  stock: 'Stock por revisar', ean: 'EAN/GTIN no válidos', imagen: 'Imágenes no válidas', formato: 'Problemas de formato',
};

const e = valor => String(valor ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const porcentaje = (parte, total) => total ? Math.round((parte / total) * 100) + ' %' : '0 %';

function informeTexto(r, { archivo = '' } = {}) {
  const s = r.resumen;
  const lineas = [
    'AUDITORÍA DEL CATÁLOGO' + (archivo ? ' · ' + archivo : ''), '',
    'Filas analizadas: ' + s.total + (s.filasContinuacion ? ' (' + s.filasContinuacion + ' de variantes o imágenes adicionales)' : ''),
    'OK: ' + s.ok + ' · REVISAR: ' + s.revisar + ' · ERROR: ' + s.error,
    'Filas corregidas automáticamente: ' + s.filasModificadas, '',
    'INCIDENCIAS POR TIPO (filas afectadas)',
    ...Object.entries(s.porTipo).map(([tipo, filas]) => '- ' + (TIPOS[tipo] || tipo) + ': ' + filas),
    '', 'CALIDAD DE LAS FICHAS',
    ...(r.mapa.precio ? ['- Sin precio: ' + s.sinPrecio] : []),
    ...(r.mapa.imagen ? ['- Sin imagen: ' + s.sinImagen] : []),
    ...(r.mapa.descripcion ? ['- Sin descripción: ' + s.sinDescripcion] : []),
    '- Nombres en MAYÚSCULAS: ' + s.nombresMayusculas, '',
    'COLUMNAS DETECTADAS',
    ...Object.entries(r.mapa).map(([rol, columna]) => '- ' + NOMBRES_ROL[rol] + ': ' + columna),
    ...(s.columnasSinUsar.length ? ['- Sin tratar (se copian tal cual): ' + s.columnasSinUsar.join(', ')] : []),
    '', 'FILAS QUE REQUIEREN ATENCIÓN', '',
  ];
  const pendientes = r.resultados.filter(fila => fila.estado !== 'OK');
  for (const fila of pendientes) {
    lineas.push('Fila ' + fila.numero + ' · ' + fila.estado + ' · SKU: ' + (fila.sku || 'sin SKU') + ' · ' + (fila.nombre || 'sin nombre'));
    for (const item of fila.incidencias) lineas.push('  - ' + item.texto);
  }
  if (!pendientes.length) lineas.push('No hay filas pendientes de revisión.');
  return lineas.join('\n') + '\n';
}

function informeHtml(r, { archivo = '', empresa = '', contacto = '', limite = 300 } = {}) {
  const s = r.resumen;
  const kpi = (numero, etiqueta, clase = '') => '<div class="kpi ' + clase + '"><b>' + e(numero) + '</b><span>' + e(etiqueta) + '</span></div>';
  const barra = '<div class="barra" role="img" aria-label="' + e('OK ' + s.ok + ', revisar ' + s.revisar + ', error ' + s.error) + '">' +
    [['ok', s.ok], ['revisar', s.revisar], ['error', s.error]].filter(([, v]) => v)
      .map(([clase, v]) => '<i class="' + clase + '" style="width:' + (v / s.total) * 100 + '%"></i>').join('') + '</div>';
  const tipos = Object.entries(s.porTipo).sort((a, b) => b[1] - a[1]);
  const pendientes = r.resultados.filter(fila => fila.estado !== 'OK')
    .sort((a, b) => (a.estado === 'ERROR' ? 0 : 1) - (b.estado === 'ERROR' ? 0 : 1) || a.numero - b.numero);
  const ejemplos = r.resultados.filter(fila => fila.cambios.length).slice(0, 8);
  const calidad = [
    r.mapa.precio && ['Sin precio', s.sinPrecio], r.mapa.imagen && ['Sin imagen', s.sinImagen],
    r.mapa.descripcion && ['Sin descripción', s.sinDescripcion], ['Nombres en MAYÚSCULAS', s.nombresMayusculas],
  ].filter(Boolean);
  const productos = s.total - s.filasContinuacion;
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>Auditoría de catálogo${archivo ? ' · ' + e(archivo) : ''}</title><style>
*{box-sizing:border-box}body{margin:0;font:15px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;color:#17233a;background:#f2f5f9}
main{max-width:1040px;margin:0 auto;padding:40px 28px 60px}header{background:linear-gradient(135deg,#123c69,#1f7a8c);color:#fff;border-radius:18px;padding:34px 36px;margin-bottom:26px}
header p{margin:4px 0;opacity:.9}h1{font-size:34px;line-height:1.1;margin:8px 0 14px;letter-spacing:-.02em}.eyebrow{text-transform:uppercase;letter-spacing:.12em;font-size:12px;font-weight:700}
h2{font-size:21px;margin:34px 0 12px}section{background:#fff;border-radius:14px;padding:22px 26px;margin:18px 0;box-shadow:0 1px 2px #0001}
.kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}.kpi{background:#f2f6fb;border-radius:12px;padding:14px 16px}.kpi b{display:block;font-size:28px;line-height:1.1}
.kpi span{color:#46566e;font-size:13px}.kpi.ok b{color:#18794e}.kpi.revisar b{color:#a35c00}.kpi.error b{color:#b4232f}
.barra{display:flex;height:12px;border-radius:9px;overflow:hidden;background:#e5eaf0;margin:16px 0 4px}.barra i{display:block}.barra .ok{background:#2f9e6b}.barra .revisar{background:#f0a531}.barra .error{background:#d6434f}
table{width:100%;border-collapse:collapse;font-size:13.5px}th,td{text-align:left;padding:8px 10px;border-bottom:1px solid #e3e8ef;vertical-align:top;overflow-wrap:anywhere}
th{background:#f2f6fb;font-weight:650;color:#30425c}td ul{margin:0;padding-left:18px}.estado{font-weight:700;font-size:12px;border-radius:99px;padding:2px 9px;white-space:nowrap}
.estado.ERROR{background:#fde7e9;color:#a01d29}.estado.REVISAR{background:#fff1da;color:#8a4d00}del{color:#a01d29;background:#fdeff0}ins{color:#18794e;background:#e8f6ee;text-decoration:none}
.nota{color:#5b6b82;font-size:13px}.dos{display:grid;grid-template-columns:1fr 1fr;gap:18px}code{background:#f2f6fb;padding:1px 5px;border-radius:4px}
@media(max-width:720px){.kpis,.dos{grid-template-columns:1fr 1fr}main{padding:18px 12px}header{padding:24px}}
@media print{body{background:#fff}section{box-shadow:none;border:1px solid #e3e8ef;break-inside:avoid}header{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
</style></head><body><main>
<header><div class="eyebrow">${e(empresa || 'Ecommerce Catalog Cleaner')}</div><h1>Auditoría del catálogo</h1>
<p>${e(archivo)} · ${e(productos)} productos${s.filasContinuacion ? ' (' + e(s.total) + ' filas con variantes e imágenes)' : ''}</p>
<p>Codificación ${e(r.codificacion)} · separador <code style="color:#123c69">${e(r.delimitador === '\t' ? 'tab' : r.delimitador)}</code> · ${e(new Date().toLocaleDateString('es-ES', { dateStyle: 'long' }))}</p>
${contacto ? '<p>' + e(contacto) + '</p>' : ''}</header>
<section><h2 style="margin-top:0">Resumen</h2><div class="kpis">${kpi(s.total, 'filas analizadas')}${kpi(s.ok, 'OK · ' + porcentaje(s.ok, s.total), 'ok')}${kpi(s.revisar, 'a revisar · ' + porcentaje(s.revisar, s.total), 'revisar')}${kpi(s.error, 'con error · ' + porcentaje(s.error, s.total), 'error')}</div>${barra}
<p class="nota">${e(s.filasModificadas)} filas se corrigieron automáticamente (espacios, mayúsculas, colores, tallas, precios y grafías de marca o categoría). Los datos dudosos no se inventan: se conservan y se marcan para revisión.</p></section>
<div class="dos"><section><h2 style="margin-top:0">Incidencias por tipo</h2>${tipos.length ? '<table><thead><tr><th>Tipo</th><th>Filas</th></tr></thead><tbody>' +
    tipos.map(([tipo, filas]) => '<tr><td>' + e(TIPOS[tipo] || tipo) + '</td><td>' + e(filas) + '</td></tr>').join('') + '</tbody></table>' : '<p>Sin incidencias.</p>'}</section>
<section><h2 style="margin-top:0">Calidad de las fichas</h2><table><tbody>${calidad.map(([etiqueta, valor]) => '<tr><td>' + e(etiqueta) + '</td><td>' + e(valor) + ' · ' + e(porcentaje(valor, productos)) + '</td></tr>').join('')}</tbody></table>
${s.coloresNoReconocidos.length ? '<p class="nota">Colores fuera del diccionario (se conservan): ' + s.coloresNoReconocidos.slice(0, 10).map(([color, veces]) => e(color) + ' (' + e(veces) + ')').join(', ') + '</p>' : ''}</section></div>
${ejemplos.length ? '<section><h2 style="margin-top:0">Ejemplos de correcciones</h2><table><thead><tr><th style="width:70px">Fila</th><th>Cambios</th></tr></thead><tbody>' +
    ejemplos.map(fila => '<tr><td>' + e(fila.numero) + '</td><td>' + fila.cambios.map(c => '<b>' + e(c.columna) + '</b>: <del>' + e(c.antes || '(vacío)') + '</del> → <ins>' + e(c.despues || '(vacío)') + '</ins>').join('<br>') + '</td></tr>').join('') +
    '</tbody></table></section>' : ''}
<section><h2 style="margin-top:0">Filas que requieren atención</h2>${pendientes.length ? '<table><thead><tr><th style="width:60px">Fila</th><th style="width:90px">Estado</th><th style="width:22%">Producto</th><th>Incidencias</th></tr></thead><tbody>' +
    pendientes.slice(0, limite).map(fila => '<tr><td>' + e(fila.numero) + '</td><td><span class="estado ' + e(fila.estado) + '">' + e(fila.estado) + '</span></td><td><b>' + e(fila.sku || 'sin SKU') + '</b><br>' + e(fila.nombre || 'sin nombre') + '</td><td><ul>' +
      fila.incidencias.map(item => '<li>' + e(item.texto) + '</li>').join('') + '</ul></td></tr>').join('') + '</tbody></table>' +
    (pendientes.length > limite ? '<p class="nota">Se muestran ' + e(limite) + ' de ' + e(pendientes.length) + ' filas. El archivo de revisión CSV contiene todas.</p>' : '') : '<p>No hay filas pendientes.</p>'}</section>
<section><h2 style="margin-top:0">Columnas detectadas</h2><table><tbody>${Object.entries(r.mapa).map(([rol, columna]) => '<tr><td>' + e(NOMBRES_ROL[rol]) + '</td><td><code>' + e(columna) + '</code></td></tr>').join('')}
${s.columnasSinUsar.length ? '<tr><td>Se copian sin cambios</td><td>' + s.columnasSinUsar.map(c => '<code>' + e(c) + '</code>').join(' ') + '</td></tr>' : ''}</tbody></table></section>
</main></body></html>
`;
}

module.exports = { informeTexto, informeHtml, TIPOS };
