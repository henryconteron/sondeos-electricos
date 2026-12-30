# Cambios

Lo más reciente va primero. En negrita, lo que puede cambiar un resultado anterior.

## Sin publicar

- **Los rangos de La certeza salen más anchos.** El muestreo podía no llegar a modelos lejanos que explican igual la curva, y el resultado cambiaba con la semilla. Ahora la página mueve además el fondo de cada capa y reajusta lo demás. También ensancha los rangos cuando la curva calza peor que el error declarado. El mejor modelo no cambia. El CSV trae ahora `rho_min`, `rho_max`, `h_min`, `h_max`, `base_min` y `base_max` en vez de los percentiles.
- Comparado con ocho sondeos junto a pozos que conocen la hondura de la base (Nebraska, USGS): el rango la contiene en los ocho; el mejor modelo solo falla entre 3 y 77 %.
- Primera comparación con una perforación: un sondeo del USGS junto a un pozo de 298 m con registro eléctrico. La resistividad del relleno coincide; dos capas de 17 y 5 m a 250 m de hondura no se ven. Está en «Cómo se calcula». El cálculo no cambia.
- Comprobado con el sondeo de Constable et al. (1987), el que presentó el método de Occam: seis capas dan 0.806 y el artículo 0.81. Los modelos suaves alcanzan los tres desajustes publicados. El cálculo no cambia.

## 2026-12-29

- La página abre sin conexión después de la primera visita y se puede instalar en el celular o en el computador.
- Se incorpora `geo-nucleo` 0.3.0. **En el modelo directo, «,5» vale medio y los huecos de una lista ya no se saltan.** Se rechaza «1.200,5» como lista ambigua. Para dos resistividades usa «1200; 5». Comprueba los espesores de planes antiguos, que guardan valores numéricos.
- **Mientras se recalcula no se exporta ni entra en el informe el modelo anterior.** Antes el CSV podía llevar los datos nuevos con el modelo de los viejos.
- Cambiar los datos durante el muestreo de La certeza ya no deja su botón bloqueado, y muestrear durante la inversión ya no la deja «calculando» para siempre.
- Si la inversión falla, no queda en pantalla el modelo anterior.
- La porosidad va de 1 a 60 % y la resistividad del agua de 0,05 a 10 000 Ω·m; si un valor está fuera, el campo muestra el que se usa.
- **Una capa muy delgada para su profundidad ya no se lee como un material.** El sondeo solo fija su conductancia o su resistencia: la página lo avisa, da un par equivalente y no la cuenta como posible acuífero.
- Nuevo ejemplo con lecturas de campo del USGS (Bisdorf, 2002) y comparación de diez sondeos con la interpretación que publicó ese informe, en Cómo se calcula.
- Un enlace ya no pisa lo que tienes guardado: si hay trabajo tuyo, se abre aparte, solo en esa pestaña, y «Guardar como mío» lo deja como propio. Funciona también con la página ya abierta, y «atrás» y «adelante» devuelven lo que tocaba.
- Una dirección dañada ya no impide abrir la página.
- Un número escrito a medias en una ficha, como `1 2` o `0x10`, se rechaza en vez de leerse como otro.
- El cálculo no cambia.

## 2026-12-25

- Inicio con cinco fichas (las medidas, las capas, la certeza, el material y planear), cada una con un dibujo que sale de los datos. Las secciones completas siguen el mismo orden y color.
- Informe con lo que haya, incluso un solo dato, en PDF o texto.
- «Planear» dice desde qué distancia se notaría una capa (cuando cambia la curva en 10 %, un criterio propio).
- La página abre vacía. El ejemplo se abre aparte y queda marcado como ejemplo.
- La inversión no cambia. Los enlaces, los datos guardados y las direcciones anteriores siguen abriendo.

## 2026-12-21

- **En «Curva de un modelo», `80,5; 12` se leía como tres capas (80, 5 y 12) sin avisar.** Ahora la coma es decimal si otro signo separa, y lo ambiguo se rechaza.
- Usa `geo-nucleo` 0.1.0 para lo común con las otras herramientas.
- Convierte V, mV, µV, A, mA, µA y las unidades de R según el encabezado. **Antes mV con A daba una resistividad mil veces mayor.**
- Convierte distancias en pies, centímetros o kilómetros.
- Avisa de posibles separadores de miles.
- «Agregar capa» ya no falla si se pulsa antes de que termine la inversión.
- Política de seguridad de contenido en la página y pruebas automáticas en cada cambio.
