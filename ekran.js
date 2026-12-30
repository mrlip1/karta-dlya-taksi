'use strict';
const $ = s => document.querySelector(s), ch = n => n.toLocaleString('ru-RU'), baza = location.href.replace(/[^/]*([?#].*)?$/, '');
const ch1 = (n, a, b, c) => ch(n) + ' ' + (n % 10 === 1 && n % 100 !== 11 ? a : n % 10 > 1 && n % 10 < 5 && (n % 100 < 10 || n % 100 > 20) ? b : c);
// связь с расчётом
const W = new Worker('dvizhok.js'), zhdut = new Map(); let nz = 0, itog;
const spros = (chto, ...a) => new Promise(r => { zhdut.set(++nz, r); W.postMessage({ id: nz, chto, a }); });
W.onmessage = ({ data: d }) => { if (d.id) { zhdut.get(d.id)?.(d.r); zhdut.delete(d.id); } else if (d.adresa) { itog = d.adresa; vnutri(); nomera(); } else if (d.dorogi) $('#z').hidden = true; else if (d.oshibka) $('#z').textContent = 'Не загрузились данные. Обновите страницу'; };
W.onerror = () => $('#z').textContent = 'Браузер не смог запустить расчёт. Обновите его или откройте в другом';
// карта
if (!document.createElement('canvas').getContext('webgl2') && !document.createElement('canvas').getContext('webgl')) { $('#z').textContent = 'Карте нужна графика WebGL, в этом браузере она выключена'; throw new Error('нет WebGL'); }
maplibregl.addProtocol('pmtiles', new pmtiles.Protocol().tile);
const k = new maplibregl.Map({ container: 'k', style: STIL(baza), center: [82.92, 55.02], zoom: 11, minZoom: 5.5, maxZoom: 19, attributionControl: { compact: true }, dragRotate: false, pitchWithRotate: false });
k.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right'); k.addControl(new maplibregl.GeolocateControl({ positionOptions: { enableHighAccuracy: true } }), 'top-right'); k.touchZoomRotate.disableRotation();
const T = { A: null, B: null }, M = {}; window.k = k; window.T = T;
const fc = f => ({ type: 'FeatureCollection', features: f }), li = (v, c) => ({ type: 'Feature', properties: { v }, geometry: { type: 'LineString', coordinates: c } }), to = (c, p) => ({ type: 'Feature', properties: p, geometry: { type: 'Point', coordinates: c } });
const uzko = () => innerWidth <= 640;
async function nomera() { if (!itog || !k.isStyleLoaded() && !k.getSource('d')) return; const z = k.getZoom(); if (z < 15.5) return; const b = k.getBounds(), r = await spros('vOkne', b.getWest() - .002, b.getSouth() - .001, b.getEast() + .002, b.getNorth() + .001); k.getSource('d').setData(fc(r.d.map(x => to([x[0], x[1]], { n: x[2], q: x[3] })))); k.getSource('o').setData(fc(z > 16.2 ? r.o.map(x => to([x[0], x[1]], { n: x[2] })) : [])); }
k.on('moveend', nomera); k.on('load', nomera);
// точки и маршрут
function postavit(q, r, hod = true) {
  T[q] = r; $('#' + q).value = r ? r.im + (r.vid === 'dom' || r.vid === 'ulica' ? ', ' + r.gde.split(',')[0].replace(/^(г|рп|с|п|д)\.\s/, '') : '') : ''; $(`[data-x=${q}]`).hidden = !r; M[q]?.remove(); M[q] = null;
  if (r) { const e = document.createElement('div'); e.className = 'mk m' + q; M[q] = new maplibregl.Marker({ element: e, draggable: true }).setLngLat(r.t).addTo(k); M[q].on('dragend', async () => { const p = M[q].getLngLat(); postavit(q, await tochka(p), false); }); }
  $('#n').hidden = !!(T.A || T.B); marsh(hod); if (hod && r && !(T.A && T.B)) k.flyTo({ center: r.t, zoom: r.q === 4 ? 13 : r.q === 3 ? 15 : 16.5, padding: otstup() });
}
const otstup = () => uzko() ? { top: $('#p').offsetHeight + 40, bottom: 50, left: 36, right: 36 } : { top: 60, bottom: 60, left: 430, right: 70 };
const tochka = async p => { const r = await spros('blizhajshij', p.lng, p.lat); return r ? { ...r, t: [p.lng, p.lat], q: 1 } : { vid: 'tochka', im: 'Точка на карте', gde: p.lat.toFixed(5) + ', ' + p.lng.toFixed(5), q: 1, t: [p.lng, p.lat] }; };
let nm = 0; async function marsh(hod) {
  const n = ++nm; if (!T.A || !T.B) { $('#m').hidden = true; k.getSource('m')?.setData(fc([])); return; }
  const r = await spros('put', T.A.t, T.B.t); if (n !== nm) return; $('#m').hidden = false;
  if (!r) { $('#km').textContent = 'Проезда нет'; $('#mi').textContent = ''; $('#ch').textContent = 'Между этими точками нет дороги для машины'; $('#pr').textContent = ''; k.getSource('m').setData(fc([])); return; }
  const mi = Math.max(1, Math.round(r.s / 60)); $('#km').textContent = (r.m < 1000 ? Math.round(r.m / 10) * 10 + ' м' : (r.m / 1000).toFixed(r.m < 99500 ? 1 : 0).replace('.', ',') + ' км'); $('#mi').textContent = mi < 60 ? mi + ' мин' : Math.floor(mi / 60) + ' ч ' + mi % 60 + ' мин';
  $('#ch').textContent = 'Без пробок' + (r.ul.length ? '. Через: ' + r.ul.join(', ').replace(/[«»]/g, '') : ''); $('#pr').textContent = [['A', 'Подача'], ['B', 'Назначение']].filter(x => T[x[0]].q > 1).map(([q, s]) => s + ': ' + TOCH[T[q].q]).join('. ');
  const f = [li('put', r.li)]; if (r.dA > 25) f.push(li('pesh', [T.A.t, r.li[0]])); if (r.dB > 25) f.push(li('pesh', [r.li[r.li.length - 1], T.B.t])); const g = () => k.getSource('m').setData(fc(f)); k.getSource('m') ? g() : k.once('load', g);
  if (hod) { const b = new maplibregl.LngLatBounds(); r.li.forEach(p => b.extend(p)); b.extend(T.A.t); b.extend(T.B.t); setTimeout(() => k.fitBounds(b, { padding: otstup(), maxZoom: 16.5, duration: 700 }), 30); }
}
const TOCH = { 2: 'место по соседним домам', 3: 'дом не найден, точка на улице', 4: 'улица не найдена, точка в центре посёлка' };
// поиск
let pole = null, sp = [], vy = 0, ns = 0;
function spisok(r) { sp = r; vy = 0; const s = $('#s'); s.replaceChildren(); s.hidden = false; if (!r.length) { const l = document.createElement('li'); l.className = 'pu'; l.textContent = 'Ничего не нашлось. Проверьте название или добавьте город'; s.append(l); return; }
  r.forEach((x, i) => { const l = document.createElement('li'), b = document.createElement('b'), g = document.createElement('span'); l.role = 'option'; l.setAttribute('aria-selected', i === 0); b.textContent = x.im; g.textContent = x.gde; l.append(b, g); const p = x.netDoma ? 'дома ' + x.netDoma.toUpperCase() + ' в базе нет' : !x.t ? 'точки на карте нет' : x.vid === 'dom' ? { 2: 'место по соседним домам', 3: 'точка на улице', 4: 'точка в посёлке' }[x.q] : ''; if (p) { const t = document.createElement('span'); t.className = 't'; t.textContent = ' · ' + p; l.append(t); } l.onpointerdown = e => { e.preventDefault(); vybor(i); }; s.append(l); }); }
function vybor(i) { const r = sp[i]; if (!r || !r.t) return; const q = pole; $('#s').hidden = true; postavit(q, r); const d = q === 'A' ? 'B' : 'A'; if (!T[d]) $('#' + d).focus(); else $('#' + q).blur(); }
for (const q of ['A', 'B']) { const e = $('#' + q); e.oninput = async () => { pole = q; $(`[data-x=${q}]`).hidden = !e.value; const n = ++ns; if (e.value.trim().length < 2) { $('#s').hidden = true; return; } if (!itog) { spisok([]); $('#s').firstChild.textContent = 'Адреса ещё загружаются'; } const r = await spros('iskat', e.value, T[q === 'A' ? 'B' : 'A']?.p); if (n === ns) spisok(r); }; e.onfocus = () => { pole = q; e.select(); $('#s').hidden = true; }; e.onblur = () => { ns++; $('#s').hidden = true; if (T[q] && !e.value) postavit(q, null); };
  e.onkeydown = v => { if (v.key === 'Enter') { v.preventDefault(); vybor(vy); } else if (v.key === 'Escape') $('#s').hidden = true; else if ((v.key === 'ArrowDown' || v.key === 'ArrowUp') && sp.length) { v.preventDefault(); vy = (vy + (v.key === 'ArrowDown' ? 1 : sp.length - 1)) % sp.length; [...$('#s').children].forEach((l, i) => l.setAttribute('aria-selected', i === vy)); } }; }
document.querySelectorAll('.x').forEach(b => b.onclick = () => { $('#' + b.dataset.x).value = ''; postavit(b.dataset.x, null); $('#' + b.dataset.x).focus(); });
$('#ob').onclick = () => { const a = T.A, b = T.B; postavit('A', b, false); postavit('B', a, true); }; $('#f').onsubmit = e => e.preventDefault();
document.querySelectorAll('#n button').forEach(b => b.onclick = async () => { const [x, y] = await Promise.all([spros('iskat', b.dataset.a), spros('iskat', b.dataset.b)]); postavit('A', x[0], false); postavit('B', y[0]); });
k.on('click', async e => { if ($('#s').hidden === false) { $('#s').hidden = true; return; } const r = await tochka(e.lngLat), v = document.createElement('div'); v.className = 'pv'; const b = document.createElement('b'), s = document.createElement('span'), d = document.createElement('div'); b.textContent = r.im; s.textContent = r.gde; v.append(b, s, d); const o = new maplibregl.Popup({ closeButton: false, maxWidth: '290px' }).setLngLat(e.lngLat).setDOMContent(v).addTo(k); for (const [q, t] of [['A', 'Отсюда'], ['B', 'Сюда']]) { const n = document.createElement('button'); n.textContent = t; n.onclick = () => { o.remove(); postavit(q, r, !!(T.A || T.B)); }; d.append(n); } });
function vnutri() { const i = itog, r = [['Адресов в базе', ch(i.dom)], ['Точка дома известна', ch(i.tochno)], ['<span class="sr">Место по соседним номерам</span>', ch(i.ryadom)], ['Есть только улица', ch(i.ulica)], ['Есть только посёлок', ch(i.poselok)], ['Точки нет', ch(i.net)], ['Организаций', ch(i.org)], ['Адреса и дороги, файл', '5,6 МБ'], ['Карта, файл', '93 МБ']]; $('#ot').innerHTML = '<table>' + r.map(x => `<tr><td>${x[0]}</td><td>${x[1]}</td></tr>`).join('') + `</table><p>Место по соседним номерам проверил на ${ch(i.nprov)} известных домах: у половины ошибка меньше ${i.med} м, у 90 % меньше ${i.p90} м. На карте такие номера коричневые.</p><p>Маршрут учитывает одностороннее движение, запреты поворотов и закрытые проезды из OpenStreetMap. Пробок нет.</p><p>Адреса: ГАР, 24.12.2026. Карта: OpenStreetMap, 29.12.2026. Поиск и маршрут считаются на вашем устройстве.</p>`; }
