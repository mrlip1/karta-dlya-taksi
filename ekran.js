'use strict';
const $ = s => document.querySelector(s), ch = n => n.toLocaleString('ru-RU'), baza = location.href.replace(/[^/]*([?#].*)?$/, '');
const ch1 = (n, a, b, c) => ch(n) + ' ' + (n % 10 === 1 && n % 100 !== 11 ? a : n % 10 > 1 && n % 10 < 5 && (n % 100 < 10 || n % 100 > 20) ? b : c);
// связь с расчётом
const W = new Worker('dvizhok.js?v=13'), zhdut = new Map(); let nz = 0, itog;
const spros = (chto, ...a) => new Promise(r => { zhdut.set(++nz, r); W.postMessage({ id: nz, chto, a }); });
W.onmessage = ({ data: d }) => { if (d.id) { zhdut.get(d.id)?.(d.r); zhdut.delete(d.id); } else if (d.adresa) { itog = d.adresa; vnutri(); moi().forEach(x => spros('dobavit', ...x)); nomera(); } else if (d.dorogi) $('#z').hidden = true; else if (d.oshibka) $('#z').textContent = 'Не загрузились данные. Обновите страницу'; };
W.onerror = () => $('#z').textContent = 'Браузер не смог запустить расчёт. Обновите его или откройте в другом';
// карта
if (!document.createElement('canvas').getContext('webgl2') && !document.createElement('canvas').getContext('webgl')) { $('#z').textContent = 'Карте нужна графика WebGL, в этом браузере она выключена'; throw new Error('нет WebGL'); }
// город лежит целиком в памяти, остальная область берётся кусками из сети
const PRO = new pmtiles.Protocol(), GOROD = {}, GR = [82.55, 54.72, 83.35, 55.22];
const shir = (y, n) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / n))) * 180 / Math.PI;
const izGoroda = async (i, z, x, y) => {
  const n = 2 ** z, g = z <= 10 ? i === 'karta' && GOROD.obzor : GOROD[i], [za, yu, vo, se] = z <= 10 ? [81.5, 54.2, 84.5, 55.8] : GR;
  if (!g || (x + 1) / n * 360 - 180 <= za || x / n * 360 - 180 >= vo || shir(y, n) <= yu || shir(y + 1, n) >= se) return null;
  const t = await g.getZxy(z, x, y); return { data: t ? new Uint8Array(t.data) : new Uint8Array() };
};
maplibregl.addProtocol('pmtiles', async (q, c) => {
  const m = q.url.match(/(karta|doma)\.pmtiles[^/]*\/(\d+)\/(\d+)\/(\d+)$/); if (!m) return PRO.tile(q, c);
  const t = [m[1], +m[2], +m[3], +m[4]], r = await izGoroda(...t); if (r) return r;
  try { return await PRO.tile(q, c); } catch (e) { if (c?.signal?.aborted) throw e; await GOTOV; const d = await izGoroda(...t); if (d) return d; throw e; }
});
async function gorod() {
  const el = $('#gr'), poluch = {}; let vsego = 0;
  const pokaz = () => { const s = Object.values(poluch).reduce((a, b) => a + b, 0); el.textContent = 'Загружаю город в память, ' + Math.min(99, Math.round(s / vsego * 100)) + ' %'; };
  try {
    const o = await Promise.all(['obzor', 'karta', 'doma'].map(async i => [i, await fetch('dannye/gorod-' + i + '.pmtiles?v=12')])); if (o.some(x => !x[1].ok)) return el.remove();
    vsego = o.reduce((a, x) => a + +(x[1].headers.get('content-length') || 11e6), 0);
    await Promise.all(o.map(async ([i, r]) => { const ch = r.body.getReader(), ku = []; poluch[i] = 0; for (;;) { const { done, value } = await ch.read(); if (done) break; ku.push(value); poluch[i] += value.length; pokaz(); } GOROD[i] = new pmtiles.PMTiles(new pmtiles.FileSource(new File(ku, i))); await GOROD[i].getHeader(); }));
    el.textContent = 'Новосибирск загружен, дальше работает без интернета'; el.classList.add('gg'); setTimeout(() => el.classList.add('gz'), 7000);
  } catch { el.remove(); }
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(r => setTimeout(() => r.active.postMessage(performance.getEntriesByType('resource').map(x => x.name)), 4000)).catch(() => 0);
const k = new maplibregl.Map({ container: 'k', style: STIL(baza), center: [82.92, 55.02], zoom: 11, minZoom: 5.5, maxZoom: 19, attributionControl: { compact: true }, dragRotate: false, pitchWithRotate: false });
// сначала то, что видно на экране, и только потом город в память, адреса и дороги
const GOTOV = new Promise(r => { let p; const f = () => { if (p) return; p = 1; W.postMessage({ pusk: 1 }); r(gorod()); }; k.once('idle', f); setTimeout(f, 9000); });
k.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right'); k.addControl(new maplibregl.GeolocateControl({ positionOptions: { enableHighAccuracy: true } }), 'top-right'); k.touchZoomRotate.disableRotation();
const T = { A: null, B: null }, M = {}; window.k = k; window.T = T;
const fc = f => ({ type: 'FeatureCollection', features: f }), li = (v, c) => ({ type: 'Feature', properties: { v }, geometry: { type: 'LineString', coordinates: c } }), to = (c, p) => ({ type: 'Feature', properties: p, geometry: { type: 'Point', coordinates: c } });
const uzko = () => innerWidth <= 640;
// номера домов и места: берём с запасом вокруг экрана и не просим заново, пока не вышли за него
let bylo = null, zanyato = false;
async function nomera() {
  if (!itog || !k.getSource('o') || !k.hasImage('i-v')) return; if (zanyato) { zanyato = 2; return; }
  const z = k.getZoom(), e = N_oblast(), d = Math.floor(z * 4) / 4; if (z < 9) { if (bylo) { k.getSource('o').setData(fc([])); bylo = null; } return; }
  if (bylo && bylo[4] === d && e[0] >= bylo[0] && e[1] >= bylo[1] && e[2] <= bylo[2] && e[3] <= bylo[3]) return;
  const dx = (e[2] - e[0]) * .3, dy = (e[3] - e[1]) * .3, o = [e[0] - dx, e[1] - dy, e[2] + dx, e[3] + dy, d]; zanyato = true; const r = await spros('vOkne', ...o.slice(0, 4), d); bylo = o;
  k.getSource('o').setData(fc(r.o.map(x => to([x[0], x[1]], { n: x[2], g: x[3], r: x[4], t: x[5], a: x[6], x: x[7], y: x[8], moe: x[9], np: x[10] }))));
  k.getSource('e').setData(fc(r.p.map(x => to([x[0], x[1]], { n: x[2] || '·', kv: x[3], i: x[4] })))); k.getSource('c').setData(fc(r.k.map(x => to([x[0], x[1]], { v: x[2] }))));
  const esh = zanyato === 2; zanyato = false; if (esh) nomera();
}
const N_oblast = () => { if (window.N && N.li) { const [x, y] = N.mesto, r = .011; return [x - r * 1.7, y - r, x + r * 1.7, y + r]; } const b = k.getBounds(); return [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()]; };
k.on('moveend', nomera); for (const q of ['dragstart', 'zoomstart']) k.on(q, e => { if (e.originalEvent) document.body.classList.add('dv'); }); k.on('load', async () => { await znaki(k); nomera(); });
// точки и маршрут
function postavit(q, r, hod = true) {
  T[q] = r; $('#' + q).value = r ? r.im + (r.pn ? '' : r.vid === 'dom' || r.vid === 'ulica' ? ', ' + r.gde.split(',')[0].replace(/^(г|рп|с|п|д)\.\s/, '') : '') : ''; $(`[data-x=${q}]`).hidden = !r; M[q]?.remove(); M[q] = null; VAR.splice(0).forEach(m => m.remove());
  if (r && r.q < 3) {   // место дома неизвестно: метки нет, пока человек сам не покажет дом
    const e = document.createElement('div'); e.className = 'mk m' + q; M[q] = new maplibregl.Marker({ element: e, draggable: true }).setLngLat(r.t).addTo(k);
    M[q].on('dragend', async () => { const p = M[q].getLngLat(), t = [p.lng, p.lat]; postavit(q, (r.q > 1 || r.sam) && Math.hypot((t[0] - r.t[0]) * .575, t[1] - r.t[1]) < .03 ? { ...r, t, q: 1, sam: 1 } : await tochka(p), false); }); }
  podezd(q);
  const nd = nado(); if (nd) for (const t of T[nd].vse || []) { const e = document.createElement('button'); e.className = 'mv'; e.type = 'button'; e.textContent = 'Этот дом'; e.onclick = v => { v.stopPropagation(); postavit(nd, { ...T[nd], t, q: 1, sam: 1, vse: null }); }; VAR.push(new maplibregl.Marker({ element: e, anchor: 'bottom', offset: [0, -16] }).setLngLat(t).addTo(k)); }
  document.body.classList.toggle('nd', !!nd); $('#pk').hidden = !nd;
  $('#n').hidden = !!(T.A || T.B); marsh(hod); if (hod && r && !nd && !(T.A && T.B)) k.flyTo({ center: r.t, zoom: r.q === 4 ? 13 : r.q > 2 ? 15.5 : 16.5, padding: otstup() });
}
// у дома известны подъезды: даём выбрать, машина приедет к нужному
function podezd(q) {
  const r = T[q], e = $('#pd'); if (!r || !r.pod || r.pod.length < 2) { if (!r || e.dataset.q === q || !T[e.dataset.q]?.pod) { e.hidden = true; e.dataset.q = ''; } const d = q === 'A' ? 'B' : 'A'; if (e.hidden && T[d]?.pod?.length > 1 && !T[d].pn) podezd(d); return; }
  e.dataset.q = q; e.hidden = false; e.replaceChildren(el('span', '', (q === 'A' ? 'Забрать' : 'Высадить') + ' у подъезда'));
  for (const p of r.pod) { const b = el('button', '', p[2] || 'кв. ' + p[3]); b.type = 'button'; b.setAttribute('aria-pressed', r.t[0] === p[1] && r.t[1] === p[0]); if (p[3]) b.title = 'кв. ' + p[3].replace(/[;,]/g, ', '); b.onclick = () => { const o = r.osn || r.im; postavit(q, { ...r, t: [p[1], p[0]], q: 1, im: o + ', подъезд ' + (p[2] || p[3]), osn: o, pn: p[2] || p[3] }); }; e.append(b); }
}
const VAR = [], nado = () => T.A?.q > 2 ? 'A' : T.B?.q > 2 ? 'B' : '';   // чей дом ещё не показан
const otstup = () => uzko() ? { top: $('#p').offsetHeight + 40, bottom: 50, left: 36, right: 36 } : { top: 60, bottom: 60, left: 430, right: 70 };
const tochka = async p => { const r = await spros('blizhajshij', p.lng, p.lat); return r ? { ...r, t: [p.lng, p.lat], q: 1 } : { vid: 'tochka', im: 'Точка на карте', gde: p.lat.toFixed(5) + ', ' + p.lng.toFixed(5), q: 1, t: [p.lng, p.lat] }; };
let nm = 0; async function marsh(hod) {
  const n = ++nm; window.PUT = null; $('#ed').hidden = !T.A; const ne = nado(); $('#m').classList.toggle('nt', !!ne); if (!ne && (!T.A || !T.B)) { const b = !!T.B; $('#m').hidden = !b; $('#go').hidden = false; if (b) { $('#km').textContent = $('#mi').textContent = $('#pr').textContent = ''; $('#ch').textContent = 'Укажите, откуда, или поезжайте от места, где вы сейчас'; } k.getSource('m')?.setData(fc([])); return; }
  if (ne) {   // место дома неизвестно: без дома заказа нет
    $('#m').hidden = false; $('#go').hidden = true; $('#km').textContent = 'Покажите дом на карте'; $('#mi').textContent = ''; const d = '«' + T[ne].im + '»'; $('#ch').textContent = (T[ne].q === 6 ? 'С адресом ' + d + ' на карте больше одного дома. Нажмите на нужный' : (T[ne].q === 4 ? 'Где стоит ' + d + ', база не знает, показан только посёлок. Нажмите на нужный дом' : T[ne].q === 3 ? 'База знает улицу, но не место дома ' + d + '. Нажмите на нужный дом' : 'Где стоит ' + d + ', база знает только примерно. Нажмите на нужный дом')) + ', без этого заказать нельзя.'; $('#pr').textContent = ''; k.getSource('m')?.setData(fc([]));
    if (T[ne].vse) { const b = new maplibregl.LngLatBounds(); T[ne].vse.forEach(p => b.extend(p)); k.fitBounds(b, { padding: otstup(), maxZoom: 16.5 }); } else k.flyTo({ center: T[ne].t, zoom: T[ne].q === 4 ? 14 : 16, padding: otstup() }); return;
  }
  const r = await spros('put', T.A.t, T.B.t); if (n !== nm) return; $('#m').hidden = false;
  if (!r) { $('#go').hidden = true; $('#km').textContent = 'Проезда нет'; $('#mi').textContent = ''; $('#ch').textContent = 'Между этими точками нет дороги для машины'; $('#pr').textContent = ''; k.getSource('m').setData(fc([])); return; }
  window.PUT = r; $('#go').hidden = false; const mi = Math.max(1, Math.round(r.s / 60)); $('#km').textContent = (r.m < 1000 ? Math.round(r.m / 10) * 10 + ' м' : (r.m / 1000).toFixed(r.m < 99500 ? 1 : 0).replace('.', ',') + ' км'); $('#mi').textContent = mi < 60 ? mi + ' мин' : Math.floor(mi / 60) + ' ч ' + mi % 60 + ' мин';
  $('#ch').textContent = 'Без пробок' + (r.ul.length ? '. Через: ' + r.ul.join(', ').replace(/[«»]/g, '') : ''); $('#pr').textContent = [['A', 'Подача'], ['B', 'Назначение']].filter(x => T[x[0]].q > 1).map(([q, s]) => s + ': ' + TOCH[T[q].q]).join('. ');
  const f = [li('put', r.li)]; if (r.dA > 25) f.push(li('pesh', [T.A.t, r.li[0]])); if (r.dB > 25) f.push(li('pesh', [r.li[r.li.length - 1], T.B.t])); const g = () => k.getSource('m').setData(fc(f)); k.getSource('m') ? g() : k.once('load', g);
  if (hod) { const b = new maplibregl.LngLatBounds(); r.li.forEach(p => b.extend(p)); b.extend(T.A.t); b.extend(T.B.t); setTimeout(() => k.fitBounds(b, { padding: otstup(), maxZoom: 16.5, duration: 700 }), 30); }
}
const TOCH = { 2: 'место по соседним домам', 3: 'место дома неизвестно, точка на улице', 4: 'место улицы неизвестно, точка в посёлке', 5: 'место примерное, по соседним домам', 6: 'два дома с одним адресом' };
// поиск
let pole = null, sp = [], vy = 0, ns = 0;
function spisok(r) { sp = r; vy = 0; const s = $('#s'); s.replaceChildren(); s.hidden = false; if (!r.length) { const l = document.createElement('li'); l.className = 'pu'; l.textContent = 'Ничего не нашлось. Проверьте название или добавьте город'; s.append(l); return; }
  r.forEach((x, i) => { const l = document.createElement('li'), b = document.createElement('b'), g = document.createElement('span'); l.role = 'option'; l.setAttribute('aria-selected', i === 0); b.textContent = x.im; g.textContent = x.gde; if (x.km != null) { const m = document.createElement('i'); m.textContent = x.km < 1 ? Math.max(10, Math.round(x.km * 100) * 10) + ' м' : x.km.toFixed(x.km < 10 ? 1 : 0).replace('.', ',') + ' км'; l.append(m); } g.textContent = x.rub && !x.gde.startsWith(x.rub) ? [x.rub, x.gde].join(', ') : x.gde; l.append(b, g); const p = x.netP ? x.netP + ' на карте нет' : x.netDoma ? 'дома ' + x.netDoma.toUpperCase() + ' в базе нет' : !x.t ? 'точки на карте нет' : x.vid === 'dom' ? { 2: 'место по соседним домам', 3: 'точка на улице', 4: 'точка в посёлке', 5: 'место примерное', 6: 'два дома с одним адресом' }[x.q] : ''; if (p) { const t = document.createElement('span'); t.className = 't'; t.textContent = ' · ' + p; l.append(t); } l.onpointerdown = e => { e.preventDefault(); vybor(i); }; s.append(l); }); }
function vybor(i) { const r = sp[i]; if (!r || !r.t) return; const q = pole; $('#s').hidden = true; postavit(q, r); const d = q === 'A' ? 'B' : 'A'; if (!T[d] && r.q < 3) $('#' + d).focus(); else $('#' + q).blur(); }
for (const q of ['A', 'B']) { const e = $('#' + q); e.oninput = async () => { pole = q; $(`[data-x=${q}]`).hidden = !e.value; const n = ++ns; if (e.value.trim().length < 2) { $('#s').hidden = true; return; } if (!itog) { spisok([]); $('#s').firstChild.textContent = 'Адреса ещё загружаются'; } const r = await spros('iskat', e.value, T[q === 'A' ? 'B' : 'A']?.p, T[q === 'A' ? 'B' : 'A']?.t || k.getCenter().toArray()); if (n === ns) spisok(r); }; e.onfocus = () => { document.body.classList.remove('dv'); pole = q; e.select(); $('#s').hidden = true; }; e.onblur = () => { ns++; $('#s').hidden = true; if (T[q] && !e.value) postavit(q, null); };
  e.onkeydown = v => { if (v.key === 'Enter') { v.preventDefault(); vybor(vy); } else if (v.key === 'Escape') $('#s').hidden = true; else if ((v.key === 'ArrowDown' || v.key === 'ArrowUp') && sp.length) { v.preventDefault(); vy = (vy + (v.key === 'ArrowDown' ? 1 : sp.length - 1)) % sp.length; [...$('#s').children].forEach((l, i) => l.setAttribute('aria-selected', i === vy)); } }; }
document.querySelectorAll('.x').forEach(b => b.onclick = () => { $('#' + b.dataset.x).value = ''; postavit(b.dataset.x, null); $('#' + b.dataset.x).focus(); });
$('#ob').onclick = () => { const a = T.A, b = T.B; postavit('A', b, false); postavit('B', a, true); }; $('#f').onsubmit = e => e.preventDefault();
document.querySelectorAll('#ry button').forEach(b => b.onclick = () => { const e = $('#' + (T.A ? 'B' : 'A')); e.focus(); e.value = b.textContent; e.dispatchEvent(new Event('input')); });
document.querySelectorAll('#n [data-a]').forEach(b => b.onclick = async () => { const [x, y] = await Promise.all([spros('iskat', b.dataset.a), spros('iskat', b.dataset.b)]); postavit('A', x[0], false); postavit('B', y[0]); });
const moi = () => { try { return JSON.parse(localStorage.getItem('moi-mesta') || '[]'); } catch { return []; } }, moiPis = x => { try { localStorage.setItem('moi-mesta', JSON.stringify(x)); } catch {} };
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
let okno = null;
k.on('click', async e => {
  if (window.N && N.li) return N.naKartu(e.lngLat); if ($('#s').hidden === false) { $('#s').hidden = true; return; }
  const nq = nado(); if (nq) { const r = T[nq], t = e.lngLat.toArray(); return postavit(nq, Math.hypot((t[0] - r.t[0]) * .575, t[1] - r.t[1]) < .03 ? { ...r, t, q: 1, sam: 1 } : await tochka(e.lngLat), true); }
  const pz = k.getLayer('podK') && k.queryRenderedFeatures([[e.point.x - 9, e.point.y - 9], [e.point.x + 9, e.point.y + 9]], { layers: ['podK'] })[0];
  const f = !pz && k.getLayer('org') && k.queryRenderedFeatures([[e.point.x - 7, e.point.y - 7], [e.point.x + 7, e.point.y + 7]], { layers: ['org'] })[0], m = f && f.properties;
  const r = m ? { vid: 'org', im: m.n, gde: [m.t, m.a, m.np].filter(Boolean).join(', '), q: 1, t: [+m.x, +m.y] } : pz ? await spros('dom', pz.properties.i).then(d => ({ ...d, t: pz.geometry.coordinates.map(x => +x.toFixed(5)), q: 1, osn: d.im, pn: pz.properties.n, im: d.im + ', подъезд ' + pz.properties.n, gde: (pz.properties.kv ? 'кв. ' + pz.properties.kv.replace(/[;,]/g, ', ') + ' · ' : '') + d.gde, mg: d.gde })) : await tochka(e.lngLat), v = el('div', 'pv'), d = el('div'); document.body.classList.add('dv'); v.append(el('b', '', r.im), el('span', '', r.gde), d);
  okno?.remove(); okno = new maplibregl.Popup({ closeButton: false, maxWidth: '300px' }).setLngLat(m ? f.geometry.coordinates : e.lngLat).setDOMContent(v).addTo(k);
  for (const [q, t] of [['A', 'Отсюда'], ['B', 'Сюда']]) { const n = el('button', '', t); n.onclick = () => { okno.remove(); postavit(q, r.mg ? { ...r, gde: r.mg } : r, !!(T.A || T.B)); }; d.append(n); }
  const n = el('button', 'dob', m ? (+m.moe ? 'Убрать место' : '') : 'Добавить место'); if (n.textContent) v.append(n);
  n.onclick = async () => { if (m) { moiPis(moi().filter(x => !(x[0] === m.n && x[3] === r.t[0] && x[4] === r.t[1]))); await spros('ubrat', m.n, ...r.t); okno.remove(); bylo = null; return nomera(); } dobavka(v, e.lngLat, r); };
});
function dobavka(v, p, r) {
  const f = el('form', 'pf'), i = el('input'), s = el('select'), b = el('button', '', 'Сохранить'); i.placeholder = 'Название или адрес'; i.maxLength = 50; i.required = true; i.setAttribute('aria-label', 'Название места'); s.setAttribute('aria-label', 'Что это');
  for (const [g, t] of [['w', 'мойка'], ['z', 'заправка'], ['a', 'автосервис'], ['e', 'кафе'], ['p', 'продукты'], ['m', 'магазин'], ['h', 'аптека'], ['g', 'гостиница'], ['s', 'организация'], ['d', 'дом, участок']]) s.append(new Option(t[0].toUpperCase() + t.slice(1), g + t));
  f.append(i, s, b, el('small', '', 'Здесь место увидите только вы, в своей версии - все.')); v.replaceChildren(el('b', '', 'Новое место'), el('span', '', r.vid === 'dom' ? r.im : ''), f); i.focus();
  f.onsubmit = async q => { q.preventDefault(); const im = i.value.trim(); if (!im) return; const x = [im, s.value.slice(1), s.value[0], +p.lng.toFixed(5), +p.lat.toFixed(5)]; moiPis([...moi(), x]); await spros('dobavit', ...x); okno.remove(); bylo = null; nomera(); };
}
for (const q of ['mouseenter', 'mouseleave']) k.on(q, 'org', () => k.getCanvas().style.cursor = q === 'mouseenter' ? 'pointer' : '');
function vnutri() { const i = itog, r = [['Адресов в базе', ch(i.dom)], ['Точка дома известна', ch(i.tochno)], ['<span class="sr">Дом найден по соседним номерам</span>', ch(i.ryadom)], ['Место примерное, по соседям и кадастру', ch(i.primerno)], ['Есть только улица', ch(i.ulica)], ['Есть только посёлок', ch(i.poselok)], ['Точки нет', ch(i.net)], ['Мест и организаций', ch(i.org)], ['Подъездов с номерами', ch(i.pod)], ['Остановок', ch(i.ost)], ['Камер', ch(i.kam)], ['Адреса и дороги, файлы', '5,8 МБ'], ['Карта, файлы', '108 МБ']]; $('#ot').innerHTML = '<table>' + r.map(x => `<tr><td>${x[0]}</td><td>${x[1]}</td></tr>`).join('') + `</table><p>Коричневый номер поставлен по соседним домам на свободное здание между ними. Проверил на 9 тысячах домов с известным номером: 9 из 10 встают на свой дом. Примерные места на карте не подписаны, приложение просит показать дом.</p><p>Организации собраны из двух открытых баз: OpenStreetMap и Overture Maps (${ch(i.orgn)} добавилось из второй). Полного списка в открытом доступе нет, поэтому недостающее место можно поставить самому: нажмите на карту и выберите «Добавить место».</p><p>Контуры домов: OpenStreetMap и снимки Microsoft, ещё 233 тысячи зданий.</p><p>Маршрут учитывает одностороннее движение, запреты поворотов и закрытые проезды. Пробок нет.</p><p>Адреса: ГАР, 24.12.2026. Карта: 29.12.2026. Поиск и маршрут считаются на вашем устройстве.</p>`; }
