# Sondeos eléctricos verticales (SEV)

Herramienta web para interpretar sondeos eléctricos verticales Schlumberger y Wenner: pegas las resistividades aparentes de campo y la página encuentra el modelo de capas que las explica, cuánto se puede confiar en cada capa (equivalencia) y qué materiales son compatibles con cada resistividad.

Página: https://henryconteron.github.io/sondeos-electricos/

## Fichas e informe

El inicio tiene cinco fichas: las medidas, las capas, la certeza, el material y planear. Cada una hace una pregunta y responde al momento, con un corte del terreno que sale de tu modelo. **Más detalle** abre la misma parte en las secciones completas, que siguen el mismo orden y colores, y **Menos detalle** regresa.

El informe se arma con lo que haya, incluso un solo dato, y sale en PDF o como texto. El nombre del estudio, el sitio, el autor y las notas se guardan en el navegador y no van en los enlaces.

## Qué hace

- Lee tablas pegadas o archivos CSV: `AB/2;MN/2;rho_a`, `AB/2;MN/2;V;I` (calcula ρa = K·V/I y convierte V, mV, µV, A, mA y µA según el encabezado), Wenner `a;rho_a`, con error por fila opcional. Acepta coma decimal y encabezados.
- Modelo directo exacto con MN finito: cada lectura se calcula con las cuatro distancias reales, así que los saltos entre tramos de MN/2 que se deben a la geometría quedan explicados.
- Inversión por capas (Levenberg–Marquardt con arranques múltiples), con el número de capas elegido por BIC o fijado a mano, incertidumbre linealizada y correlaciones.
- Modelo suave de Occam (Constable et al., 1987) como contraste.
- Equivalencia: entre qué valores se mueven cada resistividad, espesor, profundidad, conductancia S y resistencia transversal T sin explicar peor la curva. Junta un muestreo de Metropolis–Hastings con modelos en que el fondo de cada capa se movió y el resto se volvió a ajustar.
- Interpretación orientativa con rangos publicados (Loke, 2015) y la ley de Archie (1942) con la resistividad del agua que indiques.
- Modelo directo para planificar campañas o generar datos de práctica.
- Puntos que se excluyen tocándolos, edición del modelo a mano, figuras en PNG y SVG, modelo y ajuste en CSV, informe para imprimir o guardar en PDF y enlace para compartir los datos.

**Cómo se calcula** tiene las ecuaciones, la verificación y las referencias con DOI.

## Verificación

```
node tests/pruebas.js
```

204 pruebas, entre ellas:

- Solución exacta de dos capas por imágenes, con contrastes k de −0.99 a 0.99: diferencia máxima 1.8 × 10⁻¹² (Schlumberger ideal), 2.8 × 10⁻⁷ (Wenner) y 4.4 × 10⁻⁷ (Schlumberger con MN finito).
- Seis modelos de 3 a 5 capas integrados con mpmath a 25 cifras sin filtros digitales: 1.4 × 10⁻¹¹ (Schlumberger) y 5 × 10⁻⁶ (Wenner, en el modelo de contraste extremo).
- pyGIMLi 1.6.1 (`VESModelling`) con MN/2 = AB/2 / 10: 1.3 × 10⁻¹¹.
- Inversión de un conjunto sintético con 3 % de ruido: llega al mismo mínimo que la inversión por capas de pyGIMLi (χ²/N = 0.339, parámetros iguales en menos de 0.2 % salvo la capa resistiva equivalente, cuyo T coincide en 0.1 %); BIC elige las 4 capas verdaderas; Occam llega a χ²/N = 1.
- El muestreador recupera una gaussiana conocida, y en el conjunto de prueba los valores verdaderos (o su S y T en las capas equivalentes) caen dentro de los intervalos del 90 %.
- Diez sondeos de campo del USGS (Bisdorf, 2002) con su interpretación publicada: la conductancia longitudinal hasta un cuarto del AB/2 máximo difiere entre 0.3 y 21 %.
- El sondeo de Constable et al. (1987, tabla 2), con el que se publicó el método de Occam: seis capas dan un desajuste de 0.806 (publicado, 0.81) y los modelos suaves alcanzan los tres desajustes del artículo.
- Un sondeo del USGS a unos 400 m de un pozo de 298 m con registro eléctrico (Zohdy et al., 1994). El relleno sale de 14 a 17 Ω·m; el registro da 10 a 15. Dos capas resistivas de 17 y 5 m, a 250 m de hondura, no se ven desde la superficie. La base resistiva sale entre 273 y 431 m; el pozo llegó a 298 m sin tocarla.
- Ocho sondeos del USGS en Nebraska con la hondura de la base conocida por pozos (Ellis y Hiergesell, 1985). El rango de la página la contiene en los ocho, pero suele ser muy ancho (por ejemplo, 72 a 464 m para un pozo de 216). El mejor modelo solo falla entre 3 y 77 %.
- Lectura de datos, factores geométricos, ley de Archie y recuperación de los cuatro ejemplos sintéticos.

Los valores de referencia están en `tests/referencias.json` y se generan con `tests/generar_referencias.py` (necesita `pip install mpmath pygimli`). `tests/interfaz.js` es una prueba de humo de la página con jsdom. Necesitan Node 18 o más nuevo.

## Archivos

```
index.html              página
js/directo.js           modelo directo (transformada de resistividad, filtros de Hankel)
js/filtro.js            filtros digitales de Key (2012) y Anderson (1982)
js/inversion.js         Levenberg–Marquardt, Occam, BIC y Metropolis–Hastings
js/datos.js             lectura de datos, ejemplos e interpretación
js/app.js               interfaz
js/fichas.js            preguntas, dibujos e informe
js/marco.js             inicio, fichas e informe: piezas comunes con mis otras herramientas
js/graficos.js          gráficos SVG
js/metodologia.js       metodología
js/trabajador.js        cálculo en segundo plano
vendor/katex/           KaTeX para las ecuaciones (MIT)
vendor/nucleo/          geo-nucleo, funciones comunes con mis otras herramientas (MIT; no se edita aquí)
tests/                  pruebas
vendor/letras/          Fredoka y Nunito Sans (SIL OFL 1.1)
```

## Datos y licencias

- Código bajo licencia [MIT](LICENSE).
- `js/filtro.js`: filtros de Key (2012, doi:10.1190/geo2011-0237.1) y Anderson (1982, doi:10.1145/356012.356014), tomados de [libdlf](https://github.com/emsig/libdlf), bajo [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- Cuatro ejemplos son sintéticos, generados con el propio modelo directo y ruido conocido. El quinto y `tests/usgs_adrs.json` son lecturas y capas de Bisdorf (2002, USGS Open-File Report 02-0140), de dominio público.
- Las letras Fredoka y Nunito Sans van en `vendor/letras/` con su licencia SIL OFL 1.1.

## Límites

Tierra de capas horizontales, homogéneas e isótropas. Contactos inclinados, cuerpos laterales, topografía y anisotropía producen curvas que un modelo 1D no explica o explica con capas engañosas. La hondura de una base profunda casi nunca queda fija desde la superficie: usa el rango, no el mejor modelo. Ninguna inversión reemplaza una perforación.

## Ver también

- [Calculadora paleosísmica](https://henryconteron.github.io/calculadora-paleosismica/)
- [Escenario sísmico](https://henryconteron.github.io/escenario-sismico/)
- [Mapa de sismos](https://henryconteron.github.io/mapa-sismos/)

## Sin conexión

Abre [la página](https://henryconteron.github.io/sondeos-electricos/) una vez con internet. Después abre también sin conexión, y el navegador ofrece instalarla («Agregar a pantalla de inicio» en el celular). Todos los cálculos se hacen en el equipo.

`sw.js` guarda la copia. La lista de archivos y la versión las escribe `node tests/version.cjs --poner`: córrelo después de cambiar cualquier archivo de la página. `node tests/sinconexion.cjs` comprueba que la copia está completa, que no mezcla versiones y que no toca las de otras páginas del mismo dominio.

## Citar y cambios

Los datos para citar están en [CITATION.cff](CITATION.cff) (GitHub los muestra en «Cite this repository») y los cambios, en [CHANGELOG.md](CHANGELOG.md). Cada cambio corre las pruebas de cálculo y `node tests/pagina.mjs`, que abre la página en Chrome y recorre pestañas, fichas e informe. Los `.js` y `.css` se piden con `?v=` y una huella de su contenido: después de cambiarlos, `node tests/version.cjs --poner` (necesita Node 22, sin instalar nada más).

Para avisar de un error o proponer un cambio, mira [CONTRIBUTING.md](CONTRIBUTING.md).
