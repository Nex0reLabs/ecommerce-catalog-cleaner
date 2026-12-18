'use strict';

const { stringify } = require('csv-stringify/sync');
const { limpiarCatalogo } = require('./clean');
const { informeHtml, informeTexto } = require('./report');

/** CSV importable: mismas columnas que el original, con los valores normalizados. */
function csvLimpio(resultado, { delimitador = resultado.delimitador, excluirErrores = false } = {}) {
  const filas = resultado.resultados.filter(fila => !(excluirErrores && fila.estado === 'ERROR')).map(fila => fila.salida);
  return stringify([resultado.cabeceras, ...filas], { delimiter: delimitador, bom: true, record_delimiter: 'windows' });
}

/** CSV de revisión: una fila por producto con su estado, incidencias y cambios aplicados. */
function csvRevision(resultado, { delimitador = ';' } = {}) {
  const filas = resultado.resultados.map(fila => [
    fila.numero, fila.estado, fila.sku, fila.nombre,
    fila.incidencias.map(item => item.texto).join(' | '),
    fila.cambios.map(c => c.columna + ': "' + c.antes + '" -> "' + c.despues + '"').join(' | '),
  ]);
  return stringify([['fila', 'estado', 'sku', 'nombre', 'incidencias', 'cambios_aplicados'], ...filas],
    { delimiter: delimitador, bom: true, record_delimiter: 'windows' });
}

module.exports = { limpiarCatalogo, csvLimpio, csvRevision, informeHtml, informeTexto };
