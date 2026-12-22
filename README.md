# Simulador de viabilidad

Una página para ver con números si un negocio pequeño se sostiene: cuánto entra, cuánto sale, cuánto se lleva cada socio y qué pasa si cambias el precio, las ventas o cómo cobra la persona que trabaja en él. Pensado para proyectarlo en una pantalla en una reunión.

Viene con un negocio de ejemplo inventado (La Cadena, un taller de bicis). Lo cambias por el tuyo desde la propia página, sin tocar código.

## Abrirlo

Descárgalo con **Code → Download ZIP**, descomprímelo y haz doble clic en `index.html`. Funciona en Chrome, Edge o Firefox y no necesita internet ni instalar nada (sin conexión solo cambian las tipografías).

## Meter tu negocio

1. Ve a la pantalla **6 · Tu negocio**.
2. Cambia lo que quieras: el nombre, lo que vendes y a qué precio, las personas y su parte, cómo cobra quien trabaja, los gastos, los impuestos…
3. Las otras pantallas se recalculan al momento. Lo que cambias aquí se guarda solo en ese navegador.
4. Para no perderlo o llevarlo a otro ordenador, pulsa **Guardar archivo**: descarga un `negocio.js` con tus datos.
5. Si sustituyes el `negocio.js` de esta carpeta por el tuyo, el simulador arrancará siempre con tu negocio. **Abrir archivo** carga uno guardado sin sustituir nada.

**Volver a negocio.js** borra lo guardado en el navegador y vuelve a los datos del archivo de la carpeta.

## Qué hay en cada pantalla

| Pantalla | Para qué sirve |
|---|---|
| 1 · ¿A dónde va el dinero? | Un mes normal: lo que entra, lo que sale y lo que se lleva cada uno |
| 2 · ¿Cómo pagamos a…? | Las cuatro formas de pagar a quien trabaja, comparadas, y qué precio o cuántas ventas harían falta |
| 3 · ¿Cómo irá en…? | Mes a mes desde que se abre: cuánto hay que poner y cuándo se paga solo |
| 4 · ¿Y si lo hacemos legal? | Sin papeles, autónomo o empresa. Desaparece si apagas los impuestos |
| 5 · ¿Cómo es la semana de…? | Si le da tiempo a todo y a quién va cada hora de trabajo |
| 6 · Tu negocio | Aquí se cambia todo |

En el lateral, **Prueba a cambiar** sirve para probar sin guardar: precio, ventas y forma de pago. La tecla R lo deshace.

## Escenas

Una escena es una situación guardada («si subimos el precio», «si fuera empresa») que se salta con las teclas 1 a 9 durante la reunión. Para crear una: mueve el lateral hasta tenerla, ve a **Tu negocio** y pulsa **Guardar lo que hay ahora como escena nueva**.

## Teclas

| Tecla | Hace |
|---|---|
| ← → | Cambiar de pantalla |
| 1 a 9 | Cambiar de escena |
| R | Deshacer lo probado en el lateral |
| F | Pantalla completa |

## Impuestos

Las cifras son de Bizkaia y de la Seguridad Social de 2026 (IVA, cuotas, salario mínimo, IRPF y Sociedades). En otra comunidad el IRPF y Sociedades cambian, y cada año cambian las cuotas: las fuentes están en la tarjeta **Impuestos** de **Tu negocio**. Si no quieres contar impuestos, apágalos allí.

Es una herramienta para pensar, no un asesor: antes de decidir algo con dinero de verdad, pásale los números a una gestoría.

## Archivos

| Archivo | Qué es |
|---|---|
| `index.html` | La página |
| `negocio.js` | Los datos del negocio con los que arranca |
| `motor.js` | Las cuentas. Las cifras fiscales están arriba del todo, en `FISCAL` |
| `app.js` | Lo que se ve y el editor |
| `estilo.css` | Colores y tipografías |
