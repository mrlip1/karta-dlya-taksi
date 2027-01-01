// Поездка по маршруту: машина, подсказки поворотов, голос, новый путь при съезде. Показ на экране и настоящая езда по GPS.
'use strict';
const STR = {
  pryamo: '<path d="M16 27V6M8 14l8-8 8 8"/>', pravo: '<path d="M10 27V16a5 5 0 0 1 5-5h9M18 5l6 6-6 6"/>', pravee: '<path d="M12 27v-8L22 8M13.5 7H23v9.5"/>',
  razv: '<path d="M22 27V13a6.5 6.5 0 0 0-13 0v8M4 16l5 5 5-5"/>', krug: '<path d="M16 28v-6"/><circle cx="16" cy="15" r="6.5"/><path d="M20.8 10.4L26 5M20 5h6v6"/>', finish: '<path d="M8 28V5h16v11H8M8 10.5h16M13.3 5v11M18.6 5v11"/>',
};
const SLOVO = { levo: 'Налево', pravo: 'Направо', levee: 'Держитесь левее', pravee: 'Держитесь правее', razv: 'Разворот', krug: 'По кругу', finish: 'Приехали' };
const RECH = { levo: 'поверните налево', pravo: 'поверните направо', levee: 'держитесь левее', pravee: 'держитесь правее', razv: 'развернитесь', finish: 'вы приедете' };
const SEZD = ['', 'первый', 'второй', 'третий', 'четвёртый', 'пятый', 'шестой', 'седьмой'];
const V_POV = { levo: 7, pravo: 6, levee: 13, pravee: 13, razv: 4, krug: 7, finish: 1.2 };
const KG = 111200, KC = Math.cos(55 * Math.PI / 180), dist = (a, b) => Math.hypot((a[0] - b[0]) * KC, a[1] - b[1]) * KG, povr = a => ((a + 540) % 360 + 360) % 360 - 180;
const metry = m => m >= 1000 ? (m / 1000).toFixed(m < 9950 ? 1 : 0).replace('.', ',') + ' км' : (m >= 300 ? Math.round(m / 50) * 50 : Math.max(0, Math.round(m / 10) * 10)) + ' м';

const N = window.N = { li: null, mesto: [0, 0], x: 1, zv: true };
const marker = (() => { const e = document.createElement('div'); e.className = 'car'; e.innerHTML = '<svg viewBox="0 0 48 48" width="48" height="48"><circle cx="24" cy="24" r="22" fill="#2f5bea" fill-opacity=".16"/><path d="M24 6l13 33-13-7-13 7z" fill="#2f5bea" stroke="#fff" stroke-width="3" stroke-linejoin="round"/></svg>'; return new maplibregl.Marker({ element: e, rotationAlignment: 'map', pitchAlignment: 'map' }); })();

// линия пути: расстояние до каждой точки и доля для серого хвоста
function prinyat(r) {
  N.li = r.li; N.sk = r.sk; N.cu = [0]; N.cm = [0]; const Y = l => Math.log(Math.tan(Math.PI / 4 + l * Math.PI / 360)) * 180 / Math.PI;
  for (let i = 1; i < r.li.length; i++) { const a = r.li[i - 1], b = r.li[i]; N.cu.push(N.cu[i - 1] + dist(a, b)); N.cm.push(N.cm[i - 1] + Math.hypot(b[0] - a[0], Y(b[1]) - Y(a[1]))); }
  N.L = N.cu[N.cu.length - 1]; N.kv = r.s / Math.max(1, vremya(0)); N.mn = r.mn.map(([i, t, u, n]) => ({ d: N.cu[i], t, u, n })); N.mn.push({ d: N.L, t: 'finish', u: T.B ? T.B.im : '' });
  N.s = 0; N.sg = 0; N.skazano = {}; N.mesto = r.li[0]; N.kam = []; kamery(r.li);
}
function vremya(s) { let t = 0; for (let i = N.li.length - 1; i > 0 && N.cu[i] > s; i--) t += (N.cu[i] - Math.max(s, N.cu[i - 1])) / (N.sk[i] || 8); return t; }
function gde(s) { s = Math.max(0, Math.min(N.L, s)); let a = 0, b = N.cu.length - 1; while (a < b - 1) { const c = (a + b) >> 1; if (N.cu[c] <= s) a = c; else b = c; } const d = N.cu[b] - N.cu[a], t = d ? (s - N.cu[a]) / d : 0; return { i: b, p: [N.li[a][0] + (N.li[b][0] - N.li[a][0]) * t, N.li[a][1] + (N.li[b][1] - N.li[a][1]) * t], m: N.cm[a] + (N.cm[b] - N.cm[a]) * t }; }
function kurs() { const a = gde(N.s - 5).p, b = gde(N.s + 11).p; return dist(a, b) < 1 ? N.kr : Math.atan2((b[0] - a[0]) * KC, b[1] - a[1]) * 180 / Math.PI; }
// камеры у самой дороги, по ходу
let KAM = null; async function kamery(li) {
  KAM ||= await spros('kamery'); if (N.li !== li) return; const o = [];
  for (const [x, y, v] of KAM) { let bd = 22, bs = -1; for (let i = 1; i < li.length; i++) { const a = li[i - 1], b = li[i]; if (Math.abs(a[1] - y) > .02 && Math.abs(b[1] - y) > .02) continue; const p = (b[0] - a[0]) * KC, q = b[1] - a[1], l = p * p + q * q, t = l ? Math.max(0, Math.min(1, ((x - a[0]) * KC * p + (y - a[1]) * q) / l)) : 0, d = dist([x, y], [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); if (d < bd) { bd = d; bs = N.cu[i - 1] + (N.cu[i] - N.cu[i - 1]) * t; } } if (bs >= 0) o.push({ d: bs, v }); }
  N.kam = o.sort((a, b) => a.d - b.d).filter((q, i, w) => !i || q.d - w[i - 1].d > 60);
}
const dalshe = () => N.mn.find(x => x.d > N.s - 4) || N.mn[N.mn.length - 1];

function skazat(t) { if (!N.zv || !('speechSynthesis' in window)) return; speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = 'ru-RU'; const g = speechSynthesis.getVoices().find(v => /^ru/i.test(v.lang)); if (g) u.voice = g; speechSynthesis.speak(u); }
const fraza = m => m.t === 'krug' ? 'на кругу ' + (SEZD[m.n] || m.n + '-й') + ' съезд' : RECH[m.t];
function podskazki(v) {
  const m = dalshe(), d = m.d - N.s, kl = Math.round(m.d), b = N.skazano[kl] || 0;
  $('#ns').innerHTML = `<svg viewBox="0 0 32 32" class="${/^lev/.test(m.t) ? 'zerk' : ''}">${STR[{ levo: 'pravo', levee: 'pravee' }[m.t] || m.t]}</svg>`; $('#nd').textContent = metry(d);
  $('#nu').textContent = (m.t === 'krug' ? `По кругу, ${m.n}-й съезд` : m.t === 'finish' ? 'До места' : SLOVO[m.t]) + (m.u ? ', ' + m.u.replace(/[«»]/g, '') : '');
  if (b < 1 && d > 150 && d < Math.max(320, v * 15 * N.x)) { N.skazano[kl] = 1; skazat('Через ' + (d >= 950 ? 'один километр' : Math.round(d / 50) * 50 + ' метров') + ' ' + fraza(m)); }
  else if (b < 2 && d < Math.max(32, v * 3.6 * N.x)) { N.skazano[kl] = 2; skazat(m.t === 'finish' ? 'Вы на месте' : fraza(m)[0].toUpperCase() + fraza(m).slice(1)); }
  const c = N.kam.find(q => q.d > N.s - 3), dk = c ? c.d - N.s : 1e9, kk = $('#kk'); kk.hidden = dk > Math.max(400, v * 20); if (!kk.hidden) { const nv = $('#nv'); kk.style.top = nv.offsetTop + nv.offsetHeight + 8 + 'px'; kk.querySelector('b').textContent = c.v || '!'; kk.querySelector('span').textContent = 'камера, ' + metry(Math.max(0, dk)); if (!c.s && dk < Math.max(300, v * 14 * N.x)) { c.s = 1; if (b > 0 || d > 250) skazat('Впереди камера' + (c.v ? ', ' + c.v : '')); } }
  const t = vremya(N.s) * N.kv, mi = Math.max(1, Math.round(t / 60)), pr = new Date(Date.now() + t * 1000); $('#nm').textContent = mi < 60 ? mi + ' мин' : Math.floor(mi / 60) + ' ч ' + mi % 60 + ' мин';
  $('#nk').textContent = metry(N.L - N.s) + ', в ' + pr.getHours() + ':' + String(pr.getMinutes()).padStart(2, '0'); $('#sk b').textContent = Math.round(v * 3.6);
}
function pokaz() {
  const g = gde(N.s); N.mesto = g.p; N.kr = kurs(); marker.setLngLat(g.p).setRotation(N.kr);
  const f = Math.max(0, Math.min(1, g.m / (N.cm[N.cm.length - 1] || 1))); k.setPaintProperty('put', 'line-gradient', ['step', ['line-progress'], '#aab3c6', Math.max(1e-6, f), '#2f5bea']);
}
function kamera(dt, srazu) {
  const h = innerHeight, d = povr(N.kr - N.kk); N.kk = srazu ? N.kr : N.kk + d * (1 - Math.exp(-dt * (N.x > 1 ? 3.4 : 2.1))); const m = dalshe(), zz = (m.d - N.s > 700 ? 16.4 : 17.1) - (innerWidth < 640 ? .3 : 0); N.zz = srazu ? zz : N.zz + (zz - N.zz) * (1 - Math.exp(-dt * .9));
  return { center: N.mesto, bearing: N.kk, pitch: 56, zoom: N.zz, padding: { top: h * .38, bottom: 0, left: innerWidth > 900 ? 120 : 0, right: 0 } };
}
let kadr = 0, t0 = 0, tp = 0;
function shag(t) {
  if (!N.li) return; kadr = requestAnimationFrame(shag); const dr = Math.min(.1, (t - t0) / 1000), dt = dr * (N.gps ? 1 : N.x); t0 = t;
  if (N.gps) { N.v += ((N.vg || 0) - N.v) * Math.min(1, dr * 2); N.sg += N.v * dr; N.s += (Math.min(N.L, N.sg) - N.s) * Math.min(1, dr * 3); }
  else { const m = dalshe(), i = gde(N.s).i, d = Math.max(0, m.d - N.s), c = Math.min(N.sk[i] || 8, Math.sqrt(V_POV[m.t] ** 2 + 2 * 1.9 * d)); N.v += Math.max(-4.5 * dt, Math.min(1.9 * dt, c - N.v)); N.v = Math.max(.8, N.v); N.s = Math.min(N.L, N.s + N.v * dt); }
  pokaz(); if (!N.svob && !N.pod) k.jumpTo(kamera(dr));
  if (t - tp > 180) { tp = t; podskazki(N.v); if (N.li && N.s >= N.L - 1.5 && !N.gps) priehali(); nomera(); }
}
function priehali() { $('#nd').textContent = 'Приехали'; $('#nu').textContent = T.B ? T.B.im : ''; $('#sk b').textContent = 0; cancelAnimationFrame(kadr); N.konec = setTimeout(stop, 4500); }
function nachat(r, gps) {
  clearTimeout(N.konec); cancelAnimationFrame(kadr); prinyat(r); Object.assign(N, { gps, v: 0, vg: 0, svob: false, mimo: 0 }); N.kr = kurs(); N.kk = N.kr; risovat(r);
  document.body.classList.add('edet'); $('#nv').hidden = $('#nn').hidden = false; $('#nb').hidden = true; $('#nx').hidden = gps; okno?.remove(); for (const q in M) M[q]?.getElement().style.setProperty('display', q === 'A' ? 'none' : ''); marker.setLngLat(N.mesto).addTo(k); k.setLayoutProperty('doma3', 'visibility', 'visible'); pokaz(); podskazki(0);
  N.pod = true; k.easeTo({ ...kamera(0, true), duration: 1400, essential: true }); setTimeout(() => N.pod = false, 1420); t0 = performance.now(); tp = 0; kadr = requestAnimationFrame(shag); navigator.wakeLock?.request('screen').then(w => N.wl = w).catch(() => {});
}
function risovat(r) { k.getSource('m').setData(fc([li('put', r.li)])); }
function stop() {
  clearTimeout(N.konec); cancelAnimationFrame(kadr); if (N.sl != null) navigator.geolocation.clearWatch(N.sl); N.sl = null; N.li = null; N.gps = false; N.wl?.release?.().catch(() => {}); N.wl = null; window.speechSynthesis?.cancel(); marker.remove(); document.body.classList.remove('edet');
  $('#nv').hidden = $('#nn').hidden = $('#nb').hidden = $('#kk').hidden = true; k.setPaintProperty('put', 'line-gradient', undefined); k.setLayoutProperty('doma3', 'visibility', 'none'); for (const q in M) M[q]?.getElement().style.removeProperty('display');
  k.easeTo({ pitch: 0, bearing: 0, padding: { top: 0, bottom: 0, left: 0, right: 0 }, duration: 600 }); setTimeout(() => marsh(true), 650);
}
let tz = 0; const soob = (t, ms = 3200) => { clearTimeout(tz); $('#z').textContent = t; $('#z').hidden = false; tz = setTimeout(() => $('#z').hidden = true, ms); };
// машина оказалась не на маршруте: считаем путь оттуда, где она сейчас
async function zanovo(p) { const r = await spros('put', p, T.B.t); if (!N.li) return; if (!r || r.m < 5) return soob('Отсюда проезда нет'); const g = N.gps, kk = N.kk, zz = N.zz; clearTimeout(N.konec); cancelAnimationFrame(kadr); prinyat(r); Object.assign(N, { gps: g, v: 4, kr: kurs(), kk, zz, mimo: 0, svob: false }); $('#nb').hidden = true; risovat(r); skazat('Маршрут перестроен'); soob('Машина съехала с маршрута, путь построен заново'); t0 = performance.now(); kadr = requestAnimationFrame(shag); }
N.naKartu = p => { if (!N.gps) zanovo([p.lng, p.lat]); };

// езда по GPS: положение телефона прижимаем к линии пути
function poGps() {
  if (!navigator.geolocation) return soob('Браузер не отдаёт местоположение'); let pervy = true; soob('Ищу, где вы', 15000);
  const ok = async q => {
    const p = [q.coords.longitude, q.coords.latitude], v = q.coords.speed;
    if (pervy) { pervy = false; const r = await spros('put', p, T.B.t); if (!r || r.dA > 3000) { navigator.geolocation.clearWatch(N.sl); N.sl = null; return soob('Вы далеко от дорог Новосибирской области. Посмотрите показ поездки', 5000); } $('#z').hidden = true; nachat(r, true); N.vg = v || 0; return; }
    if (!N.li) return; let bd = 1e9, bs = N.s;
    for (let i = 1; i < N.li.length; i++) { if (N.cu[i] < N.s - 150) continue; if (N.cu[i - 1] > N.s + 2500 && bd < 60) break; const a = N.li[i - 1], b = N.li[i], x = (b[0] - a[0]) * KC, y = b[1] - a[1], l = x * x + y * y, t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * KC * x + (p[1] - a[1]) * y) / l)) : 0, d = dist(p, [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); if (d < bd - 1) { bd = d; bs = N.cu[i - 1] + (N.cu[i] - N.cu[i - 1]) * t; } }
    if (bd < 32 + Math.min(40, q.coords.accuracy || 0)) { N.mimo = 0; N.sg = bs; N.vg = v != null && v >= 0 ? v : N.pt ? Math.min(40, dist(N.pt, p) / Math.max(.5, (q.timestamp - N.ptt) / 1000)) : 0; if (N.L - bs < 25) { podskazki(0); priehali(); } } else if (++N.mimo >= 2) { N.mimo = 0; zanovo(p); }
    N.pt = p; N.ptt = q.timestamp;
  };
  N.sl = navigator.geolocation.watchPosition(ok, e => { if (pervy) { navigator.geolocation.clearWatch(N.sl); N.sl = null; soob(e.code === 1 ? 'Разрешите браузеру доступ к местоположению' : 'Телефон пока не определил место. Попробуйте на улице', 5000); } }, { enableHighAccuracy: true, maximumAge: 1000, timeout: 20000 });
}
$('#ed').onclick = () => { if (window.PUT) nachat(window.PUT, false); }; $('#gps').onclick = poGps; $('#nc').onclick = stop;
$('#nx').onclick = () => { N.x = N.x === 1 ? 3 : N.x === 3 ? 8 : 1; $('#nx').textContent = '×' + N.x; };
$('#ng').onclick = () => { N.zv = !N.zv; $('#ng').setAttribute('aria-pressed', N.zv); if (!N.zv) window.speechSynthesis?.cancel(); };
for (const q of ['dragstart', 'wheel', 'touchstart']) k.on(q, e => { if (!N.li || q === 'touchstart' && e.points?.length < 2) return; N.svob = true; $('#nb').hidden = false; clearTimeout(N.vz); N.vz = setTimeout(vernut, 9000); });
function vernut() { clearTimeout(N.vz); $('#nb').hidden = true; if (!N.li || !N.svob) return; N.svob = false; N.pod = true; k.easeTo({ ...kamera(0, true), duration: 700, essential: true }); setTimeout(() => N.pod = false, 720); }
$('#nb').onclick = vernut; addEventListener('keydown', e => { if (e.key === 'Escape' && N.li) stop(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && N.li) { t0 = performance.now(); navigator.wakeLock?.request('screen').then(w => N.wl = w).catch(() => {}); } });
