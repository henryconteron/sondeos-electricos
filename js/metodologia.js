/* Pestaña de metodología: ecuaciones (KaTeX), verificación y referencias. */
(function (root) {
  "use strict";
  function ec(tex) { return "<div class='ecuacion' data-tex='" + tex.replace(/'/g, "&#39;") + "'></div>"; }
  function i(tex) { return "<span data-texi='" + tex.replace(/'/g, "&#39;") + "'></span>"; }
  function doi(d) { return "<a href='https://doi.org/" + d + "'>doi:" + d + "</a>"; }

  var HTML = [
    "<h2>Metodología</h2>",
    "<p>La herramienta interpreta sondeos eléctricos verticales con un modelo de <b>capas horizontales, homogéneas e isótropas</b> sobre un semiespacio. Calcula la curva de resistividad aparente de un modelo (problema directo), busca el modelo que mejor explica los datos (inversión por capas y modelo suave) y muestrea todos los modelos que los explican casi igual de bien (equivalencia).</p>",

    "<h3>1. Resistividad aparente</h3>",
    "<p>Se inyecta una corriente " + i("I") + " por los electrodos A y B y se mide la diferencia de potencial " + i("\\Delta V") + " entre M y N, todos en línea sobre la superficie. La resistividad aparente es la de un semiespacio homogéneo que daría la misma lectura:</p>",
    ec("\\rho_a = K\\,\\frac{\\Delta V}{I}, \\qquad K = \\frac{2\\pi}{\\dfrac{1}{AM} - \\dfrac{1}{AN} - \\dfrac{1}{BM} + \\dfrac{1}{BN}}"),
    "<p>Para Schlumberger, con " + i("L = AB/2") + " y " + i("b = MN/2") + ", " + i("K = \\pi (L^2 - b^2)/(2b)") + "; para Wenner con separación " + i("a") + ", " + i("K = 2\\pi a") + ". Si pegas " + i("V") + " e " + i("I") + " (con sus unidades en el encabezado, por ejemplo «V (mV)» e «I (mA)»), la página las convierte y calcula " + i("\\rho_a") + " con estas fórmulas.</p>",

    "<h3>2. Problema directo</h3>",
    "<p>Para una Tierra de " + i("n") + " capas con resistividades " + i("\\rho_1, \\dots, \\rho_n") + " y espesores " + i("h_1, \\dots, h_{n-1}") + ", la solución de la ecuación de Laplace con un electrodo puntual en la superficie se escribe con la <b>transformada de resistividad</b> " + i("T(\\lambda)") + ", que se obtiene de abajo hacia arriba con la recurrencia de Pekeris (1940) (Koefoed, 1979):</p>",
    ec("T_n = \\rho_n, \\qquad T_i = \\frac{T_{i+1} + \\rho_i \\tanh(\\lambda h_i)}{1 + T_{i+1}\\tanh(\\lambda h_i)/\\rho_i}, \\qquad T(\\lambda) = T_1"),
    "<p>El potencial a una distancia " + i("r") + " de un electrodo de corriente es " + i("V(r) = I\\,G(r)/(2\\pi)") + " con</p>",
    ec("G(r) = \\int_0^\\infty T(\\lambda)\\, J_0(\\lambda r)\\, d\\lambda = \\frac{\\rho_1}{r} + \\int_0^\\infty \\left[T(\\lambda) - \\rho_1\\right] J_0(\\lambda r)\\, d\\lambda"),
    "<p>y para un arreglo cualquiera " + i("\\rho_a = K\\,[G(AM) - G(AN) - G(BM) + G(BN)]/(2\\pi)") + ". Con un Schlumberger ideal (" + i("MN \\to 0") + "), el cociente se vuelve una derivada y queda</p>",
    ec("\\rho_a(L) = \\rho_1 + L^2 \\int_0^\\infty \\left[T(\\lambda) - \\rho_1\\right] J_1(\\lambda L)\\,\\lambda\\, d\\lambda"),
    "<p>Restar " + i("\\rho_1") + " deja un integrando que se apaga como " + i("e^{-2\\lambda h_1}") + " y mejora la precisión. <b>MN finito.</b> Cuando el archivo trae MN/2, cada lectura se calcula con las cuatro distancias reales (" + i("AM = BN = L - b") + ", " + i("AN = BM = L + b") + "), sin suponer MN pequeño. No es un detalle: en 300 modelos al azar de 2 a 5 capas con contrastes de hasta " + i("10^4") + ", usar la fórmula ideal con MN/2 = AB/2 / 10 cambió " + i("\\rho_a") + " hasta 17 %, y con MN/2 = AB/2 / 20 hasta 5 %. Por eso los saltos entre tramos de MN/2 que se deben solo a la geometría ya quedan explicados por el modelo; los que sobran suelen ser efectos laterales.</p>",

    "<h3>3. Transformada de Hankel numérica</h3>",
    "<p>Las integrales se calculan con filtros digitales lineales, la técnica que introdujo Ghosh (1971) para la resistividad: con " + i("\\lambda_i = b_i/r") + ",</p>",
    ec("\\int_0^\\infty f(\\lambda) J_\\nu(\\lambda r)\\, d\\lambda \\approx \\frac{1}{r}\\sum_i f\\!\\left(\\frac{b_i}{r}\\right) w_i"),
    "<p>Para " + i("J_1") + " se usa el filtro de 201 puntos de Key (2012) y para " + i("J_0") + " el de 801 puntos de Anderson (1982), ambos con licencia CC BY 4.0 y tomados sin cambios de la librería libdlf. Se eligieron después de comparar 12 filtros publicados contra la solución exacta de dos capas: el de Key de 201 puntos es excelente para " + i("J_1") + " (error " + i("< 10^{-11}") + ") pero no para " + i("J_0") + " con este núcleo (hasta " + i("1.5\\times10^{-4}") + "), y el de Anderson da " + i("2\\times10^{-7}") + " para " + i("J_0") + ".</p>",
    "<p>Dentro de las inversiones, donde el modelo se evalúa decenas de miles de veces, se usa la <b>convolución desfasada</b> de Anderson (1982): se calcula " + i("\\rho_a") + " (o " + i("r\\,G(r)") + ") en una malla de distancias con el mismo paso logarítmico del filtro, desplazada cuatro veces, de modo que todas comparten las mismas abscisas " + i("\\lambda") + " y " + i("T(\\lambda)") + " se evalúa una sola vez; luego se interpola en " + i("\\ln r") + " con un trazador cúbico. Es unas diez veces más rápido y difiere de la curva exacta en menos de " + i("2\\times10^{-5}") + " (prueba con 150 modelos al azar). Las curvas, residuos y valores que muestra la página se calculan siempre con la versión exacta.</p>",

    "<h3>4. Verificación del problema directo</h3>",
    "<p>Con <code>node tests/pruebas.js</code> (155 pruebas):</p>",
    "<ul>",
    "<li><b>Solución exacta de dos capas.</b> Por el método de imágenes (Keller y Frischknecht, 1966; Telford et al., 1990), con " + i("k = (\\rho_2 - \\rho_1)/(\\rho_2 + \\rho_1)") + ": " + i("\\rho_a = \\rho_1[1 + 2\\sum_n k^n (1 + (2nh/L)^2)^{-3/2}]") + " para Schlumberger y " + i("\\rho_a = \\rho_1[1 + 4\\sum_n k^n ((1 + (2nh/a)^2)^{-1/2} - (4 + (2nh/a)^2)^{-1/2})]") + " para Wenner. Con " + i("k") + " de −0.99 a 0.99 y " + i("L/h") + " de 0.01 a 1000, la diferencia máxima es " + i("1.8\\times10^{-12}") + " (Schlumberger ideal), " + i("2.8\\times10^{-7}") + " (Wenner) y " + i("4.4\\times10^{-7}") + " (Schlumberger con MN/2 = AB/2 / 5). Estas son las curvas patrón de dos capas que se tabulaban para interpretar a mano.</li>",
    "<li><b>Cuadratura de alta precisión.</b> Seis modelos de 3 a 5 capas (tipos H, K, A, Q, uno de cinco capas y uno con contraste de 2900), integrados con <code>mpmath</code> a 25 cifras sin filtros digitales: diferencia máxima " + i("1.4\\times10^{-11}") + " en Schlumberger ideal y " + i("5\\times10^{-6}") + " en Wenner (en el modelo de contraste extremo; en los demás, " + i("< 5\\times10^{-8}") + ").</li>",
    "<li><b>pyGIMLi.</b> La clase <code>VESModelling</code> de pyGIMLi 1.6.1 (Rücker et al., 2017), con MN/2 = AB/2 / 10 en los seis modelos: diferencia máxima " + i("1.3\\times10^{-11}") + ".</li>",
    "<li>Semiespacio homogéneo, asíntotas (" + i("\\rho_a \\to \\rho_1") + " a distancias cortas y " + i("\\rho_n") + " a distancias largas), convergencia de MN finito al ideal, factores geométricos y la equivalencia de Dar Zarrouk (abajo).</li>",
    "</ul>",
    "<p>Los valores de referencia se guardaron en <code>tests/referencias.json</code> con <code>tests/generar_referencias.py</code> (necesita <code>pip install mpmath pygimli</code>), para que las pruebas corran con Node sin instalar nada.</p>",

    "<h3>5. Inversión por capas</h3>",
    "<p>Se buscan las resistividades y espesores que minimizan</p>",
    ec("\\chi^2 = \\sum_{j=1}^{N} \\left(\\frac{\\ln\\rho_{a,j}^{\\,obs} - \\ln\\rho_{a,j}^{\\,mod}}{\\sigma_j}\\right)^2, \\qquad \\sigma_j = \\ln(1 + e_j)"),
    "<p>con " + i("e_j") + " el error relativo de cada dato (3 % por defecto, o el de la columna de error). Trabajar con logaritmos de " + i("\\rho_a") + ", " + i("\\rho_i") + " y " + i("h_i") + " pesa igual un error de 5 % a cualquier nivel y obliga a que todo sea positivo. El método es Levenberg–Marquardt (Levenberg, 1944; Marquardt, 1963), con amortiguamiento escalado por la diagonal de " + i("J^TJ") + ", jacobiano por diferencias finitas y límites amplios: " + i("0.1 \\le \\rho \\le 10^5") + " Ω·m y espesores entre " + i("\\min(0.05, L_{min}/20)") + " y " + i("5 L_{max}") + ". Como el problema tiene mínimos locales, se arranca desde 11 o 12 modelos: uno con interfaces repartidas en escala logarítmica, uno tomado del modelo suave y diez al azar (con semilla fija, para que el resultado se repita); se queda el de menor " + i("\\chi^2") + " y se informa cuántos arranques llegaron a él.</p>",
    "<p><b>Comparación con pyGIMLi.</b> Con un conjunto sintético de 4 capas (" + i("\\rho") + " = 120, 15, 400, 40 Ω·m; " + i("h") + " = 3, 12, 30 m), 25 lecturas con MN finito y 3 % de ruido gaussiano, la inversión de 4 capas de pyGIMLi arrancando cerca del modelo verdadero y la de esta herramienta llegan al mismo mínimo: " + i("\\chi^2/N = 0.339") + " en ambas (tras corregir que pyGIMLi usa " + i("\\sigma = 0.03") + " y aquí " + i("\\sigma = \\ln 1.03") + "), " + i("\\rho") + " = 119.4, 13.55, 434, 41.05 Ω·m y " + i("h") + " = 3.07, 10.9, 27.1 m, iguales a los de pyGIMLi en menos de 0.2 % salvo " + i("\\rho_3") + " y " + i("h_3") + " (1.5 % y 1.6 %), cuyo producto coincide en 0.1 %: es la capa resistiva equivalente de la sección 7, donde los datos solo fijan " + i("T = h\\rho") + ". Con su arranque por defecto, pyGIMLi quedó atrapado en un mínimo local con " + i("\\chi^2/N = 4.6") + ": de ahí los arranques múltiples.</p>",
    "<p><b>Incertidumbre linealizada.</b> Alrededor del mejor ajuste, " + i("C = (J^TJ)^{-1}") + " con " + i("J") + " escalado por " + i("\\sigma") + " (multiplicada por " + i("\\chi^2/(N-M)") + " si es mayor que 1). La tabla del modelo muestra " + i("e^{\\sigma}") + " como factor: el valor estaría entre el ajustado dividido y multiplicado por ese número (1σ). Es solo una aproximación; la sección 7 la reemplaza cuando la curva no es lineal en los parámetros.</p>",
    "<p><b>Número de capas.</b> Con la opción automática se invierte con 1 a 6 capas (sin pasar de " + i("(N-1)/2") + " parámetros) y se elige la de menor criterio de información bayesiano (Schwarz, 1978), " + i("\\mathrm{BIC} = \\chi^2 + M\\ln N") + " con " + i("M = 2n - 1") + ": una capa más solo se acepta si baja el desajuste lo suficiente para pagar sus dos parámetros. En el conjunto de prueba elige 4 capas, las del modelo verdadero.</p>",

    "<h3>6. Modelo suave (Occam)</h3>",
    "<p>Como contraste sin elegir el número de capas, se invierte un modelo de 25 capas con techos fijos repartidos en escala logarítmica entre " + i("L_{min}/3") + " y " + i("L_{max}") + ", y se busca el más suave que explica los datos (Constable et al., 1987):</p>",
    ec("\\min \\ \\|\\partial \\mathbf{m}\\|^2 \\quad \\text{sujeto a} \\quad \\chi^2(\\mathbf{m}) = N, \\qquad \\mathbf{m} = \\ln\\boldsymbol{\\rho}"),
    "<p>En cada iteración se linealiza y se resuelve " + i("(\\mu\\,\\partial^T\\partial + J^TJ)\\,\\mathbf{m}_{k+1} = J^T(\\hat{\\mathbf{d}} - \\mathbf{F}(\\mathbf{m}_k) + J\\mathbf{m}_k)") + " para 29 valores de " + i("\\mu") + " entre " + i("10^{-6}") + " y " + i("10^{8}") + ": mientras " + i("\\chi^2 > N") + " se toma el que más lo baja, y después el " + i("\\mu") + " más grande que cumple el objetivo, afinado por bisección. En el conjunto de prueba llega a " + i("\\chi^2/N = 1.000") + ". Si no llega, la página lo avisa: el error es mayor del que se supuso o el subsuelo no es 1D.</p>",

    "<h3>7. Equivalencia</h3>",
    "<p>Una capa delgada y conductora entre dos más resistivas solo influye en la curva por su <b>conductancia longitudinal</b> " + i("S = h/\\rho") + ", y una delgada y resistiva entre dos conductoras por su <b>resistencia transversal</b> " + i("T = h\\rho") + " (Maillet, 1947): duplicar el espesor y la resistividad de la primera, o el espesor y dividir la resistividad de la segunda, deja la curva casi igual. En las pruebas, cambiar la capa intermedia de un modelo H de " + i("(10\\ \\Omega\\text{·m}, 2\\text{ m})") + " a " + i("(5\\ \\Omega\\text{·m}, 1\\text{ m})") + " cambia la curva menos de 2 %, y reducir solo el espesor a la mitad la cambia mucho más.</p>",
    "<p>Para ver cuánto pueden variar los parámetros se muestrea, con el algoritmo de Metropolis–Hastings (Metropolis et al., 1953; Hastings, 1970), la densidad</p>",
    ec("p(\\mathbf{m}\\,|\\,\\mathbf{d}) \\propto \\exp\\!\\left(-\\tfrac{1}{2}\\chi^2(\\mathbf{m})\\right) \\quad \\text{dentro de los límites de la sección 5}"),
    "<p>que equivale a una previa uniforme en " + i("\\ln\\rho") + " y " + i("\\ln h") + " y errores gaussianos en " + i("\\ln\\rho_a") + ". La cadena arranca en el mejor ajuste con propuestas gaussianas cuya covarianza es la linealizada escalada por " + i("2.38^2/M") + " (Gelman et al., 1996); a mitad del calentamiento se reemplaza por la covarianza de las muestras (Haario et al., 2001), se reajusta su escala para una aceptación de alrededor de 25 % y se fija para el muestreo, de modo que la cadena final es un Metropolis–Hastings estándar. Se guarda un modelo de cada 10 pasos y se calculan los percentiles 5 y 95 de cada " + i("\\rho") + ", " + i("h") + ", profundidad de base, " + i("S") + " y " + i("T") + ", y la banda de resistividad contra profundidad.</p>",
    "<p>Se comprobó con una gaussiana bidimensional conocida (media, desviaciones, correlación de 0.8 y percentiles recuperados en menos de 5 %) y con el conjunto de prueba: los valores verdaderos de la capa 1, del semiespacio, la " + i("S") + " de la capa 2 y la " + i("T") + " de la capa 3 caen dentro de sus intervalos del 90 %, y en la capa 3 el intervalo de " + i("T") + " (9100 a 15 300 Ω·m², verdadero 12 000) es mucho más estrecho que el de " + i("\\rho") + " (350 a 85 000 Ω·m): la equivalencia T aparece sola.</p>",
    "<p>Si el mejor modelo no explica las lecturas con el error declarado, el error real es mayor. Entonces " + i("\\chi^2") + " se divide entre " + i("\\chi^2_{min}/(N-M)") + ", igual que en la incertidumbre linealizada, y los rangos se ensanchan.</p>",
    "<p>Una cadena sola explora bien cerca del mejor ajuste, pero puede no llegar a modelos lejanos que explican igual la curva. Se vio con los ocho sondeos de Nebraska de abajo, donde el resultado cambiaba con la semilla. Por eso la página mueve además el fondo de cada capa: lo sujeta a otra profundidad, vuelve a ajustar todo lo demás y sigue mientras " + i("\\chi^2") + " no suba más de 2.71 por esa escala (90 % para un parámetro; es una verosimilitud perfilada). <b>El rango que se muestra reúne las muestras y esos modelos.</b> Si el fondo puede bajar hasta tres veces el AB/2 máximo sin empeorar la curva, la página dice «más de» y no pone tope. Si un intervalo llega a los límites de búsqueda, el valor lo pone la previa y no los datos.</p>",

    "<p><b>Capas muy delgadas.</b> Si una capa intermedia sale con menos de un décimo de la profundidad de su techo, la página avisa que solo se conoce su " + i("S") + " o su " + i("T") + ", da un par equivalente y no lee su resistividad como un material. El décimo es un criterio propio.</p>",
    "<p><b>Comparación con sondeos de campo.</b> Bisdorf (2002) publica las lecturas de sondeos Schlumberger en el desierto de Amargosa (Nevada) con la interpretación del programa automático de Zohdy y Bisdorf (1989), que da de 10 a 21 capas. Con diez de ellos y un error de 5 %, el modelo suave de esta página da la conductancia longitudinal desde la superficie hasta un cuarto del AB/2 máximo:</p>",
    "<table class='tabla'><thead><tr><th>Sondeo</th><th class='num'>S aquí</th><th class='num'>S USGS</th><th class='num'>Desajuste aquí / USGS</th></tr></thead><tbody>",
    "<tr><td>ADRS 1</td><td class='num'>0.088</td><td class='num'>0.112</td><td class='num'>5.0 / 4.1 %</td></tr>",
    "<tr><td>ADRS 3</td><td class='num'>8.77</td><td class='num'>7.98</td><td class='num'>8.6 / 10.6 %</td></tr>",
    "<tr><td>ADRS 28</td><td class='num'>1.63</td><td class='num'>1.55</td><td class='num'>7.4 / 18.9 %</td></tr>",
    "<tr><td>ADRS 30</td><td class='num'>0.485</td><td class='num'>0.484</td><td class='num'>6.4 / 10.2 %</td></tr>",
    "<tr><td>ADRS 101</td><td class='num'>12.6</td><td class='num'>13.1</td><td class='num'>5.0 / 9.9 %</td></tr>",
    "<tr><td>ADRS 108</td><td class='num'>2.09</td><td class='num'>2.35</td><td class='num'>5.0 / 4.9 %</td></tr>",
    "<tr><td>ADRS 109</td><td class='num'>7.51</td><td class='num'>7.42</td><td class='num'>5.6 / 16.8 %</td></tr>",
    "<tr><td>ADRS 113</td><td class='num'>14.7</td><td class='num'>15.4</td><td class='num'>5.0 / 23.4 %</td></tr>",
    "<tr><td>ADRS 114</td><td class='num'>11.9</td><td class='num'>13.0</td><td class='num'>5.0 / 9.3 %</td></tr>",
    "<tr><td>ADRS 116</td><td class='num'>5.82</td><td class='num'>5.18</td><td class='num'>10.4 / 39.8 %</td></tr>",
    "</tbody></table>",
    "<p>Las conductancias difieren entre 0.3 y 21 %. El desajuste del USGS es mayor porque su programa trabaja con la curva corrida y suavizada entre tramos de MN, y aquí se compara con las lecturas originales. El informe no dice el MN/2 de cada lectura, así que se usó el Schlumberger ideal. En ADRS 108 el modelo de seis capas, el mejor por BIC, tiene una de 0.6 m y 0.2 Ω·m a 254 m: es la equivalencia de una capa conductora, y de ahí salió el aviso de capas delgadas.</p>",
    "<p><b>El sondeo con que se presentó el método de Occam.</b> Constable et al. (1987, tabla 2) publican 28 lecturas del centro de Australia, con AB/2 de 5 m a 95 km, y los resultados de otros programas. Con seis capas, esta página llega a un desajuste (raíz de " + i("\\chi^2/N") + ") de 0.806; el publicado es 0.81. Entre 3 y 8 capas nunca baja de 0.80, y el mínimo posible para un subsuelo 1D es 0.75 (calculado con el método de Parker, según el mismo artículo). Los modelos suaves alcanzan los tres desajustes publicados (1.5, 1.0 y 0.87, este último con 40 capas en vez de 25) y muestran el rasgo que los autores consideran exigido por los datos: la resistividad cae en profundidad, unas 9 veces desde 2 km, y solo 2 veces si se acepta un desajuste de 1.5.</p>",
    "<p><b>Contra una perforación.</b> En Beaver Dam Wash (Utah), el USGS perforó 298 m a unos 400 m de su sondeo 44 y le corrió registro eléctrico (Zohdy et al., 1994). Sin mirar el pozo, esta página propone cinco capas:</p>",
    "<table class='tabla'><thead><tr><th></th><th>Esta página, con el sondeo solo</th><th>El pozo</th></tr></thead><tbody>",
    "<tr><td>Relleno</td><td>de 41 m a unos 385 m, 14 a 17 Ω·m</td><td>la mayor parte, 10 a 15 Ω·m</td></tr>",
    "<tr><td>Capas resistivas</td><td>no las ve</td><td>80 Ω·m de 250 a 267 m y 90 Ω·m de 286 a 291 m</td></tr>",
    "<tr><td>Base resistiva</td><td>entre 273 y 431 m</td><td>no la tocó: terminó a 298 m en material de 15 Ω·m</td></tr>",
    "</tbody></table>",
    "<p>Las dos capas resistivas no son un error de la inversión. Si se ponen en el modelo a mano, la curva se explica igual (0.33 contra 0.32 de desajuste): <b>una capa de 5 o de 17 m a 250 m de hondura no se ve desde la superficie</b>. La base bajo el pozo sí hace falta, porque sin ella la curva no sube al final; los autores llegan a lo mismo. El pozo no alcanzó la base, así que esa hondura sigue sin comprobarse. En otro estudio del mismo grupo, en California, dos pozos encontraron granito a 328 y 334 m donde el sondeo, a 300 m de distancia, lo ponía a unos 450 m (Zohdy y Bisdorf, 1990).</p>",
    "<p><b>Ocho sitios con la hondura de la base conocida.</b> Ellis y Hiergesell (1985) midieron sondeos de hasta 884 m de AB/2 junto a ocho perforaciones o grupos de piezómetros en las Sand Hills de Nebraska. Bajo arenas de 40 a 80 Ω·m está la lutita Pierre, más conductora, y su techo se conoce por los pozos. La página recibió las lecturas de campo (V e I) con un error de 5 %, sin saber nada del pozo. La base es el último paso a una capa más conductora:</p>",
    "<table class='tabla'><thead><tr><th>Sitio</th><th class='num'>Pozo (m)</th><th class='num'>Los autores, con el sondeo (m)</th><th class='num'>Mejor modelo de esta página (m)</th><th class='num'>Rango de esta página (m)</th></tr></thead><tbody>",
    "<tr><td class='sitio'>11-B-83</td><td class='num'>149</td><td class='num'>150</td><td class='num'>170</td><td class='num'>128 a 201</td></tr>",
    "<tr><td class='sitio'>1-CH-82</td><td class='num'>216</td><td class='num'>257</td><td class='num'>274</td><td class='num'>72 a 464</td></tr>",
    "<tr><td class='sitio'>2-B-70</td><td class='num'>165</td><td class='num'>209</td><td class='num'>159</td><td class='num'>55 a 219</td></tr>",
    "<tr><td class='sitio'>LLG-1</td><td class='num'>177</td><td class='num'>194</td><td class='num'>138</td><td class='num'>más de 13</td></tr>",
    "<tr><td class='sitio'>LLG-2</td><td class='num'>203</td><td class='num'>367</td><td class='num'>112</td><td class='num'>26 a 231</td></tr>",
    "<tr><td class='sitio'>LLG-3</td><td class='num'>180</td><td class='num'>266</td><td class='num'>125</td><td class='num'>51 a 245</td></tr>",
    "<tr><td class='sitio'>LLG-4</td><td class='num'>189</td><td class='num'>391</td><td class='num'>334</td><td class='num'>66 a 519</td></tr>",
    "<tr><td class='sitio'>LLG-5</td><td class='num'>192</td><td class='num'>183</td><td class='num'>53</td><td class='num'>15 a 193</td></tr>",
    "</tbody></table>",
    "<p>Dos cosas quedan claras. <b>El mejor modelo solo no sirve para decir a qué hondura está la base</b>: falla entre 3 y 77 %, y el de los autores entre menos de 1 y 107 %. Y el rango contiene el pozo en los ocho, pero suele ser tan ancho que casi no la fija. Los autores llegaron a lo mismo: ahí el método es poco sensible a las capas hondas y hacían falta tendidos más largos. En LLG-1 el rango no tiene tope por una sola lectura fuera de la curva (10 Ω·m en AB/2 316 m con MN 30 m, contra 37 con MN 100 m). Si se quita, da de 21 a 163 m y se queda a 14 m del pozo, aunque un modelo con la base a 177 m explica esas lecturas igual de bien: el recorrido no lo encontró. Un rango de estos puede quedarse corto.</p>",

    "<h3>8. Interpretación orientativa</h3>",
    "<p>La resistividad depende sobre todo del agua de los poros, de su salinidad y de la arcilla, así que rangos muy distintos se superponen. Loke (2015), resumiendo a Keller y Frischknecht (1966), Daniels y Alberty (1966) y Telford et al. (1990), da: rocas ígneas y metamórficas de unos 1000 a 10 millones de Ω·m según estén secas o húmedas; rocas sedimentarias de 10 a 10 000 Ω·m, casi siempre menos de 1000; sedimentos no consolidados de 10 a menos de 1000 Ω·m; agua subterránea de 10 a 100 Ω·m y agua de mar de unos 0.2 Ω·m.</p>",
    "<p>Para un sedimento limpio (sin arcilla) y saturado, la ley de Archie (1942) da</p>",
    ec("\\rho = \\rho_w\\,\\phi^{-m}"),
    "<p>con " + i("\\rho_w") + " la resistividad del agua, " + i("\\phi") + " la porosidad y " + i("m") + " cerca de 1.3 en arenas no consolidadas y de 1.8 a 2.0 en areniscas consolidadas. La página calcula esa ventana con " + i("m") + " de 1.3 (a la porosidad máxima) a 2.0 (a la mínima); una capa dentro de la ventana es compatible con un acuífero limpio, una más conductora sugiere arcilla, limo o agua más salina, y una más resistiva sedimento seco, grava gruesa o roca. Si mides la conductividad del agua, " + i("\\rho_w\\,[\\Omega\\text{·m}] = 10\\,000 / CE\\,[\\mu\\text{S/cm}]") + ". La arcilla conduce también por su superficie, y la ley de Archie no la contempla: con arcilla, un acuífero se ve más conductor de lo que diría Archie.</p>",

    "<h3>9. Hasta dónde abrir</h3>",
    "<p>Planear busca la distancia desde la que la última capa cambia la curva en 10 % frente a que la de encima siguiera hacia abajo, con el mismo problema directo. El 10 % es un criterio propio, unas tres veces el error usual de una lectura; no garantiza que la inversión fije bien esa capa, para eso hacen falta varias lecturas más allá.</p>",

    "<h3>10. Límites</h3>",
    "<ul>",
    "<li>Modelo 1D: capas planas, homogéneas e isótropas de extensión lateral infinita. Contactos inclinados, cuerpos laterales, topografía y heterogeneidades cerca de los electrodos de potencial producen saltos y formas que ningún modelo 1D ajusta. Los residuos y los saltos entre tramos de MN/2 son la primera señal.</li>",
    "<li>Una capa con anisotropía se ve como una capa isótropa más gruesa con la resistividad media geométrica (pseudoanisotropía): el espesor sale inflado por el coeficiente de anisotropía.</li>",
    "<li>Supresión: una capa intermedia delgada cuya resistividad está entre las de sus vecinas puede no verse en la curva.</li>",
    "<li>El semiespacio y las capas profundas solo están restringidos hasta donde llega la sensibilidad, que depende del modelo; la banda de equivalencia muestra dónde los datos dejan de mandar.</li>",
    "<li>Cuatro de los cinco ejemplos de la página son sintéticos, generados con el mismo modelo directo y ruido conocido; el quinto es un sondeo medido por el USGS. Casi toda la comparación de la sección 7 es contra otras interpretaciones de las mismas lecturas; hay nueve sitios con una perforación al lado, y en ocho se conoce la hondura de la base.</li>",
    "</ul>",

    "<h3>Referencias</h3>",
    "<ul class='referencias'>",
    "<li>Anderson, W. L. (1982). Fast Hankel transforms using related and lagged convolutions. <i>ACM Transactions on Mathematical Software</i>, 8(4), 344–368. " + doi("10.1145/356012.356014") + "</li>",
    "<li>Archie, G. E. (1942). The electrical resistivity log as an aid in determining some reservoir characteristics. <i>Transactions of the AIME</i>, 146(1), 54–62. " + doi("10.2118/942054-G") + "</li>",
    "<li>Bisdorf, R. J. (2002). <i>Schlumberger soundings at the Amargosa Desert Research Site, Nevada</i>. U.S. Geological Survey Open-File Report 02-0140. <a href='https://pubs.usgs.gov/of/2002/ofr-02-0140/'>pubs.usgs.gov/of/2002/ofr-02-0140</a></li>",
    "<li>Constable, S. C., Parker, R. L. y Constable, C. G. (1987). Occam's inversion: a practical algorithm for generating smooth models from electromagnetic sounding data. <i>Geophysics</i>, 52(3), 289–300. " + doi("10.1190/1.1442303") + "</li>",
    "<li>Daniels, F. y Alberty, R. A. (1966). <i>Physical Chemistry</i>. John Wiley and Sons.</li>",
    "<li>Ellis, M. J. y Hiergesell, R. A. (1985). <i>Evaluation of surface geophysical methods for collection of hydrogeologic data in the Nebraska Sand Hills region</i>. U.S. Geological Survey Water-Resources Investigations Report 85-4195. <a href='https://pubs.usgs.gov/publication/wri854195'>pubs.usgs.gov/publication/wri854195</a></li>",
    "<li>Gelman, A., Roberts, G. O. y Gilks, W. R. (1996). Efficient Metropolis jumping rules. En <i>Bayesian Statistics 5</i>, 599–607. Oxford University Press.</li>",
    "<li>Ghosh, D. P. (1971). The application of linear filter theory to the direct interpretation of geoelectrical resistivity sounding measurements. <i>Geophysical Prospecting</i>, 19(2), 192–217. " + doi("10.1111/j.1365-2478.1971.tb00593.x") + "</li>",
    "<li>Haario, H., Saksman, E. y Tamminen, J. (2001). An adaptive Metropolis algorithm. <i>Bernoulli</i>, 7(2), 223–242. " + doi("10.2307/3318737") + "</li>",
    "<li>Hastings, W. K. (1970). Monte Carlo sampling methods using Markov chains and their applications. <i>Biometrika</i>, 57(1), 97–109. " + doi("10.1093/biomet/57.1.97") + "</li>",
    "<li>Keller, G. V. y Frischknecht, F. C. (1966). <i>Electrical Methods in Geophysical Prospecting</i>. Pergamon Press, Oxford.</li>",
    "<li>Key, K. (2012). Is the fast Hankel transform faster than quadrature? <i>Geophysics</i>, 77(3), F21–F30. " + doi("10.1190/geo2011-0237.1") + "</li>",
    "<li>Koefoed, O. (1979). <i>Geosounding Principles 1: Resistivity Sounding Measurements</i>. Elsevier, Ámsterdam.</li>",
    "<li>Levenberg, K. (1944). A method for the solution of certain non-linear problems in least squares. <i>Quarterly of Applied Mathematics</i>, 2(2), 164–168. " + doi("10.1090/qam/10666") + "</li>",
    "<li>Loke, M. H. (2015). <i>Tutorial: 2-D and 3-D electrical imaging surveys</i> (revisión del 11 de mayo de 2015). Geotomo Software, Penang. Sección 1.2, p. 5.</li>",
    "<li>Maillet, R. (1947). The fundamental equations of electrical prospecting. <i>Geophysics</i>, 12(4), 529–556. " + doi("10.1190/1.1437342") + "</li>",
    "<li>Marquardt, D. W. (1963). An algorithm for least-squares estimation of nonlinear parameters. <i>Journal of the Society for Industrial and Applied Mathematics</i>, 11(2), 431–441. " + doi("10.1137/0111030") + "</li>",
    "<li>Metropolis, N., Rosenbluth, A. W., Rosenbluth, M. N., Teller, A. H. y Teller, E. (1953). Equation of state calculations by fast computing machines. <i>The Journal of Chemical Physics</i>, 21(6), 1087–1092. " + doi("10.1063/1.1699114") + "</li>",
    "<li>Pekeris, C. L. (1940). Direct method of interpretation in resistivity prospecting. <i>Geophysics</i>, 5(1), 31–42. " + doi("10.1190/1.1441791") + "</li>",
    "<li>Rücker, C., Günther, T. y Wagner, F. M. (2017). pyGIMLi: an open-source library for modelling and inversion in geophysics. <i>Computers &amp; Geosciences</i>, 109, 106–123. " + doi("10.1016/j.cageo.2017.07.011") + "</li>",
    "<li>Schwarz, G. (1978). Estimating the dimension of a model. <i>The Annals of Statistics</i>, 6(2), 461–464. " + doi("10.1214/aos/1176344136") + "</li>",
    "<li>Telford, W. M., Geldart, L. P. y Sheriff, R. E. (1990). <i>Applied Geophysics</i>, 2.ª ed. Cambridge University Press.</li>",
    "<li>Zohdy, A. A. R. y Bisdorf, R. J. (1990). <i>Ground-water exploration using deep Schlumberger soundings at Edwards AFB, California, Part I: Graham Ranch and Rogers Lake</i>. U.S. Geological Survey Open-File Report 90-536.</li>",
    "<li>Zohdy, A. A. R., Bisdorf, R. J. y Gates, J. S. (1994). <i>A direct-current resistivity survey of the Beaver Dam Wash drainage in southwest Utah, southeast Nevada, and northwest Arizona</i>. U.S. Geological Survey Open-File Report 94-676.</li>",
    "<li>Zohdy, A. A. R. y Bisdorf, R. J. (1989). <i>Programs for the automatic processing and interpretation of Schlumberger sounding curves in QuickBASIC 4.0</i>. U.S. Geological Survey Open-File Report 89-137 A y B, 64 p.</li>",
    "<li>Filtros digitales: libdlf, <a href='https://github.com/emsig/libdlf'>github.com/emsig/libdlf</a> (CC BY 4.0).</li>",
    "</ul>"
  ].join("\n");

  var hecho = false;
  function mostrar(cont) {
    if (hecho && cont.firstChild) return;
    cont.innerHTML = HTML;
    hecho = true;
    if (!root.katex) return;
    cont.querySelectorAll("[data-tex]").forEach(function (e) { root.katex.render(e.getAttribute("data-tex"), e, { displayMode: true, throwOnError: false }); });
    cont.querySelectorAll("[data-texi]").forEach(function (e) { root.katex.render(e.getAttribute("data-texi"), e, { displayMode: false, throwOnError: false }); });
  }
  root.Metodologia = { mostrar: mostrar, HTML: HTML };
})(this);
