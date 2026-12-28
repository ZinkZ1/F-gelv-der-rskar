/* Sträckprognos för Örskär
 *
 * Hämtar väder för Örskär och för platser längs sträckvägarna från Open-Meteo
 * (gratis, ingen nyckel) och sätter ett betyg 0–100 på varje dag.
 * Reglerna skiljer sig mellan tre säsonger. Alla gränser finns i SEASONS och LIMITS
 * så att de är lätta att justera.
 */
(function () {
'use strict';

/* ---------- Platser ---------- */
const ORSKAR = { id: 'orskar', name: 'Örskär', lat: 60.527, lon: 18.373 };
const POINTS = [
 ORSKAR,
 // Höst: fåglar från Finland och Baltikum som driver västerut med ostlig vind
 { id: 'aland', name: 'Ålands hav', lat: 60.10, lon: 19.40, s: ['host'] },
 { id: 'skarg', name: 'Skärgårdshavet', lat: 60.20, lon: 21.80, s: ['host'] },
 { id: 'sfin', name: 'Södra Finland', lat: 60.30, lon: 24.50, s: ['host'] },
 { id: 'est', name: 'Estland', lat: 59.00, lon: 23.50, s: ['host'] },
 // Lufttryck över Finland: högtryck där ger bra tajgasångardagar (används bara för trycket)
 // och vinden längre österut, som ger kungsfågelsångare
 { id: 'mfin', name: 'Mellersta Finland', lat: 62.40, lon: 25.70, s: ['tryck', 'oster'] },
 { id: 'kotka', name: 'Kotka', lat: 60.45, lon: 26.95, s: ['tryck', 'oster'] },
 { id: 'spb', name: 'S:t Petersburg', lat: 59.95, lon: 30.30, s: ['oster'] },
 // Vår, mars–april: sydvästlig vind, fåglar via södra Sverige och Danmark
 { id: 'ostg', name: 'Östergötland', lat: 58.50, lon: 16.30, s: ['var1'] },
 { id: 'kalm', name: 'Kalmarsund', lat: 56.70, lon: 16.30, s: ['var1'] },
 { id: 'skane', name: 'Skåne', lat: 55.70, lon: 13.40, s: ['var1'] },
 { id: 'dk', name: 'Danmark', lat: 55.40, lon: 10.40, s: ['var1'] },
 { id: 'gotl', name: 'Gotland', lat: 57.50, lon: 18.50, s: ['var1', 'var2'] },
 // Vår, maj–juni: sydostlig vind, fåglar via Baltikum och Polen
 { id: 'saar', name: 'Saaremaa', lat: 58.40, lon: 22.50, s: ['var2'] },
 { id: 'lett', name: 'Lettland', lat: 57.00, lon: 24.10, s: ['var2'] },
 { id: 'lit', name: 'Litauen', lat: 55.70, lon: 21.20, s: ['var2'] },
 { id: 'pol', name: 'Polen', lat: 54.40, lon: 18.60, s: ['var2'] },
];

/* ---------- Regler ---------- */
// dir: bästa vindriktning (best) och ytterkanter (lo, hi) i grader, där vinden kommer ifrån.
const SEASONS = {
 var1: {
  name: 'Vår, mars–april', short: 'Mars–april',
  dir: { best: 225, lo: 160, hi: 250 }, dirText: 'syd–sydväst', from: 'södra Sverige och Danmark',
  w: { dir: 30, speed: 10, warm: 35, cloud: 25 },
 },
 var2: {
  name: 'Vår, maj–juni', short: 'Maj–juni',
  dir: { best: 135, lo: 110, hi: 200 }, dirText: 'syd–sydost', from: 'Baltikum och Polen',
  w: { dir: 25, speed: 10, warm: 25, cloud: 10, rain: 30 },
 },
 host: {
  name: 'Höst, mitten av augusti–november', short: 'Höst',
  dir: { best: 100, lo: 45, hi: 160 }, dirText: 'nordost–sydost', from: 'Finland och Baltikum',
  w: { tajga: 40, upstream: 25, depart: 5, trigger: 5, local: 25 },
 },
};
const LIMITS = {
 maxWind: 10,          // vår: vind över detta ger avdrag (m/s)
 calmWind: 4,          // höst: förmiddagsvind på Örskär under detta räknas som lugn (m/s)
 windyWind: 8,         // höst: över detta är det för blåsigt på Örskär (m/s)
 clearCloud: 25,       // vår: dagtid med mindre moln än så (%) räknas som klar dag
 warmRise: 4,          // vår: så många graders uppvärmning på 1 500 m ger fullt värmeinbrott
 nightRain: [0.2, 2],  // maj–juni: lätt regn 02–06 (mm)
 fogVis: 1000,         // sikt under detta (m) räknas som dimma
};

/* ---------- Hjälpfunktioner ---------- */
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const mean = a => { const v = a.filter(x => x != null && !isNaN(x)); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
const sum = a => { const v = a.filter(x => x != null && !isNaN(x)); return v.length ? v.reduce((s, x) => s + x, 0) : null; };
const signedDiff = (a, b) => ((a - b + 540) % 360) - 180;
const COMPASS = ['N', 'NNO', 'NO', 'ONO', 'O', 'OSO', 'SO', 'SSO', 'S', 'SSV', 'SV', 'VSV', 'V', 'VNV', 'NV', 'NNV'];
const compass = d => d == null ? '–' : COMPASS[Math.round(((d % 360) + 360) % 360 / 22.5) % 16];
const fmt = (x, n = 0) => x == null ? '–' : x.toFixed(n).replace('.', ',');

// 1 vid bästa riktning, 0,6 vid ytterkanten, 0 när vinden är 25° utanför
function dirScore(dir, r) {
 if (dir == null) return null;
 const d = signedDiff(dir, r.best);
 const edge = Math.abs(signedDiff(d >= 0 ? r.hi : r.lo, r.best)) || 1;
 const a = Math.abs(d);
 if (a <= edge) return 1 - 0.4 * a / edge;
 if (a <= edge + 25) return 0.6 * (1 - (a - edge) / 25);
 return 0;
}
const addDays = (date, n) => { const d = new Date(date + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

/* ---------- Data ---------- */
const HOURLY = ['temperature_2m', 'precipitation', 'cloud_cover', 'cloud_cover_low', 'visibility', 'weather_code', 'pressure_msl',
 'wind_speed_10m', 'wind_direction_10m', 'wind_speed_850hPa', 'wind_direction_850hPa', 'temperature_850hPa'];

const HOURLY_ARCHIVE = HOURLY.filter(v => !v.includes('hPa') && v !== 'visibility');
const HISTORY_FROM = '2022-01-01';   // historiska prognoser med vind och temperatur på 1 500 m finns från ungefär 2022

// Utan argument: aktuell prognos. Med start/end: väder för de dagarna i efterhand.
function apiUrl(opt = {}) {
 const base = { latitude: POINTS.map(p => p.lat).join(','), longitude: POINTS.map(p => p.lon).join(','), timezone: 'Europe/Stockholm', wind_speed_unit: 'ms' };
 if (!opt.start) return 'https://api.open-meteo.com/v1/forecast?' + new URLSearchParams({ ...base, hourly: HOURLY.join(','), past_days: 6, forecast_days: 8 });
 const range = { start_date: opt.start, end_date: opt.end };
 if (opt.archive) return 'https://archive-api.open-meteo.com/v1/archive?' + new URLSearchParams({ ...base, ...range, hourly: HOURLY_ARCHIVE.join(',') });
 return 'https://historical-forecast-api.open-meteo.com/v1/forecast?' + new URLSearchParams({ ...base, ...range, hourly: HOURLY.join(',') });
}

// Gör om Open-Meteos svar till en uppslagstabell per plats
function prepare(raw) {
 const arr = Array.isArray(raw) ? raw : [raw];
 const W = {};
 POINTS.forEach((p, i) => {
  const h = arr[i] && arr[i].hourly; if (!h) return;
  const start = {};
  h.time.forEach((t, j) => { const d = t.slice(0, 10); if (!(d in start)) start[d] = j; });
  W[p.id] = { h, start };
 });
 return W;
}

// Värden för timmarna h0 till h1 (kan gå utanför dygnet, t.ex. -6 = kl 18 dagen innan)
function series(W, id, v, date, h0, h1) {
 const L = W[id]; if (!L || !(date in L.start) || !L.h[v]) return [];
 const out = [];
 for (let k = h0; k < h1; k++) { const j = L.start[date] + k; if (j >= 0 && j < L.h.time.length) out.push(L.h[v][j]); }
 return out;
}
// Medelvind som vektor (riktning) och medelhastighet
function wind(W, ids, date, h0, h1, level) {
 let u = 0, vv = 0, n = 0; const sp = [];
 ids.forEach(id => {
  const s = series(W, id, `wind_speed_${level}`, date, h0, h1), d = series(W, id, `wind_direction_${level}`, date, h0, h1);
  s.forEach((x, k) => { if (x == null || d[k] == null) return; const r = d[k] * Math.PI / 180; u += -x * Math.sin(r); vv += -x * Math.cos(r); n++; sp.push(x); });
 });
 if (!n) return level === '850hPa' ? wind(W, ids, date, h0, h1, '10m') : null;
 return { speed: mean(sp), dir: (Math.atan2(-u, -vv) * 180 / Math.PI + 360) % 360 };
}
const has850 = W => (W.orskar?.h.wind_speed_850hPa || []).some(x => x != null);
const pointsFor = s => POINTS.filter(p => p.s && p.s.includes(s)).map(p => p.id);

/* ---------- Delbetyg som är gemensamma ---------- */
function fog(W, date) {
 const code = series(W, 'orskar', 'weather_code', date, 5, 12), vis = series(W, 'orskar', 'visibility', date, 5, 12);
 let n = 0; code.forEach((c, k) => { if (c === 45 || c === 48 || (vis[k] != null && vis[k] < LIMITS.fogVis)) n++; });
 return n;
}
// Rapport om dagens väder på Örskär
function local(W, date) {
 const m = wind(W, ['orskar'], date, 6, 12, '10m');
 return {
  wind: m, temp: tmax(W, date),
  rainNight: sum(series(W, 'orskar', 'precipitation', date, 0, 6)),
  rainDay: sum(series(W, 'orskar', 'precipitation', date, 6, 18)),
  cloud: mean(series(W, 'orskar', 'cloud_cover', date, 6, 16)),
  fog: fog(W, date),
 };
}

/* ---------- Höst ---------- */
function eastness(W, ids, date, h0, h1, r) {
 const vals = [];
 ['850hPa', '10m'].forEach(level => ids.forEach(id => {
  const w = wind(W, [id], date, h0, h1, level); if (!w) return;
  const sp = w.speed < 2 ? 0.3 : w.speed < 4 ? 0.3 + 0.7 * (w.speed - 2) / 2 : w.speed > 16 ? 0.7 : 1;
  vals.push(dirScore(w.dir, r) * sp);
 }));
 return mean(vals);
}

// Tajgasångare på Örskär: flest från mitten av september till början av oktober
function taigaSeason(date) {
 const m = +date.slice(5, 7), d = +date.slice(8, 10), n = m === 9 ? d : m === 10 ? 30 + d : m === 8 ? d - 31 : 99;
 if (n >= 15 && n <= 35) return { f: 1, text: 'Toppsäsong för tajgasångare.' };
 if (n >= 8 && n <= 42) return { f: 0.6, text: 'Början eller slutet av tajgasäsongen.' };
 return { f: 0.2, text: 'Utanför tajgasäsongen.' };
}
// Kungsfågelsångare på Örskär: flest 1–15 oktober, fynd från slutet av september till början av november
function kfsSeason(date) {
 const m = +date.slice(5, 7), d = +date.slice(8, 10), n = m === 9 ? d - 30 : m === 10 ? d : m === 11 ? 31 + d : -99;
 if (n >= 1 && n <= 15) return { f: 1, text: 'Toppsäsong för kungsfågelsångare.' };
 if (n >= -5 && n <= 36) return { f: 0.7, text: 'Säsong för kungsfågelsångare.' };
 return { f: 0.2, text: 'Utanför säsongen för kungsfågelsångare.' };
}
function scoreHost(W, date) {
 const S = SEASONS.host, up = pointsFor('host'), parts = [], notes = [];
 // 1. Ostlig vind de senaste dygnen
 let streak = 0;
 for (let k = 1; k <= 5; k++) { const e = eastness(W, up, addDays(date, -k), 0, 24, S.dir); if (e != null && e >= 0.5) streak++; else break; }
 const night = eastness(W, up, date, -6, 6, S.dir);
 const sf = [0, 0.35, 0.7, 1][Math.min(streak, 3)];
 const upS = 0.6 * sf + 0.4 * (night ?? 0);
 const wU = wind(W, up, date, -6, 6, '850hPa');
 parts.push({ label: 'Ostlig vind uppströms', s: upS, w: S.w.upstream,
  text: `${streak ? `${streak} dygn i rad med ${S.dirText}lig vind` : `Ingen period med ${S.dirText}lig vind`} över ${S.from}. I natt ${compass(wU?.dir)} ${fmt(wU?.speed)} m/s på 1 500 m.` });

 // 2. Väder för att lyfta natten innan
 const pr = mean(up.map(id => sum(series(W, id, 'precipitation', date, -6, 4))));
 const cl = mean(up.map(id => mean(series(W, id, 'cloud_cover', date, -6, 4))));
 const dep = clamp(1 - 0.7 * clamp((pr ?? 0) / 3) - (cl != null && cl > 80 ? 0.2 : 0));
 parts.push({ label: 'Lyftväder i öster', s: dep, w: S.w.depart,
  text: `Natten innan i ${S.from}: ${fmt(pr, 1)} mm regn, ${fmt(cl)} % moln.` });

 // 3. Utlösare för nedfall
 const L = local(W, date);
 const rainM = sum(series(W, 'orskar', 'precipitation', date, 6, 12));
 let t = 0; const why = [];
 if (L.rainNight >= 0.2 && L.rainNight <= 4 && (rainM ?? 0) < 0.3) { t = 1; why.push(`regn i natt (${fmt(L.rainNight, 1)} mm) och uppehåll på morgonen`); }
 else if (L.rainNight >= 0.2) { t = 0.3; why.push(`regn i natt men det fortsätter på morgonen`); }
 const before = wind(W, ['orskar'], addDays(date, -1), 12, 24, '10m'), after = wind(W, ['orskar'], date, 4, 10, '10m');
 if (before && after && before.speed >= 6 && after.speed <= before.speed * 0.6) { t = Math.max(t, 0.6); why.push(`vinden mojnar från ${fmt(before.speed)} till ${fmt(after.speed)} m/s`); }
 const low = mean(series(W, 'orskar', 'cloud_cover_low', date, 0, 6));
 if (low != null && low > 70) { t = Math.max(t, 0.35); why.push('lågt molntak i natt'); }
 parts.push({ label: 'Nedfall', s: t, w: S.w.trigger, text: why.length ? cap(why.join(', ')) + '.' : 'Inget regn eller mojnande vind som tvingar ner fåglarna.' });

 // 4. Vädret på Örskär under förmiddagen
 const ws = L.wind?.speed;
 let ls = ws == null ? 0.5 : ws <= LIMITS.calmWind ? 1 : clamp(1 - (ws - LIMITS.calmWind) / (LIMITS.windyWind - LIMITS.calmWind));
 const rainLate = sum(series(W, 'orskar', 'precipitation', date, 6, 14));
 if (rainLate > 1) { ls *= 0.6; }
 parts.push({ label: 'Förmiddag på Örskär', s: ls, w: S.w.local,
  text: `${compass(L.wind?.dir)} ${fmt(ws)} m/s kl 6–12${rainLate > 1 ? `, ${fmt(rainLate, 1)} mm regn under förmiddagen` : ''}.` });

 // 5. Tajgaväder. Analys av 14 dagar med många tajgasångare på Örskär 2011–2024 jämfört med
 //    alla andra dagar 1 sep–20 okt: högtryck över Finland (ca 1021 hPa mot 1014 normalt) eller ett
 //    högtryck som byggts upp snabbt efter en front, lugnt på Örskär på morgonen, och sista halvan
 //    av september till början av oktober. Bara hälften av dagarna hade ostlig vind.
 const pf = mean(['sfin', 'mfin', 'kotka'].map(id => mean(series(W, id, 'pressure_msl', date, -12, 12))));
 const p0 = mean(series(W, 'orskar', 'pressure_msl', date, 0, 12)), pm = mean(series(W, 'orskar', 'pressure_msl', date, -48, -36));
 const trend = p0 != null && pm != null ? p0 - pm : null;
 const hp = pf == null ? 0 : clamp((pf - 1013) / 10), rise = trend == null ? 0 : clamp((trend - 4) / 10);
 const calm = ws == null ? 0.5 : clamp(1 - (ws - 5) / 3);
 const ts = taigaSeason(date);
 const tjHigh = Math.max(hp, rise) * calm * ts.f;
 // Andra typen (3 av 14 dagar): regn under natten längs sträckvägen och uppehåll på Örskär på
 // morgonen, så att fåglar som flyger över havet går ner på ön. Bara 8 % av andra höstdagar
 // ser ut så. Färre dagar att bygga på, så den ger som mest 80 % av delbetyget.
 const upRain = mean(up.map(id => sum(series(W, id, 'precipitation', date, -6, 6))));
 const mornRain = sum(series(W, 'orskar', 'precipitation', date, 6, 12)) ?? 0;
 const calm2 = ws == null ? 0.6 : ws <= 5 ? 1 : clamp(1 - 0.7 * (ws - 5) / 4, 0.3);
 const tjRain = 0.8 * clamp(((upRain ?? 0) - 0.5) / 1.5) * (mornRain < 0.3 ? 1 : 0.3) * calm2 * ts.f;
 // Kungsfågelsångare: 30 fynddagar på Örskär 1996–2026 mot alla dagar 25 sep–5 nov. Vind från
 // nordost–syd (oftast sydost) över Finska viken och Ryssland de två senaste dygnen (57 % av
 // fynddagarna mot 23 %), lugnt på Örskär på morgonen, mest 1–15 oktober men fynd in i november.
 const wE = wind(W, pointsFor('oster'), date, -48, 0, '10m');
 const ks = kfsSeason(date);
 const kfs = (dirScore(wE?.dir, { best: 120, lo: 45, hi: 180 }) ?? 0) * calm * ks.f;
 const tj = Math.max(tjHigh, tjRain, kfs);
 parts.push({ label: 'Östliga sångare', s: tj, w: S.w.tajga,
  text: kfs >= Math.max(tjHigh, tjRain)
   ? `Kungsfågelsångarväder: ${compass(wE?.dir)} ${fmt(wE?.speed)} m/s över Finska viken och Ryssland de två senaste dygnen.${ws != null && ws > 5 ? ` För blåsigt på Örskär (${fmt(ws)} m/s).` : ''} ${ks.text}`
   : pf == null && !upRain ? 'Lufttryck saknas.' : tjRain > tjHigh
   ? `Regn i natt längs sträckvägen (${fmt(upRain, 1)} mm)${mornRain < 0.3 ? ' och uppehåll på Örskär på morgonen' : ' men regn även på Örskär på morgonen'}, kan ge nedfall. ${ts.text}`
   : `Lufttryck över Finland ${fmt(pf)} hPa${hp >= 0.5 ? ' (högtryck)' : ''}${trend != null && trend >= 4 ? `, stigit ${fmt(trend)} hPa på två dygn` : ''}. ` +
     `${ws != null && ws > 5 ? `För blåsigt på Örskär (${fmt(ws)} m/s). ` : ''}${ts.text}` });

 let adj = 0, capAt = 100;
 if (upS < 0.3 && tj < 0.5) { capAt = 45; notes.push({ neg: true, text: `Ingen ostlig vind från ${S.from} att tala om.` }); }
 if (L.fog >= 3) { adj -= 8; notes.push({ neg: true, text: 'Risk för dimma på morgonen. Den kan ge nedfall men försämrar sikten.' }); }
 return finish(parts, adj, capAt, notes, L);
}

/* ---------- Vår ---------- */
const t850 = (W, ids, date) => mean(ids.map(id => mean(series(W, id, 'temperature_850hPa', date, 0, 24))));
const tmax = (W, date) => { const a = series(W, 'orskar', 'temperature_2m', date, 0, 24).filter(x => x != null); return a.length ? Math.max(...a) : null; };
function warmRaw(W, ids, date) {
 const t0 = t850(W, ids, date), p = [t850(W, ids, addDays(date, -1)), t850(W, ids, addDays(date, -2))].filter(x => x != null);
 const rise = t0 != null && p.length ? t0 - Math.min(...p) : null;
 const prev = [1, 2, 3, 4, 5].map(k => tmax(W, addDays(date, -k)));
 const tm = tmax(W, date), avg = mean(prev);
 const rise2 = tm != null && avg != null ? tm - avg : null;
 const a = rise == null ? 0 : clamp((rise - 1) / (LIMITS.warmRise - 1));
 const b = rise2 == null ? 0 : clamp((rise2 - 1) / 3);
 const old = [3, 4, 5].map(k => t850(W, ids, addDays(date, -k))).filter(x => x != null);
 const longRise = t0 != null && old.length ? t0 - Math.min(...old) : null;
 return { raw: rise == null ? b : 0.7 * a + 0.3 * b, rise, rise2, longRise };
}
const dayCloud = (W, ids, date) => mean(ids.map(id => mean(series(W, id, 'cloud_cover', date, 6, 16))));

function scoreSpring(W, date, key) {
 const S = SEASONS[key], up = pointsFor(key), all = ['orskar', ...up], parts = [], notes = [];
 let adj = 0, capAt = 100;

 // 1. Vindriktning på Örskär och uppströms
 const wO = wind(W, ['orskar'], date, 0, 24, '10m');
 const wU = wind(W, up, date, -6, 18, '850hPa');
 const dO = dirScore(wO?.dir, S.dir) ?? 0, dU = dirScore(wU?.dir, S.dir) ?? 0;
 if (0.4 * dO + 0.6 * dU < 0.3) { capAt = Math.min(capAt, 45); notes.push({ neg: true, text: `Fel vindriktning, önskat är ${S.dirText}.` }); }
 parts.push({ label: 'Vindriktning', s: 0.4 * dO + 0.6 * dU, w: S.w.dir,
  text: `Önskat: ${S.dirText}. Örskär ${compass(wO?.dir)}, över ${S.from} ${compass(wU?.dir)} på 1 500 m.` });

 // 2. Vindstyrka, högst 10 m/s
 const spO = wind(W, ['orskar'], date, 6, 18, '10m')?.speed, spU = wind(W, up, date, 0, 24, '10m')?.speed;
 const spS = x => x == null ? 0.5 : x < 2 ? 0.6 : x <= LIMITS.maxWind ? 1 : clamp(1 - (x - LIMITS.maxWind) / 4);
 parts.push({ label: 'Vindstyrka', s: 0.5 * spS(spO) + 0.5 * spS(spU), w: S.w.speed,
  text: `Örskär ${fmt(spO)} m/s, uppströms ${fmt(spU)} m/s (gräns ${LIMITS.maxWind} m/s).` });

 // 3. Värmeinbrott, bäst första dagen
 const wr = warmRaw(W, all, date);
 let k = 0; while (k < 3 && warmRaw(W, all, addDays(date, -(k + 1))).raw >= 0.5) k++;
 const factor = [1, 0.6, 0.35, 0.2][k];
 const warmS = wr.raw * factor;
 parts.push({ label: 'Värmeinbrott', s: warmS, w: S.w.warm,
  text: wr.raw >= 0.3
   ? `${fmt(wr.rise, 1)} °C varmare på 1 500 m än de senaste dygnen. ${k === 0 ? 'Första dagen, bäst.' : `Dag ${k + 1} av värmen, mindre bra än första dagen.`}`
   : wr.longRise >= 3
    ? `Varm luft sedan några dagar (${fmt(wr.longRise, 1)} °C varmare än för 3–5 dygn sedan), men inget nytt värmeinbrott idag.`
    : `Inget tydligt värmeinbrott (${wr.rise == null ? '–' : (wr.rise >= 0 ? '+' : '') + fmt(wr.rise, 1)} °C på 1 500 m).` });

 // 4. Moln: molnigt är bra, klart i flera dagar är dåligt (fåglarna går för högt)
 const c = dayCloud(W, all, date);
 const cS = c == null ? 0.5 : c >= 40 && c <= 90 ? 1 : c > 90 ? 0.7 : c >= LIMITS.clearCloud ? 0.5 : 0;
 let clear = 0; while (clear < 6) { const x = dayCloud(W, all, addDays(date, -clear)); if (x != null && x < LIMITS.clearCloud) clear++; else break; }
 let prevClear = 0; while (prevClear < 6) { const x = dayCloud(W, all, addDays(date, -(prevClear + 1))); if (x != null && x < LIMITS.clearCloud) prevClear++; else break; }
 parts.push({ label: 'Moln', s: cS, w: S.w.cloud, text: `${fmt(c)} % moln dagtid.` });
 if (clear >= 1) {
  const pen = [0, 5, 15, 30][Math.min(clear, 3)];
  adj -= pen; if (clear >= 3) capAt = Math.min(capAt, 55);
  notes.push({ neg: true, text: clear === 1 ? 'Klar och solig dag, fåglarna kan gå högt.' : `${clear}:e klara dagen i rad, fåglarna går troligen för högt.` });
 } else if (prevClear >= 2 && c != null && c >= 50) {
  adj += 8; notes.push({ neg: false, text: `Mulnar på efter ${prevClear} klara dagar, fåglar som dragit högt kan komma ner.` });
 }

 // 5. Maj–juni: lätt regn 02–06 ger nedfall
 if (S.w.rain) {
  const rn = sum(series(W, 'orskar', 'precipitation', date, 2, 6)) ?? 0;
  const [lo, hi] = LIMITS.nightRain;
  const rS = rn < lo ? 0 : rn <= hi ? 1 : rn <= 5 ? 0.5 : 0;
  parts.push({ label: 'Nattregn 02–06', s: rS, w: S.w.rain,
   text: rn < lo ? 'Inget regn kl 02–06.' : rn <= hi ? `Lätt regn kl 02–06 (${fmt(rn, 1)} mm), bra för nedfall.` : `${fmt(rn, 1)} mm regn kl 02–06, mer än lätt regn.` });
  if (rn > 5) adj -= 10;
  const rd = sum(series(W, 'orskar', 'precipitation', date, 6, 14)) ?? 0;
  if (rd > 1) { adj -= 10; notes.push({ neg: true, text: `Regn under dagen (${fmt(rd, 1)} mm kl 6–14).` }); }
 }

 // Dimma
 const fg = fog(W, date);
 if (fg >= 3) { adj -= 20; capAt = Math.min(capAt, 55); notes.push({ neg: true, text: 'Risk för dimma på morgonen.' }); }
 return finish(parts, adj, capAt, notes, local(W, date));
}

function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
function finish(parts, adj, capAt, notes, L) {
 const base = parts.reduce((t, p) => t + p.w * p.s, 0);
 const score = Math.round(clamp(Math.min(base + adj, capAt), 0, 100));
 return { score, parts, notes, local: L };
}

/* ---------- Säsong ---------- */
function seasonFor(date) {
 const m = +date.slice(5, 7), d = +date.slice(8, 10);
 if (m === 3 || m === 4) return 'var1';
 if (m === 5 || m === 6) return 'var2';
 if ((m === 8 && d >= 15) || m === 9 || m === 10 || m === 11) return 'host';
 return null;
}
// Utanför säsong visas närmaste kommande säsong som förhandsvisning
const nextSeason = date => { const m = +date.slice(5, 7); return m >= 7 && m <= 8 ? 'host' : 'var1'; };
const nearestSeason = date => seasonFor(date) || ({ 7: 'var2', 8: 'host', 12: 'host', 1: 'var1', 2: 'var1' })[+date.slice(5, 7)];

function scoreRules(W, date, key) { return key === 'host' ? scoreHost(W, date) : scoreSpring(W, date, key); }

/* ---------- Inlärning från dina sparade dagar ----------
 * Varje dag får ett väderfingeravtryck: vind över sträckvägen de senaste tre dygnen och natten innan,
 * vind och regn på Örskär, moln, klara dagar i rad, värmeinbrott och dimma. Ett nytt dygn jämförs med
 * de sparade dagarna från samma säsong. Liknar det dina bra dagar höjs betyget, liknar det dina dåliga
 * sänks det. Som mest flyttas betyget halvvägs mot ditt omdöme.
 */
const FV = 2;                                  // version av fingeravtrycket
const FW = [2, 2, 2, 2, 1, 1, 6, 4, 1, 1, 1, 1.5, 1, 0.5, 4, 2]; // vikt per egenskap
const LEARN = { sigma: 0.9, maxShare: 0.5, k: 5, target: [5, 35, 70, 100] };

function features(W, date, key) {
 const up = pointsFor(key), all = ['orskar', ...up];
 const uv = w => w ? [-w.speed * Math.sin(w.dir * Math.PI / 180) / 15, -w.speed * Math.cos(w.dir * Math.PI / 180) / 15] : [0, 0];
 const w3 = wind(W, up, addDays(date, -3), 0, 72, '850hPa'), wN = wind(W, up, date, -6, 6, '850hPa');
 const wO = wind(W, ['orskar'], date, 0, 24, '10m'), wM = wind(W, ['orskar'], date, 6, 12, '10m');
 const lg = x => Math.log1p(Math.max(0, x ?? 0)) / Math.log1p(5);
 let clear = 0; while (clear < 3) { const x = dayCloud(W, all, addDays(date, -clear)); if (x != null && x < LIMITS.clearCloud) clear++; else break; }
 const wr = warmRaw(W, all, date);
 const upRain = mean(up.map(id => sum(series(W, id, 'precipitation', date, -6, 4))));
 const f = [...uv(w3), ...uv(wN), ...uv(wO), (wM?.speed ?? 5) / 15,
  lg(sum(series(W, 'orskar', 'precipitation', date, 0, 6))), lg(sum(series(W, 'orskar', 'precipitation', date, 6, 14))),
  (dayCloud(W, all, date) ?? 50) / 100, clear / 3, clamp((wr.rise ?? 0) / 6, -1, 1), fog(W, date) / 7, lg(upRain)];
 // Lufttryck över Finland och hur mycket det stigit på två dygn
 const pf = mean(['sfin', 'mfin', 'kotka'].map(id => mean(series(W, id, 'pressure_msl', date, -12, 12))));
 const p0 = mean(series(W, 'orskar', 'pressure_msl', date, 0, 12)), pm = mean(series(W, 'orskar', 'pressure_msl', date, -48, -36));
 f.push(pf == null ? 0 : clamp((pf - 1013) / 15, -1.5, 1.5), p0 == null || pm == null ? 0 : clamp((p0 - pm) / 15, -1.5, 1.5));
 return f.map(x => Math.round(x * 1000) / 1000);
}
function similarity(a, b) {
 let d = 0; for (let i = 0; i < FW.length; i++) d += FW[i] * ((a[i] ?? 0) - (b[i] ?? 0)) ** 2;
 return Math.exp(-d / (2 * LEARN.sigma ** 2));
}
// Dagar att lära av: samma säsong, med fingeravtryck, inte samma datum som det som bedöms
function learnFrom(key, exclude) {
 if (typeof localStorage === 'undefined') return [];
 return myDays().filter(d => d.season === key && d.fv === FV && Array.isArray(d.f) && d.date !== exclude);
}
function scoreDay(W, date, key, opt = {}) {
 const res = scoreRules(W, date, key);
 res.rule = res.score;
 const days = opt.days || (opt.learn === false ? [] : learnFrom(key, opt.exclude));
 if (!days.length) return res;
 const f = features(W, date, key);
 const near = days.map(d => ({ d, s: similarity(f, d.f) })).sort((a, b) => b.s - a.s).slice(0, LEARN.k).filter(x => x.s > 0.05);
 if (!near.length) return res;
 const sw = near.reduce((t, x) => t + x.s, 0);
 // Ett bra omdöme kan bara höja betyget och ett dåligt bara sänka det
 const tgt = r => { const T = LEARN.target[r]; return r >= 2 ? Math.max(T, res.score) : r === 0 ? Math.min(T, res.score) : T; };
 const pred = near.reduce((t, x) => t + x.s * tgt(x.d.rating), 0) / sw;
 const share = LEARN.maxShare * clamp(sw / 1.5);   // mer lika dagar = mer vikt
 const score = Math.round(clamp(res.score * (1 - share) + pred * share, 0, 100));
 const delta = score - res.score;
 // Nämn den mest lika dagen som drar åt samma håll som ändringen
 const top = near.find(x => delta > 0 ? tgt(x.d.rating) > res.score : tgt(x.d.rating) < res.score) || near[0];
 if (Math.abs(delta) >= 1) {
  res.notes.push({ neg: delta < 0, learn: true,
   text: `Liknar din dag ${longDate(top.d.date)} (${RATINGS[top.d.rating]}), ${Math.round(top.s * 100)} % lika. ${delta > 0 ? '+' : '−'}${Math.abs(delta)} från dina dagar.` });
 }
 res.score = score;
 res.learned = { delta, n: near.length };
 return res;
}

function label(s) { return s >= 70 ? 'Mycket bra' : s >= 50 ? 'Bra' : s >= 30 ? 'Medel' : 'Dåligt'; }
function color(s) { return s >= 70 ? '#2f7d4f' : s >= 50 ? '#6f8a2a' : s >= 30 ? '#9a7b22' : '#7d8a97'; }

/* ---------- Visning ---------- */
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const DAYS = ['sön', 'mån', 'tis', 'ons', 'tor', 'fre', 'lör'];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
function dayName(date, today) {
 if (date === today) return 'Idag';
 if (date === addDays(today, 1)) return 'Imorgon';
 const d = new Date(date + 'T12:00:00Z');
 return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}
const todayLocal = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm' }).format(new Date());

const KEY = 'orskar-data', SKEY = 'orskar-season', MAX_AGE = 60 * 60 * 1000;
let busy = false;

async function getData(force) {
 let c = null; try { c = JSON.parse(localStorage.getItem(KEY)); } catch {}
 if (!force && c && Date.now() - c.t < MAX_AGE) return { data: c.data, t: c.t };
 try {
  const r = await fetch(apiUrl());
  if (!r.ok) throw new Error('Open-Meteo svarade ' + r.status);
  const data = await r.json();
  try { localStorage.setItem(KEY, JSON.stringify({ t: Date.now(), data })); } catch {}
  return { data, t: Date.now() };
 } catch (err) {
  if (c) return { data: c.data, t: c.t, stale: true };
  throw err;
 }
}

function longDate(date) { const d = new Date(date + 'T12:00:00Z'); return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`; }
function dayCard(date, today, res, opt = {}) {
 const L = res.local, s = res.score;
 const good = res.parts.filter(p => p.s >= 0.6).sort((a, b) => b.w * b.s - a.w * a.s).slice(0, 2).map(p => p.label.toLowerCase());
 const ln = res.notes.find(n => n.learn);
 const summary = [good.length ? 'Bra: ' + good.join(', ') : '', res.notes.find(n => n.neg && !n.learn)?.text || '', ln ? '★ ' + ln.text.split('.')[0] : ''].filter(Boolean).join(' · ');
 return `<details class="fday${opt.mark ? ' mark' : ''}"${opt.open ? ' open' : ''}>
  <summary>
   <span class="fscore" style="background:${color(s)}" aria-label="Betyg ${s} av 100">${s}</span>
   <span class="fmain"><b>${esc(opt.name || dayName(date, today))}</b> <span class="flab" style="color:${color(s)}">${label(s)}</span>
    <span class="fsum">${esc(summary || 'Inget som talar för sträck')}</span></span>
   <span class="fwx">${compass(L.wind?.dir)} ${fmt(L.wind?.speed)} m/s<br>${fmt(L.temp)}° · ${fmt(L.cloud)} % moln</span>
  </summary>
  <ul class="fparts">
   ${res.parts.map(p => `<li><span class="fbar"><i style="width:${Math.round(p.s * 100)}%"></i></span><b>${esc(p.label)}</b> <small>${Math.round(p.s * p.w)} av ${p.w}</small><br>${esc(p.text)}</li>`).join('')}
   ${res.notes.map(n => `<li class="${n.learn ? 'learn' : n.neg ? 'neg' : 'pos'}">${n.learn ? '★' : n.neg ? '−' : '+'} ${esc(n.text)}</li>`).join('')}
   <li class="fwx2">Örskär: vind kl 6–12 ${compass(L.wind?.dir)} ${fmt(L.wind?.speed)} m/s · regn kl 0–6 ${fmt(L.rainNight, 1)} mm, kl 6–18 ${fmt(L.rainDay, 1)} mm · max ${fmt(L.temp)} °C</li>
  </ul>
 </details>`;
}

async function render(el, force) {
 if (busy) return; busy = true;
 const today = todayLocal();
 const choice = localStorage.getItem(SKEY) || 'auto';
 const auto = seasonFor(today);
 const key = choice === 'auto' ? (auto || nextSeason(today)) : choice;
 const S = SEASONS[key];
 const head = `<div class="fhead">
   <p class="fsub"><b>${esc(S.name)}</b><br>${esc(S.dirText[0].toUpperCase() + S.dirText.slice(1))}lig vind, fåglar från ${esc(S.from)}.</p>
   <div class="row" style="margin:0">
    <select id="fSeason" aria-label="Säsong">
     <option value="auto"${choice === 'auto' ? ' selected' : ''}>Säsong: automatiskt</option>
     ${Object.entries(SEASONS).map(([k, v]) => `<option value="${k}"${choice === k ? ' selected' : ''}>${esc(v.short)}</option>`).join('')}
    </select>
    <button class="btn sec" id="fRefresh">Uppdatera</button>
   </div>
  </div>`;
 if (!el.innerHTML) el.innerHTML = head + '<p class="empty"><span class="spin"></span>Hämtar väder…</p>';
 try {
  const { data, t, stale } = await getData(force);
  const W = prepare(data);
  const dates = Object.keys(W.orskar?.start || {}).filter(d => d >= today).slice(0, 7);
  const off = choice === 'auto' && !auto;
  const time = new Date(t).toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' });
  el.innerHTML = head +
   (off ? `<div class="notice">Det är utanför flyttsäsongen just nu. Prognosen visar reglerna för <b>${esc(S.name.toLowerCase())}</b> som förhandsvisning. Byt säsong i menyn för att se de andra reglerna.</div>` : '') +
   (stale ? `<div class="notice">Kunde inte hämta nytt väder. Visar det som hämtades kl ${time}.</div>` : '') +
   (dates.length ? dates.map(d => dayCard(d, today, scoreDay(W, d, key))).join('') : '<p class="empty">Ingen prognos hittades.</p>') +
   (learnFrom(key).length ? `<p class="fnote">Betygen tar hänsyn till ${learnFrom(key).length} av dina sparade dagar för ${esc(S.short.toLowerCase())}.</p>` : '') +
   `<p class="fnote">Uppdaterad kl ${time}. Betyget bygger på tumregler och är ingen garanti. Tryck på en dag för att se varför den fick sitt betyg. Väderdata från <a href="https://open-meteo.com" target="_blank" rel="noopener">Open-Meteo.com</a> (CC BY 4.0).</p>`;
 } catch (err) {
  el.innerHTML = head + `<div class="notice">Kunde inte hämta väder: ${esc(err.message || err)}</div>`;
 }
 busy = false;
 el.querySelector('#fSeason').onchange = e => { localStorage.setItem(SKEY, e.target.value); render(el); };
 el.querySelector('#fRefresh').onclick = () => render(el, true);
}

/* ---------- Testa dagar i efterhand ---------- */
const DKEY = 'orskar-days';
const RATINGS = ['Dålig', 'Medel', 'Bra', 'Mycket bra'];
const RCOLOR = ['#7d8a97', '#9a7b22', '#6f8a2a', '#2f7d4f'];
const histCache = new Map();
const myDays = () => { try { return JSON.parse(localStorage.getItem(DKEY)) || []; } catch { return []; } };
const saveDays = d => localStorage.setItem(DKEY, JSON.stringify(d.sort((a, b) => b.date.localeCompare(a.date))));

async function getHistory(date) {
 if (histCache.has(date)) return histCache.get(date);
 const yesterday = addDays(todayLocal(), -1);
 const start = addDays(date, -8), end = addDays(date, 3) > yesterday ? yesterday : addDays(date, 3);
 const get = async archive => {
  const r = await fetch(apiUrl({ start, end, archive }));
  if (!r.ok) { let m = ''; try { m = (await r.json()).reason || ''; } catch {} throw new Error(`Open-Meteo svarade ${r.status}${m ? ': ' + m : ''}`); }
  return prepare(await r.json());
 };
 let W = null;
 if (date >= HISTORY_FROM) { try { W = await get(false); } catch (e) { W = null; } }
 if (!W || !W.orskar || !has850(W)) {
  const A = await get(true).catch(e => { if (W) return null; throw e; });
  if (A && A.orskar) W = A;
 }
 histCache.set(date, W);
 return W;
}

function testSeason(date, choice) { return choice && choice !== 'auto' ? choice : nearestSeason(date); }

async function renderTest(el, date) {
 const yesterday = addDays(todayLocal(), -1);
 const choice = el.dataset.season || 'auto';
 date = date || el.dataset.date || '';
 el.dataset.date = date;
 el.innerHTML = `<div class="fhead">
   <p class="fsub"><b>Testa dagar i efterhand</b><br>Välj en dag du minns, se vilket betyg appen hade gett och spara ditt eget omdöme.</p>
  </div>
  <form class="row" id="tForm" style="margin-bottom:16px">
   <input type="date" id="tDate" required max="${yesterday}" min="2000-01-01" value="${esc(date)}" aria-label="Datum">
   <select id="tSeason" aria-label="Säsong">
    <option value="auto"${choice === 'auto' ? ' selected' : ''}>Säsong efter datum</option>
    ${Object.entries(SEASONS).map(([k, v]) => `<option value="${k}"${choice === k ? ' selected' : ''}>${esc(v.short)}</option>`).join('')}
   </select>
   <button class="btn">Testa</button>
  </form>
  <div id="tOut"></div>
  <div id="tList"></div>`;
 el.querySelector('#tForm').onsubmit = e => { e.preventDefault(); el.dataset.season = el.querySelector('#tSeason').value; renderTest(el, el.querySelector('#tDate').value); };
 drawList(el);
 if (!date) return;
 const out = el.querySelector('#tOut');
 if (date > yesterday) { out.innerHTML = '<div class="notice">Välj en dag som har varit. Kommande dagar finns under Prognos.</div>'; return; }
 out.innerHTML = '<p class="empty"><span class="spin"></span>Hämtar vädret för dagen…</p>';
 try {
  const W = await getHistory(date);
  const key = testSeason(date, choice), S = SEASONS[key];
  const res = scoreDay(W, date, key, { exclude: date });
  const near = [-3, -2, -1, 1, 2, 3].map(k => addDays(date, k)).filter(d => d <= yesterday && W.orskar && d in W.orskar.start);
  const saved = myDays().find(d => d.date === date);
  out.innerHTML =
   (!seasonFor(date) && choice === 'auto' ? `<div class="notice">Dagen ligger utanför säsongerna. Den räknas med reglerna för <b>${esc(S.name.toLowerCase())}</b>.</div>` : '') +
   (!has850(W) ? '<div class="notice">För den här dagen saknas vind och temperatur på 1 500 m, så betyget är ungefärligt. Det gäller oftast dagar före 2022.</div>' : '') +
   `<p class="fsub" style="margin-bottom:8px">Regler: ${esc(S.name)}</p>` +
   dayCard(date, '', res, { name: longDate(date), open: true, mark: true }) +
   `<form class="tsave" id="tSave">
     <b>${saved ? 'Ändra ditt omdöme' : 'Hur var dagen?'}</b>
     <div class="row">${RATINGS.map((r, i) => `<label class="chip"><input type="radio" name="tr" value="${i}"${saved?.rating === i ? ' checked' : ''} required><span>${r}</span></label>`).join('')}</div>
     <div class="row"><input type="text" id="tNote" placeholder="Anteckning, t.ex. nedfall av rödhakar" value="${esc(saved?.note || '')}"><button class="btn">Spara dagen</button></div>
    </form>` +
   (near.length ? `<h3 class="th">Dagarna runt omkring</h3>` + [...near.filter(d => d < date), date, ...near.filter(d => d > date)].map(d => d === date
     ? `<div class="tnow">↑ ${esc(longDate(date))}: ${res.score}</div>`
     : dayCard(d, '', scoreDay(W, d, key, { exclude: date }), { name: longDate(d) })).join('') : '');
  out.querySelector('#tSave').onsubmit = e => {
   e.preventDefault();
   const rating = +out.querySelector('input[name=tr]:checked').value;
   const days = myDays().filter(d => d.date !== date);
   days.push({ date, rating, note: out.querySelector('#tNote').value.trim(), score: res.score, season: key, f: features(W, date, key), fv: FV });
   saveDays(days); drawList(el);
   e.target.querySelector('b').textContent = 'Sparad! Du kan ändra omdömet när du vill.';
  };
 } catch (err) {
  out.innerHTML = `<div class="notice">Kunde inte hämta vädret: ${esc(err.message || err)}</div>`;
 }
}

let backfilling = false;
async function backfill(el) {
 if (backfilling) return; backfilling = true;
 for (const d of myDays().filter(d => d.fv !== FV)) {
  try {
   const W = await getHistory(d.date);
   const days = myDays(), x = days.find(y => y.date === d.date);
   if (x) { x.f = features(W, x.date, x.season); x.fv = FV; saveDays(days); }
  } catch { break; }
 }
 backfilling = false; drawList(el, true);
}
function drawList(el, noBackfill) {
 const box = el.querySelector('#tList'), days = myDays();
 if (!noBackfill && days.some(d => d.fv !== FV)) backfill(el);
 if (!days.length) { box.innerHTML = '<p class="fnote">Dagar du sparar visas här, med ditt omdöme bredvid appens betyg. Det blir underlaget för att justera reglerna.</p>'; return; }
 const avg = RATINGS.map((r, i) => { const s = days.filter(d => d.rating === i).map(d => d.score); return s.length ? `${r}: ${Math.round(mean(s))} (${s.length} st)` : ''; }).filter(Boolean);
 box.innerHTML = `<h3 class="th">Mina dagar</h3>
  <p class="fsub">Appens snittbetyg för dina dagar. ${esc(avg.join(' · '))}</p>
  <ul class="tlist">${days.map(d => `<li>
   <button class="tday" data-d="${esc(d.date)}"><b>${esc(longDate(d.date))}</b><small>${esc(SEASONS[d.season]?.short || '')}${d.note ? ' · ' + esc(d.note) : ''}</small></button>
   <span class="tr" style="background:${RCOLOR[d.rating]}" title="Ditt omdöme">${RATINGS[d.rating]}</span>
   <span class="fscore sm" style="background:${color(d.score)}" title="Appens betyg">${d.score}</span>
   <button class="x" data-x="${esc(d.date)}" aria-label="Ta bort ${esc(d.date)}">×</button></li>`).join('')}</ul>
  <p class="fnote">Appen lär sig av dagarna: när en kommande dag liknar vädret runt en av dina sparade dagar från samma säsong flyttas betyget mot ditt omdöme. Spara både bra och dåliga dagar. Mina dagar sparas bara i den här webbläsaren. Betyget i listan är det appen gav när du sparade dagen.</p>`;
 box.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { renderTest(el, b.dataset.d); window.scrollTo({ top: 0 }); });
 box.querySelectorAll('[data-x]').forEach(b => b.onclick = () => { saveDays(myDays().filter(d => d.date !== b.dataset.x)); drawList(el); });
}

const api = { features, similarity, render, renderTest, getHistory, nearestSeason, scoreDay, prepare, seasonFor, dirScore, SEASONS, LIMITS, POINTS, apiUrl };
if (typeof module !== 'undefined') module.exports = api; else window.Strack = api;
})();
