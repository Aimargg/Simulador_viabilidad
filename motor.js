/*
 * Motor de cálculo del simulador de viabilidad.
 * Funciones puras: reciben el negocio (ver negocio.js) y devuelven cifras. La interfaz no calcula nada.
 */
(function (global) {
  'use strict';

  const SEMANAS_MES = 52 / 12;

  // Cifras fiscales de Bizkaia y Seguridad Social, verificadas el 2026-12-21 en fuente primaria.
  // Otra comunidad o año: revisar todas (el IRPF y Sociedades de Bizkaia son forales).
  const FISCAL = {
    iva: 0.21,                  // Ley 37/1992, art. 90 (tipo general)
    ssEmpresa: 0.3215,          // Orden PJC/297/2026: CC 23,60 + desempleo 5,50 + FOGASA 0,20 + FP 0,60 + MEI 0,75 + AT/EP 1,50 (este último varía según la actividad)
    ssTrabajador: 0.0650,       // CC 4,70 + desempleo 1,55 + FP 0,10 + MEI 0,15
    baseMinima: 1424.40,        // grupos 4 a 7, mensual con prorrata de pagas (Orden PJC/297/2026, art. 3)
    smiAnual: 17094,            // RD 126/2026, jornada de 40 h
    retaTarifaPlana: 88.64,     // 80 € + MEI, 12 meses
    retaTramos: [               // rendimiento neto mensual (tras el 7 %) → cuota mínima 2026 (Orden PJC/297/2026, art. 18)
      [670, 205.88], [900, 226.47], [1166.70, 267.65], [1300, 299.56], [1500, 302.65], [1700, 302.65],
      [1850, 360.29], [2030, 380.88], [2330, 401.47], [2760, 427.21], [3190, 452.94], [3620, 478.68],
      [4050, 504.41], [6000, 545.59], [Infinity, 607.35]
    ],
    retaDeduccionGenerica: 0.07,
    irpfTramos: [               // NF 13/2013 Bizkaia, art. 75, consolidada a 2026-01-01
      [18080, 0.23], [36160, 0.28], [54240, 0.35], [77450, 0.40],
      [107260, 0.45], [142960, 0.46], [208390, 0.47], [Infinity, 0.49]
    ],
    irpfMinoracion: 1615,       // art. 77
    bonifTrabajo: { max: 8000, hasta: 14800, coef: 0.6098, min: 3000, desde: 23000 },   // art. 23
    edsReduccion: 0.20,         // art. 28: amortizaciones y difícil justificación, rendimiento hasta 35.000 €
    reduccionInicio: 0.10,      // art. 25.5: primeros dos ejercicios con rendimiento positivo
    ahorroTramos: [[7500, 0.19], [15000, 0.20], [30000, 0.22], [50000, 0.24], [90000, 0.255],
      [120000, 0.26], [240000, 0.265], [300000, 0.27], [Infinity, 0.28]],                // art. 76
    isTipo: 0.20,               // NF 11/2013, art. 56: microempresas
    isReduccionBase: 0.15,      // art. 32.4: compensación por dimensión
    gestoriaAutonomo: 80,       // precio de mercado, poca fiabilidad
    gestoriaSL: 200,            // precio de mercado, poca fiabilidad (159-300 €)
    constitucionSL: 600         // precio de mercado, poca fiabilidad (200-1.100 €)
  };

  // Lo único que fija una escena; el resto del negocio se conserva al cambiar de escena.
  const CLAVES_ESCENA = ['venta.precio', 'venta.cantidad', 'sueldo.formula', 'sueldo.fijo', 'sueldo.reparto',
    'sueldo.minimo', 'sueldo.fijoBase', 'sueldo.fijoPct', 'impuestos.regimen'];

  // ---------- utilidades ----------

  const copia = o => JSON.parse(JSON.stringify(o));
  const leer = (o, ruta) => ruta.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
  function escribir(o, ruta, v) {
    const ks = ruta.split('.'), u = ks.pop();
    ks.reduce((a, k) => a[k], o)[u] = v;
  }
  function con(s, cambios) {
    const c = copia(s);
    for (const [r, v] of Object.entries(cambios)) escribir(c, r, v);
    return c;
  }
  const suma = (lista, f) => lista.reduce((a, x) => a + (f ? f(x) : x), 0);

  function trabajador(s) { return s.personas.find(p => p.id === s.trabajador) || s.personas[0]; }
  function regimenDe(s) { return s.impuestos.activos ? s.impuestos.regimen : 'informal'; }
  // Parte de cada persona en pérdidas y beneficio. Si no suman 100, se reparten en proporción; si nadie tiene parte, a partes iguales.
  function partes(s) {
    const tot = suma(s.personas, p => Math.max(0, p.parte || 0));
    return Object.fromEntries(s.personas.map(p => [p.id, tot ? Math.max(0, p.parte || 0) / tot : 1 / s.personas.length]));
  }
  function tramosOrdenados(s) {
    return s.sueldo.tramos.map(t => ({ ...t, desde: t.desde == null || t.desde === '' ? -Infinity : +t.desde }))
      .sort((a, b) => a.desde - b.desde);
  }

  // ---------- utilidades fiscales ----------

  function tarifa(base, tramos) {
    let cuota = 0, desde = 0;
    for (const [hasta, tipo] of tramos) {
      if (base <= desde) break;
      cuota += (Math.min(base, hasta) - desde) * tipo;
      desde = hasta;
    }
    return cuota;
  }

  function bonificacionTrabajo(rn, F) {
    const b = F.bonifTrabajo;
    const bon = rn <= b.hasta ? b.max : rn >= b.desde ? b.min : b.max - b.coef * (rn - b.hasta);
    return Math.min(rn, bon);
  }

  // IRPF anual de un asalariado: íntegro − SS − bonificación → tarifa − minoración.
  function irpfTrabajoAnual(brutoAnual, ssAnual, F) {
    const rn = Math.max(0, brutoAnual - ssAnual);
    const base = Math.max(0, rn - bonificacionTrabajo(rn, F));
    return Math.max(0, tarifa(base, F.irpfTramos) - F.irpfMinoracion);
  }

  // IRPF anual de un autónomo en estimación directa simplificada.
  function irpfActividadAnual(rnAnual, F, inicio) {
    const base = Math.max(0, rnAnual * (1 - F.edsReduccion) * (inicio ? 1 - F.reduccionInicio : 1));
    return Math.max(0, tarifa(base, F.irpfTramos) - F.irpfMinoracion);
  }

  function cuotaReta(rnMensual, F) {
    const computable = rnMensual * (1 - F.retaDeduccionGenerica);
    for (const [hasta, cuota] of F.retaTramos) if (computable <= hasta) return cuota;
    return F.retaTramos[F.retaTramos.length - 1][1];
  }

  function netoDesdeBruto(bruto, F) {
    const ss = bruto * F.ssTrabajador;
    const irpf = irpfTrabajoAnual(bruto * 12, ss * 12, F) / 12;
    return { neto: bruto - ss - irpf, ss, irpf };
  }

  // Bruto mensual de un asalariado que deja un neto dado (12 pagas prorrateadas).
  function brutoDesdeNeto(neto, F) {
    let lo = neto, hi = neto * 2 + 500;
    for (let i = 0; i < 60; i++) {
      const g = (lo + hi) / 2;
      if (netoDesdeBruto(g, F).neto < neto) lo = g; else hi = g;
    }
    return hi;
  }

  // ---------- sueldo de la persona que se estudia ----------

  // q: lo que queda tras gastos y comisiones; nVenta: lo facturado en la venta principal sin IVA.
  function sueldoPactado(s, q, nVenta, ctx) {
    const S = s.sueldo, plural = s.venta.plural;
    if (ctx.enPrueba) return { pactado: S.prueba.importe, fijo: S.prueba.importe, nota: `Mes de prueba: ${S.prueba.importe} € fijos` };
    switch (S.formula) {
      case 'fijo':
        return { pactado: S.fijo, fijo: S.fijo, nota: 'Cobra lo mismo, entre lo que entre' };
      case 'tramos': {
        const T = tramosOrdenados(s);
        if (!T.length) return { pactado: 0, fijo: 0, nota: 'La tabla de tramos está vacía' };
        const qRef = ctx.qReferencia != null ? ctx.qReferencia : q;
        let i = 0;
        T.forEach((t, j) => { if (qRef >= t.desde) i = j; });
        if (ctx.tope != null) while (i > 0 && T[i].fijo > ctx.tope) i--;
        const t = T[i];
        const pactado = t.fijo + t.pct / 100 * nVenta;
        const nota = !t.pct ? `Con lo que entra, le tocan ${t.fijo} € fijos`
          : t.fijo ? `Le tocan ${t.fijo} € + el ${t.pct} % de sus ${plural}` : `Le toca el ${t.pct} % de sus ${plural}`;
        return { pactado, fijo: t.fijo, tramo: i, nota };
      }
      case 'reparto': {
        const parte = Math.max(0, q) * S.reparto / 100;
        return { pactado: Math.max(parte, S.minimo), fijo: 0, nota: `Se lleva el ${S.reparto} % de lo que queda; nunca menos de ${S.minimo} €` };
      }
      case 'fijoPct':
        return { pactado: S.fijoBase + nVenta * S.fijoPct / 100, fijo: S.fijoBase, nota: `${S.fijoBase} € seguros + el ${S.fijoPct} % de lo que cobran sus ${plural}` };
    }
    throw new Error('Forma de pago desconocida: ' + S.formula);
  }

  // ---------- la semana de trabajo ----------

  // Lo que el trabajo de clientes no cabe en sus horas se come los bloques protegidos en el orden
  // de la lista (el primero, antes); si aun así no cabe, son horas por encima de su jornada.
  function semanaTrabajo(s, estudioSemana, horasVenta, horasExtras, horasApoyo) {
    const plan = { clientes: horasVenta / SEMANAS_MES, extras: horasExtras / SEMANAS_MES, apoyo: horasApoyo / SEMANAS_MES };
    let exceso = Math.max(0, plan.clientes + plan.extras + plan.apoyo - estudioSemana);
    const bloques = s.semana.bloques.map(b => {
      const quita = Math.min(b.horas, exceso);
      exceso -= quita;
      return { nombre: b.nombre, plan: b.horas, real: b.horas - quita, recorte: quita };
    });
    const libre = Math.max(0, estudioSemana - plan.clientes - plan.extras - plan.apoyo);
    return {
      jornada: s.semana.jornada, estudio: estudioSemana, plan, bloques, libre, extra: exceso,
      crecer: suma(bloques, b => b.real), recortadas: suma(bloques, b => b.recorte)
    };
  }

  // ---------- un mes ----------

  function calcularMes(s, ctx = {}, F = FISCAL) {
    const V = s.venta, I = s.impuestos, W = trabajador(s), parte = partes(s);
    const cantidad = ctx.cantidad != null ? ctx.cantidad : V.cantidad;
    const escala = V.cantidad > 0 ? cantidad / V.cantidad : 0;
    const regimen = regimenDe(s), legal = regimen !== 'informal';

    // 1. Lo que paga el cliente y lo que queda sin IVA. Con «precios con IVA», el IVA sale de dentro del precio.
    const linea = (base, tipo) => {
      const bruto = legal && !I.preciosConIVA ? base * (1 + tipo) : base;
      const neto = legal ? bruto / (1 + tipo) : bruto;
      return { bruto, neto, iva: bruto - neto };
    };
    const principal = linea(cantidad * V.precio, F.iva);
    const extras = s.extras.map(e => {
      const unidades = e.cantidad * (e.sigueRitmo ? escala : 1);
      const l = linea(unidades * e.precio, (e.iva != null ? e.iva : F.iva * 100) / 100);
      const compras = l.neto * (e.coste || 0) / 100, comision = l.neto * (e.comision || 0) / 100;
      return { nombre: e.nombre, unidades, ...l, compras, comision, margen: l.neto - compras - comision,
        cuentaSueldo: !!e.cuentaSueldo, horas: unidades * (e.horas || 0) };
    });
    const nVenta = principal.neto;
    const cobrado = principal.bruto + suma(extras, e => e.bruto);
    const iva = principal.iva + suma(extras, e => e.iva);
    const extrasQ = suma(extras.filter(e => e.cuentaSueldo), e => e.margen);
    const extrasFuera = suma(extras.filter(e => !e.cuentaSueldo), e => e.margen);
    const comExtras = suma(extras, e => e.comision), comprasExtras = suma(extras, e => e.compras);

    // 2. Comisiones por traer clientes de la venta principal
    const com = Object.fromEntries(s.personas.map(p => [p.id, 0]));
    const totCanal = suma(s.canales, c => c.parte) || 1;
    const canales = s.canales.map(c => {
      const importe = c.cobra && com[c.cobra] != null ? nVenta * c.parte / totCanal * c.comision / 100 : 0;
      if (importe) com[c.cobra] += importe;
      return { nombre: c.nombre, cobra: c.cobra, importe };
    });
    const comCanales = suma(canales, c => c.importe);

    // 3. Gastos fijos del mes
    const gestoria = regimen === 'autonomo' ? F.gestoriaAutonomo : regimen === 'sl' ? F.gestoriaSL : 0;
    const gastosBase = suma(s.gastos, g => g.importe) + gestoria;
    const qAntesCuota = nVenta + extrasQ - comCanales - gastosBase;

    // Cuota de autónomo: depende del rendimiento, que depende de la cuota → varias pasadas
    let cuotaAutonomo = 0;
    if (regimen === 'autonomo') {
      if (ctx.tarifaPlana != null ? ctx.tarifaPlana : I.tarifaPlana) cuotaAutonomo = F.retaTarifaPlana;
      else for (let i = 0; i < 3; i++) cuotaAutonomo = cuotaReta(Math.max(0, qAntesCuota + extrasFuera - cuotaAutonomo), F);
    }
    const cuotaNegocio = regimen === 'autonomo' && I.cuotaPagaNegocio ? cuotaAutonomo : 0;
    const gastos = gastosBase + cuotaNegocio;
    const q = qAntesCuota - cuotaNegocio;       // lo que queda para pagar a la persona
    const comisiones = comCanales + comExtras;

    // 4. Lo que cuesta su sueldo y lo que le queda, según el régimen
    const sp = sueldoPactado(s, q, nVenta, ctx);
    const pago = { pactado: sp.pactado, nota: sp.nota, tramo: sp.tramo, bruto: 0, ssEmpresa: 0, ssTrabajador: 0, irpf: 0, coste: 0, neto: 0, minimoLegal: false, cuota: 0 };
    let impuestoActividad = 0;
    if (regimen === 'informal') {
      pago.coste = pago.neto = pago.bruto = sp.pactado;
    } else if (regimen === 'sl') {
      let bruto = s.sueldo.neto ? brutoDesdeNeto(sp.pactado, F) : sp.pactado;
      const minimo = F.smiAnual / 12 * (I.jornadaContrato / 40);
      if (bruto < minimo) { bruto = minimo; pago.minimoLegal = true; }
      const baseCot = Math.max(bruto, F.baseMinima * (I.jornadaContrato / 40));
      const nd = netoDesdeBruto(bruto, F);
      pago.bruto = bruto;
      pago.ssTrabajador = baseCot * F.ssTrabajador;
      pago.irpf = nd.irpf;
      pago.neto = bruto - pago.ssTrabajador - pago.irpf;
      pago.ssEmpresa = baseCot * F.ssEmpresa;
      pago.coste = bruto + pago.ssEmpresa;
    } else {
      // Factura toda la actividad: Hacienda le imputa todo el rendimiento, también el de los socios.
      const rnAnual = Math.max(0, q + extrasFuera) * 12;
      const inicio = ctx.tarifaPlana != null ? ctx.inicio : I.tarifaPlana;
      const irpfTotal = irpfActividadAnual(rnAnual, F, inicio) / 12;
      const irpfSoloSueldo = irpfActividadAnual(sp.pactado * 12, F, inicio) / 12;
      const cuotaSuya = I.cuotaPagaNegocio ? 0 : cuotaAutonomo;
      pago.cuota = cuotaSuya;
      if (s.sueldo.neto) {
        pago.neto = sp.pactado;
        pago.coste = sp.pactado + cuotaSuya;
        impuestoActividad = irpfTotal;
      } else {
        pago.irpf = Math.min(irpfSoloSueldo, irpfTotal);
        pago.neto = sp.pactado - pago.irpf - cuotaSuya;
        pago.coste = sp.pactado;
        impuestoActividad = Math.max(0, irpfTotal - pago.irpf);
      }
      pago.bruto = sp.pactado;
    }

    // 5. Después del sueldo: premios y Sociedades
    const P = s.premios;
    const r = q - pago.coste - impuestoActividad + extrasFuera;
    const quienExtra = P.extra.activo && com[P.extra.persona] != null ? P.extra.persona : null;
    const premioExtra = quienExtra && !ctx.enPrueba && q >= P.extra.umbral ? Math.max(0, r) * P.extra.pct / 100 : 0;
    const premiosObjetivos = P.objetivos.activo ? Math.max(0, Math.min(P.objetivos.mes, r - premioExtra)) : 0;
    const antesIS = r - premioExtra - premiosObjetivos;
    const impSociedades = regimen === 'sl' ? Math.max(0, antesIS) * (1 - F.isReduccionBase) * F.isTipo : 0;
    const beneficio = antesIS - impSociedades;           // lo que guarda o pierde el negocio

    // 6. Quién pone y quién cobra
    const aportacion = {}, reparto = {}, cobra = {}, enMano = {};
    const aRepartir = Math.max(0, beneficio) * (1 - s.crecer.reinversion / 100);
    const impDividendos = regimen === 'sl' && aRepartir > 0;
    const premioCada = premiosObjetivos / (s.personas.length || 1);
    for (const p of s.personas) {
      const k = p.id;
      aportacion[k] = beneficio < 0 ? -beneficio * parte[k] : 0;
      reparto[k] = aRepartir * parte[k];
      cobra[k] = com[k] + premioCada + (k === quienExtra ? premioExtra : 0) + (k === W.id ? pago.neto + comExtras : 0);
      let rep = reparto[k];
      if (impDividendos) rep -= tarifa(rep * 12, F.ahorroTramos) / 12;
      enMano[k] = cobra[k] + rep - aportacion[k];
    }

    // 7. Horas
    const protegidas = suma(s.semana.bloques, b => b.horas);
    const estudioSemana = Math.max(0, s.semana.jornada - protegidas);
    const horasEstudio = estudioSemana * SEMANAS_MES;
    const horasVenta = cantidad * V.horas;
    const horasExtras = suma(extras, e => e.horas);
    const horasApoyo = suma(s.semana.apoyo, a => a.horasMes);
    const horasOcupadas = horasVenta + horasExtras + horasApoyo;
    const capacidad = V.horas > 0 ? Math.max(0, Math.floor((horasEstudio - horasApoyo - horasExtras) / V.horas)) : 999;
    const jornadaMes = s.semana.jornada * SEMANAS_MES;
    const horasPersona = Object.fromEntries(s.personas.map(p => [p.id, p.id === W.id ? jornadaMes : (p.horasMes || 0)]));
    const horas = {
      trabajo: { jornada: jornadaMes, estudio: horasEstudio, estudioSemana, propias: protegidas * SEMANAS_MES,
        venta: horasVenta, extras: horasExtras, apoyo: horasApoyo, libres: horasEstudio - horasOcupadas, capacidad,
        semana: semanaTrabajo(s, estudioSemana, horasVenta, horasExtras, horasApoyo) },
      persona: horasPersona
    };
    // Su jornada entera: el sueldo paga también los bloques protegidos
    const eurosHora = Object.fromEntries(s.personas.map(p => [p.id, horasPersona[p.id] ? enMano[p.id] / horasPersona[p.id] : 0]));

    // Adónde va cada euro cobrado. Suma: cobrado + falta.
    const alEstado = pago.ssEmpresa + pago.ssTrabajador + pago.irpf;
    const porPersona = Object.fromEntries(s.personas.map(p => [p.id,
      com[p.id] + (p.id === W.id ? pago.coste - alEstado + comExtras : 0) + (p.id === quienExtra ? premioExtra : 0)]));
    const desglose = {
      hacienda: iva + impuestoActividad + impSociedades + alEstado,
      gastos, compras: comprasExtras, personas: porPersona, premios: premiosObjetivos,
      negocio: Math.max(0, beneficio), falta: Math.max(0, -beneficio)
    };

    return {
      cantidad, cobrado, iva, nVenta, principal, extras, extrasQ, extrasFuera, comExtras, comprasExtras,
      com, canales, comCanales, comisiones, gastos, gestoria, cuotaAutonomo, cuotaNegocio, q, pago, impuestoActividad,
      premioExtra, quienExtra, premiosObjetivos, impSociedades, beneficio, aportacion, reparto, cobra, enMano,
      horas, eurosHora, desglose, regimen, trabajador: W, sobreCapacidad: cantidad > capacidad
    };
  }

  // ---------- proyección mes a mes ----------

  function proyectar(s, F = FISCAL) {
    const C = s.crecer, S = s.sueldo, parte = partes(s), ids = s.personas.map(p => p.id);
    const meses = [];
    const inversionTotal = C.inversion + (regimenDe(s) === 'sl' ? F.constitucionSL : 0);
    const cerrado = C.gastoSinAbrir * C.mesesObra;
    const acum = { aportado: {}, cobrado: {} };
    for (const k of ids) { acum.aportado[k] = (inversionTotal + cerrado) * parte[k]; acum.cobrado[k] = 0; }
    let reserva = 0, bote = 0, beneficioAcum = 0, mesAutosuficiente = null, mesRecupera = null;
    const qs = [], lineasPagadas = [];
    for (let t = 1; t <= C.horizonte; t++) {
      const avance = C.mesesRampa <= 1 ? 1 : Math.min(1, (t - 1) / (C.mesesRampa - 1));
      const cantidad = Math.round((C.cantidadInicio + (s.venta.cantidad - C.cantidadInicio) * avance) * 10) / 10;
      const enPrueba = S.prueba.activa && t <= S.prueba.meses;
      let qReferencia = null, tope = null;
      if (S.formula === 'tramos' && !enPrueba && qs.length >= 3) {
        const ult = qs.slice(-3);
        // El primer mes tras la prueba vale el mejor de los tres anteriores, sin pasar de lo que cobraba a prueba
        if (S.prueba.activa && t === S.prueba.meses + 1) { qReferencia = Math.max(...ult); tope = S.prueba.importe; }
        else qReferencia = suma(ult) / 3;
      }
      const m = calcularMes(s, { cantidad, enPrueba, qReferencia, tope, tarifaPlana: t <= 12, inicio: t <= 24 }, F);
      qs.push(m.q);

      // Destino del beneficio: colchón → reinversión o reparto
      const objetivoReserva = (m.gastos + m.pago.coste) * C.reserva;
      let aReserva = 0, aBote = 0, repartido = 0;
      if (m.beneficio > 0) {
        aReserva = Math.min(m.beneficio, Math.max(0, objetivoReserva - reserva));
        const resto = m.beneficio - aReserva;
        aBote = resto * C.reinversion / 100;
        repartido = resto - aBote;
      }
      reserva += aReserva; bote += aBote;

      let pagoLinea = 0, faltaLinea = 0;
      for (const l of C.lineas) {
        if (l.activa && l.mes === t) {
          const deBote = Math.min(bote, l.coste);
          bote -= deBote; pagoLinea += deBote; faltaLinea += l.coste - deBote;
          lineasPagadas.push({ nombre: l.nombre, mes: t, coste: l.coste, deBote, falta: l.coste - deBote });
        }
      }

      for (const k of ids) {
        acum.aportado[k] += m.aportacion[k];
        acum.cobrado[k] += m.cobra[k] + repartido * parte[k];
      }
      if (mesAutosuficiente == null && m.beneficio >= 0) mesAutosuficiente = t;
      beneficioAcum += m.beneficio;
      if (mesRecupera == null && beneficioAcum >= inversionTotal + cerrado) mesRecupera = t;

      meses.push({ t, cantidad, enPrueba, m, reserva, bote, repartido, pagoLinea, faltaLinea,
        acumulado: Object.fromEntries(ids.map(k => [k, acum.cobrado[k] - acum.aportado[k]])) });
    }
    return {
      meses, inversionTotal, cerrado, mesAutosuficiente, mesRecupera, reserva, bote, lineasPagadas,
      aportado: acum.aportado, cobrado: acum.cobrado, totalAportado: suma(ids, k => acum.aportado[k])
    };
  }

  // ---------- comparativas ----------

  function compararRegimenes(s, F = FISCAL) {
    return ['informal', 'autonomo', 'sl'].map(r => ({ regimen: r, m: calcularMes(con(s, { 'impuestos.regimen': r, 'impuestos.activos': true }), {}, F) }));
  }

  function mapaViabilidad(s, precios, cantidades, F = FISCAL) {
    return cantidades.map(n => precios.map(p => {
      const m = calcularMes(con(s, { 'venta.precio': p, 'venta.cantidad': n }), {}, F);
      return { precio: p, cantidad: n, beneficio: m.beneficio, persona: m.pago.neto, sobre: m.sobreCapacidad };
    }));
  }

  // Paso «redondo» (1, 2, 5 × 10ⁿ) para recorrer un intervalo en unas n vueltas
  function pasoRedondo(rango, n) {
    const p0 = Math.max(rango / n, 1e-9), mag = 10 ** Math.floor(Math.log10(p0)), r = p0 / mag;
    return (r < 1.5 ? 1 : r < 3 ? 2 : r < 7 ? 5 : 10) * mag;
  }

  // Cantidad al mes, al precio actual, para que el negocio guarde «objetivo» € al mes.
  function cantidadNecesaria(s, objetivo = 0, F = FISCAL) {
    const max = Math.max(60, s.venta.cantidad * 5), paso = Math.max(0.5, pasoRedondo(max, 150));
    for (let n = 0; n <= max; n += paso) {
      if (calcularMes(con(s, { 'venta.cantidad': n }), {}, F).beneficio >= objetivo) return n;
    }
    return null;
  }

  function precioNecesario(s, objetivo = 0, F = FISCAL) {
    const max = Math.max(50, s.venta.precio * 10), paso = pasoRedondo(max, 200);
    for (let p = paso; p <= max; p += paso) {
      if (calcularMes(con(s, { 'venta.precio': p }), {}, F).beneficio >= objetivo) return p;
    }
    return null;
  }

  global.Motor = {
    FISCAL, CLAVES_ESCENA, SEMANAS_MES, copia, leer, escribir, con, partes, trabajador, regimenDe, tramosOrdenados,
    calcularMes, proyectar, compararRegimenes, mapaViabilidad, cantidadNecesaria, precioNecesario, pasoRedondo,
    brutoDesdeNeto, netoDesdeBruto, irpfTrabajoAnual, irpfActividadAnual, cuotaReta, tarifa
  };
})(typeof window !== 'undefined' ? window : globalThis);
