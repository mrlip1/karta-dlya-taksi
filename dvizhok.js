// Поиск адреса, ближайший дом и маршрут. Всё считается здесь, без обращений к чужим сервисам.
'use strict';
const F = 1e5, COS = Math.cos(55 * Math.PI / 180), M = 111200;
let A, G, gotov = false;
const V_BRAUZERE = typeof self !== 'undefined' && typeof WorkerGlobalScope !== 'undefined';

async function raspakovat(url, shag) {
  const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status);
  const b = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); shag && shag(); return b;
}
const norm = s => s.toLowerCase().replace(/ё/g, 'е');
const slova = s => norm(s).match(/[а-яa-z0-9]+/g) || [];
const TIP = { ул: 'ул', улица: 'ул', пр: 'пр-кт', проспект: 'пр-кт', просп: 'пр-кт', 'пр-кт': 'пр-кт', 'пр-т': 'пр-кт', прт: 'пр-кт', кт: 'пр-кт', 'б-р': 'б-р', 'пр-д': 'проезд', пер: 'пер', переулок: 'пер', ш: 'ш', шоссе: 'ш', пл: 'пл', площадь: 'пл', наб: 'наб', набережная: 'наб', проезд: 'проезд', бульвар: 'б-р', бул: 'б-р', мкр: 'мкр', микрорайон: 'мкр', тупик: 'туп', д: 'дом', дом: 'дом', г: 'г', город: 'г', с: 'с', село: 'с', п: 'п', поселок: 'п', рп: 'рп', область: 'обл', обл: 'обл', новосибирская: 'обл', район: 'р-н', рн: 'р-н', снт: 'тер', днт: 'тер', нст: 'тер', сдт: 'тер', дпк: 'тер', днп: 'тер', тер: 'тер', территория: 'тер', 'кв-л': 'кв-л', квартал: 'кв-л' };

function sobratAdresa(js, bin) {
  const n = js.nom = js.nom.split('|'), N = n.length;
  const xy = new Int32Array(bin, 0, N * 2), q = new Uint8Array(bin, N * 8, N);
  const u = js.ulic; let s = 0;
  for (const x of u) {
    x.s = s; s += x[2]; const m = x[1].match(/^(\S+\.|\S*-\S+|проезд|туп\.)\s+(.+)$/);
    x.tip = m && !/^(\d|[А-ЯЁ])/.test(m[1]) ? m[1].replace('.', '') : ''; x.im = x.tip ? m[2] : x[1];
    x.w = slova(x.im).filter(w => !TIP[w] || x.tip); if (!x.w.length) x.w = slova(x.im);
    if (!x.tip) { const t = slova(x.im).map(w => TIP[w]).find(Boolean); x.t2 = t || ''; } else x.t2 = x.tip;
    x.wt = x[6] ? slova(x[6]).filter(w => !/^(тер|снт|днт|ст|сдт|нст)$/.test(w)) : [];
  }
  for (const p of js.pos) { p.w = slova(p[0].replace(/^\S+\.\s|\s\S+$/, m => /р-н|\.\s/.test(m) ? '' : m)); p.wr = slova(p[1]).filter(w => w !== 'р' && w !== 'н'); }
  for (const o of js.org) { o[0] = o[0].normalize('NFC').replace(/[\uFFFD\p{Extended_Pictographic}]/gu, '').trim(); o.w = slova(o[0]); }
  A = { ...js, xy, q, N }; razvesti();
}
// подъезды с номерами и квартирами, остановки, камеры
function podezdy(j) {
  for (const [i, p] of j.raj || []) if (A.org[i][1] === 'район') A.org[i][2] = p;
  A.pod = new Map(j.dom); A.podT = []; for (const [i, p] of j.dom) for (const q of p) A.podT.push([q[1], q[0], q[2], q[3] || '', i]); A.kam = j.kam.map(([a, b, v]) => [b, a, v]);
  for (const [n, a, b, p] of j.ost) { const o = [n, 'остановка', p, '', a, b, 'q']; o.w = slova(n); o.r = 15.3; o.x = b; o.y = a; A.org.push(o); }
}
const kvEst = (s, n) => s && s.split(/[;,]/).some(q => { const [a, b] = q.split('-').map(Number); return b ? n >= a && n <= b : a === n; });
const poMestu = (r, q) => ({ ...r, t: [q[1], q[0]], q: 1, im: r.im + ', подъезд ' + (q[2] || '?'), osn: r.osn || r.im, pn: q[2] });
// с какого приближения видна организация: сначала то, что ищут чаще
const RANG = { t: 13, z: 13, w: 13.2, h: 13.8, g: 13.8, p: 13.8, a: 14, v: 14.2, o: 14.2, k: 14.2, b: 14.4, e: 14, m: 14.2, s: 14.7, y: 99, d: 13 };
const RANG2 = { 'аэропорт': 9, 'терминал аэропорта': 11, 'вокзал, станция': 12.5, 'метро': 11, 'автовокзал': 12.5, 'торговый центр': 12.6, 'больница': 13.6, 'супермаркет': 13.4, 'театр': 14, 'стадион': 14, 'вуз': 14.2, 'банкомат': 16.2, 'туалет': 15.4 };
function razvesti() {
  const dom = new Set(), kl = (x, y) => Math.round(x / 9) * 1e7 + Math.round(y / 7); for (let i = 0; i < A.N; i++) if (A.q[i] === 1 || A.q[i] === 2 || A.q[i] === 6) dom.add(kl(A.xy[2 * i + 1], A.xy[2 * i]));
  const gr = new Map(); for (const o of A.org) { if (o[1] === 'метро') o[6] = 'M'; o.r = RANG2[o[1]] ?? RANG[o[6]] ?? 15.4; const q = kl(o[5] * F, o[4] * F); if (!gr.has(q)) gr.set(q, []); gr.get(q).push(o); }
  for (const [q, g] of gr) { g.sort((a, b) => a.r - b.r); const u = dom.has(q); g.forEach((o, i) => { if (!u && i === 0) { o.x = o[5]; o.y = o[4]; return; } const n = u ? i : i - 1, kr = Math.floor(n / 6), ug = (n % 6) * 60 + kr * 30 + 90, R = 13 + 11 * kr; o.x = o[5] + Math.cos(ug * Math.PI / 180) * R / (M * COS); o.y = o[4] - Math.sin(ug * Math.PI / 180) * R / M; }); }
}
// своё место, добавленное на карте
function dobavit(im, r, g, lon, lat) { const b = blizhajshij(lon, lat, 90), k = b ? b.p : 0, o = [im, r, k, b ? b.im : '', lat, lon, g]; o.w = slova(im); o.r = 13; o.x = lon; o.y = lat; o.moe = 1; A.org.push(o); return true; }
function ubrat(im, lon, lat) { const i = A.org.findIndex(o => o.moe && o[0] === im && o[5] === lon && o[4] === lat); if (i >= 0) A.org.splice(i, 1); return i >= 0; }
function imyaUl(x) {
  if (!x[1]) return ''; if (!x.tip) return x[1];
  const t = { ул: 'ул.', пер: 'пер.', ш: 'ш.', пл: 'пл.', наб: 'наб.', туп: 'туп.', тер: 'тер.', мкр: 'мкр.' }[x.tip] || x.tip;
  return /(ый|ий|ой|ая|яя|ое|ее)$/i.test(x.im) ? x.im + ' ' + t : t + ' ' + x.im;
}
const mesto = (p, t) => [t && t.replace(/^тер\. /, ''), A.pos[p][0], A.pos[p][1]].filter(Boolean).join(', ');
const chN = s => norm(s).replace(/[\s.,]/g, '').replace(/корпус|корп/g, 'к').replace(/строение|стр/g, 'с');
const nachalo = (w, t) => { let b = 0; for (const x of w) if (x === t) return 2; else if (x.startsWith(t)) b = 1; return b; };

function adresDoma(i, ul) { const x = A.ulic[ul], q = A.q[i]; const t = q === 1 || q === 2 || q > 4 ? [A.xy[2 * i + 1] / F, A.xy[2 * i] / F] : x[3] ? [x[4], x[3]] : null; return { vid: 'dom', im: (imyaUl(x) ? imyaUl(x) + ', ' : '') + A.nom[i], gde: mesto(x[0], x[6]), q: t ? q : 0, t, ...(A.pod?.has(i) && q < 3 && { pod: A.pod.get(i) }), ...(q === 6 && { vse: dvojniki(i, x) }) }; }
// все дома с этим же адресом
function dvojniki(i, x) { const o = []; for (let j = x.s; j < x.s + x[2]; j++) if (A.q[j] === 6 && A.nom[j] === A.nom[i]) o.push([A.xy[2 * j + 1] / F, A.xy[2 * j] / F]); return o; }

const SIN = { автомойка: 'мойка', автомойки: 'мойка', мойки: 'мойка', азс: 'заправка', заправки: 'заправка', бензин: 'заправка', кофе: 'кофейня', отель: 'гостиница', отели: 'гостиница', гостиницы: 'гостиница', аптеки: 'аптека', рестораны: 'ресторан', сто: 'автосервис', шиномонтажка: 'шиномонтаж', тц: 'торговый', трц: 'торговый', роддом: 'родильный', жд: 'вокзал' };
const skm = (a, b) => Math.hypot((a[0] - b[0]) * COS, a[1] - b[1]) * 111.2;
function iskat0(zapros, ryadom, centr, dalshe = true) {
  let s = norm(zapros).replace(/(\d)\s*(корпус|корп\.?|к\.?)\s*(\d)/g, '$1к$3').replace(/(\d)\s*(строение|стр\.?)\s*(\d)/g, '$1с$3').replace(/(\d)\s+([а-д])(?=$|[\s,])/g, '$1$2');
  const vse = s.match(/[а-яa-z0-9]+(?:[\/-][а-яa-z0-9]+)*/g) || []; if (!vse.length) return [];
  const tipy = vse.map(w => TIP[w]).filter(t => t && t !== 'дом'), kl = vse.filter(w => !TIP[w]);
  const cif = kl.map((w, i) => /^\d/.test(w) ? i : -1).filter(i => i >= 0), out = [];
  const varianty = []; if (cif.length) { const i = cif[cif.length - 1]; if (kl.length > 1) varianty.push([kl.filter((_, j) => j !== i), kl[i]]); } varianty.push([kl, '']);
  const bylo = new Set();
  for (const [ts0, dom] of varianty) {
    const ts = ts0.flatMap(w => w.split(/[\/-]/)).filter(w => !/^(й|я|ая|ый|го|ой)$/.test(w)).map(w => w.replace(/^(\d+)(й|я|ая|ый|го|ой)$/, '$1')); if (!ts.length) continue;
    const kand = [];
    A.ulic.forEach((x, k) => {
      const p = A.pos[x[0]]; let b = 0, us = 0, pm = 0;
      for (const t of ts) { const a = nachalo(x.w, t); if (a) { b += a * 3; us++; continue; } const e = nachalo(x.wt, t); if (e) { b += e * 2.8; pm++; continue; } const c = nachalo(p.w, t); if (c) { b += c * 2.5; pm++; continue; } const d = nachalo(p.wr, t); if (d) { b += d; pm++; continue; } return; }
      if (!us && x[1]) return;
      b -= Math.max(0, x.w.length - us) * 1.6; b += Math.log10(p[2] + 1) * 1.9 + Math.log10(x[2] + 1) * .5; if (tipy.includes(x.t2)) b += 2.5; else if (tipy.length && x.tip && x.tip !== 'ул') b -= .8;
      if (ryadom != null && x[0] === ryadom) b += 2; kand.push([b, k]);
    });
    kand.sort((a, b) => b[0] - a[0]);
    for (const [b, k] of kand.slice(0, 60)) {
      const x = A.ulic[k];
      if (dom) {
        const d = chN(dom), t = []; for (let i = x.s; i < x.s + x[2]; i++) { const n = chN(A.nom[i]); if (n === d) t.push([6, i]); else if (n.startsWith(d) && !/\d/.test(n[d.length])) t.push([1.5 - n.length * .1, i]); }
        t.sort((a, b) => b[0] - a[0]); for (const [z, i] of t.slice(0, z6(t) ? 3 : 4)) { const r = adresDoma(i, k); r.b = b + z + (r.q ? 0 : -6) - (r.q === 4 ? 2 : 0); r.p = x[0]; out.push(r); }
      } else if (x[1]) out.push({ vid: 'ulica', im: imyaUl(x), gde: mesto(x[0], x[6]), q: x[3] ? x[5] || 3 : 0, t: x[3] ? [x[4], x[3]] : null, b: b - (x[3] ? 0 : 5) - 1, p: x[0], domov: x[2] });
    }
    if (!dom) {
      A.pos.forEach((p, k) => { if (!p[3]) return; let b = 0; for (const t of ts) { const a = nachalo(p.w, t) * 3 || nachalo(p.wr, t); if (!a) return; b += a; } if (!ts.some(t => nachalo(p.w, t))) return; out.push({ vid: 'mesto', im: p[0], gde: p[1] || 'Новосибирская область', q: 4, t: [p[4], p[3]], b: b + Math.log10(p[2] + 1) * 2.4 - Math.max(0, p.w.length - ts.length), p: k }); });
      const ves = { 'район': 4.6, 'вокзал, станция': 5, 'автовокзал': 5, 'терминал аэропорта': 6, 'аэропорт': 8, 'торговый центр': 4, 'больница': 2, 'вуз': 2, 'театр': 2, 'гостиница': 1.5, 'супермаркет': 0 };
      const vo = vse.flatMap(w => w.split(/[\/-]/)).map(w => SIN[w] || w), ot = []; for (const o of A.org) { let b = 0, ok = true; for (const w of vo) { const a = nachalo(o.w, w) || (norm(o[1]).includes(w) && w.length > 3 ? 1.5 : 0) || (nachalo(A.pos[o[2]].w, w) ? .8 : 0); if (!a) { ok = false; break; } b += a * 3; } if (!ok || !vo.some(w => nachalo(o.w, w) || (norm(o[1]).includes(w) && w.length > 3))) continue; if (centr && vo.every(w => norm(o[1]).includes(w) && w.length > 2)) { ot.push({ vid: 'org', im: o[0], rub: o[1], gde: [o[3], A.pos[o[2]][0]].filter(Boolean).join(', '), q: 1, t: [o[5], o[4]], b: 16 + ((ves[o[1]] || 0) > 3 ? ves[o[1]] * 2 - skm(centr, [o[5], o[4]]) * .25 + (/главн/i.test(o[0]) ? 4 : 0) : -skm(centr, [o[5], o[4]])), p: o[2], km: skm(centr, [o[5], o[4]]) }); continue; } ot.push({ vid: 'org', im: o[0], rub: o[1], gde: [o[1], o[3], A.pos[o[2]][0]].filter(Boolean).join(', '), q: 1, t: [o[5], o[4]], b: b + (ves[o[1]] || 0) + (/главн/i.test(o[0]) ? 3 : 0) + Math.log10(A.pos[o[2]][2] + 1) * 1.2 - Math.max(0, o.w.length - vo.length) * .6 - (cif.length ? 2 : 0) - (centr ? Math.min(9, skm(centr, [o[5], o[4]]) * .45) * ((ves[o[1]] || 0) > 3 ? .15 : 1) : 0), p: o[2], km: centr ? skm(centr, [o[5], o[4]]) : null }); }
      ot.sort((a, b) => b.b - a.b); out.push(...ot.slice(0, 7));
    }
  }
  if (varianty.length > 1 && !out.length && dalshe) { const r = iskat0(varianty[0][0].join(' '), ryadom, centr, false).filter(x => x.vid === 'ulica'); return r.map(x => ({ ...x, netDoma: varianty[0][1] })); }
  out.sort((a, b) => b.b - a.b);
  return out.filter(r => { const k = r.im + '|' + r.gde + (r.vid === 'org' ? r.t : ''); if (bylo.has(k)) return false; bylo.add(k); return true; }).slice(0, 7);
}
// набрали с опечаткой, слитно, без дроби или в чужой раскладке: пробуем понять
const SOKR = [[/^(лдс|лдс сибирь)$/, 'ледовый дворец спорта сибирь'], [/бсмп/, 'больница скорой помощи'], [/^оперный( театр)?$/, 'театр оперы'], [/^гл(авный)? вокзал$/, 'новосибирск главный'], [/^(станция|ст) (?=метро)/, '']];
const KLAV = {}; [...'qwertyuiop[]asdfghjkl;\'zxcvbnm,.`'].forEach((c, i) => KLAV[c] = 'йцукенгшщзхъфывапролджэячсмитьбюё'[i]);
const LAT = [['shch', 'щ'], ['sch', 'щ'], ['zh', 'ж'], ['kh', 'х'], ['ts', 'ц'], ['ch', 'ч'], ['sh', 'ш'], ['yu', 'ю'], ['ya', 'я'], ['yo', 'е'], ['iy', 'ий'], ['ay', 'ай'], ['oy', 'ой'], ['a', 'а'], ['b', 'б'], ['c', 'к'], ['d', 'д'], ['e', 'е'], ['f', 'ф'], ['g', 'г'], ['h', 'х'], ['i', 'и'], ['j', 'й'], ['k', 'к'], ['l', 'л'], ['m', 'м'], ['n', 'н'], ['o', 'о'], ['p', 'п'], ['q', 'к'], ['r', 'р'], ['s', 'с'], ['t', 'т'], ['u', 'у'], ['v', 'в'], ['w', 'в'], ['x', 'кс'], ['y', 'ы'], ['z', 'з']];
let SLOV = null;
function slovar() { const m = new Map(), d = (w, n) => { for (const x of w) if (x.length > 3 && !/\d/.test(x)) m.set(x, (m.get(x) || 0) + n); }; for (const x of A.ulic) { d(x.w, x[2] + 1); d(x.wt, 1); } for (const p of A.pos) d(p.w, p[2] + 1); for (const o of A.org) d(o.w, 3); SLOV = { m, s: [...m.keys()].sort() }; }
function estNachalo(t) { let a = 0, b = SLOV.s.length; while (a < b) { const c = (a + b) >> 1; if (SLOV.s[c] < t) a = c + 1; else b = c; } return a < SLOV.s.length && SLOV.s[a].startsWith(t); }
function rasst(a, b, pr) { if (Math.abs(a.length - b.length) > pr) return 9; let p2 = null, p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const c = [i]; let m = i; for (let j = 1; j <= b.length; j++) { const k = a[i - 1] === b[j - 1] ? 0 : 1; let v = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + k); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, p2[j - 2] + 1); c[j] = v; if (v < m) m = v; } if (m > pr) return 9; p2 = p; p = c; } return p[b.length]; }
function pohozhie(t) { const pr = t.length > 7 ? 2 : 1, r = []; for (const w of SLOV.s) { if (w[0] !== t[0] && w[1] !== t[1] && w[0] !== t[1]) continue; let d = rasst(t, w, pr); if (d > pr && w.length > t.length) d = Math.min(9, rasst(t, w.slice(0, t.length), pr) + .4); if (d <= pr + .4) r.push([d - Math.log10(SLOV.m.get(w) + 1) * .16, w]); } return r.sort((a, b) => a[0] - b[0]).slice(0, 3).map(x => x[1]); }
function ispravit(s) { const w = s.replace(/([а-я])-(?=[а-я])/g, '$1 ').split(' '), i = w.findIndex(x => x.length > 3 && /^[а-я]+$/.test(x) && !TIP[x] && !SIN[x] && !estNachalo(x)); if (i < 0) return []; return pohozhie(w[i]).flatMap(x => { const q = w.with ? w.with(i, x) : w.map((y, j) => j === i ? x : y), t = q.join(' '), d = ispravit(t); return d.length ? d.slice(0, 1) : [t]; }); }
function iskat(zapros, ryadom, centr) {
  let z1 = norm(zapros), pn = '', kv = 0; z1 = z1.replace(/(?:^|[\s,]+)(?:подъезд|подьезд|под|пд)\.?\s*(\d{1,2})(?=$|[\s,])|[\s,]+(\d{1,2})[\s-]*(?:й\s*)?(?:подъезд|подьезд)(?=$|[\s,])/, (_, a, b) => { pn = a || b; return ' '; }).replace(/[\s,]+(?:кв|квартира)\.?\s*(\d{1,4})(?=$|[\s,])/, (_, a) => { kv = +a; return ' '; });
  if (pn || kv) { const r = iskat1(z1, ryadom, centr); return r.map(x => { if (x.vid !== 'dom') return x; const q = x.pod?.find(p => pn ? p[2] === pn : kvEst(p[3], kv)); return q ? poMestu(x, q) : { ...x, netP: pn ? 'подъезда ' + pn : 'квартиры ' + kv }; }); }
  return iskat1(z1, ryadom, centr);
}
function iskat1(zapros, ryadom, centr) {
  let s = norm(zapros).trim().replace(/([а-я]{3,})(\d)/g, '$1 $2').replace(/\s+/g, ' '); for (const [a, b] of SOKR) s = s.replace(a, b);
  const celo = r => r.length && !r[0].netDoma, r0 = iskat0(s, ryadom, centr); if (celo(r0) || s.length < 4) return r0;
  if (!SLOV) slovar();
  const osn = [s]; if (/[a-z]/.test(s)) { osn.push([...s].map(c => KLAV[c] || c).join('')); let t = s; for (const [a, b] of LAT) t = t.replaceAll(a, b); osn.push(t); }
  const chisla = q => [q, q.replace(/(\d)\s+(\d{1,3})$/, '$1/$2'), q.replace(/(\d)\s*к(?:орп\S*)?\s*(\d)/, '$1/$2'), q.replace(/(\d)\/(\d)/, '$1к$2')]; let zap = r0;
  const byl = new Set([s]), prob = q => { q = q.replace(/[^а-яa-z0-9\/ -]/g, ' ').trim(); for (const v of chisla(q)) { if (byl.has(v) || byl.size > 22) continue; byl.add(v); const r = iskat0(v, ryadom, centr); if (celo(r)) return r; if (!zap.length) zap = r; } return null; };
  for (const q of osn) { const r = prob(q); if (r) return r; for (const v of ispravit(q)) { const r = prob(v); if (r) return r; } }
  if (zap.length) return zap;
  const w0 = s.replace(/([а-я])-(?=[а-я])/g, '$1 ').split(' ');      // слово есть в базе, но вместе с остальными не нашлось: пробуем соседнее
  for (let i = 0; i < w0.length; i++) if (w0[i].length > 4 && /^[а-я]+$/.test(w0[i]) && !TIP[w0[i]] && !SIN[w0[i]]) for (const x of pohozhie(w0[i])) if (x !== w0[i]) { const r = prob(w0.map((y, j) => j === i ? x : y).join(' ')); if (r) return r; }
  const w = s.split(' '), lish = w.map((x, i) => [/^(нии|станция|остановка|клиника|терминал|магазин|кафе|центр|здание|напротив|около|возле|рядом|у|на|в|до|от)$/.test(x) ? 0 : x.length, i]).filter(q => !/\d/.test(w[q[1]])).sort((a, b) => a[0] - b[0]);
  if (lish.length > 1) for (const [, i] of lish.slice(0, 3)) { const q = w.filter((_, j) => j !== i); if (!q.some(x => x.length > 3 && !TIP[x])) continue; const r = prob(q.join(' ')); if (r) return r; }
  return zap;
}
const z6 = t => t.length && t[0][0] === 6;

function blizhajshij(lon, lat, pred = 120) {
  let bi = -1, bd = pred * pred; const X = lon * F, Y = lat * F, k = M / F, kc = k * COS, dy0 = pred / k;
  for (let i = 0; i < A.N; i++) { const dy = A.xy[2 * i] - Y; if (dy > dy0 || dy < -dy0 || !A.q[i] || A.q[i] > 2 && A.q[i] < 6) continue; const a = dy * k, b = (A.xy[2 * i + 1] - X) * kc, d = a * a + b * b; if (d < bd) { bd = d; bi = i; } }
  if (bi < 0) return null; const ub = ulDoma(bi); return { ...adresDoma(bi, ub), p: A.ulic[ub][0], m: Math.round(Math.sqrt(bd)) };
}
function ulDoma(i) { let a = 0, b = A.ulic.length - 1; while (a < b) { const c = (a + b + 1) >> 1; if (A.ulic[c].s <= i) a = c; else b = c - 1; } return a; }
function vOkne(z, y, v, s, zum, pred = 0) {
  const d = [], X0 = z * F, X1 = v * F, Y0 = y * F, Y1 = s * F, xy = A.xy, vid = new Set();
  if (pred) for (let i = 0; i < A.N && d.length < pred; i++) { const Y = xy[2 * i]; if (Y < Y0 || Y > Y1) continue; const X = xy[2 * i + 1]; if (X < X0 || X > X1) continue; const q = A.q[i]; if (q !== 1 && q !== 2 && q !== 6) continue; const k = A.nom[i] + '|' + (X >> 3) + '|' + (Y >> 3); if (vid.has(k)) continue; vid.add(k); d.push([X / F, Y / F, A.nom[i], q === 6 ? 1 : q]); }
  const o = []; for (const q of A.org) if (q.r <= zum && q.x > z && q.x < v && q.y > y && q.y < s) o.push([q.x, q.y, q[0], q[6], q.r, q[1], q[3] || '', q[5], q[4], q.moe || 0, A.pos[q[2]][0]]);
  const v4 = (m, f) => (m || []).filter(q => q[0] > z && q[0] < v && q[1] > y && q[1] < s).map(f);
  return { p: zum >= 16.5 ? v4(A.podT, q => [q[0], q[1], q[2], q[3], q[4]]).slice(0, 1500) : [], k: zum >= 12 ? v4(A.kam, q => q) : [], d, o: o.length > 4000 ? o.sort((a, b) => a[4] - b[4]).slice(0, 4000) : o };
}

function sobratDorogi(b) {
  const [U, E, P, Z, T] = new Uint32Array(b, 0, 5); let o = 20; const u4 = n => { const a = new Uint32Array(b, o, n); o += 4 * n; return a; }, i4 = n => { const a = new Int32Array(b, o, n); o += 4 * n; return a; };
  const a = u4(E), v = u4(E), dl = u4(E), vr = u4(E), st = u4(E + 1), x = i4(P).slice(), y = i4(P).slice(), z1 = u4(Z), z2 = u4(Z), im = u4(E), ow = new Int8Array(b, o, E); o += E + (4 - E % 4) % 4;
  const imena = new TextDecoder().decode(new Uint8Array(b, o, T)).trimEnd().split('\n');
  for (let i = 1; i < P; i++) { x[i] += x[i - 1]; y[i] += y[i - 1]; }
  const ux = new Int32Array(U), uy = new Int32Array(U), c = new Uint32Array(U + 1);
  for (let j = 0; j < E; j++) { ux[a[j]] = x[st[j]]; uy[a[j]] = y[st[j]]; ux[v[j]] = x[st[j + 1] - 1]; uy[v[j]] = y[st[j + 1] - 1]; if (ow[j] >= 0) c[a[j] + 1]++; if (ow[j] <= 0) c[v[j] + 1]++; }
  for (let i = 0; i < U; i++) c[i + 1] += c[i]; const s = c.slice(), l = new Uint32Array(c[U]);
  for (let j = 0; j < E; j++) { if (ow[j] >= 0) l[s[a[j]]++] = 2 * j; if (ow[j] <= 0) l[s[v[j]]++] = 2 * j + 1; }
  const zap = new Map(); for (let i = 0; i < Z; i++) { if (!zap.has(z1[i])) zap.set(z1[i], []); zap.get(z1[i]).push(z2[i]); }
  G = { U, E, a, v, dl, vr, st, x, y, im, ow, imena, ux, uy, c, l, zap, g: new Float64Array(2 * E), ot: new Int32Array(2 * E) };
}
const KY = M / F, KX = KY * COS;
function kDoroge(lon, lat) {
  const X = lon * F, Y = lat * F; let bd = Infinity, r = null; const { st, x, y } = G;
  for (let j = 0; j < G.E; j++) for (let i = st[j], e = st[j + 1] - 1; i < e; i++) {
    const ax = (x[i] - X) * KX, ay = (y[i] - Y) * KY; if (ax * ax + ay * ay > 4e6 && bd < 1e5) continue;
    const bx = (x[i + 1] - x[i]) * KX, by = (y[i + 1] - y[i]) * KY, L = bx * bx + by * by, t = L ? Math.max(0, Math.min(1, -(ax * bx + ay * by) / L)) : 0, px = ax + t * bx, py = ay + t * by, d = px * px + py * py;
    if (d < bd) { bd = d; r = { j, i, t }; }
  }
  const { j, i, t } = r; let s = 0, d = 0; for (let k = st[j]; k < st[j + 1] - 1; k++) { const q = Math.hypot((x[k + 1] - x[k]) * KX, (y[k + 1] - y[k]) * KY); if (k < i) d += q; else if (k === i) d += q * t; s += q; }
  r.f = s ? d / s : 0; r.p = [(x[i] + (x[i + 1] - x[i]) * t) / F, (y[i] + (y[i + 1] - y[i]) * t) / F]; r.m = Math.sqrt(bd); return r;
}
function put(A1, B1) {
  const S = kDoroge(...A1), T = kDoroge(...B1), { a, v, vr, dl, ow, c, l, g, ot, ux, uy, zap } = G; g.fill(Infinity); ot.fill(-1);
  const tx = T.p[0] * F, ty = T.p[1] * F, h = n => Math.hypot((ux[n] - tx) * KX, (uy[n] - ty) * KY) / 27.8 * 10;
  let hp = new Float64Array(1 << 16), hs = new Int32Array(1 << 16), n = 0;
  const vn = (p, s) => { if (n + 1 >= hp.length) { const q = new Float64Array(hp.length * 2), w = new Int32Array(hp.length * 2); q.set(hp); w.set(hs); hp = q; hs = w; } let i = n++; while (i) { const k = (i - 1) >> 1; if (hp[k] <= p) break; hp[i] = hp[k]; hs[i] = hs[k]; i = k; } hp[i] = p; hs[i] = s; };
  const iz = () => { const r = hs[0], p = hp[--n], s = hs[n]; let i = 0; for (;;) { let k = 2 * i + 1; if (k >= n) break; if (k + 1 < n && hp[k + 1] < hp[k]) k++; if (hp[k] >= p) break; hp[i] = hp[k]; hs[i] = hs[k]; i = k; } hp[i] = p; hs[i] = s; return r; };
  const kon = s => s & 1 ? a[s >> 1] : v[s >> 1]; let luch = Infinity, posl = -1, kuda = -1, pryamo = 0;
  if (S.j === T.j) { if (T.f >= S.f && ow[S.j] >= 0) { luch = (T.f - S.f) * vr[S.j]; pryamo = 1; } else if (T.f <= S.f && ow[S.j] <= 0) { luch = (S.f - T.f) * vr[S.j]; pryamo = -1; } }
  if (ow[S.j] >= 0) { const s = 2 * S.j; g[s] = (1 - S.f) * vr[S.j]; vn(g[s] + h(v[S.j]), s); } if (ow[S.j] <= 0) { const s = 2 * S.j + 1; g[s] = S.f * vr[S.j]; vn(g[s] + h(a[S.j]), s); }
  const zak = new Uint8Array(2 * G.E); let posm = 0;
  while (n) {
    const p0 = hp[0], s = iz(); if (p0 >= luch) break; if (zak[s]) continue; zak[s] = 1; posm++;
    const u = kon(s), z = zap.get(s), tup = c[u + 1] - c[u] === 1;
    for (let i = c[u]; i < c[u + 1]; i++) {
      const q = l[i]; let sh = 0; if ((q ^ 1) === s) { if (!tup) continue; sh = 150; } if (z && z.includes(q)) continue;
      if (q >> 1 === T.j) { const k = g[s] + sh + (q & 1 ? 1 - T.f : T.f) * vr[T.j]; if (k < luch) { luch = k; posl = s; kuda = q; pryamo = 0; } }
      const k = g[s] + sh + vr[q >> 1]; if (k < g[q]) { g[q] = k; ot[q] = s; vn(k + h(kon(q)), q); }
    }
  }
  if (luch === Infinity) return null;
  const cel = []; if (!pryamo) { for (let s = posl; s >= 0; s = ot[s]) cel.push(s); cel.reverse(); }
  const li = [S.p], sk = [0], uz = []; let m = 0; const po = new Map(); const { st, x, y } = G;
  const kus = (s, f0, f1) => {
    const j = s >> 1, L = dl[j] / 10, d = L * Math.abs(f1 - f0), sp = Math.max(3, Math.min(28, dl[j] / vr[j])); m += d; po.set(G.im[j], (po.get(G.im[j]) || 0) + d); const pt = []; let q = 0, S2 = 0;
    for (let k = st[j]; k < st[j + 1] - 1; k++) S2 += Math.hypot((x[k + 1] - x[k]) * KX, (y[k + 1] - y[k]) * KY);
    for (let k = st[j]; k < st[j + 1]; k++) { if (k > st[j]) q += Math.hypot((x[k] - x[k - 1]) * KX, (y[k] - y[k - 1]) * KY); pt.push([q / (S2 || 1), x[k] / F, y[k] / F]); }
    const lo = Math.min(f0, f1), hi = Math.max(f0, f1), w = pt.filter(p => p[0] > lo && p[0] < hi || p[0] === lo && lo === 0 || p[0] === hi && hi === 1).map(p => [p[1], p[2]]); if (f1 < f0) w.reverse();
    for (const p of w) { const e = li[li.length - 1]; if (e[0] === p[0] && e[1] === p[1]) { sk[sk.length - 1] ||= sp; continue; } li.push(p); sk.push(sp); }
  };
  if (pryamo) kus(2 * S.j + (pryamo < 0 ? 1 : 0), S.f, T.f);
  else { const c2 = [...cel, kuda]; cel.forEach((s, i) => { kus(s, i ? (s & 1 ? 1 : 0) : S.f, s & 1 ? 0 : 1); uz.push([li.length - 1, s, c2[i + 1]]); }); kus(kuda, kuda & 1 ? 1 : 0, T.f); }
  li.push(T.p); sk.push(sk[sk.length - 1]); sk[0] = sk[1];
  const ul = [...po].filter(q => q[0] && q[1] > m * .1).sort((a, b) => b[1] - a[1]).slice(0, 3).map(q => q[0]);
  const por = []; for (const s of cel) { const w = G.im[s >> 1]; if (ul.includes(w) && !por.includes(w)) por.push(w); }
  return { m: Math.round(m), s: Math.round(luch / 10), li, sk, mn: manevry(uz, li), ul: por.map(i => G.imena[i]), dA: Math.round(S.m), dB: Math.round(T.m), posm };
}
const az = (a, b) => Math.atan2((b[0] - a[0]) * COS, b[1] - a[1]) * 180 / Math.PI, ugol = a => ((a + 540) % 360 + 360) % 360 - 180;
// направление в начале (kon = 0) или в конце (kon = 1) отрезка, по первым 18 метрам
function napr(s, kon) {
  const j = s >> 1, a = G.st[j], b = G.st[j + 1] - 1, vp = !(s & 1), nach = kon ? (vp ? b : a) : (vp ? a : b), sh = nach === a ? 1 : -1; let d = 0, i = nach;
  while (i + sh >= a && i + sh <= b && d < 18) { d += Math.hypot((G.x[i + sh] - G.x[i]) * KX, (G.y[i + sh] - G.y[i]) * KY); i += sh; }
  const p = [G.x[nach] / F, G.y[nach] / F], q = [G.x[i] / F, G.y[i] / F]; return kon ? az(q, p) : az(p, q);
}
// повороты: [номер точки в линии, вид, улица после, номер съезда]
function manevry(uz, li) {
  const { c, l, a, v, ow, im, imena } = G, kon = s => s & 1 ? a[s >> 1] : v[s >> 1], krug = s => ow[s >> 1] === 2, r = []; let k = null;
  const ulica = n => { for (let i = n; i < Math.min(n + 5, uz.length); i++) { const w = imena[im[uz[i][2] >> 1]]; if (w) return w; } return ''; };
  uz.forEach(([i, s, q], n) => {
    if (!krug(s) && krug(q)) { k = { i, n: 0, a: napr(s, 1) }; return; }
    if (k) { const u = kon(s); let vy = false; for (let e = c[u]; e < c[u + 1]; e++) if (!krug(l[e])) vy = true; if (vy) k.n++; if (!krug(q)) { r.push([k.i, 'krug', ulica(n), k.n, ugol(napr(q, 0) - k.a)]); k = null; } return; }
    const u = kon(s), vh = napr(s, 1), t = ugol(napr(q, 0) - vh); if ((q ^ 1) === s) { r.push([i, 'razv', ulica(n), 0, 180]); return; }
    const dr = []; for (let e = c[u]; e < c[u + 1]; e++) if (l[e] !== q && (l[e] ^ 1) !== s) dr.push(ugol(napr(l[e], 0) - vh)); if (!dr.length) return;
    const A1 = Math.abs(t), izm = im[s >> 1] !== im[q >> 1]; let w = '';
    if (A1 < 28) { const b = dr.filter(x => Math.abs(x) < 40).sort((x, y) => Math.abs(x) - Math.abs(y))[0]; if (b !== undefined && Math.abs(t - b) < 50 && (izm || A1 > Math.abs(b) + 6)) w = t < b ? 'levee' : 'pravee'; }
    else if (A1 < 52) w = dr.some(x => Math.abs(x) < A1 - 8) || izm ? (t < 0 ? 'levee' : 'pravee') : ''; else if (A1 < 158) w = t < 0 ? 'levo' : 'pravo'; else w = 'razv';
    if (w) r.push([i, w, ulica(n), 0, t]);
  });
  // два поворота подряд на разделённой дороге - это одно действие водителя
  const g = []; const met = (i, j) => { let d = 0; for (; i < j; i++) d += Math.hypot((li[i + 1][0] - li[i][0]) * COS, li[i + 1][1] - li[i][1]) * M; return d; };
  for (const e of r) { const p = g[g.length - 1]; if (p && p[1] !== 'krug' && e[1] !== 'krug' && met(p[0], e[0]) < 38) { const t = p[4] + e[4]; g.pop(); if (Math.abs(t) > 150) g.push([p[0], 'razv', e[2], 0, t]); else if (Math.abs(t) > 52) g.push([p[0], t < 0 ? 'levo' : 'pravo', e[2], 0, t]); else if (Math.abs(t) > 20) g.push([p[0], t < 0 ? 'levee' : 'pravee', e[2], 0, t]); } else g.push(e); }
  return g.map(e => e.slice(0, 4));
}
if (V_BRAUZERE) {
  let g = 0, pusk; const sh = () => postMessage({ hod: ++g }), start = new Promise(r => { pusk = r; setTimeout(r, 9000); });
  const ad = start.then(() => Promise.all([raspakovat('dannye/adresa.json.gz?v=12', sh), raspakovat('dannye/tochki.bin.gz?v=12', sh), raspakovat('dannye/podezdy.json.gz?v=12').catch(() => null)])).then(([a, b, c]) => { sobratAdresa(JSON.parse(new TextDecoder().decode(a)), b); if (c) podezdy(JSON.parse(new TextDecoder().decode(c))); postMessage({ adresa: { ...A.itog, pod: A.podT?.length || 0, kam: A.kam?.length || 0, ost: A.org.filter(o => o[6] === 'q').length } }); });
  const dr = start.then(() => raspakovat('dannye/dorogi.bin.gz?v=12', sh)).then(b => { sobratDorogi(b); postMessage({ dorogi: true }); });
  Promise.all([ad, dr]).catch(e => postMessage({ oshibka: String(e) }));
  onmessage = async ({ data: { id, chto, a } }) => { pusk(); if (!id) return; try { await (chto === 'put' ? dr : ad); postMessage({ id, r: { iskat, blizhajshij, vOkne, put, dobavit, ubrat, kamery: () => A.kam || [], dom: i => adresDoma(i, ulDoma(i)) }[chto](...a) }); } catch (e) { postMessage({ id, r: null, e: String(e) }); } };
} else module.exports = { sobratAdresa, sobratDorogi, iskat, blizhajshij, vOkne, put, dobavit, ubrat, kDoroge, ulDoma, podezdy, get A() { return A; }, get G() { return G; } };
