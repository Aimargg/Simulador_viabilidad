/*
 * Los datos del negocio con los que arranca el simulador.
 *
 * No hace falta tocar este archivo: todo se cambia desde la pantalla «Tu negocio» del simulador.
 * Allí, «Guardar archivo» descarga un negocio.js nuevo con tus datos; si sustituyes este por ese,
 * el simulador arrancará siempre con lo tuyo.
 *
 * El negocio de ejemplo es inventado: un taller de bicis con cuatro socios.
 */
window.NEGOCIO = {
  "version": 2,
  "negocio": {
    "nombre": "La Cadena",
    "pregunta": "¿Cómo hacemos que el taller funcione?",
    "nota": "Ejemplo inventado: un taller de bicis con cafetería."
  },
  "venta": {
    "singular": "reparación",
    "plural": "reparaciones",
    "articulo": "una",
    "cliente": "cliente",
    "clientes": "clientes",
    "precio": 45,
    "cantidad": 40,
    "horas": 2,
    "precioMercado": 50
  },
  "personas": [
    { "id": "p1", "nombre": "Ana", "rol": "gestión", "parte": 40, "horasMes": 30, "color": "#257de0" },
    { "id": "p2", "nombre": "Bruno", "rol": "mecánico", "parte": 20, "horasMes": 0, "color": "#00a383" },
    { "id": "p3", "nombre": "Carla", "rol": "ventas", "parte": 25, "horasMes": 16, "color": "#f47230" },
    { "id": "p4", "nombre": "Dani", "rol": "redes", "parte": 15, "horasMes": 8, "color": "#e09b00" }
  ],
  "trabajador": "p2",
  "sueldo": {
    "formula": "fijo",
    "fijo": 1400,
    "reparto": 60,
    "minimo": 400,
    "fijoBase": 600,
    "fijoPct": 30,
    "tramos": [
      { "desde": null, "fijo": 0, "pct": 50 },
      { "desde": 200, "fijo": 600, "pct": 30 },
      { "desde": 1200, "fijo": 1100, "pct": 0 },
      { "desde": 2000, "fijo": 1300, "pct": 0 },
      { "desde": 2800, "fijo": 1500, "pct": 0 }
    ],
    "prueba": { "activa": true, "meses": 3, "importe": 1000 },
    "neto": true
  },
  "extras": [
    { "nombre": "Recambios", "cantidad": 30, "precio": 20, "iva": 21, "coste": 60, "comision": 0, "horas": 0, "cuentaSueldo": true, "sigueRitmo": true },
    { "nombre": "Bicis de segunda mano", "cantidad": 2, "precio": 250, "iva": 21, "coste": 50, "comision": 10, "horas": 4, "cuentaSueldo": true, "sigueRitmo": false },
    { "nombre": "Cafés", "cantidad": 300, "precio": 1.5, "iva": 10, "coste": 35, "comision": 0, "horas": 0, "cuentaSueldo": false, "sigueRitmo": false }
  ],
  "canales": [
    { "nombre": "Los trae Carla", "parte": 30, "comision": 10, "cobra": "p3" },
    { "nombre": "Llegan por redes", "parte": 30, "comision": 5, "cobra": "p4" },
    { "nombre": "Los trae Bruno", "parte": 10, "comision": 10, "cobra": "p2" },
    { "nombre": "Pasan por la puerta", "parte": 30, "comision": 0, "cobra": null }
  ],
  "gastos": [
    { "nombre": "Alquiler", "importe": 650 },
    { "nombre": "Luz y agua", "importe": 120 },
    { "nombre": "Seguro y programas", "importe": 60 },
    { "nombre": "Herramientas", "importe": 50 }
  ],
  "semana": {
    "jornada": 40,
    "bloques": [
      { "nombre": "Aprender", "horas": 2 },
      { "nombre": "Proyectos propios", "horas": 3 },
      { "nombre": "Mantener el taller", "horas": 3 }
    ],
    "apoyo": [
      { "nombre": "Vídeos con Dani", "horasMes": 4 }
    ]
  },
  "premios": {
    "extra": { "activo": false, "persona": "p1", "nombre": "Extra por dirigir", "pct": 10, "umbral": 2000 },
    "objetivos": { "activo": false, "mes": 100 }
  },
  "crecer": {
    "inversion": 6000,
    "mesesObra": 1,
    "gastoSinAbrir": 650,
    "cantidadInicio": 15,
    "mesesRampa": 9,
    "reinversion": 100,
    "reserva": 3,
    "horizonte": 36,
    "objetivo": 300,
    "lineas": [
      { "nombre": "Furgoneta de recogida", "mes": 14, "coste": 4000, "activa": true },
      { "nombre": "Segundo puesto de taller", "mes": 24, "coste": 2500, "activa": false }
    ]
  },
  "impuestos": {
    "activos": true,
    "regimen": "informal",
    "preciosConIVA": true,
    "cuotaPagaNegocio": true,
    "tarifaPlana": false,
    "jornadaContrato": 40
  },
  "escenas": [
    { "nombre": "Lo que pide Bruno", "descripcion": "Bruno cobra 1.400 € fijos, con las reparaciones a 45 € y 40 al mes.", "cambios": {} },
    { "nombre": "Taller a tope", "descripcion": "Lo mismo, con 80 reparaciones al mes: más de las que le da tiempo.", "cambios": { "venta.cantidad": 80 } },
    { "nombre": "Siendo empresa", "descripcion": "Los 1.400 € fijos, pero haciéndolo legal como empresa.", "cambios": { "impuestos.regimen": "sl" } },
    { "nombre": "Según lo que entre", "descripcion": "Bruno cobra según lo que deja el taller, con la tabla de tramos.", "cambios": { "sueldo.formula": "tramos" } },
    { "nombre": "Reparto", "descripcion": "Reparaciones a 55 € y Bruno se lleva el 60 % de lo que queda.", "cambios": { "sueldo.formula": "reparto", "venta.precio": 55 } },
    { "nombre": "Fijo + comisión", "descripcion": "600 € seguros más el 30 % de lo que cobran las reparaciones.", "cambios": { "sueldo.formula": "fijoPct" } }
  ]
};
