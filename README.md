# Ecommerce Catalog Cleaner

Herramienta de línea de comandos en Node.js que **limpia, normaliza y valida catálogos CSV** de proveedores, Shopify, WooCommerce y PrestaShop antes de importarlos en una tienda online.

Devuelve un CSV listo para reimportar con las mismas columnas que el original, un CSV de revisión con el estado de cada fila y un informe HTML que se puede enviar directamente al cliente.

![Informe HTML de la demostración](docs/informe-demo.png)

## Qué resuelve

Los catálogos reales llegan con SKU con espacios o duplicados, marcas escritas de cinco formas, colores abreviados (`neg.`, `Bco.`, `az mar.`), tallas en cualquier formato, precios con coma o con punto, EAN rotos por Excel y archivos guardados en Windows-1252. Importarlos así produce fichas duplicadas, filtros que no funcionan y errores de importación.

## Qué hace

| Área | Comprobación o corrección |
| --- | --- |
| Lectura | Detecta la codificación (UTF-8 o Windows-1252 de Excel) y el separador (`;` `,` tabulador `\|`). |
| Columnas | Reconoce automáticamente las columnas de Shopify, WooCommerce, PrestaShop y archivos de proveedor en español o inglés. Las demás columnas se copian sin cambios. |
| SKU | Recorta espacios, detecta SKU duplicados (ERROR), casi iguales (`NX-041` y `nx041`) y variantes sin agrupar (`NX-041-B`). El contenido del SKU no se modifica. |
| Marca y categoría | Unifica las grafías de un mismo valor (`NIVEXO`, `nivexo` → `Nivexo`) y las jerarquías (`ropa>niños` → `Ropa > Niños`). Admite diccionarios propios. |
| Color | Traduce abreviaturas, inglés y combinaciones (`Rojo - White` → `Rojo/Blanco`). Los colores desconocidos se conservan y se listan en el informe. |
| Tallas | Letras, números, medias tallas, infantiles y talla única. Los rangos (`40-43`) y las tallas ambiguas se marcan para confirmar. |
| Precio y stock | Interpreta `12,50 €`, `1.234,56` y `1,234.56` y los escribe como `12.50`. Señala precios a cero, negativos o ambiguos y stock negativo. |
| EAN/GTIN | Valida longitud y dígito de control y detecta EAN dañados por Excel (`8,41E+12`). |
| Imágenes | Señala URL de imagen no válidas. |
| Duplicados | Nombres casi idénticos con la misma marca, categoría y color. Escala a decenas de miles de filas. |
| Shopify | Las filas de variantes y de imágenes adicionales (mismo `Handle`, sin título) no cuentan como errores. |

Cada fila recibe un estado: **ERROR** (falta un dato obligatorio o el SKU está duplicado), **REVISAR** (hay un dato dudoso o vacío) u **OK**. Los datos dudosos nunca se inventan: se conservan y se señalan.

## Instalación

Requiere Node.js 20 o posterior.

```bash
npm install
```

## Uso

```bash
node bin/catalog-cleaner.js catalogo.csv
```

Opciones:

| Opción | Descripción |
| --- | --- |
| `--salida <carpeta>` | Carpeta de resultados. Por defecto, la del archivo de entrada. |
| `--config <archivo.json>` | Columnas, campos obligatorios y diccionarios propios. |
| `--separador <car>` | Fuerza el separador (`;`, `,`, `tab`, `\|`). |
| `--excluir-errores` | Deja fuera del CSV limpio las filas con ERROR. |
| `--empresa <texto>`, `--contacto <texto>` | Nombre y contacto que aparecen en el informe HTML. |

Archivos generados para `catalogo.csv`:

- `catalogo_limpio.csv`: mismas columnas y orden que el original, con los valores normalizados. UTF-8 con BOM para que Excel muestre bien los acentos.
- `catalogo_revision.csv`: fila, estado, SKU, nombre, incidencias y cambios aplicados.
- `catalogo_informe.html`: informe visual para el cliente.
- `catalogo_informe.txt`: el mismo informe en texto.

## Configuración

Todo es opcional. Ejemplo completo en [`examples/configuracion-demo.json`](examples/configuracion-demo.json).

```json
{
  "columnas": { "sku": "Cod. Interno", "nombre": "Descripción artículo" },
  "obligatorias": ["sku", "nombre"],
  "recomendadas": ["categoria", "precio", "marca", "imagen"],
  "marcas": { "nvx": "Nivexo" },
  "categorias": { "zapas": "Zapatillas", "calzado run": "Zapatillas running" },
  "colores": { "azulon": "Azul eléctrico" }
}
```

Campos disponibles: `handle`, `sku`, `nombre`, `marca`, `categoria`, `color`, `talla`, `descripcion`, `precio`, `stock`, `ean`, `imagen`. Por defecto son obligatorios `sku` y `nombre`, y se avisa si faltan `categoria` o `precio`.

## Demostración

[`examples/catalogo_proveedor_original.csv`](examples/catalogo_proveedor_original.csv) es un catálogo ficticio de 15 productos con errores típicos.

```bash
npm run demo
```

| Indicador | Productos |
| --- | ---: |
| Analizados | 15 |
| OK | 6 |
| REVISAR | 8 |
| ERROR | 1 |
| Corregidos automáticamente | 15 |

Resultados en [`examples/resultado/`](examples/resultado/). El [caso de portfolio](portfolio_limpieza_catalogos_ecommerce.md) explica las decisiones con ejemplos de antes y después.

## Uso con clientes

Guarda los catálogos de clientes fuera del repositorio o en la carpeta `clientes/`, que está excluida de Git.

## Tests

```bash
npm test
```

Incluyen exportaciones de Shopify y WooCommerce, archivos en Windows-1252, precios, EAN, tallas, duplicados, escape del informe HTML, la línea de comandos y un catálogo de 20.000 filas.

## Licencia

Proyecto de Nex0reLabs. Los datos de ejemplo son ficticios.
