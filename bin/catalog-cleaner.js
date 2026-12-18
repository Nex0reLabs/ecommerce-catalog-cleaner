#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { parseArgs } = require('node:util');
const { limpiarCatalogo, csvLimpio, csvRevision, informeHtml, informeTexto } = require('../src');

const AYUDA = `Uso: catalog-cleaner <catalogo.csv> [opciones]

Opciones:
  --salida <carpeta>       Carpeta de resultados (por defecto, la del archivo de entrada)
  --config <archivo.json>  Columnas, campos obligatorios y diccionarios propios (ver README)
  --separador <car>        Separador del CSV de entrada si la detección automática falla (; , tab |)
  --excluir-errores        No incluir las filas con ERROR en el CSV limpio
  --empresa <texto>        Nombre que aparece en el informe HTML
  --contacto <texto>       Línea de contacto del informe HTML
  -h, --help               Muestra esta ayuda

Genera <nombre>_limpio.csv, <nombre>_revision.csv, <nombre>_informe.html y <nombre>_informe.txt.`;

function leerOpciones(argv) {
  const { values, positionals } = parseArgs({
    args: argv, allowPositionals: true, strict: true,
    options: {
      salida: { type: 'string' }, config: { type: 'string' }, separador: { type: 'string' },
      'excluir-errores': { type: 'boolean', default: false }, empresa: { type: 'string' }, contacto: { type: 'string' },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });
  if (values.help) return { ayuda: true };
  if (positionals.length !== 1) throw new Error('Indica un único archivo CSV de entrada.');
  const separador = values.separador === 'tab' ? '\t' : values.separador;
  if (separador && ![';', ',', '\t', '|'].includes(separador)) throw new Error('Separador no admitido: ' + values.separador);
  return { entrada: positionals[0], ...values, separador };
}

function main() {
  let opciones;
  try { opciones = leerOpciones(process.argv.slice(2)); }
  catch (error) { console.error(error.message + '\n\n' + AYUDA); process.exitCode = 2; return; }
  if (opciones.ayuda) { console.log(AYUDA); return; }

  const config = opciones.config ? JSON.parse(fs.readFileSync(opciones.config, 'utf8')) : {};
  if (opciones.separador) config.delimitador = opciones.separador;
  const resultado = limpiarCatalogo(fs.readFileSync(opciones.entrada), config);

  const carpeta = path.resolve(opciones.salida || path.dirname(opciones.entrada));
  fs.mkdirSync(carpeta, { recursive: true });
  const base = path.basename(opciones.entrada).replace(/\.(csv|txt)$/i, '');
  const archivos = {
    limpio: path.join(carpeta, base + '_limpio.csv'), revision: path.join(carpeta, base + '_revision.csv'),
    html: path.join(carpeta, base + '_informe.html'), texto: path.join(carpeta, base + '_informe.txt'),
  };
  if (Object.values(archivos).includes(path.resolve(opciones.entrada))) throw new Error('La salida sobrescribiría el archivo de entrada.');
  const archivo = path.basename(opciones.entrada);
  fs.writeFileSync(archivos.limpio, csvLimpio(resultado, { excluirErrores: opciones['excluir-errores'] }));
  fs.writeFileSync(archivos.revision, csvRevision(resultado));
  fs.writeFileSync(archivos.html, informeHtml(resultado, { archivo, empresa: opciones.empresa, contacto: opciones.contacto }));
  fs.writeFileSync(archivos.texto, informeTexto(resultado, { archivo }));

  const s = resultado.resumen;
  console.log(archivo + ': ' + s.total + ' filas · OK ' + s.ok + ' · REVISAR ' + s.revisar + ' · ERROR ' + s.error +
    ' · ' + s.filasModificadas + ' filas corregidas');
  console.log('Columnas detectadas: ' + Object.entries(resultado.mapa).map(([rol, col]) => rol + '=' + col).join(', '));
  if (s.obligatoriasSinColumna.length) console.warn('Aviso: no se encontró columna para ' + s.obligatoriasSinColumna.join(', ') + '. Usa --config para indicarla.');
  for (const ruta of Object.values(archivos)) console.log('  ' + ruta);
}

try { main(); }
catch (error) { console.error('No se pudo procesar el catálogo. ' + error.message); process.exitCode = 1; }
