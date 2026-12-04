/* Volare v0.1 · app de viajes que funciona sin internet. Hecha por Claude para Juan David y Laura. */
(function () {
'use strict';
const VERSION_APP = '0.1.1';
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const M = (e, o) => window.VolareMascota.masc(e, o);
const LS = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }, del(k) { try { localStorage.removeItem(k); } catch (e) {} } };

/* ---------- Hora (con hora simulada para pruebas: ?ahora=AAAA-MM-DDTHH:MM-05:00, ?ahora=real para quitarla) ---------- */
const qs = new URLSearchParams(location.search);
if (qs.get('ahora') === 'real') LS.del('volare_ahora'); else if (qs.get('ahora')) LS.set('volare_ahora', qs.get('ahora'));
let desfase = 0;
(function () { const a = LS.get('volare_ahora'); if (a && !isNaN(new Date(a))) desfase = new Date(a).getTime() - Date.now(); })();
const ahora = () => Date.now() + desfase;
const T = iso => new Date(iso).getTime();

/* ---------- Base de datos dentro del celular ---------- */
let dbp = null;
function db() {
  if (!dbp) dbp = new Promise((res, rej) => {
    const r = indexedDB.open('volare', 1);
    r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('viajes', { keyPath: 'id' }); d.createObjectStore('docs'); d.createObjectStore('notas'); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  return dbp;
}
const rq = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
async function os(n, m) { return (await db()).transaction(n, m || 'readonly').objectStore(n); }
const dget = async (n, k) => rq((await os(n)).get(k));
const dput = async (n, v, k) => rq(k === undefined ? (await os(n, 'readwrite')).put(v) : (await os(n, 'readwrite')).put(v, k));
const ddel = async (n, k) => rq((await os(n, 'readwrite')).delete(k));
const dall = async n => rq((await os(n)).getAll());
const dkeys = async n => rq((await os(n)).getAllKeys());

/* ---------- Estado ---------- */
let V = null; let VIAJES = []; let NOTAS = {}; let urlsDoc = {};
const filtro = { de: 'todos', momento: null };

async function cargar() {
  VIAJES = await dall('viajes');
  const act = LS.get('volare_activo');
  V = VIAJES.find(v => v.id === act && v._estado !== 'archivado') || VIAJES.find(v => v._estado !== 'archivado') || null;
  NOTAS = {};
  if (V) for (const k of await dkeys('notas')) if (String(k).startsWith(V.id + '|')) NOTAS[String(k).split('|')[1]] = await dget('notas', k);
}

/* ---------- Utilidades de fechas ---------- */
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const hl = iso => iso ? iso.slice(11, 16) : '';
function offIso(iso) { const m = /([+-])(\d\d):(\d\d)$/.exec(iso || ''); return m ? (m[1] === '-' ? -1 : 1) * (+m[2] * 60 + +m[3]) : 0; }
function horaCel(iso) { return new Date(iso).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }); }
const difiere = iso => -new Date(iso).getTimezoneOffset() !== offIso(iso);
function diaTxt(ymd) { const [y, m, d] = ymd.split('-').map(Number); const dt = new Date(Date.UTC(y, m - 1, d)); return `${DIAS[dt.getUTCDay()]} ${d} de ${MESES[m - 1]}`; }
function hoyCel() { const d = new Date(ahora()); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
function diaCel(iso) { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
function cuenta(ms) { ms = Math.max(0, ms); const min = Math.ceil(ms / 60000); if (min < 60) return `${min} min`; const h = Math.floor(min / 60), mm = min % 60; if (h < 24) return `${h} h${mm ? ` ${mm} min` : ''}`; const d = Math.floor(h / 24); return `${d} día${d > 1 ? 's' : ''}${h % 24 ? ` y ${h % 24} h` : ''}`; }
const nombreZona = z => ({ 'America/Costa_Rica': 'Costa Rica', 'America/Panama': 'Panamá', 'America/Bogota': 'Colombia', 'Europe/Zurich': 'Suiza', 'Europe/Paris': 'Francia', 'Europe/Brussels': 'Bélgica', 'Europe/Amsterdam': 'Países Bajos', 'Europe/Rome': 'Italia', 'Europe/Madrid': 'España', 'Europe/Luxembourg': 'Luxemburgo' }[z] || z);

/* ---------- Ayudas del viaje ---------- */
const planes = () => (V && V.planes ? V.planes.slice().sort((a, b) => T(a.inicio) - T(b.inicio)) : []);
const lugar = id => V.lugares.find(l => l.id === id);
const docPorId = id => (V.documentos || []).find(d => d.id === id);
const MOV = ['vuelo', 'tren', 'bus', 'traslado'];
function lugarActual() {
  const n = ahora(); let cur = V.lugares.find(l => l.papel === 'origen') || V.lugares[0];
  for (const p of planes()) { if (T(p.inicio) <= n) { const fin = p.fin ? T(p.fin) : T(p.inicio); cur = lugar(p.hacia && fin <= n ? p.hacia : p.lugar) || cur; } }
  return cur;
}
function situacion() {
  const n = ahora(), ps = planes();
  const enCurso = ps.find(p => p.fin && T(p.inicio) <= n && n < T(p.fin) && MOV.includes(p.tipo));
  const prox = ps.find(p => T(p.inicio) > n);
  const ult = ps[ps.length - 1];
  return { n, enCurso, prox, antes: ps.length && n < T(ps[0].inicio), despues: ps.length && n > T(ult.fin || ult.inicio) + 3600000 };
}
function avisoActivo() {
  const n = ahora(); let mejor = null;
  for (const p of planes()) {
    if (T(p.inicio) < n - 5 * 60000) continue;
    for (const a of (p.avisos || [])) {
      const t = T(p.inicio) - (a.min || 0) * 60000;
      if (t <= n && n - t < 3 * 3600000 && (!mejor || t > mejor.t)) mejor = { p, a, t };
    }
  }
  return mejor;
}
function mapaUrl(m) { return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(m.destino)}&travelmode=${encodeURIComponent(m.modo || 'driving')}`; }
function tags(p) { return (p.etiquetas || []).map(t => `<span class="tag ${/solo|falta|imprimir/.test(t) ? 'r' : (/cambio de hora/.test(t) ? 'a' : '')}">${esc(t)}</span>`).join(''); }
function cambioTag(p) { const c = NOTAS[p.id]; return c ? `<span class="tag r">Cambió: ${esc(c.tipo)}</span>` : ''; }
function horaPlan(p) { const z = lugar(p.lugar); return `${hl(p.inicio)}${difiere(p.inicio) ? `<small>${horaCel(p.inicio)} en su celular</small>` : ''}`; }
function linea(p, extra) {
  const n = ahora(); const fin = p.fin ? T(p.fin) : T(p.inicio) + 30 * 60000;
  const cls = n > fin ? 'pasado' : (T(p.inicio) <= n ? 'ahora' : '');
  return `<button class="lin ${cls}" data-ir="#/plan/${esc(p.id)}"><span class="h">${horaPlan(p)}</span><span>${esc(p.titulo)}${extra || ''}<br>${tags(p)}${cambioTag(p)}${p.faltante ? '<span class="tag r">falta</span>' : ''}</span></button>`;
}

/* ---------- Pintar ---------- */
const pant = () => $('#pant');
function cab(titulo, sub, atras, estado) {
  $('#titulo').textContent = titulo; $('#subtitulo').textContent = sub || '';
  $('#atras').hidden = !atras; $('#atras').dataset.ir = atras || '';
  $('#cabMasc').innerHTML = M(estado || (navigator.onLine ? 'natural' : 'sinred'));
}
function marcarTab(t) { document.querySelectorAll('#tabs a').forEach(a => a.classList.toggle('on', a.dataset.tab === t)); }
const exp = t => `<p class="exp"><i>i</i><span>${t}</span></p>`;

function sinViaje() {
  cab('Volare', 'Todavía no hay viajes');
  pant().innerHTML = `<div class="vacio"><div class="m">${M('natural')}</div><h2>¡Listos para viajar!</h2>
  <p>Todavía no hay viajes en este celular. Toquen el botón y escojan el archivo del viaje que Claude les dejó en Google Drive (termina en <b>.zip</b>).</p></div>
  <button class="btn" data-accion="agregar">+ Agregar viaje</button>${hayHistoricos() ? '<p style="margin-top:14px"><button class="btn g" data-ir="#/historicos">Ver viajes archivados</button></p>' : ''}`;
}
const hayHistoricos = () => VIAJES.some(v => v._estado === 'archivado');

function vHoy() {
  marcarTab('hoy');
  if (!V) return sinViaje();
  const s = situacion(), l = lugarActual(), av = avisoActivo();
  cab(V.nombre, `Hoy, ${diaTxt(hoyCel())}. ${s.enCurso ? 'En camino a ' + ((lugar(s.enCurso.hacia || s.enCurso.lugar) || {}).nombre || '') : 'Están en ' + l.nombre}`);
  let h = '';
  if (!navigator.onLine) h += `<div class="tarj calma"><div class="m">${M('sinred')}</div><div><b>Sin internet.</b><br>Tranquilos: el itinerario, los documentos y la moneda funcionan igual.</div></div>`;
  if (s.enCurso) {
    const p = s.enCurso, dest = lugar(p.hacia || p.lugar);
    h += `<div class="tarj"><div style="max-width:300px;margin:0 auto">${M('camino', { medio: p.medio || p.tipo })}</div>
      <p class="camino-t">En camino a ${esc(dest ? dest.nombre : '')}, en ${esc(p.medio || p.tipo)}</p>
      <p style="text-align:center">Llegan a las <b>${hl(p.fin)}</b>${difiere(p.fin) ? ` de ${esc(nombreZona(dest && dest.zona))} (${horaCel(p.fin)} en su celular)` : ''}. Falta ${cuenta(T(p.fin) - s.n)}.</p>
      <button class="btn s" data-ir="#/plan/${esc(p.id)}">Ver este trayecto</button></div>`;
  } else if (av) {
    const p = av.p;
    h += `<div class="aviso urg"><small>Aviso: faltan ${cuenta(T(p.inicio) - s.n)}</small><div class="big">${esc(p.titulo)}, ${hl(p.inicio)}</div><small>${esc(av.a.texto || '')}</small>
      <div class="fila2">${(p.docs || []).length ? `<button class="btn" data-ir="#/plan/${esc(p.id)}">Ver documentos</button>` : `<button class="btn" data-ir="#/plan/${esc(p.id)}">Ver el plan</button>`}${p.mapa ? `<a class="btn" href="${mapaUrl(p.mapa)}" target="_blank" rel="noopener">Cómo llegar</a>` : ''}</div></div>`;
  } else if (s.prox) {
    const p = s.prox;
    h += `<div class="aviso"><small>Lo próximo, en ${cuenta(T(p.inicio) - s.n)}</small><div class="big">${esc(p.titulo)}</div><small>${diaTxt(diaCel(p.inicio))}, ${hl(p.inicio)}${difiere(p.inicio) ? ` (${horaCel(p.inicio)} en su celular)` : ''}</small>
      <div class="fila2"><button class="btn" data-ir="#/plan/${esc(p.id)}">Ver el plan</button>${p.mapa ? `<a class="btn" href="${mapaUrl(p.mapa)}" target="_blank" rel="noopener">Cómo llegar</a>` : `<button class="btn" data-ir="#/docs">Documentos</button>`}</div></div>`;
  } else if (s.despues) {
    h += `<div class="tarj calma"><div class="m">${M('natural')}</div><div><b>El viaje terminó.</b><br>Pueden archivarlo: queda en Históricos con su itinerario, sin los documentos.<div class="fila2"><button class="btn s" data-accion="archivar" data-id="${esc(V.id)}">Archivar</button></div></div></div>`;
  }
  const hoy = hoyCel();
  let lista = planes().filter(p => diaCel(p.inicio) === hoy);
  let titulo = 'Hoy, en orden';
  if (!lista.length && s.prox) { const d = diaCel(s.prox.inicio); lista = planes().filter(p => diaCel(p.inicio) === d); titulo = `Lo que sigue: ${diaTxt(d)}`; }
  if (lista.length) h += `<div class="sec">${titulo}</div>` + lista.map(p => linea(p)).join('');
  if (s.antes) h += `<p class="peq" style="margin-top:12px">El viaje empieza en ${cuenta(T(planes()[0].inicio) - s.n)}.</p>`;
  h += `<p class="peq" style="margin-top:14px">Los avisos con la pantalla apagada llegan por el calendario «${esc(V.calendario || 'Volare · Prueba')}». Aquí adentro los ven al abrir Volare.</p>`;
  pant().innerHTML = h;
}

function vRuta() {
  marcarTab('ruta');
  if (!V) return sinViaje();
  const l = lugarActual();
  cab(V.nombre, V.tipo === 'uno' ? 'Días del viaje' : 'Ruta del viaje');
  if (V.tipo === 'uno') {
    const dias = [...new Set(planes().map(p => diaCel(p.inicio)))];
    pant().innerHTML = exp('Toquen un día para ver sus planes.') + dias.map(d => `<div class="dia">${diaTxt(d)}</div>` + planes().filter(p => diaCel(p.inicio) === d).map(p => linea(p)).join('')).join('');
    return;
  }
  pant().innerHTML = exp('Toquen un lugar para ver todo lo de ese lugar.') + `<div class="paradas">` + V.lugares.map(x => {
    const fechas = x.desde === x.hasta ? diaTxt(x.desde) : `${diaTxt(x.desde)} a ${diaTxt(x.hasta)}`;
    const extra = x.papel === 'origen' ? 'salida' : (x.noches ? `${x.noches} noche${x.noches > 1 ? 's' : ''}` : 'de paso');
    return `<button class="parada" data-ir="#/lugar/${esc(x.id)}">${x.id === l.id ? '<span class="aqui">Están aquí</span>' : ''}<b>${esc(x.nombre)}</b><small>${esc(x.pais)} · ${fechas}, ${extra}</small></button>`;
  }).join('') + `</div>`;
}

function docsDe(ids) { return [...new Set(ids)].map(docPorId).filter(Boolean); }
function botonDoc(d) { return `<button class="doc" data-doc="${esc(d.id)}"><span class="ico-pdf"></span><span>${esc(d.nombre)}<small>${esc((d.de || []).map(x => (V.viajeros.find(v => v.id === x) || {}).nombre || x).join(' y '))}${d.imprimir ? ' · imprimir' : ''}</small></span><span class="ok" data-ok="${esc(d.id)}">✓</span></button>`; }
function faltaHtml(f) { return `<div class="doc f"><span style="font-weight:800">!</span><span>${esc(f.que)}<small>Falta. ${esc(f.nota || '')}</small></span><span></span></div>`; }

function vLugar(id) {
  marcarTab('ruta');
  const x = V && lugar(id); if (!x) return ir('#/ruta');
  cab(x.nombre, x.desde === x.hasta ? diaTxt(x.desde) : `${diaTxt(x.desde)} a ${diaTxt(x.hasta)}`, '#/ruta');
  const ps = planes().filter(p => p.lugar === id);
  const al = (V.alojamientos || []).find(a => a.id === x.alojamiento);
  let h = '';
  if (al) h += `<div class="sec">Dónde dormimos</div><div class="tarj"><h3>${esc(al.nombre)}</h3><p>Entrada desde las <b>${esc(al.entrada)}</b>. Salida hasta las <b>${esc(al.salida)}</b>.</p><p>Guardan maletas: ${esc(al.guarda_maletas)}</p>${al.mapa ? `<a class="btn s" href="${mapaUrl({ destino: al.mapa, modo: 'walking' })}" target="_blank" rel="noopener">Cómo llegar</a>` : ''}</div>`;
  const dias = [...new Set(ps.map(p => diaCel(p.inicio)))];
  h += `<div class="sec">Planes</div>` + dias.map(d => `<div class="dia">${diaTxt(d)}</div>` + ps.filter(p => diaCel(p.inicio) === d).map(p => linea(p)).join('')).join('');
  const ids = []; ps.forEach(p => ids.push(...(p.docs || []))); if (al) ids.push(...(al.docs || []));
  const ds = docsDe(ids);
  if (ds.length) h += `<div class="sec">Documentos de este lugar (${ds.length})</div>` + ds.map(botonDoc).join('');
  (V.faltantes || []).filter(f => ps.some(p => p.id === f.plan)).forEach(f => { h += faltaHtml(f); });
  const g = V.guia && V.guia[id];
  if (g) h += `<div class="sec">Guía del lugar</div><div class="tarj"><p>${esc(g.resumen)}</p>${g.ver && g.ver.length ? `<p><b>Qué ver:</b> ${g.ver.map(esc).join(' ')}</p>` : ''}${g.comer && g.comer.length ? `<p><b>Comer barato:</b> ${g.comer.map(esc).join(' ')}</p>` : ''}${g.atencion && g.atencion.length ? `<p><b>Atención:</b> ${g.atencion.map(esc).join(' ')}</p>` : ''}${V.nota_guia ? `<p class="peq">${esc(V.nota_guia)}</p>` : ''}</div>`;
  const ideas = (V.ideas || []).filter(i => i.lugar === id);
  if (ideas.length) h += `<div class="sec">Ideas de fotos y videos</div>` + ideas.map(ideaHtml).join('');
  pant().innerHTML = h; marcarGuardados();
}

function ideaHtml(i) {
  const txt = esc(i.texto).replace(/\{([of]):([a-z0-9]+)\|([^}]+)\}/g, (m, t, k, s) => `<a class="${t}" data-g="${k}" role="button" tabindex="0">${s}</a>`);
  return `<div class="tarj idea"><div style="display:flex;gap:10px;align-items:center"><div style="width:44px;flex:none">${M('foto')}</div><h3 style="margin:0">${esc(i.titulo)}</h3></div><p>${txt} ${i.ver ? `<button class="ver" data-verani="${esc(i.ver)}">▶ Ver</button>` : ''}</p><p class="peq"><b style="color:var(--azul)">Azul</b>: funciones de la cámara. <b style="color:#c9562a">Naranja</b>: objetos que se tocan.</p></div>`;
}

function vPlan(id) {
  const p = V && (V.planes || []).find(x => x.id === id); if (!p) return ir('#/hoy');
  marcarTab('ruta');
  const x = lugar(p.lugar), d = p.hacia ? lugar(p.hacia) : null;
  cab(p.titulo, `${diaTxt(diaCel(p.inicio))}, ${hl(p.inicio)}`, `#/lugar/${p.lugar}`);
  let h = `<div class="tarj"><div class="grande">${hl(p.inicio)} · ${esc(p.desde || x.nombre)}</div>`;
  if (difiere(p.inicio)) h += `<p>Es la hora de ${esc(nombreZona(x.zona))}. En su celular: <b>${horaCel(p.inicio)}</b>.</p>`;
  if (p.fin) h += `<p>${p.hacia || MOV.includes(p.tipo) ? 'Llegan' : 'Hasta'} a las <b>${hl(p.fin)}</b>${d && d.zona !== x.zona ? ` de ${esc(nombreZona(d.zona))}` : ''}${difiere(p.fin) ? ` (${horaCel(p.fin)} en su celular)` : ''}${p.hasta ? `, ${esc(p.hasta)}` : ''}.</p>`;
  if (p.numero) h += `<p>${esc(p.medio || p.tipo)} ${esc(p.numero)}</p>`;
  if (p.distancia) h += `<p>A pie: ${esc(p.distancia)}.</p>`;
  h += `${tags(p)}</div>`;
  if (p.ojo) h += `<div class="ojo"><b>Ojo:</b> ${esc(p.ojo)}</div>`;
  const c = NOTAS[p.id];
  if (c) h += `<div class="cambio"><b>Cambió: ${esc(c.tipo)}.</b> ${esc(c.nota || '')}<br><span class="peq">Anotado en este celular el ${new Date(c.cuando).toLocaleString('es-CO')}.</span></div>`;
  const ds = docsDe(p.docs || []);
  if (ds.length) h += `<div class="sec">Documentos de este plan</div>` + ds.map(botonDoc).join('');
  if (p.faltante) { const f = (V.faltantes || []).find(z => z.id === p.faltante); if (f) h += faltaHtml(f); }
  if (p.idea) { const i = (V.ideas || []).find(z => z.id === p.idea); if (i) h += `<div class="sec">Idea de foto o video</div>` + ideaHtml(i); }
  h += `<div class="fila2">${p.mapa ? `<a class="btn" href="${mapaUrl(p.mapa)}" target="_blank" rel="noopener">Cómo llegar</a>` : ''}<button class="btn s" data-accion="cambio" data-id="${esc(p.id)}">Algo cambió</button></div>`;
  if ((p.avisos || []).length) h += `<p class="peq" style="margin-top:12px">Avisos: ${p.avisos.map(a => `${hl(new Date(T(p.inicio) - (a.min || 0) * 60000 + offIso(p.inicio) * 60000).toISOString().replace('Z', ''))} («${esc(a.texto)}»)`).join('; ')}.</p>`;
  if (p.fuente) h += `<p class="peq">De dónde sale este dato: ${esc(p.fuente)}.</p>`;
  pant().innerHTML = h; marcarGuardados();
}

function vDocs() {
  marcarTab('docs');
  if (!V) return sinViaje();
  cab(V.nombre, 'Documentos');
  const s = situacion();
  if (!filtro.momento) filtro.momento = s.antes ? 'antes' : (s.despues ? 'regreso' : 'durante');
  const ds = (V.documentos || []).filter(d => (d.momento || 'durante') === filtro.momento && (filtro.de === 'todos' || (d.de || []).includes(filtro.de)));
  const regDocs = new Set(); planes().filter(p => p.momento === 'regreso').forEach(p => (p.docs || []).forEach(x => regDocs.add(x)));
  let lista = ds;
  if (filtro.momento === 'regreso') lista = (V.documentos || []).filter(d => regDocs.has(d.id) && (filtro.de === 'todos' || (d.de || []).includes(filtro.de)));
  let h = exp('Todos los documentos, en el orden del viaje. El chulito verde quiere decir que están guardados en este celular y abren sin internet.');
  h += `<div class="seg">${['antes', 'durante', 'regreso'].map(m => `<button data-momento="${m}" class="${filtro.momento === m ? 'on' : ''}">${m[0].toUpperCase() + m.slice(1)}</button>`).join('')}</div>`;
  h += `<div class="chips"><button data-de="todos" class="${filtro.de === 'todos' ? 'on' : ''}">Todos</button>${V.viajeros.map(v => `<button data-de="${esc(v.id)}" class="${filtro.de === v.id ? 'on' : ''}">${esc(v.nombre)}</button>`).join('')}</div>`;
  const dias = [...new Set(lista.map(d => d.dia))].sort();
  h += dias.map(dd => `<div class="dia">${diaTxt(dd)}</div>` + lista.filter(d => d.dia === dd).map(botonDoc).join('')).join('') || '<p class="peq">No hay documentos en este grupo.</p>';
  if (filtro.momento === 'durante') (V.faltantes || []).forEach(f => { h += faltaHtml(f); });
  pant().innerHTML = h; marcarGuardados();
}
async function marcarGuardados() {
  if (!V) return;
  for (const el of document.querySelectorAll('[data-ok]')) {
    const d = docPorId(el.dataset.ok); const b = d && await dget('docs', V.id + '|' + (d.paginas && d.paginas[0] || d.pdf));
    if (!b) { el.textContent = '!'; el.style.background = '#b3261e'; el.title = 'No está guardado en este celular'; }
  }
}

async function abrirDoc(id) {
  const d = docPorId(id); if (!d) return;
  const img = d.paginas && d.paginas[0] ? await dget('docs', V.id + '|' + d.paginas[0]) : null;
  const pdf = d.pdf ? await dget('docs', V.id + '|' + d.pdf) : null;
  Object.values(urlsDoc).forEach(u => URL.revokeObjectURL(u)); urlsDoc = {};
  if (img) urlsDoc.img = URL.createObjectURL(img);
  if (pdf) urlsDoc.pdf = URL.createObjectURL(pdf);
  ventanilla(d.nombre, `<p>${esc(d.que_es || '')}</p>${d.imprimir ? '<p><span class="tag r">Llevarlo impreso</span></p>' : ''}
    ${img ? `<div class="visor" id="visor"><img src="${urlsDoc.img}" alt="${esc(d.nombre)}"></div><p class="peq">Toquen la imagen para ampliarla; con dos dedos también se amplía.</p>` : '<p class="cambio">Este documento no está guardado en este celular. Vuelvan a cargar el viaje desde Mis viajes.</p>'}
    <div class="fila2">${pdf ? `<button class="btn s" data-accion="compartir" data-id="${esc(d.id)}">Compartir</button><a class="btn s" href="${urlsDoc.pdf}" target="_blank" rel="noopener">Abrir el PDF</a>` : ''}</div>`);
}
async function compartir(id) {
  const d = docPorId(id); const b = await dget('docs', V.id + '|' + d.pdf);
  const f = new File([b], d.nombre + '.pdf', { type: 'application/pdf' });
  try {
    if (navigator.canShare && navigator.canShare({ files: [f] })) await navigator.share({ files: [f], title: d.nombre });
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = d.nombre + '.pdf'; a.click(); }
  } catch (e) { /* cancelado */ }
}

/* ---------- Moneda ---------- */
const fmt = (x, dec) => new Intl.NumberFormat('es-CO', { maximumFractionDigits: dec || 0, minimumFractionDigits: 0 }).format(x);
function tasas() { let t = null; try { t = JSON.parse(LS.get('volare_tasas') || 'null'); } catch (e) {} return t; }
async function tasaDelDia() {
  try {
    const r = await fetch('https://open.er-api.com/v6/latest/USD', { cache: 'no-store' }); const j = await r.json();
    if (j.result !== 'success') return null; const cop = j.rates.COP; const a = {};
    for (const k of ['USD', 'EUR', 'CHF', 'CRC', 'GBP', 'MXN', 'PEN']) if (j.rates[k]) a[k] = cop / j.rates[k];
    const t = { fecha: new Date().toISOString(), a_COP: a }; LS.set('volare_tasas', JSON.stringify(t)); return t;
  } catch (e) { return null; }
}
function tasaPara(cur) {
  const mia = parseFloat(String(LS.get('volare_mitasa_' + cur) || '').replace(',', '.'));
  if (LS.get('volare_usarmia_' + cur) === '1' && mia > 0) return { v: mia, txt: `su tasa: 1 ${cur} = ${fmt(mia, 2)} pesos` };
  const t = tasas();
  if (t && t.a_COP[cur]) return { v: t.a_COP[cur], txt: `tasa del día: 1 ${cur} = ${fmt(t.a_COP[cur], 2)} pesos, guardada el ${new Date(t.fecha).toLocaleString('es-CO')}` };
  if (V && V.tasas && V.tasas.a_COP[cur]) return { v: V.tasas.a_COP[cur], txt: `tasa de ${V.tasas.fuente || 'ejemplo'}: 1 ${cur} = ${fmt(V.tasas.a_COP[cur], 2)} pesos` };
  return null;
}
let monedaElegida = null;
function vMoneda() {
  marcarTab('moneda');
  if (!V) return sinViaje();
  const l = lugarActual();
  const disponibles = [...new Set(V.lugares.map(x => x.moneda).filter(c => c !== (V.moneda_casa || 'COP')))];
  const cur = monedaElegida || (l.moneda !== (V.moneda_casa || 'COP') ? l.moneda : disponibles[0]);
  cab('Moneda', `Están en ${l.nombre}: ${V.monedas[l.moneda] || l.moneda}`);
  const t = tasaPara(cur);
  pant().innerHTML = exp('Escriban el precio en la moneda del lugar y Volare lo pasa a pesos colombianos.') +
    `<div class="chips">${disponibles.map(c => `<button data-cur="${c}" class="${c === cur ? 'on' : ''}">${esc(V.monedas[c] || c)} (${c})</button>`).join('')}</div>
    <div class="mon"><label class="peq" for="monto">Cuánto cuesta, en ${esc(V.monedas[cur] || cur)} (${cur})</label><input id="monto" inputmode="decimal" autocomplete="off" placeholder="0"></div>
    <div class="tarj"><span class="peq">En pesos colombianos, más o menos</span><div class="res" id="res">0</div><p class="peq" id="tasaTxt">${t ? 'Con la ' + esc(t.txt) + '.' : 'Todavía no hay tasa: conéctense a internet una vez.'}</p></div>
    <div class="sec">Su tasa (la que pagaron al cambiar)</div>
    <div class="tarj"><label class="peq" for="mia">1 ${cur} = ¿cuántos pesos?</label><input type="text" inputmode="decimal" id="mia" value="${esc(LS.get('volare_mitasa_' + cur) || '')}" placeholder="Ejemplo: 3950">
    <label style="display:flex;gap:10px;align-items:center;margin-top:10px;font-weight:700"><input type="checkbox" id="usarmia" style="width:24px;height:24px" ${LS.get('volare_usarmia_' + cur) === '1' ? 'checked' : ''}> Usar mi tasa</label></div>
    <button class="btn s" data-accion="tasa">Actualizar la tasa del día (necesita internet)</button>`;
  monedaElegida = cur;
  const calc = () => { const tt = tasaPara(cur); const v = parseFloat(($('#monto').value || '0').replace(/\./g, '').replace(',', '.')) || 0; $('#res').textContent = tt ? fmt(v * tt.v) + ' pesos' : '—'; if (tt) $('#tasaTxt').textContent = 'Con la ' + tt.txt + '.'; };
  $('#monto').addEventListener('input', calc);
  $('#mia').addEventListener('input', e => { LS.set('volare_mitasa_' + cur, e.target.value); calc(); });
  $('#usarmia').addEventListener('change', e => { LS.set('volare_usarmia_' + cur, e.target.checked ? '1' : '0'); calc(); });
  if (navigator.onLine && (!tasas() || ahora() - T(tasas().fecha) > 6 * 3600000)) tasaDelDia().then(x => { if (x && location.hash.startsWith('#/moneda')) calc(); });
}

/* ---------- Más, Mis viajes, Históricos ---------- */
let instalarEvt = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); instalarEvt = e; });
const enApp = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
function vMas() {
  marcarTab('mas');
  cab('Más', V ? V.nombre : 'Volare');
  let h = `<div class="lista-mas">
    <button data-ir="#/viajes"><span>Mis viajes</span><span>›</span></button>
    <button data-ir="#/historicos"><span>Históricos</span><span>›</span></button>
    <button data-accion="revisar"><span>Revisar que todo esté guardado</span><span>›</span></button>
    <a class="btn s" href="https://claude.ai/" target="_blank" rel="noopener" style="margin-bottom:8px">Abrir Claude</a>
    ${!enApp() ? `<button data-accion="instalar"><span>Instalar Volare en este celular</span><span>›</span></button>` : ''}
    <button data-accion="ayuda"><span>¿Cómo funciona Volare?</span><span>›</span></button></div>`;
  if (desfase) h += `<div class="cambio">Hora simulada para pruebas: ${new Date(ahora()).toLocaleString('es-CO')}. <button class="btn g" data-accion="horareal" style="margin-top:8px">Volver a la hora real</button></div>`;
  h += `<p class="peq">Volare ${VERSION_APP}${V ? ` · viaje «${esc(V.nombre)}», versión del ${esc(V.version)}` : ''}.</p>`;
  pant().innerHTML = h;
}
function vViajes() {
  marcarTab('mas');
  cab('Mis viajes', 'Agregar, archivar o eliminar', '#/mas');
  const act = VIAJES.filter(v => v._estado !== 'archivado');
  pant().innerHTML = exp('Aquí están sus viajes. Toquen uno para abrirlo.') + act.map(v => `<div class="tarj">${V && v.id === V.id ? '<span class="tag v">Abierto</span>' : ''}<h3>${esc(v.nombre)}</h3><p>${diaTxt(v.inicio)} a ${diaTxt(v.fin)}</p><p class="peq">${v.tipo === 'uno' ? 'Un solo destino' : `Varios destinos: ${v.lugares.length} lugares`}. Versión del ${esc(v.version)}.</p>
    <div class="fila2"><button class="btn" data-accion="abrir" data-id="${esc(v.id)}">Abrir</button><button class="btn s" data-accion="archivar" data-id="${esc(v.id)}">Archivar</button></div>
    <button class="btn g" style="margin-top:8px" data-accion="eliminar" data-id="${esc(v.id)}">Eliminar</button></div>`).join('') +
    `<button class="btn" data-accion="agregar">+ Agregar o actualizar un viaje</button><p class="peq" style="margin-top:10px">Para actualizar un viaje, escojan el archivo nuevo que les deje Claude: Volare reemplaza el itinerario y conserva los documentos.</p>`;
}
function vHistoricos() {
  marcarTab('mas');
  cab('Históricos', 'Viajes archivados', '#/mas');
  const ar = VIAJES.filter(v => v._estado === 'archivado');
  pant().innerHTML = exp('Los viajes archivados guardan sus fechas y su itinerario, sin los documentos.') + (ar.length ? ar.map(v => `<div class="tarj"><h3>${esc(v.nombre)}</h3><p>${diaTxt(v.inicio)} a ${diaTxt(v.fin)}</p>
    <details><summary style="cursor:pointer;font-weight:700;padding:8px 0">Ver el itinerario</summary>${v.planes.slice().sort((a, b) => T(a.inicio) - T(b.inicio)).map(p => `<p class="peq"><b>${diaCel(p.inicio).slice(5)} ${hl(p.inicio)}</b> ${esc(p.titulo)}</p>`).join('')}</details>
    <button class="btn g" data-accion="eliminar" data-id="${esc(v.id)}">Eliminar</button></div>`).join('') : '<p class="peq">Todavía no hay viajes archivados.</p>');
}

/* ---------- Ventanilla ---------- */
function ventanilla(titulo, html) {
  $('#venT').textContent = titulo; $('#venC').innerHTML = html; $('#ven').hidden = false; $('#velo').hidden = false;
  setTimeout(() => { const x = $('#ven .x'); x && x.focus(); }, 30);
}
function cerrarVen() { $('#ven').hidden = true; $('#velo').hidden = true; }
function banda(txt, boton, fn) { const b = $('#banda'); b.innerHTML = `<span>${esc(txt)}</span>${boton ? `<button>${esc(boton)}</button>` : ''}`; b.hidden = false; if (boton) b.querySelector('button').onclick = fn; }

const ANIM = {
  caminata: `<svg viewBox="0 0 300 160" style="width:100%;max-width:340px;display:block;margin:0 auto"><rect width="300" height="160" rx="16" fill="#ffd9a8"/><circle cx="240" cy="70" r="26" fill="#f7a24a"/><rect y="104" width="300" height="56" fill="#2f6fa8"/><g style="animation:paseo 4s linear infinite"><circle cx="40" cy="92" r="9" fill="#132235"/><rect x="34" y="100" width="12" height="22" rx="5" fill="#132235"/><circle cx="62" cy="94" r="8" fill="#132235"/><rect x="57" y="101" width="11" height="20" rx="5" fill="#132235"/><rect x="50" y="40" width="3" height="54" fill="#555"/><rect x="45" y="30" width="13" height="14" rx="4" fill="#222"/></g><style>@keyframes paseo{from{transform:translateX(0)}to{transform:translateX(200px)}}</style></svg><p class="peq">Dibujo: los dos caminando con la cámara arriba, sin que se vea el palo.</p>`,
  planetita: `<svg viewBox="0 0 200 200" style="width:220px;display:block;margin:0 auto"><g style="transform-origin:100px 100px;animation:gira 7s linear infinite"><circle cx="100" cy="100" r="80" fill="#8fd0ff"/><circle cx="100" cy="100" r="46" fill="#a3c46b"/>${[0, 60, 120, 180, 240, 300].map(a => `<rect x="96" y="10" width="8" height="26" fill="#7a5c43" transform="rotate(${a} 100 100)"/>`).join('')}</g><circle cx="92" cy="88" r="7" fill="#c9562a"/><circle cx="108" cy="88" r="7" fill="#c9562a"/><style>@keyframes gira{to{transform:rotate(360deg)}}</style></svg><p class="peq">Dibujo: los dos de pie sobre un mundo pequeño.</p>`
};

/* ---------- Ayuda para escoger el archivo del viaje (aprobada el 4-dic: en iPhone lo compartido no aparece) ---------- */
const esIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const esAndroid = () => /android/i.test(navigator.userAgent);
function ayudaAgregar() {
  let h = `<p>Escojan el archivo del viaje que les dejó Claude en Google Drive. Termina en <b>.zip</b> (o en <b>.json</b>, si es solo un cambio en el itinerario).</p>`;
  if (esIOS()) h += `<div class="ojo"><b>En iPhone</b>, la ventana de archivos solo muestra su <b>Mi unidad</b> de Drive y lo que está <b>En mi iPhone</b>. Lo que otra persona les comparte no aparece ahí, aunque sí se vea en la app Drive.</div>
    <p><b>Camino:</b> toquen el botón azul de abajo › <b>Explorar</b> (abajo a la derecha) › <b>Drive</b> › la carpeta <b>Volare</b> › el archivo. Si arriba ya dice <b>Drive</b>, busquen de una vez la carpeta.</p>
    <details class="ayu"><summary>¿No aparece la carpeta Volare? Créenle un acceso directo (una sola vez)</summary><ol>
      <li>Abran la app <b>Drive</b> y toquen <b>Compartidos</b>, abajo.</li>
      <li>A la derecha de la carpeta <b>Volare</b>, toquen los tres puntitos.</li>
      <li>Toquen <b>Agregar acceso directo a Drive</b> (puede decir <b>Añadir acceso directo a Drive</b>).</li>
      <li>Con <b>Mi unidad</b> a la vista, toquen <b>Agregar</b>.</li>
      <li>Vuelvan a Volare y toquen otra vez <b>+ Agregar viaje</b>.</li></ol>
      <p class="peq">Lo que se suba después a esa carpeta les aparece solo, sin repetir esto.</p></details>
    <details class="ayu"><summary>¿Tampoco así? Guarden una copia en el iPhone</summary><ol>
      <li>En la app <b>Drive</b>, entren a la carpeta <b>Volare</b>.</li>
      <li>A la derecha del archivo, toquen los tres puntitos y luego <b>Abrir en</b> (puede decir <b>Enviar una copia</b>).</li>
      <li>Toquen <b>Guardar en Archivos</b>, luego <b>En mi iPhone</b> y luego <b>Guardar</b>.</li>
      <li>Vuelvan a Volare: <b>+ Agregar viaje</b> › botón azul › <b>Explorar</b> › <b>En mi iPhone</b> › el archivo.</li></ol>
      <p class="peq">Esta copia no se actualiza sola: con cada cambio del viaje hay que repetirlo.</p></details>`;
  else if (esAndroid()) h += `<p><b>Camino:</b> toquen el botón azul de abajo › en la ventana de archivos, las tres rayitas (☰) de arriba a la izquierda › <b>Drive</b> › la carpeta <b>Volare</b> › el archivo.</p>
    <details class="ayu"><summary>¿No aparece la carpeta Volare?</summary><ol>
      <li>Abran la app <b>Drive</b> y toquen <b>Compartidos</b>, abajo.</li>
      <li>A la derecha de la carpeta <b>Volare</b>, toquen los tres puntitos (⋮).</li>
      <li>Toquen <b>Agregar acceso directo a Drive</b> y luego <b>Agregar</b>.</li>
      <li>Vuelvan a Volare y toquen otra vez <b>+ Agregar viaje</b>.</li></ol></details>`;
  return h + `<button class="btn" data-accion="escoger" style="margin-top:12px">Escoger el archivo</button>`;
}

/* ---------- Acciones ---------- */
async function accion(a, id, el) {
  if (a === 'agregar') ventanilla('Agregar un viaje', ayudaAgregar());
  else if (a === 'escoger') { cerrarVen(); $('#archivo').value = ''; $('#archivo').click(); }
  else if (a === 'abrir') { LS.set('volare_activo', id); await cargar(); ir('#/hoy'); }
  else if (a === 'archivar') ventanilla('¿Archivar este viaje?', `<p>Se borran de este celular los documentos del viaje. El viaje queda en <b>Históricos</b>, con sus fechas y su itinerario.</p><p>Google Drive y la carpeta de respaldo no se tocan.</p><div class="fila2"><button class="btn g" data-cerrar>Cancelar</button><button class="btn" data-accion="archivarSi" data-id="${esc(id)}">Sí, archivar</button></div>`);
  else if (a === 'archivarSi') { await borrarDocs(id); const v = await dget('viajes', id); v._estado = 'archivado'; await dput('viajes', v); cerrarVen(); await cargar(); ir('#/historicos'); }
  else if (a === 'eliminar') ventanilla('¿Eliminar este viaje?', `<p>Se borran de este celular el itinerario y los documentos de este viaje. No se puede deshacer en el celular.</p><p>Google Drive y la carpeta de respaldo no se tocan: el viaje se puede volver a cargar.</p><div class="fila2"><button class="btn g" data-cerrar>Cancelar</button><button class="btn r" data-accion="eliminarSi" data-id="${esc(id)}">Sí, eliminar</button></div>`);
  else if (a === 'eliminarSi') { await borrarDocs(id); await ddel('viajes', id); for (const k of await dkeys('notas')) if (String(k).startsWith(id + '|')) await ddel('notas', k); if (LS.get('volare_activo') === id) LS.del('volare_activo'); cerrarVen(); await cargar(); ir('#/viajes'); }
  else if (a === 'cambio') {
    ventanilla('¿Qué cambió?', `<p>Esto queda anotado solo en este celular. Si es un cambio de verdad (un vuelo cancelado, una noche más), cuéntenselo también a Claude desde su celular para que ajuste el calendario y el viaje.</p>
      <div class="chips">${['se retrasó', 'se canceló', 'cambió la hora', 'no lo hicimos', 'otra cosa'].map(t => `<button data-tipo="${t}">${t}</button>`).join('')}</div>
      <textarea id="notaCambio" rows="3" placeholder="Detalle (opcional)"></textarea>
      <div class="fila2"><button class="btn" data-accion="cambioSi" data-id="${esc(id)}">Guardar</button>${NOTAS[id] ? `<button class="btn g" data-accion="cambioNo" data-id="${esc(id)}">Quitar el cambio</button>` : ''}</div>`);
  }
  else if (a === 'cambioSi') { const sel = document.querySelector('#venC [data-tipo].on'); const nota = { tipo: sel ? sel.dataset.tipo : 'otra cosa', nota: $('#notaCambio').value, cuando: new Date().toISOString() }; await dput('notas', nota, V.id + '|' + id); NOTAS[id] = nota; cerrarVen(); render(); }
  else if (a === 'cambioNo') { await ddel('notas', V.id + '|' + id); delete NOTAS[id]; cerrarVen(); render(); }
  else if (a === 'compartir') compartir(id);
  else if (a === 'tasa') { const t = await tasaDelDia(); ventanilla(t ? 'Tasa actualizada' : 'Sin conexión', t ? '<p>Listo: Volare guardó la tasa de hoy y la usa aunque después no haya internet.</p>' : '<p>No se pudo traer la tasa del día. Volare sigue usando la última que guardó.</p>'); render(); }
  else if (a === 'revisar') {
    let n = 0, ok = 0; for (const d of (V ? V.documentos : [])) { n++; if (await dget('docs', V.id + '|' + (d.paginas && d.paginas[0] || d.pdf))) ok++; }
    let per = null; try { per = navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted() : null; if (per === false && navigator.storage.persist) per = await navigator.storage.persist(); } catch (e) {}
    ventanilla('Revisión', V ? `<p><b>${ok} de ${n}</b> documentos están guardados en este celular.</p><p>${per ? 'El celular marcó estos datos como permanentes.' : 'El celular no confirmó que estos datos sean permanentes; por eso existe la carpeta de respaldo.'}</p>${ok < n ? '<p class="cambio">Faltan documentos: vuelvan a cargar el viaje desde Mis viajes.</p>' : ''}` : '<p>No hay viajes cargados.</p>');
  }
  else if (a === 'instalar') {
    if (instalarEvt) { instalarEvt.prompt(); instalarEvt = null; }
    else ventanilla('Instalar Volare', /iphone|ipad/i.test(navigator.userAgent) ? '<p>En Safari, toquen el cuadrado con una flecha hacia arriba (Compartir) y luego <b>Agregar a inicio</b>. Desde ahí, abran Volare siempre desde su ícono.</p>' : '<p>En Chrome, toquen los tres puntitos uno encima del otro (⋮), arriba a la derecha, y luego <b>Instalar app</b>. Si el ícono queda con un sello pequeño de Chrome, avísenle a Claude.</p>');
  }
  else if (a === 'ayuda') ventanilla('¿Cómo funciona Volare?', '<p><b>Hoy</b> muestra lo próximo y el día en orden. <b>Ruta</b> tiene una entrada por cada lugar. <b>Documentos</b> guarda todo dentro del celular: abre sin internet. <b>Moneda</b> pasa precios a pesos.</p><p>Los avisos con la pantalla apagada llegan por el calendario de Google. Si algo cambia, toquen «Algo cambió» en el plan y cuéntenselo a Claude.</p>');
  else if (a === 'horareal') { LS.del('volare_ahora'); location.href = location.pathname + '#/mas'; location.reload(); }
}
async function borrarDocs(id) { for (const k of await dkeys('docs')) if (String(k).startsWith(id + '|')) await ddel('docs', k); }

async function importar(file) {
  try {
    let viaje, blobs = {};
    const esJson = /\.json$/i.test(file.name) || file.type === 'application/json';
    if (esJson) viaje = JSON.parse(await file.text());
    else {
      if (!window.JSZip) throw new Error('Falta un componente de Volare. Abran la app con internet una vez.');
      const z = await JSZip.loadAsync(file); const j = z.file('viaje.json');
      if (!j) throw new Error('Este archivo no trae el viaje (viaje.json).');
      viaje = JSON.parse(await j.async('string'));
      for (const n of Object.keys(z.files)) if (n.startsWith('docs/') && !z.files[n].dir) blobs[n] = await z.files[n].async('blob');
    }
    if (!viaje || viaje.formato !== 'volare-1' || !viaje.id) throw new Error('Este archivo no es un viaje de Volare.');
    const previo = await dget('viajes', viaje.id);
    for (const [p, b] of Object.entries(blobs)) await dput('docs', new Blob([b], { type: p.endsWith('.pdf') ? 'application/pdf' : 'image/jpeg' }), viaje.id + '|' + p);
    viaje._estado = 'activo'; viaje._cargado = new Date().toISOString();
    await dput('viajes', viaje); LS.set('volare_activo', viaje.id);
    try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch (e) {}
    await cargar();
    const nd = Object.keys(blobs).filter(k => k.endsWith('.pdf')).length;
    ventanilla(previo ? 'Viaje actualizado' : 'Viaje agregado', `<p><b>${esc(viaje.nombre)}</b>, versión del ${esc(viaje.version)}.</p><p>${nd ? `${nd} documentos quedaron guardados en este celular.` : 'Se actualizó el itinerario; los documentos que ya tenían se conservan.'}</p>`);
    ir('#/hoy');
  } catch (e) { ventanilla('No se pudo cargar', `<p>${esc(e.message || e)}</p><p>Revisen que sea el archivo del viaje que les dejó Claude (termina en .zip o .json).</p>`); }
}

/* ---------- Navegación ---------- */
function ir(h) { if (location.hash === h) render(); else location.hash = h; }
function render() {
  const h = location.hash || '#/hoy'; const [, r, id] = h.split('/');
  if (r !== 'plan' && r !== 'lugar') LS.set('volare_ruta', h); else LS.set('volare_ruta', h);
  window.scrollTo(0, 0);
  ({ hoy: vHoy, ruta: vRuta, lugar: () => vLugar(id), plan: () => vPlan(id), docs: vDocs, moneda: vMoneda, mas: vMas, viajes: vViajes, historicos: vHistoricos }[r] || vHoy)();
}
document.addEventListener('click', e => {
  const t = e.target.closest('[data-ir],[data-accion],[data-doc],[data-g],[data-verani],[data-cerrar],[data-momento],[data-de],[data-cur],[data-tipo]');
  if (!t) return;
  if (t.dataset.cerrar !== undefined) return cerrarVen();
  if (t.dataset.tipo) { t.parentElement.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === t)); return; }
  if (t.dataset.ir) { e.preventDefault(); return ir(t.dataset.ir); }
  if (t.dataset.accion) { e.preventDefault(); return accion(t.dataset.accion, t.dataset.id, t); }
  if (t.dataset.doc) return abrirDoc(t.dataset.doc);
  if (t.dataset.g) { e.preventDefault(); const g = V.glosario && V.glosario[t.dataset.g]; if (g) ventanilla(g.t, `<div style="width:90px;margin:0 auto 8px">${M(g.tipo === 'f' ? 'foto' : 'natural')}</div><p>${esc(g.b)}</p><p class="peq">${g.tipo === 'f' ? 'Función de la cámara.' : 'Objeto que se toca.'}</p>`); return; }
  if (t.dataset.verani) return ventanilla('Así podría verse', ANIM[t.dataset.verani] || '');
  if (t.dataset.momento) { filtro.momento = t.dataset.momento; return vDocs(); }
  if (t.dataset.de) { filtro.de = t.dataset.de; return vDocs(); }
  if (t.dataset.cur) { monedaElegida = t.dataset.cur; return vMoneda(); }
});
document.addEventListener('click', e => { const v = e.target.closest('#visor'); if (v) v.classList.toggle('zoom'); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#ven').hidden) cerrarVen(); if (e.key === 'Enter' && e.target.dataset && e.target.dataset.g) e.target.click(); });
$('#velo').addEventListener('click', cerrarVen);
$('#atras').addEventListener('click', () => ir($('#atras').dataset.ir || '#/hoy'));
$('#archivo').addEventListener('change', e => { const f = e.target.files && e.target.files[0]; if (f) importar(f); });
window.addEventListener('hashchange', render);
window.addEventListener('online', render); window.addEventListener('offline', render);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') render(); });
setInterval(() => { if ($('#ven').hidden && (location.hash === '' || location.hash.startsWith('#/hoy'))) vHoy(); }, 30000);

/* ---------- Actualizaciones de la app (lección de MiMeta: revisar al volver a la app) ---------- */
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').then(reg => {
    const avisar = w => banda('Hay una versión nueva de Volare.', 'Actualizar', () => w.postMessage('saltar'));
    if (reg.waiting) avisar(reg.waiting);
    reg.addEventListener('updatefound', () => { const w = reg.installing; if (w) w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) avisar(w); }); });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
  }).catch(() => {});
  let recargado = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!recargado) { recargado = true; location.reload(); } });
}

/* ---------- Arranque: abre donde la dejaron ---------- */
(async function () {
  try { await cargar(); } catch (e) { pant().innerHTML = `<p class="cambio">Este navegador no deja guardar datos. Abran Volare desde Chrome (Samsung) o Safari (iPhone).</p>`; return; }
  if (!location.hash) { const r = LS.get('volare_ruta'); if (r) { location.replace(r); } }
  render();
  if (/iphone|ipad/i.test(navigator.userAgent) && !enApp()) banda('Para instalar Volare: Compartir (cuadrado con flecha) › Agregar a inicio.', 'Entendido', () => { $('#banda').hidden = true; });
})();
})();
