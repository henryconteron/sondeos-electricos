# Cambios

Lo más reciente va primero. En negrita, lo que puede cambiar un resultado anterior.

## 2026-12-21

- **En «Curva de un modelo», `80,5; 12` se leía como tres capas (80, 5 y 12) sin avisar.** Ahora la coma es decimal si otro signo separa, y lo ambiguo se rechaza.
- Usa `geo-nucleo` 0.1.0 para lo común con las otras herramientas.
- Convierte V, mV, µV, A, mA, µA y las unidades de R según el encabezado. **Antes mV con A daba una resistividad mil veces mayor.**
- Convierte distancias en pies, centímetros o kilómetros.
- Avisa de posibles separadores de miles.
- «Agregar capa» ya no falla si se pulsa antes de que termine la inversión.
- Política de seguridad de contenido en la página y pruebas automáticas en cada cambio.
