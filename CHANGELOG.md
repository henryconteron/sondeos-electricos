# Cambios

Lo más reciente va primero. En negrita, lo que puede cambiar un resultado anterior.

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
