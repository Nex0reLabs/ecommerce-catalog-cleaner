# Limpieza y validación de catálogos para tiendas online

## Problema

Antes de importar productos, muchas tiendas online reciben archivos de proveedores con referencias mal formateadas, colores escritos de distintas maneras, tallas difíciles de interpretar y campos vacíos. Si estas incidencias pasan desapercibidas, pueden acabar en las fichas de producto o complicar la importación.

## Solución

Desarrollé una herramienta en Node.js que procesa automáticamente un CSV de proveedor. En esta demostración, partí de un archivo desordenado con 15 productos. La herramienta exporta el catálogo normalizado (`examples/resultado/catalogo_proveedor_original_limpio.csv`), un CSV de revisión y un informe HTML y de texto con las incidencias que la tienda debe revisar antes de importar.

## Qué detecta y corrige

- Normaliza las referencias de producto (SKU), las marcas, las categorías, los colores y las tallas cuando existe una regla clara.
- Detecta campos vacíos y señala errores como la ausencia de SKU.
- Señala posibles duplicados y variantes de forma conservadora. Cada coincidencia queda registrada para que una persona pueda confirmarla.
- Asigna a cada producto un estado y documenta el motivo cuando hay una incidencia.

## Antes y después

| Producto                | Antes en el CSV del proveedor                                                         | Después del análisis                                                                                                                           |
| ----------------------- | ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| **URBAN FLEX bco**      | Antes: SKU `73`, marca `NIVEXO`, categoría `zapas`, color `Bco.` y tallas `36 37 38`. | SKU `73`, marca `Nivexo`, categoría `Zapatillas`, color `Blanco` y tallas `36, 37, 38`. Estado **OK**.                                         |
| **ZAP RUN PULSE H NEG** | SKU `NX-041` con espacios exteriores, categoría `CALZADO RUN` y color `neg.`.         | SKU `NX-041`, categoría `Zapatillas running` y color `Negro`. Estado **REVISAR** por la similitud con `nx041` y la posible variante `nx041-B`. |
| **Top Aero tirantes**   | SKU vacío y marca `VElKORA`.                                                          | Marca `Velkora`. El SKU sigue vacío y el producto queda en **ERROR** por falta de referencia.                                                  |

## Validación

**OK** identifica los registros sin incidencias pendientes. **REVISAR** indica que hace falta una comprobación manual. Por ejemplo, la herramienta conserva el rango `40-43` tal como aparece y pide confirmar qué tallas representa. **ERROR** tiene prioridad cuando falta un dato imprescindible, como el SKU.

## Resultado de la auditoría

| Indicador                                     | Productos |
| --------------------------------------------- | --------: |
| Total analizado                               |        15 |
| Estado OK                                     |         6 |
| Estado REVISAR                                |         8 |
| Estado ERROR                                  |         1 |
| Marcados como posibles duplicados o variantes |         3 |
| Con campos vacíos                             |         4 |
| Con problemas de tallas                       |         4 |
| Con problemas de color                        |         3 |
| Con problemas de SKU                          |         4 |

Cada producto tiene un único estado. Los recuentos por tipo de incidencia pueden coincidir en un mismo producto.

## Tecnologías

JavaScript, Node.js, archivos CSV y automatización de datos mediante reglas programadas.

## Posibles aplicaciones reales

- Limpiar archivos de proveedores antes de incorporarlos al catálogo de una tienda.
- Detectar datos incompletos y referencias que conviene comprobar antes de una importación.
- Preparar los datos para adaptarlos al formato de importación de Shopify o WooCommerce.
- Revisar y normalizar catálogos antes de una migración entre plataformas de ecommerce.

_Proyecto demostrativo desarrollado con datos ficticios._
