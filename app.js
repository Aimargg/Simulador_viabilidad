/* Simulador de viabilidad · interfaz. Las cuentas salen de motor.js; los datos, de negocio.js o de lo guardado en el navegador. */
(function () {
  'use strict';
  const M = Motor;
  const { copia, leer, escribir } = M;
  const NF = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 0, useGrouping: 'always' });
  const NF1 = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1, useGrouping: 'always' });
  const NF2 = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2, useGrouping: 'always' });
  const eur = v => (Math.round(v) < 0 ? '−' : '') + NF.format(Math.abs(Math.round(v))) + ' €';
  const eurS = v => (Math.round(v) > 0 ? '+' : '') + eur(v);
  const eurD = v => Math.abs(v) < 20 && Math.round(v) !== v ? NF2.format(v) + ' €' : eur(v);   // precios pequeños, con céntimos
  const pct = v => NF.format(v) + ' %';
  const horas = v => NF1.format(v) + ' h';
  const $ = id => document.getElementById(id);
  const suma = (l, f) => l.reduce((a, x) => a + (f ? f(x) : x), 0);
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const may = t => t ? t.charAt(0).toUpperCase() + t.slice(1) : t;
  const lista = l => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' y ' + l[l.length - 1];

  const ALMACEN = 'simulador-viabilidad-negocio';
  const VISTAS_TODAS = ['mes', 'comparar', 'tiempo', 'impuestos', 'horas', 'negocio'];
  const PALETA = ['#257de0', '#00a383', '#f47230', '#e09b00', '#d64fa1', '#0f9bb5', '#8a5a2b', '#5b6abf'];
  const GRISES = ['#2b313c', '#535b68', '#7d8592', '#a3a9b3', '#c3c8cf'];
  const BLOQUES_C = ['#0f9bb5', '#9b7be8', '#8a5a2b', '#d64fa1', '#5b6abf', '#7a9a3a'];
  const FORMULAS_ID = ['fijo', 'tramos', 'reparto', 'fijoPct'];

  // ---------- datos: negocio.js, o lo guardado en este navegador ----------

  // Estructura completa con valores por defecto: rellena lo que falte en un archivo antiguo o escrito a mano
  const PLANTILLA = {
    version: 2,
    negocio: { nombre: 'Mi negocio', pregunta: '¿Cómo hacemos que el negocio funcione?', nota: '' },
    venta: { singular: 'trabajo', plural: 'trabajos', articulo: 'un', cliente: 'cliente', clientes: 'clientes', precio: 100, cantidad: 10, horas: 2, precioMercado: 0 },
    personas: [], trabajador: null,
    sueldo: { formula: 'fijo', fijo: 1200, reparto: 60, minimo: 300, fijoBase: 500, fijoPct: 30, tramos: [], prueba: { activa: false, meses: 3, importe: 1000 }, neto: true },
    extras: [], canales: [], gastos: [],
    semana: { jornada: 40, bloques: [], apoyo: [] },
    premios: { extra: { activo: false, persona: null, nombre: 'Extra por dirigir', pct: 10, umbral: 2000 }, objetivos: { activo: false, mes: 100 } },
    crecer: { inversion: 0, mesesObra: 0, gastoSinAbrir: 0, cantidadInicio: 0, mesesRampa: 6, reinversion: 100, reserva: 3, horizonte: 36, objetivo: 300, lineas: [] },
    impuestos: { activos: true, regimen: 'informal', preciosConIVA: true, cuotaPagaNegocio: true, tarifaPlana: false, jornadaContrato: 40 },
    escenas: []
  };
  function completar(d, p) {
    if (Array.isArray(p)) return Array.isArray(d) ? d : copia(p);
    if (p && typeof p === 'object') {
      const o = d && typeof d === 'object' && !Array.isArray(d) ? d : {};
      for (const k of Object.keys(p)) o[k] = p[k] === null ? (k in o ? o[k] : null) : completar(o[k], p[k]);
      return o;
    }
    return d === undefined || d === null ? p : d;
  }
  function nuevoId(n) { let i = 1; while (n.personas.some(p => p.id === 'p' + i)) i++; return 'p' + i; }
  function normalizar(n) {
    n = completar(n, PLANTILLA);
    if (!n.personas.length) n.personas.push({ id: 'p1', nombre: 'Persona 1', rol: '', parte: 100, horasMes: 0, color: PALETA[0] });
    n.personas.forEach((p, i) => {
      if (!p.id || !/^[a-z0-9]+$/i.test(p.id)) p.id = nuevoId(n);
      p.nombre = p.nombre || `Persona ${i + 1}`; p.rol = p.rol || '';
      p.parte = +p.parte || 0; p.horasMes = +p.horasMes || 0; p.color = p.color || PALETA[i % PALETA.length];
    });
    const ids = new Set(n.personas.map(p => p.id));
    if (!ids.has(n.trabajador)) n.trabajador = n.personas[0].id;
    n.canales.forEach(c => { if (!ids.has(c.cobra)) c.cobra = null; });
    if (!ids.has(n.premios.extra.persona)) n.premios.extra.persona = n.personas[0].id;
    if (!FORMULAS_ID.includes(n.sueldo.formula)) n.sueldo.formula = 'fijo';
    if (!['informal', 'autonomo', 'sl'].includes(n.impuestos.regimen)) n.impuestos.regimen = 'informal';
    if (!n.escenas.length) n.escenas.push({ nombre: 'Como está', descripcion: '', cambios: {} });
    n.escenas.forEach(e => { e.cambios = e.cambios || {}; e.nombre = e.nombre || 'Escena'; e.descripcion = e.descripcion || ''; });
    return n;
  }

  let hayLocal = false;
  function cargar() {
    try {
      const t = localStorage.getItem(ALMACEN);
      if (t) { hayLocal = true; return normalizar(JSON.parse(t)); }
    } catch (e) { /* datos dañados o navegador sin almacenamiento: se usa negocio.js */ }
    return normalizar(copia(window.NEGOCIO || {}));
  }
  function guardar() {
    try { localStorage.setItem(ALMACEN, JSON.stringify(guardado)); hayLocal = true; } catch (e) { /* sin almacenamiento */ }
  }

  // guardado: el negocio tal como está en «Tu negocio» (persiste).
  // base: lo mismo más lo que se mueve para probar en otras pantallas (se pierde al recargar).
  // estado: base con la escena aplicada; es lo que se pinta.
  let guardado = cargar();
  let base = copia(guardado);
  let estado = copia(base), escena = 0, modificada = false, vista = 'mes', hvista = 'semana';

  function cargarEscena(i) {
    escena = Math.max(0, Math.min(i, base.escenas.length - 1));
    modificada = false;
    estado = copia(base);
    for (const [r, v] of Object.entries(base.escenas[escena].cambios || {})) {
      try { escribir(estado, r, v); } catch (e) { /* escena con una clave que ya no existe */ }
    }
    pintar();
  }
  function ponerSin(ruta, v) {
    escribir(estado, ruta, v);
    if (M.CLAVES_ESCENA.includes(ruta)) modificada = true; else escribir(base, ruta, v);
  }
  function poner(ruta, v) { ponerSin(ruta, v); pintar(); }
  function ponerVarios(obj) { for (const [k, v] of Object.entries(obj)) ponerSin(k, v); pintar(); }

  // ---------- textos que dependen del negocio ----------

  function T(s = estado) {
    const W = M.trabajador(s), V = s.venta;
    return {
      w: W, W: esc(W.nombre), uS: esc(V.singular), uP: esc(V.plural), art: esc(V.articulo),
      cS: esc(V.cliente), cP: esc(V.clientes), neg: esc(s.negocio.nombre), esSocio: (W.parte || 0) > 0,
      cuantos: V.articulo === 'una' ? 'cuántas' : 'cuántos', cada: V.articulo === 'una' ? 'cada una' : 'cada uno'
    };
  }
  const col = id => `var(--c-${id})`;
  function nombreRegimen(r, s = estado) {
    return r === 'informal' ? (s.impuestos.activos ? 'Sin papeles' : 'Sin impuestos') : r === 'autonomo' ? `${T(s).W} autónomo` : 'Empresa (SL)';
  }
  const nMeses = v => v === 1 ? '1 mes' : v + ' meses';
  function plazo(meses) { return meses % 12 ? `${meses} meses` : meses === 12 ? '1 año' : `${meses / 12} años`; }
  function nombreFormula(k, s) {
    const S = s.sueldo;
    return k === 'fijo' ? `${eur(S.fijo)} fijos al mes` : k === 'tramos' ? 'Según lo que entre'
      : k === 'reparto' ? `Reparto: ${S.reparto} % para ${T(s).W}` : `${eur(S.fijoBase)} + el ${S.fijoPct} %`;
  }
  function explicaFormula(s) {
    const t = T(s);
    return {
      fijo: 'Cobra siempre lo mismo, entre lo que entre. Si no llega, lo ponen los socios.',
      tramos: `Cuanto más deja ${t.neg}, más cobra, según la tabla de tramos.`,
      reparto: `Lo que queda tras pagar gastos se reparte entre ${t.W} y ${t.neg}. Si un mes va mal, cobra al menos el mínimo.`,
      fijoPct: `Un sueldo pequeño seguro más una comisión por cada ${t.uS}. Cuanto más trabajo, más gana.`
    }[s.sueldo.formula];
  }
  function sueldoEnPalabras(s) {
    const S = s.sueldo;
    return S.formula === 'fijo' ? `${eur(S.fijo)} fijos` : S.formula === 'tramos' ? 'según lo que entre'
      : S.formula === 'reparto' ? `el ${S.reparto} % de lo que queda` : `${eur(S.fijoBase)} + el ${S.fijoPct} % de sus ${T(s).uP}`;
  }
  function describir(s) {
    const t = T(s);
    return `${may(t.uP)} a ${eurD(s.venta.precio)}, ${NF1.format(s.venta.cantidad)} al mes. ${t.W} cobra ${sueldoEnPalabras(s)}.`;
  }
  function describirCambios(c, s) {
    const t = T(s);
    const partes = Object.entries(c).map(([k, v]) => ({
      'venta.precio': `precio ${eurD(v)}`, 'venta.cantidad': `${NF1.format(v)} ${t.uP}`,
      'sueldo.formula': FORMULAS_ID.includes(v) ? `cobra: ${nombreFormula(v, M.con(s, c)).toLowerCase()}` : '',
      'sueldo.fijo': `fijo ${eur(v)}`, 'sueldo.reparto': `reparto ${v} %`, 'sueldo.minimo': `mínimo ${eur(v)}`,
      'sueldo.fijoBase': `seguro ${eur(v)}`, 'sueldo.fijoPct': `comisión ${v} %`,
      'impuestos.regimen': nombreRegimen(v, s).toLowerCase()
    }[k] || '')).filter(Boolean);
    return partes.length ? partes.join(' · ') : 'nada: tu negocio tal cual';
  }

  // ---------- controles ----------

  const controles = [];
  const nodo = x => typeof x === 'string' ? $(x) : x;
  function crear(padre, etiqueta = 'div', clase = '') {
    const e = document.createElement(etiqueta); if (clase) e.className = clase; nodo(padre).appendChild(e); return e;
  }
  function fader(cont, o) {
    cont = nodo(cont);
    const id = 'c-' + o.ruta.replace(/\./g, '-');
    cont.classList.add('control');
    cont.classList.toggle('pequeno', !!o.pequeno);
    cont.classList.toggle('con-tope', !!o.tope);
    cont.innerHTML = `<div class="control-cab"><label for="${id}">${o.etiqueta}</label><output for="${id}"></output></div>
      <div class="pista-fader"><input type="range" id="${id}" min="${o.min}" max="${o.max}" step="${o.paso || 1}">${o.tope ? '<div class="marca-tope"><em></em></div>' : ''}</div>
      ${o.nota ? `<small>${o.nota}</small>` : ''}`;
    const input = cont.querySelector('input');
    input.addEventListener('input', () => poner(o.ruta, +input.value));
    controles.push({ tipo: 'fader', cont, input, out: cont.querySelector('output'), ruta: o.ruta, fmt: o.fmt || eur, min: o.min, max: o.max });
    return cont;
  }
  function interruptor(cont, o) {
    cont = nodo(cont);
    const id = 'c-' + o.ruta.replace(/\./g, '-');
    cont.innerHTML = `<label class="interruptor" for="${id}"><span>${o.etiqueta}</span><input type="checkbox" role="switch" id="${id}"></label>${o.nota ? `<small class="nota">${o.nota}</small>` : ''}`;
    const input = cont.querySelector('input');
    input.addEventListener('change', () => poner(o.ruta, input.checked));
    controles.push({ tipo: 'check', input, ruta: o.ruta });
    return cont;
  }
  function sincronizar() {
    for (const c of controles) {
      const v = leer(estado, c.ruta);
      if (v === undefined) continue;
      if (c.tipo === 'check') { c.input.checked = !!v; continue; }
      if (document.activeElement !== c.input) c.input.value = v;
      c.out.textContent = c.fmt(v);
    }
  }

  // Recorrido de cada deslizador según los valores del negocio y de sus escenas
  function techo(x) { const p = M.pasoRedondo(x, 4); return Math.ceil(x / p) * p; }
  function rango(ruta, { factor = 2.5, minimo = 10, entero = false } = {}) {
    const vals = [leer(base, ruta), ...base.escenas.map(e => e.cambios[ruta])].map(Number).filter(v => isFinite(v));
    const max = techo(Math.max(minimo, ...vals.map(v => v * factor)));
    let paso = M.pasoRedondo(max, 100);
    if (entero) paso = Math.max(1, Math.round(paso));
    return { min: 0, max, paso };
  }

  // Se vuelve a montar entero cada vez que cambia el negocio: los nombres y las listas salen de él.
  function montar() {
    controles.length = 0;
    const t = T(base), V = base.venta;
    fader('mesa-precio', { ruta: 'venta.precio', etiqueta: `Precio de ${t.art} ${t.uS}`, ...rango('venta.precio', { minimo: 5 }), fmt: eurD,
      nota: `Lo que paga ${V.articulo === 'una' ? 'una persona' : 'quien compra'} por ${t.art} ${t.uS}.${V.precioMercado ? ` En el mercado, unos ${eurD(V.precioMercado)}.` : ''}` });
    const rc = rango('venta.cantidad', { minimo: 10, entero: true });
    fader('mesa-cantidad', { ruta: 'venta.cantidad', etiqueta: `${may(t.uP)} al mes`, ...rc, fmt: v => NF1.format(v), tope: V.horas > 0 });
    fader('mesa-fijo', { ruta: 'sueldo.fijo', etiqueta: 'Sueldo al mes', ...rango('sueldo.fijo', { factor: 2, minimo: 1000 }) });
    fader('mesa-reparto', { ruta: 'sueldo.reparto', etiqueta: `Para ${t.W}, de lo que queda`, min: 0, max: 100, paso: 5, fmt: pct });
    fader('mesa-minimo', { ruta: 'sueldo.minimo', etiqueta: 'Mínimo en meses malos', ...rango('sueldo.minimo', { factor: 3, minimo: 500 }) });
    fader('mesa-fijobase', { ruta: 'sueldo.fijoBase', etiqueta: 'Sueldo seguro', ...rango('sueldo.fijoBase', { minimo: 1000 }) });
    fader('mesa-fijopct', { ruta: 'sueldo.fijoPct', etiqueta: `Comisión sobre sus ${t.uP}`, min: 0, max: 100, paso: 5, fmt: pct });

    fader('calc-objetivo', { ruta: 'crecer.objetivo', etiqueta: `Queremos que ${t.neg} ahorre al mes`, ...rango('crecer.objetivo', { factor: 3, minimo: 1000 }) });

    fader('t-inversion', { ruta: 'crecer.inversion', etiqueta: 'Lo que cuesta abrir (obra, equipo…)', ...rango('crecer.inversion', { factor: 2, minimo: 5000 }) });
    fader('t-obra', { ruta: 'crecer.mesesObra', etiqueta: 'Meses cerrado antes de abrir, pagando el local', min: 0, max: 12, fmt: nMeses, pequeno: true });
    fader('t-inicio', { ruta: 'crecer.cantidadInicio', etiqueta: `${may(t.uP)} el primer mes`, ...rc, fmt: v => NF1.format(v), pequeno: true });
    fader('t-rampa', { ruta: 'crecer.mesesRampa', etiqueta: 'Meses hasta llegar al ritmo normal', min: 1, max: 24, fmt: nMeses, pequeno: true });
    const P = base.sueldo.prueba;
    interruptor('t-prueba', { ruta: 'sueldo.prueba.activa', etiqueta: `Los ${P.meses} primeros meses, ${t.W} a prueba con ${eur(P.importe)} fijos` });
    fader('t-reinversion', { ruta: 'crecer.reinversion', etiqueta: 'Lo que sobra, se guarda para crecer', min: 0, max: 100, paso: 10, fmt: pct, pequeno: true, nota: 'El resto se reparte entre los socios según su parte.' });
    fader('t-reserva', { ruta: 'crecer.reserva', etiqueta: 'Colchón antes de invertir', min: 0, max: 6, fmt: nMeses, pequeno: true, nota: 'Meses de gastos y sueldo guardados por si uno va mal.' });
    const tl = $('t-lineas'); tl.innerHTML = '';
    base.crecer.lineas.forEach((l, i) => {
      const caja = crear(tl, 'div', 'linea-nueva');
      interruptor(crear(caja), { ruta: `crecer.lineas.${i}.activa`, etiqueta: `<b>${esc(l.nombre)}</b>` });
      fader(crear(caja), { ruta: `crecer.lineas.${i}.mes`, etiqueta: 'Arranca en el mes', min: 1, max: base.crecer.horizonte, fmt: v => 'mes ' + v, pequeno: true });
      fader(crear(caja), { ruta: `crecer.lineas.${i}.coste`, etiqueta: 'Cuesta', ...rango(`crecer.lineas.${i}.coste`, { factor: 2, minimo: 2000 }), pequeno: true });
    });

    const ic = $('imp-ctl'); ic.innerHTML = '';
    interruptor(crear(ic), { ruta: 'sueldo.neto', etiqueta: `El sueldo pactado es lo que le llega limpio a ${t.W}` });
    interruptor(crear(ic), { ruta: 'impuestos.preciosConIVA', etiqueta: 'Los precios ya incluyen el IVA' });
    interruptor(crear(ic), { ruta: 'impuestos.cuotaPagaNegocio', etiqueta: `${t.neg} le paga la cuota de autónomo` });
    interruptor(crear(ic), { ruta: 'impuestos.tarifaPlana', etiqueta: 'Primer año de autónomo (cuota reducida)' });
    fader(crear(ic), { ruta: 'impuestos.jornadaContrato', etiqueta: 'Horas de su contrato (empresa)', min: 10, max: 40, fmt: v => v + ' h/sem', pequeno: true });

    const hs = v => NF1.format(v) + ' h/sem';
    const hc = $('h-semana'); hc.innerHTML = '';
    fader(crear(hc), { ruta: 'semana.jornada', etiqueta: 'Horas que trabaja', min: 10, max: 70, fmt: hs, pequeno: true });
    base.semana.bloques.forEach((b, i) => fader(crear(hc), { ruta: `semana.bloques.${i}.horas`, etiqueta: esc(b.nombre), min: 0, max: 20, paso: .5, fmt: hs, pequeno: true }));
    fader(crear(hc), { ruta: 'venta.horas', etiqueta: `Horas por ${t.uS}`, min: 0, max: techo(Math.max(4, V.horas * 3)), paso: .25, fmt: horas, pequeno: true });
    base.extras.forEach((e, i) => { if (e.horas > 0) fader(crear(hc), { ruta: `extras.${i}.horas`, etiqueta: `Horas por unidad: ${esc(e.nombre)}`, min: 0, max: techo(Math.max(4, e.horas * 3)), paso: .25, fmt: horas, pequeno: true }); });
    base.semana.apoyo.forEach((a, i) => fader(crear(hc), { ruta: `semana.apoyo.${i}.horasMes`, etiqueta: `${esc(a.nombre)} (al mes)`, min: 0, max: 40, fmt: horas, pequeno: true }));
    const ho = $('h-otros'); ho.innerHTML = '';
    base.personas.forEach((p, i) => { if (p.id !== base.trabajador) fader(crear(ho), { ruta: `personas.${i}.horasMes`, etiqueta: esc(p.nombre), min: 0, max: 160, fmt: horas, pequeno: true }); });
    ho.previousElementSibling.hidden = ho.hidden = base.personas.length < 2;
    rotular();
  }

  function vistasActivas() { return VISTAS_TODAS.filter(v => v !== 'impuestos' || base.impuestos.activos); }

  function rotular() {
    const raw = M.trabajador(base).nombre, t = T(base);
    document.title = `${base.negocio.nombre} · Simulador de viabilidad`;
    $('marca-nombre').textContent = base.negocio.nombre;
    const largo = base.negocio.nombre.length;
    $('marca-nombre').style.fontSize = largo > 11 ? Math.max(1.7, 3.6 * 11 / largo) + 'rem' : '';
    $('marca-sub').textContent = base.negocio.pregunta;
    $('nav-comparar').textContent = `¿Cómo pagamos a ${raw}?`;
    $('nav-tiempo').textContent = `¿Cómo irá en ${plazo(base.crecer.horizonte)}?`;
    $('nav-horas').textContent = `¿Cómo es la semana de ${raw}?`;
    $('riel-cobra').textContent = `Cómo cobra ${raw}`;
    $('mes-q-t').textContent = `Queda para pagar a ${raw}`;
    $('mes-coste-t').textContent = `Sueldo de ${raw}`;
    $('cmp-formulas-t').textContent = `Mismo negocio, cuatro formas de pagar a ${raw}`;
    $('mapa-t').innerHTML = `¿Con qué precio y ${t.cuantos} ${t.uP} salen las cuentas?`;
    $('g-mensual-t').textContent = `¿Gana o pierde ${base.negocio.nombre} cada mes?`;
    $('h-reparte-t').textContent = `Cómo reparte ${raw} su semana`;
    $('dlg-formas-t').textContent = `Las cuatro formas de pagar a ${raw}`;
    const vs = vistasActivas();
    document.querySelectorAll('[data-vista]').forEach(b => {
      const i = vs.indexOf(b.dataset.vista);
      b.hidden = i < 0; b.querySelector('b').textContent = i + 1;
    });
    const n = Math.min(9, base.escenas.length);
    $('pie-escenas').innerHTML = n > 1 ? `<kbd>1</kbd>–<kbd>${n}</kbd> cambiar de escena` : '';
    for (const p of base.personas) document.documentElement.style.setProperty("--c-" + p.id, p.color);
    document.documentElement.style.setProperty("--c-w", M.trabajador(base).color);
  }

  // ---------- pintar ----------

  function irA(v) {
    if (!vistasActivas().includes(v)) v = 'mes';
    vista = v;
    if (v === 'negocio') pintarEditor();
    pintar();
  }

  function pintar() {
    sincronizar();
    const s = estado, m = M.calcularMes(s);
    if (!vistasActivas().includes(vista)) vista = 'mes';

    document.querySelectorAll('[data-formula]').forEach(b => b.setAttribute('aria-pressed', b.dataset.formula === s.sueldo.formula));
    document.querySelectorAll('[data-param]').forEach(e => { e.hidden = e.dataset.param !== s.sueldo.formula; });
    document.querySelectorAll('[data-vista]').forEach(b => b.setAttribute('aria-pressed', b.dataset.vista === vista));
    document.querySelectorAll('[data-hvista]').forEach(b => b.setAttribute('aria-pressed', b.dataset.hvista === hvista));
    VISTAS_TODAS.forEach(v => { $('v-' + v).hidden = v !== vista; });

    // Hasta dónde le da tiempo, marcado sobre el deslizador de cantidad
    const ct = controles.find(c => c.ruta === 'venta.cantidad');
    const tope = ct && ct.cont.querySelector('.marca-tope');
    if (tope) {
      const cap = m.horas.trabajo.capacidad, p = Math.min(1, cap / ct.max);
      tope.style.left = `calc(.575rem + (100% - 1.15rem) * ${p})`;
      tope.querySelector('em').textContent = `le da tiempo a ${cap}`;
    }
    $('nota-formula').textContent = explicaFormula(s);
    const E = base.escenas[escena];
    $('contexto').innerHTML = `<b>${modificada ? `Escena ${escena + 1}, con cambios` : `Escena ${escena + 1} · ${esc(E.nombre)}`}</b> ${modificada || !E.descripcion ? describir(s) : esc(E.descripcion)}<span class="ctx-reg">${nombreRegimen(m.regimen)}</span>`;
    $('pie-estado').innerHTML = `Escena ${escena + 1}: ${esc(E.nombre)}${modificada ? ' (cambiada)' : ''} · ${nombreRegimen(m.regimen)}`;

    ({ mes: pintarMes, comparar: pintarComparar, tiempo: pintarTiempo, impuestos: pintarImpuestos, horas: pintarHoras, negocio: pintarNegocio })[vista](m, s);
  }

  // Piezas del desglose, en el orden en que sale el dinero
  function piezas(m, s) {
    const D = m.desglose, t = T(s), yo = m.trabajador;
    const otros = s.personas.filter(p => p.id !== yo.id);
    return [
      { k: 'hacienda', n: 'Impuestos', v: D.hacienda, c: 'var(--hacienda)' },
      { k: 'gastos', n: 'Gastos fijos', v: D.gastos, c: 'var(--gastos)', claro: true },
      { k: 'compras', n: 'Compras de lo vendido', v: D.compras, c: '#b4b9c1', claro: true },
      ...otros.map(p => ({ k: p.id, n: esc(p.nombre), v: D.personas[p.id], c: col(p.id) })),
      { k: yo.id, n: esc(yo.nombre), v: D.personas[yo.id], c: col(yo.id) },
      { k: 'premios', n: 'Premios por objetivos', v: D.premios, c: '#c9c2f0', claro: true },
      { k: 'negocio', n: `Ahorro de ${t.neg}`, v: D.negocio, c: 'var(--negocio)' }
    ];
  }

  function renglon(t, v, cls = '', tip = '', sub = '') {
    const neg = cls.includes('total') && Math.round(v) < 0;
    return `<div class="renglon ${cls}"${tip ? ` data-tip="${tip}"` : ''}><span>${t}${sub ? `<small>${sub}</small>` : ''}</span><span class="puntos"></span><span class="imp ${neg ? 'neg' : ''}">${eur(v)}</span></div>`;
  }

  function liquidacion(m, s, corta) {
    const t = T(s);
    const eq = m.extras.filter(e => e.cuentaSueldo), ef = m.extras.filter(e => !e.cuentaSueldo);
    const entra = m.principal.bruto + suma(eq, e => e.bruto), ivaQ = m.principal.iva + suma(eq, e => e.iva);
    const comprasQ = suma(eq, e => e.compras), comQ = suma(eq, e => e.comision);
    const gastosTip = [...s.gastos.map(g => `${esc(g.nombre)} ${eur(g.importe)}`), m.gestoria ? 'gestoría ' + eur(m.gestoria) : '', m.cuotaNegocio ? 'cuota de autónomo ' + eur(m.cuotaNegocio) : ''].filter(Boolean).join(' · ');
    const tipEntra = [`${NF1.format(m.cantidad)} ${t.uP} ${eur(m.principal.bruto)}`, ...eq.filter(e => e.bruto >= 0.5).map(e => `${esc(e.nombre)} ${eur(e.bruto)}`)].join(' · ');
    const fuera = e => {
      if (e.bruto < 0.5) return '';
      const det = `vende ${eur(e.bruto)}${e.iva > 0.5 ? `, ${eur(e.iva)} de IVA` : ''}${e.compras > 0.5 ? ` y repone por ${eur(e.compras)}` : ''}${e.comision > 0.5 ? `; ${t.W} se lleva ${eur(e.comision)}` : ''}`;
      return renglon(`${esc(e.nombre)}: lo que deja`, e.margen, 'mas', det, corta ? '' : det);
    };
    let h = renglon(corta ? 'Entra' : `Pagan los ${t.cP} (${NF1.format(m.cantidad)} ${t.uP}${eq.some(e => e.bruto >= 0.5) ? ' y más' : ''})`, entra, '', tipEntra);
    if (ivaQ > 0.5) h += renglon('IVA, para Hacienda', -ivaQ, 'menos');
    if (corta) {
      if (m.comCanales + comQ > 0.5) h += renglon('Comisiones', -(m.comCanales + comQ), 'menos');
      if (comprasQ > 0.5) h += renglon('Compras de lo vendido', -comprasQ, 'menos');
    } else {
      const cDet = s.personas.filter(p => m.com[p.id] > 0.5).map(p => `${esc(p.nombre)} ${eur(m.com[p.id])}`).join(' · ');
      if (m.comCanales > 0.5) h += renglon(`Comisiones por traer ${t.cP}`, -m.comCanales, 'menos', cDet, cDet);
      const qDet = eq.filter(e => e.comision > 0.5).map(e => `${esc(e.nombre)} ${eur(e.comision)}`).join(' · ');
      if (comQ > 0.5) h += renglon(`${t.W}, su parte de lo que vende aparte`, -comQ, 'menos', qDet);
      const pDet = eq.filter(e => e.compras > 0.5).map(e => `${esc(e.nombre)} ${eur(e.compras)}`).join(' · ');
      if (comprasQ > 0.5) h += renglon('Compras de lo vendido', -comprasQ, 'menos', pDet);
    }
    h += renglon(m.gestoria || m.cuotaNegocio ? 'Gastos fijos, gestoría y cuota' : 'Gastos fijos', -m.gastos, 'menos', gastosTip);
    h += renglon(`Queda para pagar a ${t.W}`, m.q, 'total');
    if (m.regimen === 'sl') {
      h += renglon(`Sueldo de ${t.W} antes de impuestos${m.pago.minimoLegal ? ' (mínimo legal)' : ''}`, -m.pago.bruto, 'menos', `Le quedan ${eur(m.pago.neto)} netos: paga ${eur(m.pago.ssTrabajador)} de Seg. Social y ${eur(m.pago.irpf)} de IRPF`);
      h += renglon(`Seguridad Social que paga ${t.neg}`, -m.pago.ssEmpresa, 'menos');
    } else h += renglon(`Sueldo de ${t.W}`, -m.pago.coste, 'menos', '', corta ? '' : esc(m.pago.nota));
    ef.forEach(e => { h += fuera(e); });
    if (m.impuestoActividad) h += renglon(`Impuestos de ${t.W} por facturar todo`, -m.impuestoActividad, 'menos', 'Factura todo: Hacienda le imputa también el beneficio de los socios');
    if (m.premioExtra) h += renglon(`${esc(s.premios.extra.nombre)} (${esc(s.personas.find(p => p.id === m.quienExtra).nombre)})`, -m.premioExtra, 'menos');
    if (m.premiosObjetivos) h += renglon('Premios por objetivos', -m.premiosObjetivos, 'menos');
    if (m.impSociedades) h += renglon('Impuesto de Sociedades', -m.impSociedades, 'menos');
    h += renglon(m.beneficio < -0.5 ? 'Falta: lo ponemos los socios' : `Ahorra ${t.neg}`, m.beneficio, 'total final');
    return h;
  }

  function detalleSocio(m, s, p) {
    const it = [], k = p.id;
    if (k === m.trabajador.id) {
      it.push(`sueldo ${eur(m.pago.neto)}`);
      if (m.com[k] + m.comExtras > 0.5) it.push(`comisiones ${eur(m.com[k] + m.comExtras)}`);
    } else if (m.com[k] > 0.5) it.push(`comisiones ${eur(m.com[k])}`);
    if (k === m.quienExtra && m.premioExtra > 0.5) it.push(`${esc(s.premios.extra.nombre).toLowerCase()} ${eur(m.premioExtra)}`);
    const premio = m.premiosObjetivos / s.personas.length;
    if (premio > 0.5) it.push(`premios ${eur(premio)}`);
    if (m.aportacion[k] > 0.5) it.push(`pone ${eur(m.aportacion[k])}`);
    if (m.reparto[k] > 0.5) it.push(`reparto ${eur(m.reparto[k])}`);
    return it.join(' · ') || 'no cobra nada';
  }

  // El camino para que el negocio se sostenga solo, sin cambiar lo que cobra
  function camino(m, s) {
    const t = T(s), n = M.cantidadNecesaria(s, 0), p = M.precioNecesario(s, 0), cap = m.horas.trabajo.capacidad;
    const partes = [];
    if (n != null) partes.push(`${NF1.format(n)} ${t.uP} al mes${s.venta.horas > 0 && n > cap ? ` (le da tiempo a ${cap})` : ''}`);
    if (p != null) partes.push(`cobrar ${eurD(p)} por ${t.uS}`);
    return partes.length ? `Para no poner dinero harían falta ${partes.join(' o ')}.` : '';
  }

  // ---------- 1. Un mes ----------
  function pintarMes(m, s) {
    const t = T(s), falta = m.desglose.falta, yo = m.trabajador.id;
    $('mes-titular').innerHTML = falta > 0.5
      ? `Para pagar ese sueldo, ${t.esSocio ? 'el equipo pone' : 'los socios ponen'} <span class="malo">${eur(falta)}</span> cada mes`
      : `El negocio se paga solo y ${t.neg} ahorra <span class="bueno">${eur(m.beneficio)}</span> al mes`;
    const lineas = s.crecer.lineas.filter(l => l.activa).map(l => esc(l.nombre.toLowerCase()));
    $('mes-sub').innerHTML = falta > 0.5
      ? `Entran ${eur(m.cobrado)} y ${t.W} cobra ${eur(m.pago.pactado)}. La diferencia la ponemos entre los socios${t.esSocio ? `, ${t.W} también: ${eur(m.aportacion[yo])} de los suyos` : ''}. ${camino(m, s)}`
      : `Con ${NF1.format(m.cantidad)} ${t.uP} a ${eurD(s.venta.precio)}, ${t.W} se lleva ${eur(m.enMano[yo])}. Ese ahorro va primero al colchón${lineas.length ? ` y después a ${lista(lineas)}` : ''}.`;
    $('mes-cobrado').textContent = eur(m.cobrado);
    $('mes-q').textContent = eur(m.q);
    $('mes-coste').textContent = eur(m.pago.coste);
    $('liq-cuando').textContent = `${nombreRegimen(m.regimen)} · un mes normal`;

    pintarBalanza(m, s);
    const tr = m.horas.trabajo;
    $('mes-capacidad').hidden = !(s.venta.horas > 0 && m.sobreCapacidad);
    $('mes-capacidad').innerHTML = `<b>No le da tiempo:</b> ${NF1.format(m.cantidad)} ${t.uP} son ${NF.format(Math.round(tr.venta))} h y ${t.W} tiene ${NF.format(Math.round(tr.estudio))} h para ${t.cP}. El resto sale de su tiempo para crecer.`;

    $('renglones').innerHTML = liquidacion(m, s);

    const maxV = Math.max(1500, ...s.personas.map(p => Math.abs(m.enMano[p.id])), Math.abs(m.beneficio));
    $('canales').style.gridTemplateColumns = `repeat(${s.personas.length + 1}, minmax(0, 1fr))`;
    $('canales').innerHTML = s.personas.map(p => {
      const v = m.enMano[p.id], h = Math.round(m.horas.persona[p.id]), eh = m.eurosHora[p.id];
      return `<article class="canal" data-tip="${detalleSocio(m, s, p)}">
        <div class="quien"><i style="background:${col(p.id)}"></i>${esc(p.nombre)}</div><div class="rol">${esc(p.rol)}</div>
        <div class="grande ${Math.round(v) < 0 ? 'neg' : ''}">${eur(v)}</div>
        <div class="det">${Math.round(v) < 0 ? 'pone de su bolsillo' : 'se lleva al mes'}${h ? ` · ${h} h trabajadas` : ''}</div>
        ${h ? `<div class="porhora ${eh < -0.05 ? 'neg' : ''}">${eh < -0.05 ? `pierde ${NF1.format(-eh)} € por hora` : `${NF1.format(eh)} € por hora`}</div>` : ''}
        <span class="vu ${v < 0 ? 'neg' : ''}" style="width:${Math.abs(v) / maxV * 100}%;${v >= 0 ? `background:${col(p.id)}` : ''}"></span></article>`;
    }).join('') + `<article class="canal" data-tip="Caja común: primero el colchón de ${s.crecer.reserva} meses; después, lo que queramos hacer crecer">
        <div class="quien"><i style="background:var(--negocio)"></i>${t.neg}</div><div class="rol">caja común</div>
        <div class="grande ${Math.round(m.beneficio) < 0 ? 'neg' : ''}">${eur(m.beneficio)}</div>
        <div class="det">${Math.round(m.beneficio) < 0 ? 'pierde al mes: lo ponemos los socios' : 'ahorra al mes para crecer'}</div>
        <span class="vu ${m.beneficio < 0 ? 'neg' : ''}" style="width:${Math.abs(m.beneficio) / maxV * 100}%;${m.beneficio >= 0 ? 'background:var(--negocio)' : ''}"></span></article>`;
  }

  // Dos barras a la misma escala: lo que entra y lo que sale. El hueco es la noticia del mes.
  function pintarBalanza(m, s) {
    const t = T(s), yo = m.trabajador.id;
    const falta = m.desglose.falta, ahorra = Math.max(0, m.beneficio);
    const entra = [{ n: may(t.uP), v: m.principal.bruto, c: GRISES[0] },
      ...m.extras.map((e, i) => ({ n: esc(e.nombre), v: e.bruto, c: GRISES[(i % 4) + 1], claro: (i % 4) >= 2 }))];
    // Lo de la persona se parte en dos: su sueldo y lo que cobra aparte por comisiones
    const extrasYo = m.com[yo] + m.comExtras;
    const sale = piezas(m, s).filter(p => p.k !== 'negocio').flatMap(p => p.k !== yo ? [p] : [
      { ...p, n: `Sueldo de ${t.W}`, v: p.v - extrasYo },
      { k: 'yoExtra', n: `${t.W}: comisiones`, v: extrasYo, c: `color-mix(in srgb, ${col(yo)} 45%, white)`, claro: true }
    ]);
    const total = m.cobrado + falta || 1;
    const seg = (p, cls = '') => {
      const w = p.v / total * 100;
      if (p.v < 0.5) return '';
      const dentro = w >= 9 ? `<b>${p.n}</b><span>${eur(p.v)}</span>` : w >= 6.5 ? `<span>${eur(p.v)}</span>` : '';
      return `<i class="seg ${cls} ${p.claro || cls ? 'claro' : ''}" style="width:${w}%;${cls ? '' : `background:${p.c}`}" data-tip="${p.n}: ${eur(p.v)} al mes">${dentro}</i>`;
    };
    const fila = (titulo, cifra, partes, extra) => `<div class="bal-fila"><div class="bal-t"><span>${titulo}</span><strong>${eur(cifra)}</strong></div>
      <div class="bal-barra">${partes.map(p => seg(p)).join('')}${extra || ''}</div></div>`;
    const huecoE = falta > 0.5 ? seg({ n: 'Falta', v: falta }, 'falta') : '';
    const huecoS = ahorra > 0.5 ? seg({ n: `Ahorra ${t.neg}`, v: ahorra, c: 'var(--negocio)' }) : '';
    let pie;
    if (falta > 0.5) {
      const quien = s.personas.filter(p => m.aportacion[p.id] > 0.5).map(p => `<span><i style="background:${col(p.id)}"></i>${esc(p.nombre)} <b>${eur(m.aportacion[p.id])}</b></span>`).join('');
      pie = `<div class="bal-pie malo"><strong>Faltan ${eur(falta)} al mes.</strong> Los ponemos de nuestro bolsillo: ${quien}</div>`;
    } else pie = `<div class="bal-pie bueno"><strong>Sobran ${eur(ahorra)} al mes.</strong> Van a la caja de ${t.neg}: el colchón primero y después lo que queramos hacer crecer.</div>`;
    $('balanza').innerHTML = fila('Entra', m.cobrado, entra, huecoE) + fila('Sale', m.cobrado + falta - ahorra, sale, huecoS) + pie;
    const pequenos = [...entra, ...sale].filter(p => p.v >= 0.5 && p.v / total < 0.09);
    $('balanza-leyenda').innerHTML = pequenos.length ? 'Tramos pequeños: ' + pequenos.map(p => `<span><i style="background:${p.c}"></i>${p.n} <b>${eur(p.v)}</b></span>`).join('') : '';
  }

  // ---------- Explicación de las formas de pago ----------
  const FORMAS = [
    { k: 'fijo', n: 'Sueldo fijo',
      como: (s, t) => `${t.W} cobra cada mes lo mismo, <b>${eur(s.sueldo.fijo)}</b>, venga mucho o poco trabajo. Si lo que entra no llega, la diferencia la ponen los socios según su parte${t.esSocio ? `, ${t.W} también` : ''}.`,
      el: () => 'Sabe siempre lo que va a cobrar. Un mes flojo no le afecta.',
      neg: () => 'Todo el riesgo es de los socios: en un mes flojo, el sueldo hay que pagarlo igual.' },
    { k: 'tramos', n: 'Según lo que entre', sub: 'con la tabla de tramos',
      como: s => `Cada mes se mira lo que queda tras pagar gastos y comisiones (la media de los 3 meses anteriores) y la tabla dice cuánto cobra.${s.sueldo.prueba.activa ? ` El primer mes tras la prueba vale el mejor de los 3 anteriores, sin pasar de ${eur(s.sueldo.prueba.importe)}.` : ''}`,
      el: (s, t) => `Si ${t.neg} crece, cobra más. En un mes flojo cobra por lo que hace.`,
      neg: () => 'El sueldo sube y baja con lo que entra, así que casi nunca hay que poner mucho.' },
    { k: 'reparto', n: 'Reparto',
      como: (s, t) => `De lo que queda tras pagar gastos y comisiones, el <b>${s.sueldo.reparto} %</b> es para ${t.W} y el ${100 - s.sueldo.reparto} % para ${t.neg}. Si su parte no llega a <b>${eur(s.sueldo.minimo)}</b>, cobra ese mínimo.`,
      el: (s, t) => `Cuanto mejor va ${t.neg}, más gana, sin techo.`,
      neg: (s, t) => `Solo hay que poner dinero cuando la parte de ${t.W} no llega al mínimo.` },
    { k: 'fijoPct', n: 'Fijo + comisión',
      como: (s, t) => `Un sueldo pequeño seguro, <b>${eur(s.sueldo.fijoBase)}</b>, más el <b>${s.sueldo.fijoPct} %</b> de lo que pagan los ${t.cP} por las ${t.uP}.`,
      el: () => `Tiene un suelo seguro y cada venta le suma.`,
      neg: (s, t) => `Con poco trabajo el sueldo es bajo; con mucho, ${t.W} gana más y ${t.neg} también.` }
  ];

  function tablaTramos(s, q) {
    const t = T(s), tr = M.tramosOrdenados(s);
    if (!tr.length) return '';
    let i = 0; tr.forEach((x, j) => { if (q >= x.desde) i = j; });
    const filas = tr.map((x, j) => {
      const sig = tr[j + 1];
      const cuando = x.desde === -Infinity ? (sig ? `Menos de ${eur(sig.desde)}` : 'Siempre') : sig ? `De ${eur(x.desde)} a ${eur(sig.desde - 1)}` : `Desde ${eur(x.desde)}`;
      const cobra = !x.pct ? `${eur(x.fijo)} fijos` : x.fijo ? `${eur(x.fijo)} + el ${x.pct} % de sus ${t.uP}` : `El ${x.pct} % de sus ${t.uP}`;
      return `<tr class="${j === i ? 'aqui' : ''}"><td>${cuando}</td><td>${cobra}</td></tr>`;
    });
    return `<table class="dlg-tramos"><thead><tr><th>Si quedan al mes</th><th>${t.W} cobra</th></tr></thead><tbody>${filas.join('')}</tbody></table>`;
  }

  function pintarFormas() {
    const s = estado, m = M.calcularMes(s), t = T(s);
    const cap = m.horas.trabajo.capacidad, n = s.venta.cantidad;
    const casos = [['Mes flojo', Math.max(0, Math.round(n / 2))], ['Mes normal', n], ['A tope', s.venta.horas > 0 ? Math.max(cap, n) : Math.round(n * 1.5)]];
    const P = s.sueldo.prueba;
    $('dlg-formas-sub').innerHTML = `Con lo que hay puesto ahora: ${t.uP} a ${eurD(s.venta.precio)}, ${NF1.format(n)} al mes, ${nombreRegimen(m.regimen).toLowerCase()}.${P.activa ? ` Cuenta desde el mes ${P.meses + 1}: los ${P.meses} primeros son de prueba, con ${eur(P.importe)} fijos.` : ''}`;
    $('dlg-formas-cuerpo').innerHTML = FORMAS.map(f => {
      const res = casos.map(([nom, c]) => ({ nom, c, r: M.calcularMes(M.con(s, { 'sueldo.formula': f.k, 'venta.cantidad': c })) }));
      const celdaN = r => r.beneficio < -0.5 ? `<td class="malo">pone ${eur(-r.beneficio)}</td>` : r.beneficio > 0.5 ? `<td class="bueno">ahorra ${eur(r.beneficio)}</td>` : '<td>queda a 0</td>';
      const activa = f.k === s.sueldo.formula;
      return `<article class="dlg-forma ${activa ? 'activa' : ''}">
        <h3>${f.n}${f.sub ? `<small>${f.sub}</small>` : ''}</h3>
        <p class="dlg-como">${f.como(s, t)}</p>
        ${f.k === 'tramos' ? tablaTramos(s, m.q) : ''}
        <table class="dlg-casos"><thead><tr><th></th>${res.map(x => `<th>${x.nom}<small>${NF1.format(x.c)} ${t.uP}</small></th>`).join('')}</tr></thead>
          <tbody><tr><th>${t.W} cobra</th>${res.map(x => `<td><b>${eur(x.r.pago.pactado)}</b></td>`).join('')}</tr><tr><th>${t.neg}</th>${res.map(x => celdaN(x.r)).join('')}</tr></tbody></table>
        <p class="dlg-pro"><b>Para ${t.W}.</b> ${f.el(s, t)}</p>
        <p class="dlg-pro"><b>Para ${t.neg}.</b> ${f.neg(s, t)}</p>
        <button class="dlg-usar" data-usar="${f.k}" type="button" ${activa ? 'disabled' : ''}>${activa ? 'Es la que está puesta' : 'Probar esta'}</button>
      </article>`;
    }).join('');
    const yo = t.w.id, extra = [];
    const canal = s.canales.filter(c => c.cobra === yo && c.comision > 0);
    if (canal.length) extra.push(`el ${lista(canal.map(c => c.comision + ' %'))} de lo que pagan los ${t.cP} que trae`);
    const ex = s.extras.filter(e => e.comision > 0);
    if (ex.length) extra.push(lista(ex.map(e => `el ${e.comision} % de ${esc(e.nombre.toLowerCase())}`)));
    const items = [];
    if (extra.length) items.push(`<li>Cobra ${lista(extra)}.</li>`);
    if (t.esSocio) items.push(`<li>Sigue siendo socio con su ${NF1.format(M.partes(s)[yo] * 100)} %: si ${t.neg} pierde, pone su parte; si se reparte beneficio, se lleva su parte.</li>`);
    if (s.impuestos.activos) items.push('<li>Las cifras son lo pactado. Lo que le llega limpio con papeles está en «¿Y si lo hacemos legal?».</li>');
    $('dlg-formas-pie').innerHTML = items.length ? `<h3>En las cuatro, además del sueldo</h3><ul>${items.join('')}</ul>` : '';
    $('dlg-formas-cuerpo').querySelectorAll('[data-usar]').forEach(b => b.addEventListener('click', () => { poner('sueldo.formula', b.dataset.usar); $('dlg-formas').close(); }));
  }

  // ---------- 2. Comparar ----------
  function pintarComparar(m, s) {
    const t = T(s);
    const filas = FORMULAS_ID.map(k => ({ k, nombre: nombreFormula(k, s), cambios: { 'sueldo.formula': k }, igual: s.sueldo.formula === k }))
      .map(f => ({ ...f, m: M.calcularMes(M.con(s, f.cambios)) }));
    const fijo = filas[0].m;
    $('cmp-titular').innerHTML = `Con ${t.uP} a ${eurD(s.venta.precio)} y ${NF1.format(s.venta.cantidad)} al mes, pagar ${eur(s.sueldo.fijo)} fijos deja a ${t.neg} en <span class="${fijo.beneficio < -0.5 ? 'malo' : 'bueno'}">${eurS(fijo.beneficio)}</span> al mes`;
    const maxE = Math.max(1600, ...filas.map(f => f.m.enMano[t.w.id]));
    const neg = Math.max(0, ...filas.map(f => -f.m.beneficio)), pos = Math.max(0, ...filas.map(f => f.m.beneficio));
    const fc = neg + pos ? neg / (neg + pos) : .5;
    const mI = neg > 0.5 ? 6 : .5, mD = pos > 0.5 ? 6 : .5;
    const X = fr => `calc(${mI}rem + (100% - ${mI + mD}rem) * ${fr})`;
    $('cmp-formulas').innerHTML = `<div class="cab-filas"><span></span><span>Lo que se lleva ${t.W} al mes</span><span>Lo que gana o pierde ${t.neg} al mes</span></div>` + filas.map((f, i) => {
      const e = f.m.enMano[t.w.id], b = f.m.beneficio;
      const a = neg + pos ? Math.abs(b) / (neg + pos) : 0;
      const desde = b >= 0 ? fc : fc - a;
      const tip = `${f.nombre}: ${s.personas.map(p => `${esc(p.nombre)} ${eur(f.m.enMano[p.id])}`).join(' · ')} · ${t.neg} ${eurS(b)}`;
      return `<button class="fila-f" data-fila="${i}" aria-pressed="${f.igual}" data-tip="${tip}">
        <span class="fn">${f.nombre}<small>${esc(f.m.pago.nota)}</small></span>
        <span class="barra-v"><span class="b" style="left:0;width:${Math.max(0, e) / maxE * 62}%;background:${col(t.w.id)}"></span><span class="v" style="left:calc(${Math.max(0, e) / maxE * 62}% + .5rem)">${eur(e)}</span></span>
        <span class="barra-v"><span class="cero" style="left:${X(fc)}"></span><span class="b ${b < 0 ? 'neg' : ''}" style="left:${X(desde)};width:calc((100% - ${mI + mD}rem) * ${a});${b >= 0 ? 'background:var(--negocio)' : ''}"></span>
          <span class="v ${b < -0.5 ? 'neg' : ''}" style="${b >= 0 ? `left:calc(${X(fc + a)} + .5rem)` : `right:calc(100% - ${X(desde)} + .5rem)`}">${eurS(b)}</span></span>
      </button>`;
    }).join('');
    $('cmp-formulas').querySelectorAll('[data-fila]').forEach(bt => bt.addEventListener('click', () => ponerVarios(filas[+bt.dataset.fila].cambios)));

    $('mapa-formula').textContent = `si ${M.trabajador(s).nombre} cobra: ${nombreFormula(s.sueldo.formula, s).toLowerCase()}`;
    pintarMapa(m, s);

    const obj = s.crecer.objetivo, n = M.cantidadNecesaria(s, obj), p = M.precioNecesario(s, obj);
    const cap = m.horas.trabajo.capacidad, conHoras = s.venta.horas > 0, merc = s.venta.precioMercado;
    $('calc-res').innerHTML = `
      <div><strong class="${n == null || (conHoras && n > cap) ? 'malo' : ''}">${n == null ? 'Imposible' : NF1.format(n) + ' ' + t.uP}</strong><span>al mes, cobrando ${eurD(s.venta.precio)} ${t.cada}.${conHoras ? ` Le da tiempo a ${cap}.` : ''}</span></div>
      <div><strong class="${p == null || (merc && p > merc * 1.5) ? 'malo' : ''}">${p == null ? 'Imposible' : eurD(p)}</strong><span>por ${t.uS}, con ${NF1.format(s.venta.cantidad)} al mes.${merc ? ` En el mercado, unos ${eurD(merc)}.` : ''}</span></div>`;
  }

  const CLASES_MAPA = [
    [-Infinity, -1000, '#d42a4c', 'Pierde más de 1.000 €'], [-1000, -500, '#e86a80', '500–1.000 €'], [-500, -100, '#f6bcc7', '100–500 €'],
    [-100, 100, '#e8ebef', 'Ni gana ni pierde'], [100, 500, '#d3c9fa', '100–500 €'], [500, 1000, '#a08ef1', '500–1.000 €'], [1000, Infinity, '#6a4ce2', 'Gana más de 1.000 €']
  ];
  const colorMapa = v => CLASES_MAPA.find(c => v >= c[0] && v < c[1])[2];

  function pintarMapa(m, s) {
    const t = T(s), cont = $('mapa');
    cont.innerHTML = '';
    const W = cont.clientWidth, H = Math.max(200, cont.clientHeight);
    const merc = s.venta.precioMercado || 0, cap = m.horas.trabajo.capacidad, conHoras = s.venta.horas > 0;
    const pMax = techo(Math.max(s.venta.precio * 2, merc * 1.6, 1)), pPaso = M.pasoRedondo(pMax, 12);
    const precios = []; for (let i = 1; i * pPaso <= pMax + 1e-9; i++) precios.push(+(i * pPaso).toFixed(6));
    const cMax = techo(Math.max(s.venta.cantidad * 2, conHoras ? cap * 1.3 : 0, 8)), cPaso = Math.max(1, M.pasoRedondo(cMax, 16));
    const cants = []; for (let n = cMax; n >= cPaso - 1e-9; n -= cPaso) cants.push(+n.toFixed(6));
    const datos = M.mapaViabilidad(s, precios, cants);
    const fs = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const ml = 3.4 * fs, mb = 2.6 * fs, mt = .4 * fs, mr = .4 * fs;
    const cw = (W - ml - mr) / precios.length, ch = (H - mt - mb) / cants.length;
    let g = '';
    datos.forEach((fila, j) => fila.forEach((d, i) => {
      g += `<rect x="${ml + i * cw + 1}" y="${mt + j * ch + 1}" width="${cw - 2}" height="${ch - 2}" rx="2" fill="${colorMapa(d.beneficio)}" data-tip="${NF1.format(d.cantidad)} ${t.uP} a ${eurD(d.precio)}: ${t.neg} ${eurS(d.beneficio)} · ${t.W} ${eur(d.persona)}${d.sobre && conHoras ? ' · no le da tiempo' : ''}"/>`;
    }));
    precios.forEach((p, i) => { if (i % 2 === 1) g += `<text class="etq" x="${ml + i * cw + cw / 2}" y="${H - mb + 1.2 * fs}" text-anchor="middle">${eurD(p)}</text>`; });
    cants.forEach((n, j) => { if (j % 2 === 0) g += `<text class="etq" x="${ml - .5 * fs}" y="${mt + j * ch + ch / 2 + .35 * fs}" text-anchor="end">${NF1.format(n)}</text>`; });
    g += `<text class="etq" x="${ml + (W - ml - mr) / 2}" y="${H - .3 * fs}" text-anchor="middle">precio de ${t.art} ${t.uS}</text>`;
    const xP = p => ml + (p / pPaso - .5) * cw;
    if (merc && merc <= pMax) g += `<line x1="${xP(merc)}" x2="${xP(merc)}" y1="${mt}" y2="${H - mb}" stroke="var(--tinta)" stroke-width="1.5" stroke-dasharray="4 4" opacity=".6"/><text class="etq-fuerte halo" x="${xP(merc) + .4 * fs}" y="${mt + 1.1 * fs}">mercado ~${eurD(merc)}</text>`;
    // Por encima de esta línea no le da tiempo
    const jCap = Math.ceil((cMax - cap) / cPaso - 1e-9);
    if (conHoras && jCap > 0 && jCap < cants.length) {
      const yc = mt + jCap * ch;
      g += `<line x1="${ml}" x2="${W - mr}" y1="${yc}" y2="${yc}" stroke="var(--tinta)" stroke-width="2.5"/><text class="etq-fuerte halo" x="${W - mr - .4 * fs}" y="${yc - .45 * fs}" text-anchor="end">por encima, no le da tiempo</text>`;
    }
    const pa = Math.min(pMax, Math.max(pPaso, s.venta.precio)), ca = Math.min(cMax, Math.max(cPaso, s.venta.cantidad));
    const xa = xP(pa), ya = mt + ((cMax - ca) / cPaso + .5) * ch;
    g += `<circle cx="${xa}" cy="${ya}" r="${.75 * fs}" fill="none" stroke="var(--tinta)" stroke-width="3"/><circle cx="${xa}" cy="${ya}" r="${.75 * fs + 3}" fill="none" stroke="#ffffff" stroke-width="2"/>`;
    g += `<text class="etq" transform="translate(${.9 * fs} ${mt + (H - mt - mb) / 2}) rotate(-90)" text-anchor="middle">${t.uP} al mes</text>`;
    cont.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Resultado por precio y cantidad">${g}</svg>`;
    $('mapa-leyenda').innerHTML = CLASES_MAPA.map(c => `<span><i style="background:${c[2]}"></i>${c[0] < -100 ? 'pierde ' : c[0] >= 100 ? 'gana ' : ''}${c[3].replace(/^(Pierde|Gana) /, '')}</span>`).join('')
      + '<span><i style="border:2px solid var(--tinta);border-radius:50%"></i>estamos aquí</span>';
  }

  // ---------- 3. En el tiempo ----------
  function escalaY(min, max, n = 5) {
    const span = (max - min) || 1, paso = M.pasoRedondo(span, n);
    const t = []; for (let v = Math.floor(min / paso) * paso; v <= max + 1e-9; v += paso) t.push(v);
    if (t[t.length - 1] < max) t.push(t[t.length - 1] + paso);
    return t;
  }

  function pintarTiempo(m, s) {
    const t = T(s), p = M.proyectar(s), H = s.crecer.horizonte, yo = t.w.id;
    const porSocio = s.personas.filter(x => p.aportado[x.id] > 0.5).map(x => `${esc(x.nombre)} ${eur(p.aportado[x.id])}`).join(' · ');
    const lin = p.lineasPagadas.map(l => `${esc(l.nombre)}: ${l.falta > 0.5 ? `faltan ${eur(l.falta)} por poner` : 'pagado con lo ahorrado'}`).join(' · ');
    $('t-titular').innerHTML = p.mesAutosuficiente
      ? `El negocio se paga solo desde el <span class="bueno">mes ${p.mesAutosuficiente}</span>${p.mesRecupera ? ` y recuperamos lo invertido en el mes ${p.mesRecupera}` : ''}`
      : `En ${plazo(H)} ponemos entre todos <span class="malo">${eur(p.totalAportado)}</span> y el negocio aún no se paga solo`;
    $('t-kpis').innerHTML = `
      <div class="kpi" data-tip="${porSocio}"><span>Ponemos entre todos en ${plazo(H)}</span><strong class="malo">${eur(p.totalAportado)}</strong><small>contando lo que cuesta abrir</small></div>
      <div class="kpi"><span>El negocio se paga solo</span><strong class="${p.mesAutosuficiente ? '' : 'malo'}">${p.mesAutosuficiente ? 'Mes ' + p.mesAutosuficiente : 'Aún no'}</strong><small>primer mes sin poner dinero</small></div>
      <div class="kpi"><span>Se recupera lo invertido</span><strong class="${p.mesRecupera ? '' : 'malo'}">${p.mesRecupera ? 'Mes ' + p.mesRecupera : 'Aún no'}</strong><small>${p.mesRecupera ? '' : `en ${H} meses · `}${lin || 'sin inversiones nuevas'}</small></div>
      <div class="kpi"><span>${t.W} cobra en ${plazo(H)}</span><strong>${eur(p.cobrado[yo])}</strong><small>${t.esSocio ? `y pone ${eur(p.aportado[yo])} como socio` : 'sin poner nada: no es socio'}</small></div>`;
    graficoMensual(p, s);
    graficoAcumulado(p, s);
  }

  function lienzoSvg(cont) {
    cont.innerHTML = '';
    const fs = parseFloat(getComputedStyle(document.documentElement).fontSize);
    return { W: cont.clientWidth, H: Math.max(120, cont.clientHeight), fs };
  }

  function graficoMensual(p, s) {
    const t = T(s), cont = $('g-mensual');
    const { W, H, fs } = lienzoSvg(cont);
    const ml = 4.6 * fs, mr = 1 * fs, mt = 1.4 * fs, mb = 1.8 * fs;
    const vals = p.meses.map(x => x.m.beneficio);
    const tk = escalaY(Math.min(0, ...vals), Math.max(0, ...vals), 4);
    const y = v => mt + (tk[tk.length - 1] - v) / (tk[tk.length - 1] - tk[0]) * (H - mt - mb);
    const n = p.meses.length, bw = (W - ml - mr) / n;
    let g = `<defs><pattern id="ray-m" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="rgba(212,42,76,.1)"/><rect width="2" height="6" fill="rgba(212,42,76,.7)"/></pattern></defs>`;
    tk.forEach(v => { g += `<line class="${v === 0 ? 'cero-l' : 'reja'}" x1="${ml}" x2="${W - mr}" y1="${y(v)}" y2="${y(v)}"/><text class="etq" x="${ml - .5 * fs}" y="${y(v) + .35 * fs}" text-anchor="end">${eur(v)}</text>`; });
    const P = s.sueldo.prueba;
    if (P.activa && P.meses > 0) g += `<rect x="${ml}" y="${mt - 1.2 * fs}" width="${bw * Math.min(n, P.meses)}" height="${H - mt - mb + 1.2 * fs}" fill="var(--tinta)" opacity=".04"/><text class="etq" x="${ml + .3 * fs}" y="${mt - .3 * fs}">prueba</text>`;
    p.meses.forEach((x, i) => {
      const v = x.m.beneficio, y0 = y(0), y1 = y(v);
      const tip = `Mes ${x.t}: ${NF1.format(x.cantidad)} ${t.uP} · ${t.W} ${eur(x.m.pago.pactado)} · ${t.neg} ${eurS(v)}${x.pagoLinea + x.faltaLinea > 0 ? ' · arranca una inversión nueva' : ''}`;
      g += `<rect x="${ml + i * bw + 1}" y="${Math.min(y0, y1)}" width="${Math.max(1, bw - 2)}" height="${Math.max(1, Math.abs(y1 - y0))}" rx="2" fill="${v >= 0 ? 'var(--negocio)' : 'url(#ray-m)'}" ${v < 0 ? 'stroke="var(--pierde)" stroke-width="1"' : ''}/>`;
      g += `<rect x="${ml + i * bw}" y="${mt}" width="${bw}" height="${H - mt - mb}" fill="transparent" data-tip="${tip}"/>`;
      if (x.t % 3 === 0 || x.t === 1) g += `<text class="etq" x="${ml + i * bw + bw / 2}" y="${H - .4 * fs}" text-anchor="middle">${x.t}</text>`;
    });
    s.crecer.lineas.filter(l => l.activa && l.mes <= n).forEach(l => {
      const xl = ml + (l.mes - 1) * bw + bw / 2;
      g += `<line x1="${xl}" x2="${xl}" y1="${mt - 1.2 * fs}" y2="${H - mb}" stroke="var(--tinta)" stroke-width="1.5" stroke-dasharray="4 4" opacity=".5"/><text class="etq-fuerte" x="${xl + .3 * fs}" y="${mt - .3 * fs}">${esc(l.nombre)}</text>`;
    });
    cont.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Resultado mes a mes">${g}</svg>`;
  }

  function graficoAcumulado(p, s) {
    const cont = $('g-acumulado');
    const { W, H, fs } = lienzoSvg(cont);
    const ml = 4.6 * fs, mr = 10 * fs, mt = .8 * fs, mb = 1.8 * fs;
    const parte = M.partes(s);
    const serie = s.personas.map(x => ({ k: x.id, n: esc(x.nombre), v: [-(p.inversionTotal + p.cerrado) * parte[x.id], ...p.meses.map(mm => mm.acumulado[x.id])] }));
    const todos = serie.flatMap(x => x.v);
    const tk = escalaY(Math.min(0, ...todos), Math.max(0, ...todos), 4);
    const n = p.meses.length;
    const x = i => ml + i / n * (W - ml - mr);
    const y = v => mt + (tk[tk.length - 1] - v) / (tk[tk.length - 1] - tk[0]) * (H - mt - mb);
    let g = '';
    tk.forEach(v => { g += `<line class="${v === 0 ? 'cero-l' : 'reja'}" x1="${ml}" x2="${W - mr}" y1="${y(v)}" y2="${y(v)}"/><text class="etq" x="${ml - .5 * fs}" y="${y(v) + .35 * fs}" text-anchor="end">${eur(v)}</text>`; });
    for (let i = 0; i <= n; i += 3) g += `<text class="etq" x="${x(i)}" y="${H - .4 * fs}" text-anchor="middle">${i}</text>`;
    serie.forEach(se => { g += `<polyline fill="none" stroke="${col(se.k)}" stroke-width="2.5" stroke-linejoin="round" points="${se.v.map((v, i) => `${x(i)},${y(v)}`).join(' ')}"/>`; });
    // Etiquetas directas al final, separadas para que no choquen
    const fin = serie.map(se => ({ se, yv: y(se.v[n]) })).sort((a, b) => a.yv - b.yv);
    for (let i = 1; i < fin.length; i++) if (fin[i].yv - fin[i - 1].yv < 1.25 * fs) fin[i].yv = fin[i - 1].yv + 1.25 * fs;
    fin.forEach(({ se, yv }) => { g += `<circle cx="${x(n)}" cy="${y(se.v[n])}" r="4" fill="${col(se.k)}"/><text class="etq-fuerte" x="${x(n) + .6 * fs}" y="${yv + .35 * fs}">${se.n} ${eur(se.v[n])}</text>`; });
    for (let i = 0; i <= n; i++) {
      const tip = `Mes ${i}: ` + serie.map(se => `${se.n} ${eurS(se.v[i])}`).join(' · ');
      g += `<rect x="${x(i) - (W - ml - mr) / n / 2}" y="${mt}" width="${(W - ml - mr) / n}" height="${H - mt - mb}" fill="transparent" data-tip="${tip}"/>`;
    }
    cont.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Lo que lleva cada uno acumulado">${g}</svg>`;
  }

  // ---------- 4. Impuestos ----------
  function textoRegimen(r, s) {
    const t = T(s);
    return {
      informal: { que: 'Sin IVA, sin cuotas y sin impuestos.', aviso: 'Sirve de referencia: cobrar así no es legal. Es lo máximo que puede dar el negocio.' },
      autonomo: { que: `${t.W} se da de alta como autónomo y factura todo con IVA.`, aviso: `Hacienda cuenta todo lo que entra como ingresos de ${t.W}, también lo que es de los socios. Paga una cuota al mes según lo que gane; el primer año, reducida.` },
      sl: { que: `${t.neg} se hace empresa y ${t.W} pasa a tener contrato.`, aviso: 'Con contrato, la ley obliga a pagarle al menos el salario mínimo por sus horas. Hay que pagar gestoría y crear la empresa.' }
    }[r];
  }
  function pintarImpuestos(m, s) {
    const t = T(s), cols = M.compararRegimenes(s);
    const b = Object.fromEntries(cols.map(c => [c.regimen, c.m.beneficio]));
    const cl = v => v < -0.5 ? 'malo' : 'bueno';
    $('imp-titular').innerHTML = `Hacerlo legal: ${t.neg} pasa de <span class="${cl(b.informal)}">${eurS(b.informal)}</span> a <span class="${cl(b.autonomo)}">${eurS(b.autonomo)}</span> con ${t.W} autónomo o <span class="${cl(b.sl)}">${eurS(b.sl)}</span> siendo empresa`;
    $('regimenes').innerHTML = cols.map(({ regimen, m: r }) => {
      const sr = M.con(s, { 'impuestos.regimen': regimen });
      const extra = regimen === 'sl' ? `<div class="renglon menos"><span>${t.W} paga de su sueldo en impuestos</span><span class="puntos"></span><span class="imp">${eur(r.pago.ssTrabajador + r.pago.irpf)}</span></div>`
        : regimen === 'autonomo' ? `<div class="renglon menos"><span>Incluye cuota de autónomo${s.impuestos.tarifaPlana ? ' (tarifa plana)' : ''}</span><span class="puntos"></span><span class="imp">${eur(r.cuotaAutonomo)}</span></div>` : '';
      const enUso = regimen === m.regimen, tx = textoRegimen(regimen, s);
      return `<article class="regimen-col ${enUso ? 'activo' : ''}" data-reg="${regimen}" ${enUso ? '' : 'role="button" tabindex="0"'}>
        <div class="reg-cab"><h2>${nombreRegimen(regimen, s)}</h2>${enUso ? '<span class="en-uso">En uso en todas las pantallas</span>' : '<span class="usar">Usar esta</span>'}</div>
        <div class="que">${tx.que}</div>
        <div class="dos-cifras">
          <div><span>Le llega limpio a ${t.W}</span><strong>${eur(r.pago.neto)}</strong></div>
          <div><span>${r.beneficio < -0.5 ? 'Ponen los socios' : `${t.neg} guarda`}</span><strong class="${r.beneficio < -0.5 ? 'malo' : ''}">${eur(Math.abs(r.beneficio))}</strong></div>
        </div>
        <div class="tira">${piezas(r, sr).filter(p => p.v > 0.5).map(p => `<i style="flex-grow:${p.v};background:${p.c}" data-tip="${p.n}: ${eur(p.v)}"></i>`).join('')}${r.desglose.falta > 0.5 ? `<i class="falta" style="flex-grow:${r.desglose.falta}" data-tip="Ponen los socios: ${eur(r.desglose.falta)}"></i>` : ''}</div>
        <div>${liquidacion(r, sr, true)}${extra}</div>
        <div class="aviso">${tx.aviso}</div>
      </article>`;
    }).join('');
    $('regimenes').querySelectorAll('[data-reg]').forEach(a => {
      a.addEventListener('click', () => poner('impuestos.regimen', a.dataset.reg));
      a.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); poner('impuestos.regimen', a.dataset.reg); } });
    });
  }

  // ---------- 5. Horas ----------
  function actividades(s) {
    const t = T(s);
    const a = {
      clientes: { n: `${may(t.uP)} para ${t.cP}`, c: '#4b5260' },
      extras: { n: 'Lo que hace para vender aparte', c: '#e0457b' },
      apoyo: { n: s.semana.apoyo.map(x => esc(x.nombre)).join(', ') || 'Apoyo sin cobrar', c: 'var(--puntos)' }
    };
    s.semana.bloques.forEach((b, i) => { a['b' + i] = { n: esc(b.nombre), c: BLOQUES_C[i % BLOQUES_C.length] }; });
    return a;
  }
  // Reparte horas decimales en celdas enteras sin perder el total (resto mayor)
  function enCeldas(partes, total) {
    const base0 = partes.map(([k, v]) => [k, Math.floor(v), v - Math.floor(v)]);
    let falta = Math.round(total) - base0.reduce((a, p) => a + p[1], 0);
    [...base0].sort((a, b) => b[2] - a[2]).forEach(p => { if (falta > 0 && p[2] > 0) { p[1]++; falta--; } });
    return base0.flatMap(([k, n]) => Array(Math.max(0, n)).fill(k));
  }

  function pintarSemana(m, s) {
    const t = T(s), w = m.horas.trabajo.semana, P = w.plan, ACT = actividades(s);
    const clientesDentro = Math.max(0, P.clientes - w.recortadas - w.extra);
    const partes = [['clientes', clientesDentro], ['extras', P.extras], ['apoyo', P.apoyo], ['libre', w.libre],
      ...w.bloques.map((b, i) => ['inv-b' + i, b.recorte]), ...w.bloques.map((b, i) => ['b' + i, b.real]).reverse()];
    const celdas = enCeldas(partes, w.jornada);
    const extra = Math.round(w.extra);
    const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
    const dias = Math.ceil(w.jornada / 8);
    let html = '<div class="semana">';
    for (let d = 0; d < dias; d++) {
      html += `<div class="dia"><span class="dia-n">${DIAS[d] || 'Día ' + (d + 1)}</span><div class="jornada">`;
      for (let h = 0; h < 8; h++) {
        const k = celdas[d * 8 + h];
        if (!k) { html += '<div></div>'; continue; }
        if (k.startsWith('inv-')) {
          const q = k.slice(4);
          html += `<div class="h invadida" style="--de:${ACT[q].c}" data-tip="${ACT[q].n}: se lo quita el trabajo de ${t.cP}"></div>`;
        } else if (k === 'libre') html += `<div class="h" data-tip="Libre: cabe más trabajo"></div>`;
        else html += `<div class="h lleno" style="background:${ACT[k].c}"${k === 'apoyo' ? ' data-apoyo' : ''} data-tip="${ACT[k].n}"></div>`;
      }
      html += '</div></div>';
    }
    if (extra > 0) html += `<div class="dia"><span class="dia-n malo">Horas extra</span><div class="jornada extra">${Array(extra).fill(`<div class="h falta" data-tip="Trabajo por encima de su jornada"></div>`).join('')}</div></div>`;
    html += '</div>';
    const fila = (k, plan, real, nota = '') => {
      const pierde = plan - real > 0.05;
      return `<div class="sem-fila${pierde ? ' pierde' : ''}"><i style="background:${ACT[k].c}"${k === 'apoyo' ? ' data-apoyo' : ''}></i><span>${ACT[k].n}</span>
        <b>${NF1.format(real)} h</b><small>${pierde ? `de ${NF1.format(plan)} h previstas` : nota}</small></div>`;
    };
    html += `<div class="sem-tabla">
      <div class="sem-col"><h3>Trabajo · ${NF1.format(w.estudio)} h</h3>${fila('clientes', P.clientes, P.clientes, `${NF1.format(m.cantidad)} ${t.uP} al mes`)}${P.extras > 0.05 ? fila('extras', P.extras, P.extras) : ''}${P.apoyo > 0.05 ? fila('apoyo', P.apoyo, P.apoyo) : ''}
        <div class="sem-fila"><i class="libre"></i><span>Libre</span><b>${NF1.format(w.libre)} h</b><small></small></div></div>
      <div class="sem-col"><h3>Para crecer · ${NF1.format(w.jornada - w.estudio)} h previstas</h3>${w.bloques.map((b, i) => fila('b' + i, b.plan, b.real)).join('')}
        ${w.recortadas > 0.05 ? `<div class="sem-fila pierde"><i class="invadida-i"></i><span>Se las quita el trabajo de ${t.cP}</span><b class="malo">${NF1.format(w.recortadas)} h</b><small></small></div>` : ''}
        ${w.extra > 0.05 ? `<div class="sem-fila pierde"><i class="rayado"></i><span>Y por encima de su jornada</span><b class="malo">${NF1.format(w.extra)} h</b><small></small></div>` : ''}</div>
    </div>`;
    $('hoja').innerHTML = html;
    $('hoja-leyenda').innerHTML = '';
  }

  function pintarHoras(m, s) {
    const t = T(s), w = m.horas.trabajo.semana, tr = m.horas.trabajo;
    $('h-estudio-res').textContent = `le quedan ${NF1.format(w.estudio)} h para trabajar`;
    $('hoja-titulo').innerHTML = hvista === 'semana' ? `La semana de ${t.W} · ${NF1.format(w.jornada)} h` : `Las horas de trabajo de ${t.W} en un mes`;
    if (hvista === 'semana') {
      $('h-titular').innerHTML = w.recortadas + w.extra > 0.05
        ? `Con ${NF1.format(m.cantidad)} ${t.uP} al mes, el trabajo le quita <span class="malo">${NF1.format(w.recortadas + w.extra)} h</span> a la semana para crecer`
        : `Con ${NF1.format(m.cantidad)} ${t.uP} al mes, ${t.W} tiene <span class="destaca">${NF1.format(w.crecer)} h</span> a la semana para crecer`;
      pintarSemana(m, s);
      pintarParte(m, s);
      return;
    }
    const hFact = Math.max(1, tr.venta + tr.extras);
    const netoTotal = m.cobrado - m.iva;
    $('h-titular').innerHTML = m.desglose.falta > 0.5
      ? `Cada hora de trabajo de ${t.W} trae <span class="destaca">${eur(netoTotal / hFact)}</span>. Para que salgan las cuentas harían falta <span class="malo">${eur((netoTotal + m.desglose.falta) / hFact)}</span>`
      : `Cada hora de trabajo de ${t.W} trae <span class="destaca">${eur(netoTotal / hFact)}</span> y deja ${eur(m.beneficio / hFact)} de ahorro`;

    const hpw = tr.estudioSemana, dias = Math.max(1, Math.ceil(hpw / 8)), total = Math.round(tr.estudio);
    const usadas = { apoyo: Math.round(tr.apoyo), extras: Math.round(tr.extras), venta: Math.round(tr.venta) };
    const COLOR = { apoyo: 'var(--puntos)', extras: '#e0457b', venta: '#4b5260', hacienda: 'var(--hacienda)', gastos: 'var(--gastos)', compras: '#b4b9c1', premios: '#c9c2f0', negocio: 'var(--negocio)' };
    s.personas.forEach(p => { COLOR[p.id] = col(p.id); });
    const lista0 = [];
    let faltan = 0;
    if (hvista === 'que') {
      for (const k of ['apoyo', 'extras', 'venta']) lista0.push(...Array(Math.max(0, usadas[k])).fill(k));
    } else {
      const hF = usadas.venta + usadas.extras, porHora = hF ? netoTotal / hF : 0, D = m.desglose;
      const dest = [['hacienda', D.hacienda - m.iva], ['gastos', D.gastos], ['compras', D.compras], ...s.personas.map(p => [p.id, D.personas[p.id]]), ['premios', D.premios], ['negocio', D.negocio]];
      let resto = hF;
      for (const [k, v] of dest) { const nn = Math.max(0, Math.min(resto, Math.round(porHora ? v / porHora : 0))); lista0.push(...Array(nn).fill(k)); resto -= nn; }
      lista0.push(...Array(Math.max(0, resto)).fill('negocio'));
      lista0.unshift(...Array(usadas.apoyo).fill('apoyo'));
      faltan = D.falta > 0.5 && porHora ? Math.round(D.falta / porHora) : 0;
    }
    const dentro = lista0.slice(0, total), fuera = lista0.slice(total);
    let html = `<div class="hoja-tabla" style="--dias:${dias}"><div class="hoja-fila cab"><div></div>${Array.from({ length: dias }, (_, d) => `<div>Día ${d + 1} · ${NF1.format(Math.min(8, hpw - d * 8))} h</div>`).join('')}</div>`;
    let i = 0, marcadas = 0;
    const semanas = hpw ? Math.ceil(total / hpw) : 0;
    for (let sem = 0; sem < semanas; sem++) {
      html += `<div class="hoja-fila"><div class="sem">Sem. ${sem + 1}</div>`;
      for (let d = 0; d < dias; d++) {
        html += '<div class="jornada">';
        for (let h = 0; h < 8; h++) {
          if (d * 8 + h >= hpw || i >= total) { html += '<div></div>'; continue; }
          const k = dentro[i++];
          if (k) html += `<div class="h lleno" style="background:${COLOR[k]}"${k === 'apoyo' ? ' data-tip="Trabajo que no se cobra" data-apoyo' : ''}></div>`;
          else if (marcadas++ < faltan) html += '<div class="h falta" data-tip="Hora que habría que vender para cubrir lo que falta"></div>';
          else html += '<div class="h" data-tip="Hora libre"></div>';
        }
        html += '</div>';
      }
      html += '</div>';
    }
    html += '</div>';
    if (fuera.length) html += `<div class="desborde"><div class="sem">No da tiempo</div><div class="jornada">${fuera.map(() => '<div class="h falta" data-tip="No le da tiempo en sus horas de trabajo"></div>').join('')}</div></div>`;
    $('hoja').innerHTML = html;
    const libres = Math.max(0, total - dentro.length - Math.min(faltan, total - dentro.length));
    const ley = hvista === 'que'
      ? [['venta', may(t.uP)], ['extras', 'Lo que vende aparte'], ['apoyo', 'Sin cobrar']]
      : [['hacienda', 'Impuestos'], ['gastos', 'Gastos fijos'], ['compras', 'Compras'], ...s.personas.map(p => [p.id, esc(p.nombre)]), ['premios', 'Premios'], ['negocio', t.neg], ['apoyo', 'Sin cobrar']];
    $('hoja-leyenda').innerHTML = ley.map(([k, tx]) => [k, tx, lista0.filter(x => x === k).length]).filter(l => l[2] > 0)
      .map(([k, tx, n]) => `<span><i style="background:${COLOR[k]}"></i>${tx} <b>${n} h</b></span>`).join('')
      + `<span><i style="box-shadow:inset 0 0 0 1px #cdd2da"></i>Libres <b>${libres} h</b></span>`
      + (faltan ? `<span><i class="rayado"></i>Harían falta para que salgan las cuentas <b>${Math.min(faltan, total - dentro.length)} h</b></span>` : '')
      + (fuera.length ? `<span style="color:var(--pierde)"><b style="color:inherit">${fuera.length} h no caben</b></span>` : '');
    pintarParte(m, s);
  }

  function pintarParte(m, s) {
    const yo = m.trabajador.id;
    $('parte').innerHTML = s.personas.map(p => {
      const v = m.enMano[p.id], h = Math.round(m.horas.persona[p.id]);
      const det = p.id === yo ? `${h} h al mes (${Math.round(m.horas.trabajo.estudio)} de trabajo)` : h ? `${h} h al mes` : 'sin horas';
      return `<div class="persona"><strong><i style="background:${col(p.id)}"></i>${esc(p.nombre)}</strong><small>${det}${h ? ` · ${NF1.format(m.eurosHora[p.id])} € por hora` : ''}</small><span class="eur ${Math.round(v) < 0 ? 'neg' : ''}">${eur(v)}</span></div>`;
    }).join('');
  }

  // ---------- 6. Tu negocio ----------

  function pintarNegocio(m, s) {
    const t = T(s);
    $('ed-resumen').innerHTML = `<b>Escena ${escena + 1}, un mes normal:</b> entran ${eur(m.cobrado)}, ${t.W} cobra ${eur(m.pago.pactado)} y ${t.neg} ${m.beneficio < -0.5 ? `pierde <span class="malo">${eur(-m.beneficio)}</span>` : `ahorra <span class="bueno">${eur(m.beneficio)}</span>`}.
      <small>${hayLocal ? 'Los cambios se guardan solos en este navegador. Para llevártelos a otro ordenador, «Guardar archivo».' : 'Estás viendo los datos de negocio.js. Lo que cambies se guarda solo en este navegador.'}</small>`;
    const sp = suma(guardado.personas, p => p.parte), sc = suma(guardado.canales, c => c.parte);
    const ep = $('ed-suma-partes'), ec = $('ed-suma-canales'), eg = $('ed-suma-gastos');
    if (ep) { ep.textContent = sp === 100 ? 'Suman 100 %' : `Suman ${NF1.format(sp)} %: se reparten en proporción`; ep.classList.toggle('mal', sp !== 100); }
    if (ec) { ec.textContent = sc === 100 ? 'Suman 100 %' : `Suman ${NF1.format(sc)} %: se reparten en proporción`; ec.classList.toggle('mal', sc !== 100 && guardado.canales.length > 0); }
    if (eg) eg.textContent = `Total: ${eur(suma(guardado.gastos, g => g.importe))} al mes`;
  }

  // Tras cualquier cambio en «Tu negocio»: se guarda, se rehacen los controles y se vuelve a la escena.
  function trasCambio(reEditor, sinGuardar) {
    guardado = normalizar(guardado);
    if (!sinGuardar) guardar();
    base = copia(guardado);
    montar();
    cargarEscena(escena);
    if (reEditor && vista === 'negocio') pintarEditor();
  }
  function cambiarNegocio(ruta, v, reEditor) { escribir(guardado, ruta, v); trasCambio(reEditor); }

  // Un campo del editor ligado a una ruta de «guardado»
  function entrada(ruta, tipo, o = {}) {
    const v = leer(guardado, ruta);
    let el;
    if (tipo === 'select') {
      el = document.createElement('select');
      for (const [val, tx] of o.opciones) el.appendChild(new Option(tx, val == null ? '' : val));
      el.value = v == null ? '' : v;
    } else {
      el = document.createElement('input');
      el.type = { num: 'number', check: 'checkbox', color: 'color' }[tipo] || 'text';
      if (tipo === 'check') { el.checked = !!v; el.setAttribute('role', 'switch'); }
      else {
        el.value = v == null ? '' : v;
        if (tipo === 'num') { el.step = o.paso || 'any'; el.min = o.min != null ? o.min : 0; if (o.max != null) el.max = o.max; el.inputMode = 'decimal'; }
        if (o.placeholder) el.placeholder = o.placeholder;
      }
    }
    el.dataset.ruta = ruta;
    if (o.aria) el.setAttribute('aria-label', o.aria);
    if (o.desactivado) el.disabled = true;
    const valor = () => tipo === 'check' ? el.checked
      : tipo === 'num' ? (el.value === '' ? (o.vacio !== undefined ? o.vacio : 0) : +el.value)
      : tipo === 'select' ? (el.value === '' ? null : el.value) : el.value;
    el.addEventListener(tipo === 'num' || tipo === 'color' ? 'input' : 'change', () => {
      if (tipo === 'num' && el.value !== '' && !el.checkValidity() && +el.value < (o.min != null ? o.min : 0)) return;
      cambiarNegocio(ruta, valor(), o.re);
    });
    return el;
  }

  function campo(padre, etiqueta, el, unidad, ayuda) {
    const f = crear(padre, 'label', 'ed-campo');
    f.innerHTML = `<span>${etiqueta}${ayuda ? `<small>${ayuda}</small>` : ''}</span>`;
    const c = crear(f, 'span', 'ed-valor'); c.appendChild(el);
    if (unidad) crear(c, 'em').textContent = unidad;
    return f;
  }
  function interruptorEd(padre, etiqueta, ruta, re) {
    const f = crear(padre, 'label', 'interruptor ed-switch');
    f.innerHTML = `<span>${etiqueta}</span>`;
    f.appendChild(entrada(ruta, 'check', { re }));
    return f;
  }
  function tarjeta(titulo, ayuda) {
    const p = crear($('editor').firstChild, 'section', 'panel ed-card');
    p.innerHTML = `<h2>${titulo}</h2>${ayuda ? `<p class="ed-ayuda">${ayuda}</p>` : ''}`;
    return p;
  }
  // Lista editable: una fila por elemento, con su botón de quitar, y un botón de añadir
  function tablaEd(padre, ruta, cols, nuevo, o = {}) {
    const lista0 = leer(guardado, ruta);
    const tb = crear(padre, 'div', 'ed-tabla');
    tb.style.gridTemplateColumns = cols.map(c => c.ancho || '1fr').join(' ') + ' 2rem';
    tb.innerHTML = cols.map(c => `<span class="ed-th">${c.t}</span>`).join('') + '<span></span>';
    lista0.forEach((item, i) => {
      cols.forEach(c => {
        const cel = crear(tb, 'span', 'ed-td');
        const fijo = c.solo && c.solo(item, i);
        if (fijo != null) { cel.innerHTML = fijo; return; }
        cel.appendChild(entrada(`${ruta}.${i}.${c.k}`, c.tipo || 'text', { ...c.o, aria: `${c.t} ${i + 1}`, re: c.re, desactivado: c.desactivado && c.desactivado(item) }));
      });
      const q = crear(tb, 'button', 'ed-quitar'); q.type = 'button'; q.textContent = '✕';
      q.setAttribute('aria-label', 'Quitar');
      q.disabled = lista0.length <= (o.minimo || 0);
      q.addEventListener('click', () => { lista0.splice(i, 1); if (o.alQuitar) o.alQuitar(); trasCambio(true); });
    });
    const mas = crear(padre, 'button', 'ed-mas'); mas.type = 'button'; mas.textContent = '+ ' + (o.mas || 'Añadir');
    mas.addEventListener('click', () => { lista0.push(nuevo()); trasCambio(true); });
    return tb;
  }

  function pintarEditor() {
    const caja = $('editor'), scroll = caja.scrollTop;
    const foco = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.ruta : null;
    caja.innerHTML = '';
    const ed = crear(caja, 'div', 'ed-cols');
    const g = guardado, t = T(g), V = g.venta, W = M.trabajador(g);
    const num = (r, o) => entrada(r, 'num', o), tx = (r, o) => entrada(r, 'text', o);
    const opcPersonas = g.personas.map(p => [p.id, p.nombre]);

    // El negocio
    let c = tarjeta('El negocio', 'El nombre sale en los títulos y en la caja común.');
    campo(c, 'Nombre', tx('negocio.nombre', { re: true }));
    campo(c, 'Pregunta bajo el nombre', tx('negocio.pregunta', { re: true }));
    const h3 = crear(c, 'h3'); h3.textContent = 'Lo que vende';
    campo(c, 'Se vende por', tx('venta.singular', { re: true, placeholder: 'reparación' }), '', 'una unidad: «reparación», «clase», «encargo»');
    campo(c, 'En plural', tx('venta.plural', { re: true, placeholder: 'reparaciones' }));
    campo(c, 'Se dice', entrada('venta.articulo', 'select', { opciones: [['un', `un ${V.singular}`], ['una', `una ${V.singular}`]], re: true }));
    campo(c, 'Quien compra es', tx('venta.cliente', { re: true }), '', 'en singular');
    campo(c, 'En plural', tx('venta.clientes', { re: true }));
    campo(c, 'Precio', num('venta.precio'), '€');
    campo(c, 'Cuántas al mes, normalmente', num('venta.cantidad'));
    campo(c, `Horas de ${W.nombre} por cada una`, num('venta.horas', { paso: .25 }), 'h', '0 si no lleva horas');
    campo(c, 'Precio de mercado', num('venta.precioMercado'), '€', 'para comparar; 0 si no lo sabes');

    // Personas
    c = tarjeta('Las personas', 'La parte es lo que pone cada uno si se pierde dinero y lo que se lleva si se reparte. Con 0 %, es empleado: cobra, pero no pone.');
    tablaEd(c, 'personas', [
      { k: 'nombre', t: 'Nombre', re: true, ancho: '1.3fr' },
      { k: 'rol', t: 'Papel', re: true, ancho: '1.1fr' },
      { k: 'parte', t: 'Parte %', tipo: 'num', ancho: '4.6rem' },
      { k: 'horasMes', t: 'h/mes', tipo: 'num', ancho: '4.6rem', solo: p => p.id === g.trabajador ? '<small>su jornada</small>' : null },
      { k: 'color', t: 'Color', tipo: 'color', ancho: '3rem' }
    ], () => ({ id: nuevoId(g), nombre: `Persona ${g.personas.length + 1}`, rol: '', parte: 0, horasMes: 0, color: PALETA[g.personas.length % PALETA.length] }),
    { minimo: 1, mas: 'Añadir persona' });
    crear(c, 'p', 'suma').id = 'ed-suma-partes';
    campo(c, 'De quién estudiamos el sueldo', entrada('trabajador', 'select', { opciones: opcPersonas, re: true }), '', `sus horas se cuentan en «¿Cómo es la semana de ${W.nombre}?»`);

    // Sueldo
    c = tarjeta(`Cómo cobra ${t.W}`, 'La forma de pago con la que arranca. En «Prueba a cambiar» se cambia para probar.');
    campo(c, 'Forma de pago', entrada('sueldo.formula', 'select', { opciones: [['fijo', 'Sueldo fijo'], ['tramos', 'Según lo que entre'], ['reparto', 'Reparto'], ['fijoPct', 'Fijo + comisión']] }));
    campo(c, 'Sueldo fijo', num('sueldo.fijo'), '€/mes');
    campo(c, 'Reparto: su parte de lo que queda', num('sueldo.reparto', { max: 100 }), '%');
    campo(c, 'Reparto: mínimo en meses malos', num('sueldo.minimo'), '€');
    campo(c, 'Fijo + comisión: sueldo seguro', num('sueldo.fijoBase'), '€');
    campo(c, `Fijo + comisión: % de las ${t.uP}`, num('sueldo.fijoPct', { max: 100 }), '%');
    interruptorEd(c, 'La cifra pactada es lo que le llega limpio, tras impuestos', 'sueldo.neto');
    const h3b = crear(c, 'h3'); h3b.textContent = 'Según lo que entre: tabla de tramos';
    crear(c, 'p', 'ed-ayuda').textContent = 'Cada mes se mira lo que queda tras gastos y comisiones. Deja «desde» vacío en el primer tramo.';
    tablaEd(c, 'sueldo.tramos', [
      { k: 'desde', t: 'Si quedan desde (€)', tipo: 'num', o: { vacio: null, min: -1e9, placeholder: 'el mínimo' } },
      { k: 'fijo', t: 'Cobra fijo (€)', tipo: 'num' },
      { k: 'pct', t: `+ % de las ${t.uP}`, tipo: 'num' }
    ], () => { const tr = M.tramosOrdenados(g); const u = tr[tr.length - 1]; return { desde: u && isFinite(u.desde) ? u.desde + 500 : 0, fijo: u ? u.fijo + 200 : 500, pct: 0 }; }, { mas: 'Añadir tramo' });
    const h3c = crear(c, 'h3'); h3c.textContent = 'Periodo de prueba';
    interruptorEd(c, 'Empieza a prueba con un fijo', 'sueldo.prueba.activa');
    campo(c, 'Meses de prueba', num('sueldo.prueba.meses', { paso: 1 }));
    campo(c, 'Cobra en la prueba', num('sueldo.prueba.importe'), '€/mes');

    // Extras
    c = tarjeta('Lo que vende aparte', `Otras ventas además de las ${t.uP}: productos, cafetería, cursos… Cada una con su IVA y lo que cuesta reponerla.`);
    g.extras.forEach((e, i) => {
      const r = `extras.${i}`;
      const f = crear(c, 'div', 'ed-ficha');
      const cab = crear(f, 'div', 'ed-ficha-cab');
      cab.appendChild(entrada(`${r}.nombre`, 'text', { re: true, aria: 'Nombre' }));
      const q = crear(cab, 'button', 'ed-quitar'); q.type = 'button'; q.textContent = '✕'; q.setAttribute('aria-label', 'Quitar');
      q.addEventListener('click', () => { g.extras.splice(i, 1); trasCambio(true); });
      const gr = crear(f, 'div', 'ed-ficha-campos');
      campo(gr, 'Al mes', num(`${r}.cantidad`), 'uds.');
      campo(gr, 'Precio', num(`${r}.precio`), '€');
      campo(gr, 'IVA', num(`${r}.iva`, { max: 100 }), '%');
      campo(gr, 'Cuesta reponer', num(`${r}.coste`, { max: 100 }), '%');
      campo(gr, `Para ${W.nombre}`, num(`${r}.comision`, { max: 100 }), '%');
      campo(gr, 'Horas por unidad', num(`${r}.horas`, { paso: .25 }), 'h');
      interruptorEd(f, `Cuenta para el sueldo de ${t.W} (tramos y reparto)`, `${r}.cuentaSueldo`);
      interruptorEd(f, `Sube y baja con las ${t.uP}`, `${r}.sigueRitmo`);
    });
    const masE = crear(c, 'button', 'ed-mas'); masE.type = 'button'; masE.textContent = '+ Añadir venta';
    masE.addEventListener('click', () => { g.extras.push({ nombre: 'Venta nueva', cantidad: 0, precio: 0, iva: 21, coste: 0, comision: 0, horas: 0, cuentaSueldo: true, sigueRitmo: false }); trasCambio(true); });

    // Canales
    c = tarjeta(`Cómo llegan los ${t.cP}`, `Qué parte de las ${t.uP} trae cada uno y qué comisión cobra por ello.`);
    tablaEd(c, 'canales', [
      { k: 'nombre', t: 'Cómo llegan', re: true, ancho: '1.6fr' },
      { k: 'parte', t: `% de ${t.cP}`, tipo: 'num', ancho: '5rem' },
      { k: 'comision', t: 'Comisión %', tipo: 'num', ancho: '5rem' },
      { k: 'cobra', t: 'La cobra', tipo: 'select', o: { opciones: [[null, 'Nadie'], ...opcPersonas] }, ancho: '1fr' }
    ], () => ({ nombre: 'Nuevo', parte: 0, comision: 0, cobra: null }), { mas: 'Añadir forma de llegar' });
    crear(c, 'p', 'suma').id = 'ed-suma-canales';

    // Gastos
    c = tarjeta('Gastos fijos', 'Lo que se paga cada mes, se venda o no.');
    tablaEd(c, 'gastos', [{ k: 'nombre', t: 'Gasto', re: true, ancho: '2fr' }, { k: 'importe', t: '€ al mes', tipo: 'num', ancho: '6rem' }],
      () => ({ nombre: 'Gasto nuevo', importe: 0 }), { mas: 'Añadir gasto' });
    crear(c, 'p', 'suma').id = 'ed-suma-gastos';

    // Semana
    c = tarjeta(`La semana de ${t.W}`, `Su jornada y las horas que se guarda para crecer. Si el trabajo no cabe, se las come en este orden: la primera, antes.`);
    campo(c, 'Horas a la semana', num('semana.jornada'), 'h');
    tablaEd(c, 'semana.bloques', [{ k: 'nombre', t: 'Para crecer', re: true, ancho: '2fr' }, { k: 'horas', t: 'h/semana', tipo: 'num', ancho: '6rem' }],
      () => ({ nombre: 'Bloque nuevo', horas: 1 }), { mas: 'Añadir bloque' });
    const h3d = crear(c, 'h3'); h3d.textContent = 'Trabajo que no se cobra';
    tablaEd(c, 'semana.apoyo', [{ k: 'nombre', t: 'Qué', re: true, ancho: '2fr' }, { k: 'horasMes', t: 'h/mes', tipo: 'num', ancho: '6rem' }],
      () => ({ nombre: 'Tarea nueva', horasMes: 1 }), { mas: 'Añadir tarea' });

    // Premios
    c = tarjeta('Premios', 'Solo se pagan con dinero que sobra después del sueldo.');
    interruptorEd(c, 'Extra para una persona', 'premios.extra.activo');
    campo(c, 'Para', entrada('premios.extra.persona', 'select', { opciones: opcPersonas }));
    campo(c, 'Se llama', tx('premios.extra.nombre'));
    campo(c, 'De lo que sobra', num('premios.extra.pct', { max: 100 }), '%');
    campo(c, `Solo si quedan para pagar a ${W.nombre} al menos`, num('premios.extra.umbral'), '€');
    interruptorEd(c, 'Premios por objetivos, a partes iguales', 'premios.objetivos.activo');
    campo(c, 'Entre todos, al mes', num('premios.objetivos.mes'), '€');

    // Crecer
    c = tarjeta('Arranque y crecimiento', 'Para «¿Cómo irá…?»: lo que cuesta abrir y lo que se quiere hacer después.');
    campo(c, 'Lo que cuesta abrir', num('crecer.inversion'), '€');
    campo(c, 'Meses cerrado antes de abrir', num('crecer.mesesObra', { paso: 1 }));
    campo(c, 'Se paga al mes mientras está cerrado', num('crecer.gastoSinAbrir'), '€');
    campo(c, `${may(V.plural)} el primer mes`, num('crecer.cantidadInicio'));
    campo(c, 'Meses hasta el ritmo normal', num('crecer.mesesRampa', { paso: 1, min: 1 }));
    campo(c, 'De lo que sobra, se guarda', num('crecer.reinversion', { max: 100 }), '%', 'el resto se reparte entre los socios');
    campo(c, 'Colchón', num('crecer.reserva', { paso: 1 }), 'meses');
    campo(c, 'Cuánto tiempo se mira', entrada('crecer.horizonte', 'select', { opciones: [[12, '1 año'], [24, '2 años'], [36, '3 años'], [48, '4 años'], [60, '5 años']], re: true }));
    crear(c, 'h3').textContent = 'Inversiones nuevas';
    tablaEd(c, 'crecer.lineas', [
      { k: 'nombre', t: 'Qué', re: true, ancho: '2fr' },
      { k: 'mes', t: 'Mes', tipo: 'num', ancho: '4rem', o: { paso: 1, min: 1 } },
      { k: 'coste', t: 'Cuesta €', tipo: 'num', ancho: '5.5rem' },
      { k: 'activa', t: 'Sí', tipo: 'check', ancho: '3.2rem' }
    ], () => ({ nombre: 'Inversión nueva', mes: 12, coste: 1000, activa: true }), { mas: 'Añadir inversión' });

    // Impuestos
    c = tarjeta('Impuestos', 'Sin impuestos, las cuentas salen sin IVA ni cuotas y desaparece la pantalla «¿Y si lo hacemos legal?».');
    interruptorEd(c, 'Contar impuestos', 'impuestos.activos', true);
    campo(c, 'Forma legal con la que arranca', entrada('impuestos.regimen', 'select', { opciones: [['informal', 'Sin papeles'], ['autonomo', `${W.nombre} autónomo`], ['sl', 'Empresa (SL)']] }));
    interruptorEd(c, 'Los precios ya incluyen el IVA', 'impuestos.preciosConIVA');
    interruptorEd(c, `${t.neg} le paga la cuota de autónomo`, 'impuestos.cuotaPagaNegocio');
    const fu = crear(c, 'div', 'fuentes');
    fu.innerHTML = `<p><b>Cifras de Bizkaia y Seguridad Social de 2026</b>, consultadas el 21-12-2026. En otra comunidad, el IRPF y Sociedades cambian.</p>
      <p><b>IVA</b> general 21 % (Ley 37/1992, art. 90); hostelería 10 % (art. 91). El de cada venta aparte se pone en su ficha.</p>
      <p><b>Seguridad Social.</b> Empresa 32,15 % (AT/EP 1,50 %, varía con la actividad), trabajador 6,50 %, base mínima 1.424,40 €. Orden PJC/297/2026.</p>
      <p><b>Salario mínimo.</b> 17.094 € al año. RD 126/2026. <b>Autónomos:</b> cuota de 205,88 a 607,35 € según lo que gane; tarifa plana 88,64 €. Orden PJC/297/2026, art. 18.</p>
      <p><b>IRPF Bizkaia</b> del 23 al 49 % (NF 13/2013). <b>Sociedades</b> 20 % para microempresas (NF 11/2013). <b>Gestoría y crear la SL:</b> 80 €, 200 € y 600 €, precios de mercado orientativos.</p>`;

    // Escenas
    c = tarjeta('Escenas', 'Una escena guarda lo que cambias en «Prueba a cambiar» respecto a tu negocio. Se saltan con las teclas 1 a 9.');
    tablaEd(c, 'escenas', [
      { k: 'nombre', t: 'Escena', re: true, ancho: '1fr' },
      { k: 'descripcion', t: 'Lo que cuenta', re: true, ancho: '1.4fr' },
      { t: 'Cambia', solo: e => `<small>${describirCambios(e.cambios, g)}</small>`, ancho: '1fr' }
    ], () => ({ nombre: 'Escena nueva', descripcion: '', cambios: {} }), { minimo: 1, mas: 'Añadir escena vacía' });
    const foto = crear(c, 'button', 'ed-btn'); foto.type = 'button';
    foto.textContent = 'Guardar lo que hay ahora como escena nueva';
    foto.addEventListener('click', () => {
      const cambios = {};
      for (const k of M.CLAVES_ESCENA) if (JSON.stringify(leer(estado, k)) !== JSON.stringify(leer(guardado, k))) cambios[k] = leer(estado, k);
      g.escenas.push({ nombre: `Escena ${g.escenas.length + 1}`, descripcion: describir(estado).replace(/<[^>]+>/g, ''), cambios });
      escena = g.escenas.length - 1;
      trasCambio(true);
    });

    caja.scrollTop = scroll;
    if (foco) { const e = ed.querySelector(`[data-ruta="${CSS.escape(foco)}"]`); if (e) e.focus(); }
    pintar();
  }

  // Guardar y abrir el archivo del negocio
  function guardarArchivo() {
    const fecha = new Date().toLocaleDateString('es-ES');
    const texto = `/*\n * Datos del negocio para el simulador de viabilidad, guardados el ${fecha} desde «Tu negocio».\n * Pon este archivo en la carpeta del simulador en lugar del negocio.js que haya,\n * y el simulador arrancará siempre con estos datos.\n */\nwindow.NEGOCIO = ${JSON.stringify(guardado, null, 2)};\n`;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([texto], { type: 'text/javascript' }));
    a.download = 'negocio.js';
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  function abrirArchivo(f) {
    const r = new FileReader();
    r.onload = () => {
      try {
        const tx = String(r.result), i = tx.indexOf('{'), j = tx.lastIndexOf('}');
        guardado = JSON.parse(tx.slice(i, j + 1));
        escena = 0;
        trasCambio(true);
      } catch (e) {
        alert('No he podido leer ese archivo. Tiene que ser un negocio.js guardado desde «Tu negocio».');
      }
    };
    r.readAsText(f);
  }

  // ---------- eventos, tooltip, teclado y arranque ----------

  function enlazar() {
    document.querySelectorAll('[data-formula]').forEach(b => b.addEventListener('click', () => poner('sueldo.formula', b.dataset.formula)));
    document.querySelectorAll('[data-vista]').forEach(b => b.addEventListener('click', () => irA(b.dataset.vista)));
    document.querySelectorAll('[data-hvista]').forEach(b => b.addEventListener('click', () => { hvista = b.dataset.hvista; pintar(); }));
    $('ver-formas').addEventListener('click', () => { pintarFormas(); $('dlg-formas').showModal(); });
    $('dlg-cerrar').addEventListener('click', () => $('dlg-formas').close());
    $('dlg-formas').addEventListener('click', e => { if (e.target === $('dlg-formas')) $('dlg-formas').close(); });
    $('ed-guardar').addEventListener('click', guardarArchivo);
    $('ed-abrir').addEventListener('click', () => $('ed-archivo').click());
    $('ed-archivo').addEventListener('change', e => { if (e.target.files[0]) abrirArchivo(e.target.files[0]); e.target.value = ''; });
    $('ed-volver').addEventListener('click', () => {
      if (!confirm('Se borra lo guardado en este navegador y vuelven los datos de negocio.js. Si quieres conservarlo, antes pulsa «Guardar archivo». ¿Seguir?')) return;
      try { localStorage.removeItem(ALMACEN); } catch (e) { /* sin almacenamiento */ }
      hayLocal = false;
      guardado = copia(window.NEGOCIO || {});
      escena = 0;
      trasCambio(true, true);
    });

    const tip = $('tip');
    document.addEventListener('mousemove', e => {
      const el = e.target.closest && e.target.closest('[data-tip]');
      if (!el) { tip.hidden = true; return; }
      tip.textContent = el.dataset.tip; tip.hidden = false;
      const r = tip.getBoundingClientRect();
      let x = e.clientX + 16, y = e.clientY + 18;
      if (x + r.width > innerWidth - 8) x = e.clientX - r.width - 16;
      if (y + r.height > innerHeight - 8) y = e.clientY - r.height - 18;
      tip.style.left = x + 'px'; tip.style.top = y + 'px';
    });
    document.addEventListener('mouseleave', () => { tip.hidden = true; });

    document.addEventListener('keydown', e => {
      if (e.altKey || e.ctrlKey || e.metaKey || $('dlg-formas').open) return;
      if (e.target.matches && e.target.matches('input:not([type=range]), select, textarea')) return;
      const enDeslizador = e.target.matches && e.target.matches('input[type=range]');
      if (/^[1-9]$/.test(e.key) && +e.key <= base.escenas.length) { cargarEscena(+e.key - 1); e.preventDefault(); return; }
      if (enDeslizador) return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        const vs = vistasActivas(), i = vs.indexOf(vista) + (e.key === 'ArrowRight' ? 1 : -1);
        if (document.activeElement && document.activeElement.matches('[data-vista]')) document.activeElement.blur();
        irA(vs[(i + vs.length) % vs.length]); e.preventDefault();
      } else if (e.key === 'f' || e.key === 'F') {
        if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.();
      } else if (e.key === 'r' || e.key === 'R') { base = copia(guardado); montar(); cargarEscena(escena); }
    });

    let espera;
    addEventListener('resize', () => { clearTimeout(espera); espera = setTimeout(pintar, 120); });
  }

  enlazar();
  montar();
  const h = new URLSearchParams(location.hash.slice(1));
  if (VISTAS_TODAS.includes(h.get('vista'))) vista = h.get('vista');
  if (['que', 'quien'].includes(h.get('horas'))) hvista = h.get('horas');
  const e0 = +h.get('escena');
  cargarEscena(e0 >= 1 ? e0 - 1 : 0);
  if (vista === 'negocio') pintarEditor();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(pintar);
})();
