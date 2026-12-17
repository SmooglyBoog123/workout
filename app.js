'use strict';
/* Workout tracker. All data stays on the phone (localStorage).

   How workouts adapt (sources in README.md):
   - Every logged top set gives an estimated max: weight x (1 + (reps + reps-in-reserve) / 30)
     (Epley formula with RIR added, the RIR-based RPE scale of Zourdos/Helms 2016).
   - Next target = heaviest available dumbbell where you should get at least the bottom of
     the rep range while leaving ~1 rep in reserve. Rep ranges: main lifts 6-10, second
     lifts 8-12, small lifts 10-15+ (similar growth across loads: Schoenfeld 2017).
   - Hit the target with reps left over -> +1 or +2 reps next time (double progression).
     Past the top of the range the reps keep climbing until the next dumbbell is reachable,
     because dumbbell jumps are big (25 -> 30 lb is 20%).
   - Miss once -> same target again (a single bad day is noise).
     Miss twice in a row -> target is rebuilt from the average of the two misses (usually
     a lighter dumbbell or fewer reps).
   - Timed holds work the same way in seconds; bodyweight moves in reps.
   - One hard set per exercise near failure (time-efficient training reviews: Iversen 2021,
     Androulakis-Korakakis 2020); estimated time is kept under the session length.
   - An exercise is rotated for its next variation after 12 sessions, two stalls,
     or when it outgrows the equipment. */

const KEY = 'workout.v1', BAK = 'workout.bak';
const DEF_W = [5, 7.5, 10, 12.5, 15, 17.5, 20, 22.5, 25, 30, 35, 40, 45, 50, 52.5];
const RANGE = { P: [6, 10], S: [8, 12], I: [10, 15] };
const REST = { P: 120, S: 90, I: 60 };
const TYPES = ['push', 'pull', 'legs'];
const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WDAY = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const GROUPS = ['push', 'pull', 'legs', 'core'];

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

// ---------- exercises ----------
const EX = {}, POOL = {};
for (const e of LIB) {
  e.k = e.k || 'w';
  const rr = RANGE[e.r || 'I'];
  e.lo = e.lo || rr[0]; e.hi = e.hi || rr[1];
  EX[e.id] = e;
  (POOL[e.s] = POOL[e.s] || []).push(e.id);
}

// ---------- dates ----------
const pad = n => String(n).padStart(2, '0');
const dk = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const pd = k => { const a = k.split('-').map(Number); return new Date(a[0], a[1] - 1, a[2]); };
const add = (k, n) => { const d = pd(k); d.setDate(d.getDate() + n); return dk(d); };
const today = () => dk(new Date());
const dow = k => (pd(k).getDay() + 6) % 7;
const monday = k => add(k, -dow(k));
const shortDate = k => { const d = pd(k); return MON[d.getMonth()].slice(0, 3) + ' ' + d.getDate(); };

// ---------- storage ----------
function blank() {
  return { v: 1, set: { w: DEF_W.slice(), bw: 0, rest: 1, min: 30, theme: 'sage' }, days: {}, pick: {}, pickAt: {}, tpl: [], use: {}, nx: null, avoid: [] };
}
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && s.v === 1) {
      const b = blank();
      for (const k in b) if (s[k] === undefined) s[k] = b[k];
      s.set = Object.assign(b.set, s.set);
      return s;
    }
  } catch (e) { }
  return blank();
}
let S = load(), CACHE = null;
function save() { CACHE = null; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast('Storage full'); } }
if (navigator.storage && navigator.storage.persist) navigator.storage.persist();

const trained = d => !!(d && d.items && d.items.some(i => i.sets.some(s => s.ok)));
const okSets = d => d && d.items ? d.items.reduce((n, i) => n + i.sets.filter(s => s.ok).length, 0) : 0;

function C() {
  if (CACHE) return CACHE;
  const keys = Object.keys(S.days).filter(k => trained(S.days[k])).sort();
  const H = {};
  for (const k of keys) for (const it of S.days[k].items) {
    const ok = it.sets.filter(s => s.ok);
    if (ok.length && EX[it.id]) (H[it.id] = H[it.id] || []).push({ k, tg: it.tg, s: ok[0], all: ok });
  }
  return (CACHE = { keys, H, st: {} });
}

// ---------- weights ----------
const WTS = () => S.set.w.slice().sort((a, b) => a - b);
function snap(w) { const W = WTS(); let b = W[0]; for (const x of W) if (Math.abs(x - w) < Math.abs(b - w)) b = x; return b; }
function stepW(w, d) { const W = WTS(); let i = W.indexOf(w); if (i < 0) i = W.indexOf(snap(w)); return W[Math.max(0, Math.min(W.length - 1, i + d))]; }
const r5 = t => Math.max(5, Math.round(t / 5) * 5);

// ---------- progression ----------
const e1 = (w, r, q) => w * (1 + Math.min(r + q, 25) / 30);
const qv = q => (q == null ? 1 : q);

function stateOf(id, before) {
  const c = C(), mk = id + '|' + (before || '');
  if (c.st[mk]) return c.st[mk];
  const e = EX[id], H = (c.H[id] || []).filter(h => !before || h.k < before);
  const st = { e: null, miss: 0, hold: null, last: null, hit: false, resets: [], n: H.length, prev: null, w: null };
  for (const h of H) {
    const s = h.s, tg = h.tg || {};
    let est, hit;
    if (e.k === 'w') { est = e1(s.w, s.r, qv(s.q)); hit = tg.w == null || s.w > tg.w || (s.w >= tg.w && s.r >= tg.r) || est >= e1(tg.w, tg.r, 1); }
    else if (e.k === 'b') { est = s.r + qv(s.q); hit = tg.r == null || s.r >= tg.r; }
    else { est = s.t + qv(s.q) * 5; hit = tg.t == null || s.t >= tg.t; }
    if (st.e == null || (e.k === 't' && e.ld && s.w !== st.w)) { st.e = est; st.miss = 0; st.hold = null; hit = true; }
    else if (hit) { st.miss = 0; st.hold = null; st.e += (est > st.e ? 0.6 : 0.2) * (est - st.e); }
    else if (++st.miss === 1) { st.e += 0.3 * (est - st.e); st.hold = Object.assign({}, tg); }
    else { st.e = (est + st.prev) / 2; st.miss = 0; st.hold = null; st.resets.push(h.k); }
    st.prev = est; st.last = s; st.hit = hit; st.w = s.w;
  }
  return (c.st[mk] = st);
}

function prescribe(id, before) {
  const e = EX[id], st = stateOf(id, before), L = st.last;
  if (st.e == null) {
    if (e.k === 'w') return { w: snap(e.st || 15), r: Math.min(e.hi, e.lo + 2) };
    if (e.k === 'b') return { r: e.st || 10 };
    return e.ld ? { t: e.t0 || 30, w: snap(e.st || 20) } : { t: e.st || 30 };
  }
  if (st.hold) {
    const h = Object.assign({}, st.hold);
    if (h.w != null && WTS().indexOf(h.w) < 0) h.w = snap(h.w);
    return h;
  }
  if (e.k === 'w') {
    const W = WTS(), top = W[W.length - 1];
    const R = w => Math.floor(30 * (st.e / w - 1) - 1);
    let i = W.length - 1;
    while (i > 0 && R(W[i]) < e.lo) i--;
    const w = W[i], hi = w === top ? Math.max(e.hi, 20) : e.hi;
    let r = Math.max(3, R(w));
    if (L && L.w === w) {
      const q = qv(L.q);
      if (st.hit) r = Math.max(r, L.r + (q >= 3 ? 2 : q >= 1 ? 1 : 0));
      r = Math.min(r, L.r + 2);
    }
    // Step up a dumbbell once the reps there would land near the bottom of the range
    // (main lifts may start 2 under it, others 1 under).
    if (r > hi && i < W.length - 1) {
      const n = W[i + 1], rn = R(n), floor = e.lo - (e.r === 'P' ? 2 : 1);
      if (rn >= floor || r > 20) return { w: n, r: Math.max(floor, Math.min(rn, e.hi)) };
    }
    return { w, r: Math.min(r, w === top ? 30 : 20) };
  }
  if (e.k === 'b') {
    let r = Math.floor(st.e - 1);
    if (L) { if (st.hit) r = Math.max(r, L.r + (qv(L.q) >= 1 ? 1 : 0)); r = Math.min(r, L.r + 2); }
    return { r: Math.max(3, r) };
  }
  let t = r5(st.e - 5);
  if (L) { if (st.hit) t = Math.max(t, L.t + (qv(L.q) >= 1 ? 5 : 0)); t = Math.min(t, Math.max(L.t + 5, r5(L.t * 1.15))); }
  t = Math.max(10, t);
  if (e.ld) {
    let w = st.w != null ? snap(st.w) : snap(e.st);
    if (t > e.cap) { const n = stepW(w, 1); if (n > w) { w = n; t = r5(e.cap * 0.6); } }
    return { t, w };
  }
  return { t };
}

function maxed(id, tg) {
  const e = EX[id];
  if (e.k === 'w') { const W = WTS(); return tg.w >= W[W.length - 1] && tg.r >= 20; }
  if (e.k === 'b') return !!e.cap && tg.r >= e.cap;
  return !e.ld && !!e.cap && tg.t >= e.cap;
}

function pickEx(type, slot, k, used) {
  const key = type + ':' + slot, pool = (POOL[slot] || []).filter(id => !EX[id].na && !S.avoid.includes(id));
  if (!pool.length) return null;
  const nextIn = id => pool[(pool.indexOf(id) + 1) % pool.length];
  let cur = S.pick[key];
  if (!cur || !EX[cur] || S.avoid.includes(cur)) cur = slot === 'core' && pool.includes(CORE_START[type]) ? CORE_START[type] : pool[0];
  let id = cur;
  const since = S.pickAt[key] || '';
  const st = stateOf(id, k);
  const runs = (C().H[id] || []).filter(h => h.k >= since && h.k < k).length;
  const stalls = st.resets.filter(d => d >= since).length;
  if (maxed(id, prescribe(id, k)) || stalls >= 2 || runs >= 12) {
    const nx = EX[id].nx;
    id = nx && !used.includes(nx) && !S.avoid.includes(nx) ? nx : nextIn(id);
  }
  for (let g = 0; used.includes(id) && g < pool.length; g++) id = nextIn(id);
  if (id !== cur || !S.pick[key]) { S.pick[key] = id; S.pickAt[key] = k; }
  return id;
}

function lastTrainedBefore(k) {
  const ks = C().keys;
  for (let i = ks.length - 1; i >= 0; i--) if (ks[i] < k && TYPES.includes(S.days[ks[i]].t)) return ks[i];
  return null;
}
function typeFor(k) {
  const lk = lastTrainedBefore(k);
  if (S.nx && S.nx.from <= k && (!lk || lk < S.nx.from)) return S.nx.t;
  if (!lk) return 'push';
  return TYPES[(TYPES.indexOf(S.days[lk].t) + 1) % 3];
}

const newSet = tg => ({ w: tg.w, r: tg.r, t: tg.t, q: null, ok: 0 });
function mkItem(id, slot, k) { const tg = prescribe(id, k); return { id, s: slot || EX[id].s, tg, sets: [newSet(tg)] }; }

function workTime(it) {
  const e = EX[it.id], tg = it.tg || {};
  const w = e.k === 't' ? (tg.t || 30) : (tg.r || 10) * 4;
  return e.u ? w * 2 : w;
}
const restOf = it => REST[EX[it.id].r || 'I'];
// Paired items share one rest: work A + work B + the longer rest, per round.
function dayTime(items) {
  let n = 120;
  for (let i = 0; i < items.length; i++) {
    const a = items[i], b = items[i + 1];
    if (a.ss && b && b.ss === a.ss) {
      const rounds = Math.max(a.sets.length, b.sets.length);
      n += rounds * (workTime(a) + workTime(b) + Math.max(restOf(a), restOf(b)) + 20) + 60;
      i++;
    } else n += a.sets.length * (workTime(a) + restOf(a)) + 30 + (a.wu ? 120 : 0);
  }
  return n;
}
// Index of the item this one is supersetted with, or -1.
function partner(items, i) {
  const a = items[i];
  if (!a || !a.ss) return -1;
  if (items[i + 1] && items[i + 1].ss === a.ss) return i + 1;
  if (items[i - 1] && items[i - 1].ss === a.ss) return i - 1;
  return -1;
}

function warm(items) {
  const it = items.find(i => EX[i.id].k === 'w');
  if (!it || EX[it.id].r !== 'P' || !(it.tg.w >= 15)) return;
  const a = snap(it.tg.w * 0.5), b = snap(it.tg.w * 0.75), wu = [];
  if (a < it.tg.w) wu.push([a, 6]);
  if (b < it.tg.w && b > a) wu.push([b, 3]);
  if (wu.length) it.wu = wu;
}

function genDay(k, type, tplId) {
  const items = [], used = [];
  const tid = tplId !== undefined ? tplId : S.use[type];
  const tp = tid ? S.tpl.find(t => t.id === tid) : null;
  if (tp) {
    for (const id of tp.ex) if (EX[id]) { used.push(id); items.push(mkItem(id, EX[id].s, k)); }
  } else {
    for (const sl of SLOTS[type]) {
      const id = pickEx(type, sl, k, used);
      if (!id) continue;
      used.push(id); items.push(mkItem(id, sl, k));
    }
    (PAIRS[type] || []).forEach((p, n) => {
      const a = items.findIndex(x => x.s === p[0]), b = items.findIndex(x => x.s === p[1]);
      if (a >= 0 && b >= 0) { items[a].ss = items[b].ss = 'p' + n; if (b !== a + 1) items.splice(a + 1, 0, items.splice(b, 1)[0]); }
    });
    while (items.length > 4 && dayTime(items) > S.set.min * 60) items.pop();
    items.forEach((x, i) => { if (x.ss && partner(items, i) < 0) delete x.ss; });
    // Time saved by supersets buys a second set on the main lifts.
    for (const it of items) {
      if (EX[it.id].r !== 'P') continue;
      it.sets.push(newSet(it.tg));
      if (dayTime(items) > S.set.min * 60) { it.sets.pop(); break; }
    }
  }
  warm(items);
  return { t: type, items, src: tp ? 'tpl' : 'auto' };
}

// ---------- numbers ----------
function vol(id, s) {
  const e = EX[id];
  if (!e || !s.ok) return 0;
  const sides = e.u ? 2 : 1;
  if (e.k === 'w') return s.w * (e.x || 1) * s.r * sides;
  if (e.k === 'b') return (S.set.bw || 0) * (e.f || 0.5) * s.r * sides;
  return 0;
}
const dayVol = d => d && d.items ? d.items.reduce((n, i) => n + i.sets.reduce((m, s) => m + vol(i.id, s), 0), 0) : 0;
const level = k => { const n = okSets(S.days[k]); return n === 0 ? 0 : n <= 2 ? 1 : n <= 5 ? 2 : 3; };
const fmtN = n => n >= 100000 ? Math.round(n / 1000) + 'k' : n >= 10000 ? (n / 1000).toFixed(1) + 'k' : Math.round(n).toLocaleString('en-US');
const metric = (e, s) => e.k === 'w' ? e1(s.w, s.r, qv(s.q)) : e.k === 'b' ? s.r : s.t;

function tgTxt(e, tg) {
  if (!tg) return '';
  if (e.k === 'w') return tg.w + ' × ' + tg.r;
  if (e.k === 'b') return tg.r + ' reps';
  return (e.ld ? tg.w + ' lb · ' : '') + tg.t + 's';
}
function setTxt(e, s) {
  if (e.k === 'w') return s.w + ' × ' + s.r;
  if (e.k === 'b') return s.r + ' reps';
  return (e.ld ? s.w + ' lb · ' : '') + s.t + 's';
}
function bestOf(id, before) {
  const e = EX[id]; let b = null, bm = -1;
  for (const h of C().H[id] || []) {
    if (before && h.k >= before) continue;
    for (const s of h.all) { const m = metric(e, s); if (m > bm) { bm = m; b = s; } }
  }
  return b ? { s: b, m: bm } : null;
}

function streak() {
  const T = today(), ks = C().keys;
  if (!ks.length) return 0;
  const on = new Set(ks), firstWk = monday(ks[0]);
  let wk = monday(T), start = null;
  for (;;) {
    const end = wk === monday(T) ? T : add(wk, 6);
    let rest = 0;
    const days = [];
    for (let k = wk; k <= end; k = add(k, 1)) { if (on.has(k)) days.push(k); else if (k !== T) rest++; }
    if (rest <= 3 && wk >= firstWk) {
      if (days.length) start = days[0];
      wk = add(wk, -7);
      continue;
    }
    if (wk === monday(T)) return 0;
    for (const d of days) {
      let r = 0;
      for (let k = d; k <= end; k = add(k, 1)) if (!on.has(k)) r++;
      if (r <= 3) { start = d; break; }
    }
    break;
  }
  return start ? Math.round((pd(T) - pd(start)) / 864e5) + 1 : 0;
}

// ---------- UI state ----------
const now = new Date();
const U = { tab: 'cal', ym: [now.getFullYear(), now.getMonth()], year: false, stack: [], lf: 'all', lq: '', lt: 'ex', sx: null, bar: null, pt: null, armed: null };
let SH = null;

function render(keepScroll) {
  const y = window.scrollY;
  const top = U.stack[U.stack.length - 1];
  $('#app').innerHTML = top ? SCREENS[top.v](top) : TABS[U.tab]();
  $('#nav').style.display = top ? 'none' : '';
  document.body.classList.toggle('nav', !top);
  document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.t === U.tab));
  window.scrollTo(0, keepScroll ? y : 0);
}
const push = v => { U.stack.push(v); history.pushState({ n: U.stack.length }, ''); render(); };
const back = () => history.back();

// ---------- calendar ----------
function calMonth() {
  const [y, m] = U.ym, T = today();
  const lead = (new Date(y, m, 1).getDay() + 6) % 7, n = new Date(y, m + 1, 0).getDate();
  let cells = '<i></i>'.repeat(lead), nW = 0, vM = 0;
  for (let d = 1; d <= n; d++) {
    const k = y + '-' + pad(m + 1) + '-' + pad(d), lv = level(k);
    if (lv) { nW++; vM += dayVol(S.days[k]); }
    cells += `<button class="d l${lv}${k === T ? ' today' : ''}${k > T ? ' fut' : ''}" data-a="day" data-k="${k}">${d}</button>`;
  }
  const tt = S.days[T], tType = trained(tt) ? tt.t : typeFor(T);
  return `<section class="cal sw">
    <header class="mh"><button class="arr" data-a="mon" data-d="-1">‹</button><h1 data-a="year">${MON[m]}</h1><button class="arr" data-a="mon" data-d="1">›</button></header>
    <div class="rule"></div>
    <button class="yr" data-a="year">${y}</button>
    <div class="wd"><span>M</span><span>T</span><span>W</span><span>T</span><span>F</span><span>S</span><span>S</span></div>
    <div class="grid">${cells}</div>
    <div class="notes">
      <div class="lbl">Notes</div>
      <button class="go" data-a="day" data-k="${T}"><span>Today</span><b>${trained(tt) ? 'Done · ' : ''}${tType}</b><em>›</em></button>
      <div class="trio"><div><b>${nW}</b><span>workouts</span></div><div><b>${fmtN(vM)}</b><span>lb</span></div><div><b>${streak()}</b><span>day streak</span></div></div>
    </div></section>`;
}

function calYear() {
  const y = U.ym[0], T = today();
  let html = '', nW = 0, v = 0;
  for (let m = 0; m < 12; m++) {
    const lead = (new Date(y, m, 1).getDay() + 6) % 7, n = new Date(y, m + 1, 0).getDate();
    let c = '<i></i>'.repeat(lead);
    for (let d = 1; d <= n; d++) {
      const k = y + '-' + pad(m + 1) + '-' + pad(d), lv = level(k);
      if (lv) { nW++; v += dayVol(S.days[k]); }
      c += `<i class="l${lv}${k === T ? ' t' : ''}"></i>`;
    }
    html += `<button class="mini" data-a="openm" data-m="${m}"><b>${MON[m].slice(0, 3)}</b><div class="mg">${c}</div></button>`;
  }
  return `<section class="sw yearv">
    <header class="mh"><button class="arr" data-a="mon" data-d="-12">‹</button><h1>${y}</h1><button class="arr" data-a="mon" data-d="12">›</button></header>
    <div class="rule"></div>
    <div class="year">${html}</div>
    <div class="notes"><div class="trio"><div><b>${nW}</b><span>workouts</span></div><div><b>${fmtN(v)}</b><span>lb</span></div><div><b>${streak()}</b><span>day streak</span></div></div></div>
  </section>`;
}

// ---------- day ----------
function openDay(k) {
  const T = today();
  let d = S.days[k];
  if (k === T && (!d || (!trained(d) && !d.ed && d.t !== 'rest'))) { S.days[k] = genDay(k, typeFor(k)); save(); }
  push({ v: 'day', k });
}

function stepper(i, j, f, val, unit, tap) {
  return `<div class="stp"><button data-a="st" data-i="${i}" data-j="${j}" data-f="${f}" data-d="-1">−</button>` +
    `<span class="v"${tap ? ` data-a="hold" data-i="${i}" data-j="${j}"` : ''}>${val}<small>${unit}</small></span>` +
    `<button data-a="st" data-i="${i}" data-j="${j}" data-f="${f}" data-d="1">+</button></div>`;
}

function itemHtml(it, i, k) {
  const e = EX[it.id];
  if (!e) return '';
  const side = e.u ? '/side' : '';
  const before = bestOf(it.id, k);
  let rows = '';
  it.sets.forEach((s, j) => {
    if (s.ok) {
      const pr = before && metric(e, s) > before.m;
      const q = e.k === 't' ? (s.q * 5) + (s.q >= 3 ? '+' : '') + 's left' : (s.q >= 3 ? '3+' : s.q) + ' left';
      rows += `<button class="done" data-a="undo" data-i="${i}" data-j="${j}"><span>${setTxt(e, s)}${e.u ? ' <small>/side</small>' : ''}</span><small>${q}</small>${pr ? '<em class="pr">best</em>' : ''}<i>✓</i></button>`;
      return;
    }
    let ctl = '';
    if (e.k === 'w') ctl = stepper(i, j, 'w', s.w, 'lb') + stepper(i, j, 'r', s.r, 'reps' + side);
    else if (e.k === 'b') ctl = stepper(i, j, 'r', s.r, 'reps' + side);
    else ctl = (e.ld ? stepper(i, j, 'w', s.w, 'lb') : '') + stepper(i, j, 't', s.t, 's' + side, true);
    const lab = e.k === 't' ? ['0', '5', '10', '15+'] : ['0', '1', '2', '3+'];
    rows += `<div class="set"><div class="ctl">${ctl}</div><div class="rir"><span class="lbl">${e.k === 't' ? 'sec left' : 'reps left'}</span>${lab.map((l, q) => `<button data-a="log" data-i="${i}" data-j="${j}" data-q="${q}">${l}</button>`).join('')}</div></div>`;
  });
  const wu = it.wu && !it.sets.some(s => s.ok) ? `<div class="wu">warm-up ${it.wu.map(w => w[0] + ' × ' + w[1]).join(' · ')}</div>` : '';
  return `<article class="it"><div class="ih"><button class="nm" data-a="imenu" data-i="${i}">${esc(e.n)}</button><span class="tg">${tgTxt(e, it.tg)}</span></div>${wu}${rows}</article>`;
}

function dayView({ k }) {
  const T = today(), d = S.days[k], dt = pd(k);
  const head = `<header class="top"><button class="arr" data-a="back">‹</button>${k <= T ? '<button class="arr" data-a="dmenu">⋯</button>' : ''}</header>
    <div class="dd">${WDAY[dow(k)]} · ${dt.getDate()} ${MON[dt.getMonth()]}</div>`;
  if (k > T) return head + `<h2 class="dt">Upcoming</h2><div class="rule"></div>`;
  if (!d || (!trained(d) && !d.ed && k !== T) || d.t === 'rest') {
    return head + `<h2 class="dt">Rest</h2><div class="rule"></div><button class="big" data-a="gen">Log a workout</button>`;
  }
  const mins = Math.round(dayTime(d.items) / 60), done = d.items.filter(i => i.sets.some(s => s.ok)).length;
  const all = d.items.length && d.items.every(i => i.sets.every(s => s.ok));
  const meta = all ? 'Done' + (d.dur ? ' · ' + d.dur + ' min' : '') + ' · ' + fmtN(dayVol(d)) + ' lb'
    : done ? done + ' of ' + d.items.length + ' · ' + fmtN(dayVol(d)) + ' lb' : '≈ ' + mins + ' min · ' + d.items.length + ' exercises';
  let body = '';
  for (let i = 0; i < d.items.length; i++) {
    if (partner(d.items, i) === i + 1) { body += `<div class="pair">${itemHtml(d.items[i], i, k)}${itemHtml(d.items[i + 1], i + 1, k)}</div>`; i++; }
    else body += itemHtml(d.items[i], i, k);
  }
  return head + `<h2 class="dt" data-a="dmenu">${d.t}</h2><div class="rule"></div>
    <div class="meta">${meta}</div>${body}
    <button class="add" data-a="addex">+ Exercise</button>`;
}

// ---------- library ----------
function exRowRight(id) {
  const e = EX[id], b = bestOf(id);
  return b ? setTxt(e, b.s) : '';
}
function libList(act) {
  const q = U.lq.trim().toLowerCase();
  const list = LIB.filter(e => (U.lf === 'all' || e.g === U.lf) && (!q || e.n.toLowerCase().includes(q) || e.m.toLowerCase().includes(q)));
  if (!list.length) return '<p class="empty">No match</p>';
  return list.map(e => `<button class="row${S.avoid.includes(e.id) ? ' off' : ''}" data-a="${act}" data-id="${e.id}"><span>${esc(e.n)}</span><small>${S.avoid.includes(e.id) ? 'avoid' : exRowRight(e.id)}</small></button>`).join('');
}
function filters() {
  return `<div class="chips">${['all'].concat(GROUPS).map(g => `<button class="${U.lf === g ? 'on' : ''}" data-a="lf" data-g="${g}">${g}</button>`).join('')}</div>`;
}
function search() { return `<input class="q" id="q" type="search" placeholder="Search" value="${esc(U.lq)}" autocomplete="off">`; }

function libTab() {
  const seg = `<div class="seg"><button class="${U.lt === 'ex' ? 'on' : ''}" data-a="lt" data-t="ex">Exercises</button><button class="${U.lt === 'tp' ? 'on' : ''}" data-a="lt" data-t="tp">Templates</button></div>`;
  const head = `<header class="mh solo"><h1>Library</h1></header><div class="rule"></div>${seg}`;
  if (U.lt === 'tp') {
    const rows = S.tpl.map(t => `<button class="row" data-a="tpl" data-id="${t.id}"><span>${esc(t.n)}</span><small>${t.t}${S.use[t.t] === t.id ? ' · default' : ''} · ${t.ex.length}</small></button>`).join('');
    return head + (rows || '<p class="empty">None yet</p>') + '<button class="add" data-a="newtpl">+ Template</button>';
  }
  return head + search() + filters() + `<div id="list">${libList('ex')}</div>`;
}

function pickView(p) {
  return `<header class="top"><button class="arr" data-a="back">‹</button></header><h2 class="dt sm">${p.mode === 'swap' ? 'Swap' : 'Add'}</h2><div class="rule"></div>` +
    (p.mode === 'swap' ? swapList(p) : search() + filters() + `<div id="list">${libList('pick')}</div>`);
}
function swapList(p) {
  const it = S.days[p.k].items[p.i], e = EX[it.id];
  const same = (POOL[it.s] || POOL[e.s] || []).filter(id => id !== it.id);
  const rest = LIB.filter(x => x.g === e.g && !same.includes(x.id) && x.id !== it.id).map(x => x.id);
  const row = id => `<button class="row" data-a="pick" data-id="${id}"><span>${esc(EX[id].n)}</span><small>${exRowRight(id)}</small></button>`;
  return same.map(row).join('') + '<div class="lbl gap">More ' + e.g + '</div>' + rest.map(row).join('');
}

function exView({ id }) {
  const e = EX[id], H = C().H[id] || [], b = bestOf(id), st = stateOf(id), T = today();
  const nxt = prescribe(id, add(T, 1));
  let s1 = '—', s1l = 'best', s2 = '—', s2l = 'est. max';
  if (b) {
    s1 = setTxt(e, b.s);
    if (e.k === 'w') s2 = Math.round(b.m) + '<small>lb</small>';
    else if (e.k === 'b') { s2l = 'best reps'; s2 = b.s.r; }
    else { s2l = 'longest'; s2 = b.s.t + '<small>s</small>'; }
  }
  const pts = H.map(h => ({ v: Math.round(metric(e, h.s) * 10) / 10, l: shortDate(h.k) }));
  const hist = H.slice(-8).reverse().map(h => `<div class="hr"><span>${shortDate(h.k)}</span><span>${h.all.map(s => setTxt(e, s)).join(', ')}</span></div>`).join('');
  return `<header class="top"><button class="arr" data-a="back">‹</button></header>
    <h2 class="exn">${esc(e.n)}</h2><div class="mus">${esc(e.m)}</div>
    <p class="desc">${esc(e.d)}</p>
    <div class="trio"><div><b>${s1}</b><span>${s1l}</span></div><div><b>${s2}</b><span>${s2l}</span></div><div><b>${st.n}</b><span>sessions</span></div></div>
    ${pts.length ? `<div class="lbl gap">${e.k === 'w' ? 'Estimated max' : e.k === 'b' ? 'Reps' : 'Seconds'}</div>` + lineChart(pts, 'ept') : ''}
    <div class="nextrow"><span class="lbl">Next</span><b>${tgTxt(e, nxt)}${e.u ? ' <small>/side</small>' : ''}</b></div>
    ${hist ? '<div class="lbl gap">History</div>' + hist : ''}
    <button class="tog${S.avoid.includes(id) ? ' on' : ''}" data-a="avoid" data-id="${id}"><span>Avoid</span><i></i></button>`;
}

function tplView({ id }) {
  const t = S.tpl.find(x => x.id === id);
  if (!t) return '';
  const rows = t.ex.map((x, i) => `<div class="trow"><span>${esc(EX[x] ? EX[x].n : x)}</span><button data-a="tmv" data-i="${i}" data-d="-1">↑</button><button data-a="tmv" data-i="${i}" data-d="1">↓</button><button data-a="trm" data-i="${i}">×</button></div>`).join('');
  return `<header class="top"><button class="arr" data-a="back">‹</button></header>
    <input class="tname" id="tname" value="${esc(t.n)}" placeholder="Name">
    <div class="rule left"></div>
    <div class="chips">${TYPES.map(x => `<button class="${t.t === x ? 'on' : ''}" data-a="ttype" data-t="${x}">${x}</button>`).join('')}</div>
    <button class="tog${S.use[t.t] === t.id ? ' on' : ''}" data-a="tuse"><span>Use on ${t.t} days</span><i></i></button>
    <div class="tl">${rows || '<p class="empty">Empty</p>'}</div>
    <button class="add" data-a="tadd">+ Exercise</button>
    <button class="danger" data-a="tdel">${U.armed === 'tdel' ? 'Tap again to delete' : 'Delete template'}</button>`;
}

// ---------- charts ----------
function lineChart(pts, act) {
  const W = 340, H = 150, P = { l: 34, r: 12, t: 22, b: 22 };
  const vs = pts.map(p => p.v);
  let lo = Math.min(...vs), hi = Math.max(...vs);
  if (hi - lo < 1) { lo -= 1; hi += 1; }
  const padv = (hi - lo) * 0.15; lo = Math.max(0, lo - padv); hi += padv;
  const x = i => P.l + (pts.length === 1 ? (W - P.l - P.r) / 2 : i * (W - P.l - P.r) / (pts.length - 1));
  const y = v => P.t + (H - P.t - P.b) * (1 - (v - lo) / (hi - lo));
  const sel = U.pt != null && U.pt < pts.length ? U.pt : pts.length - 1;
  const ticks = [lo, (lo + hi) / 2, hi].map(v => `<line x1="${P.l}" x2="${W - P.r}" y1="${y(v)}" y2="${y(v)}" class="gl"/><text x="${P.l - 6}" y="${y(v) + 3}" text-anchor="end">${Math.round(v)}</text>`).join('');
  const path = pts.map((p, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ',' + y(p.v).toFixed(1)).join('');
  const dots = pts.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.v)}" r="${i === sel ? 4.5 : 3}" class="${i === sel ? 'ds' : 'dt'}"/>`).join('');
  const colw = (W - P.l - P.r) / Math.max(1, pts.length - 1);
  const hits = pts.map((p, i) => `<rect x="${x(i) - colw / 2}" y="0" width="${colw}" height="${H}" fill="transparent" data-a="${act}" data-i="${i}"/>`).join('');
  const s = pts[sel], tx = Math.min(W - P.r - 2, Math.max(P.l + 2, x(sel)));
  return `<svg class="ch" viewBox="0 0 ${W} ${H}">${ticks}<path d="${path}" class="ln"/>${dots}
    <text x="${tx}" y="12" text-anchor="${x(sel) > W - 60 ? 'end' : x(sel) < P.l + 40 ? 'start' : 'middle'}" class="vl">${s.v} · ${s.l}</text>
    <text x="${P.l}" y="${H - 6}">${pts[0].l}</text><text x="${W - P.r}" y="${H - 6}" text-anchor="end">${pts[pts.length - 1].l}</text>${hits}</svg>`;
}

function barChart(vals, labels) {
  const W = 340, H = 150, P = { l: 6, r: 6, t: 22, b: 22 }, n = vals.length;
  const mx = Math.max(1, ...vals), bw = (W - P.l - P.r) / n;
  const sel = U.bar != null ? U.bar : n - 1;
  const y0 = H - P.b;
  let bars = '', hits = '';
  vals.forEach((v, i) => {
    const h = (y0 - P.t) * v / mx, x = P.l + i * bw + 2, w = bw - 4, y = y0 - h, r = Math.min(4, h, w / 2);
    if (h > 0) bars += `<path class="${i === sel ? 'bs' : 'bb'}" d="M${x},${y0}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y0}Z"/>`;
    hits += `<rect x="${P.l + i * bw}" y="0" width="${bw}" height="${H}" fill="transparent" data-a="bar" data-i="${i}"/>`;
  });
  const sx = P.l + sel * bw + bw / 2;
  return `<svg class="ch" viewBox="0 0 ${W} ${H}"><line x1="${P.l}" x2="${W - P.r}" y1="${y0}" y2="${y0}" class="ax"/>${bars}
    <text x="${Math.min(W - 40, Math.max(40, sx))}" y="12" text-anchor="middle" class="vl">${fmtN(vals[sel])} lb · ${labels[sel]}</text>
    <text x="${P.l}" y="${H - 6}">${labels[0]}</text><text x="${W - P.r}" y="${H - 6}" text-anchor="end">${labels[n - 1]}</text>${hits}</svg>`;
}

// ---------- stats ----------
function statsTab() {
  const c = C(), T = today();
  let total = 0;
  for (const k of c.keys) total += dayVol(S.days[k]);
  const wk0 = monday(T), vals = [], labels = [];
  for (let w = 11; w >= 0; w--) {
    const s = add(wk0, -7 * w);
    let v = 0;
    for (let i = 0; i < 7; i++) v += dayVol(S.days[add(s, i)]);
    vals.push(v); labels.push(shortDate(s));
  }
  const from = add(T, -27), split = { push: 0, pull: 0, legs: 0 };
  for (const k of c.keys) if (k >= from && split[S.days[k].t] != null) split[S.days[k].t]++;
  const smax = Math.max(1, split.push, split.pull, split.legs);
  const splitHtml = TYPES.map(t => `<div class="sp"><span>${t}</span><div><i style="width:${split[t] / smax * 100}%"></i></div><b>${split[t]}</b></div>`).join('');

  // hard sets per muscle, last 7 days; marker at 10/week (Schoenfeld 2017 dose-response)
  const mu = {}, f7 = add(T, -6);
  MUSCLES.forEach(m => (mu[m] = 0));
  for (const k of c.keys) if (k >= f7) for (const it of S.days[k].items) {
    const e = EX[it.id];
    if (!e) continue;
    const cr = EX_MU[it.id] || SLOT_MU[e.s] || {}, n = it.sets.filter(s => s.ok).length;
    for (const m in cr) mu[m] += cr[m] * n;
  }
  const mmax = Math.max(12, ...MUSCLES.map(m => mu[m]));
  const muHtml = MUSCLES.map(m => `<div class="sp mu"><span>${m}</span><div><i style="width:${mu[m] / mmax * 100}%"></i><em style="left:${10 / mmax * 100}%"></em></div><b>${mu[m] % 1 ? mu[m].toFixed(1) : mu[m]}</b></div>`).join('');

  const used = Object.keys(c.H).sort((a, b) => c.H[b].length - c.H[a].length).slice(0, 12);
  if (!U.sx || !c.H[U.sx]) U.sx = used[0] || null;
  let prog = '<p class="empty">Log a workout to see progress</p>';
  if (U.sx) {
    const e = EX[U.sx], pts = c.H[U.sx].map(h => ({ v: Math.round(metric(e, h.s) * 10) / 10, l: shortDate(h.k) }));
    prog = `<div class="chips scroll">${used.map(id => `<button class="${id === U.sx ? 'on' : ''}" data-a="sx" data-id="${id}">${esc(EX[id].n)}</button>`).join('')}</div>` +
      `<div class="sub">${e.k === 'w' ? 'estimated max, lb' : e.k === 'b' ? 'reps' : 'seconds'}</div>` + lineChart(pts, 'spt');
  }

  const prs = [];
  for (const id in c.H) {
    const e = EX[id]; let bm = null;
    for (const h of c.H[id]) for (const s of h.all) {
      const m = metric(e, s);
      if (bm != null && m > bm) prs.push({ k: h.k, id, s });
      if (bm == null || m > bm) bm = m;
    }
  }
  prs.sort((a, b) => (a.k < b.k ? 1 : -1));
  const prHtml = prs.slice(0, 5).map(p => `<button class="row" data-a="ex" data-id="${p.id}"><span>${esc(EX[p.id].n)}</span><small>${setTxt(EX[p.id], p.s)} · ${shortDate(p.k)}</small></button>`).join('');

  return `<header class="mh solo"><h1>Stats</h1></header><div class="rule"></div>
    <div class="trio hero"><div><b>${streak()}</b><span>day streak</span></div><div><b>${fmtN(total)}</b><span>lb lifted</span></div><div><b>${c.keys.length}</b><span>workouts</span></div></div>
    <div class="lbl gap">Weekly volume</div>${barChart(vals, labels)}
    <div class="lbl gap">Sets per muscle · 7 days</div>${muHtml}
    <div class="lbl gap">Split · 4 weeks</div>${splitHtml}
    <div class="lbl gap">Progress</div>${prog}
    ${prHtml ? '<div class="lbl gap">Recent bests</div>' + prHtml : ''}`;
}

// ---------- settings ----------
const THEMES = ['sage', 'blue', 'clay', 'night'];
function applyTheme() {
  const t = THEMES.includes(S.set.theme) ? S.set.theme : 'sage';
  document.documentElement.dataset.theme = t;
  const m = document.querySelector('meta[name=theme-color]');
  if (m) m.content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
}
function confirmSheet(title, fn) { sheet(title, [{ t: 'Erase', c: 'red', f: fn }]); }

function setTab() {
  const pool = Array.from(new Set(DEF_W.concat(S.set.w))).sort((a, b) => a - b);
  const nt = typeFor(today());
  const opt = (a, val, cur, label) => `<button class="${cur ? 'on' : ''}" data-a="${a}" data-v="${val}">${label}</button>`;
  const row = (label, ctl) => `<div class="srow"><span class="lbl">${label}</span><div class="sctl">${ctl}</div></div>`;
  return `<header class="mh solo"><h1>Settings</h1></header><div class="rule"></div>
    <div class="lbl gap sm">Dumbbells · lb</div>
    <div class="chips wts">${pool.map(w => opt('wt', w, S.set.w.includes(w), w)).join('')}<button data-a="wadd">+</button></div>
    <div class="slist">
    ${row('Bodyweight', `<input id="bw" type="number" inputmode="decimal" value="${S.set.bw || ''}" placeholder="—"><small>lb</small>`)}
    ${row('Session', [20, 30, 45].map(m => opt('min', m, S.set.min === m, m)).join('') + '<small>min</small>')}
    ${row('Rest timer', opt('rest', 1, S.set.rest, 'On') + opt('rest', 0, !S.set.rest, 'Off'))}
    ${row('Next', TYPES.map(t => opt('nxt', t, nt === t, t)).join(''))}
    ${row('Theme', THEMES.map(t => `<button class="sw-${t}${S.set.theme === t ? ' on' : ''}" data-a="theme" data-v="${t}" aria-label="${t}"></button>`).join(''))}
    ${row('Data', '<button class="more" data-a="data">Backup · Reset ›</button>')}
    </div>
    <input type="file" id="file" accept="application/json,.json" hidden>`;
}

const TABS = { cal: () => (U.year ? calYear() : calMonth()), stats: statsTab, lib: libTab, set: setTab };
const SCREENS = { day: dayView, ex: exView, pick: pickView, tpl: tplView };

// ---------- sheet / toast / timers ----------
function sheet(title, rows) {
  SH = rows;
  const el = $('#sheet');
  el.innerHTML = `<div class="sh-bg" data-a="shx"></div><div class="sh">${title ? `<div class="sh-t">${esc(title)}</div>` : ''}` +
    rows.map((r, i) => `<button class="sh-r${r.on ? ' on' : ''}${r.c ? ' ' + r.c : ''}" data-a="shp" data-i="${i}">${esc(r.t)}</button>`).join('') +
    `<button class="sh-r sh-x" data-a="shx">Cancel</button></div>`;
  el.classList.add('on');
}
const closeSheet = () => { $('#sheet').classList.remove('on'); SH = null; };

let toastT = 0;
function toast(t) {
  const el = $('#toast');
  el.textContent = t; el.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 1600);
}
const buzz = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) { } };

const RT = { end: 0, total: 0, iv: 0 };
function startRest(sec) {
  if (!S.set.rest || !sec) return;
  RT.end = Date.now() + sec * 1000; RT.total = sec;
  clearInterval(RT.iv); clearTimeout(RT.iv);
  RT.iv = setInterval(tickRest, 250);
  tickRest();
}
function tickRest() {
  const el = $('#rest'), left = Math.ceil((RT.end - Date.now()) / 1000);
  if (left <= 0) {
    clearInterval(RT.iv); RT.total = 0;
    el.innerHTML = '<span>Rest</span><b>Go</b>';
    el.classList.add('end');
    RT.iv = setTimeout(() => el.classList.remove('on', 'end'), 3200);
    return;
  }
  el.classList.remove('end');
  el.classList.add('on');
  el.innerHTML = `<span>Rest</span><b>${Math.floor(left / 60)}:${pad(left % 60)}</b><i style="width:${(left / RT.total) * 100}%"></i>`;
}

const HT = { on: false, t0: 0, iv: 0, i: 0, j: 0, goal: 0 };
function openHold(i, j) {
  const top = U.stack[U.stack.length - 1], it = S.days[top.k].items[i];
  Object.assign(HT, { on: false, t0: 0, i, j, goal: it.sets[j].t || it.tg.t || 30 });
  const el = $('#hold');
  el.innerHTML = `<div class="hn">${esc(EX[it.id].n)}</div><div class="hb" id="hb">0</div><div class="hg">${HT.goal}s</div><div class="hs" id="hs">Tap to start</div>`;
  el.classList.add('on');
}
function holdTap() {
  if (!HT.on) {
    HT.on = true; HT.t0 = Date.now(); $('#hs').textContent = 'Tap to stop'; let buzzed = false;
    HT.iv = setInterval(() => {
      const s = Math.floor((Date.now() - HT.t0) / 1000);
      $('#hb').textContent = s;
      if (!buzzed && s >= HT.goal) { buzzed = true; buzz(300); $('#hold').classList.add('hit'); }
    }, 100);
    return;
  }
  clearInterval(HT.iv);
  const s = Math.floor((Date.now() - HT.t0) / 1000), top = U.stack[U.stack.length - 1], d = S.days[top.k];
  d.items[HT.i].sets[HT.j].t = Math.max(1, s); d.ed = 1; save();
  HT.on = false;
  $('#hold').classList.remove('on', 'hit');
  render(true);
}

function summary(k) {
  const d = S.days[k], dt = pd(k), bests = [];
  for (const it of d.items) {
    const e = EX[it.id], b = bestOf(it.id, k);
    const top = it.sets.filter(s => s.ok).sort((x, y) => metric(e, y) - metric(e, x))[0];
    if (top && b && metric(e, top) > b.m) bests.push(`<div class="hr"><span>${esc(e.n)}</span><span>${setTxt(e, top)}</span></div>`);
  }
  const cells = (d.dur ? `<div><b>${d.dur}</b><span>min</span></div>` : '') + `<div><b>${fmtN(dayVol(d))}</b><span>lb</span></div><div><b>${okSets(d)}</b><span>sets</span></div>`;
  clearInterval(RT.iv); RT.total = 0; $('#rest').classList.remove('on', 'end');
  const el = $('#sum');
  el.innerHTML = `<div class="sum-in"><div class="dd">${WDAY[dow(k)]} · ${dt.getDate()} ${MON[dt.getMonth()]}</div><h2 class="dt">${d.t}</h2><div class="rule"></div>
    <div class="trio${d.dur ? '' : ' two'}">${cells}</div>
    ${bests.length ? '<div class="lbl gap">Bests</div>' + bests.join('') : ''}
    <button class="big" data-a="sumx">Close</button></div>`;
  el.classList.add('on');
}

// ---------- actions ----------
const curDay = () => { const top = U.stack[U.stack.length - 1]; return { k: top.k, d: S.days[top.k] }; };

const A = {
  back,
  day: ds => openDay(ds.k),
  mon: ds => { const d = +ds.d, m = U.ym[0] * 12 + U.ym[1] + d; U.ym = [Math.floor(m / 12), m % 12]; render(); },
  year: () => { U.year = true; render(); },
  openm: ds => { U.ym = [U.ym[0], +ds.m]; U.year = false; render(); },

  st: ds => {
    const { d } = curDay(), it = d.items[+ds.i], s = it.sets[+ds.j], dir = +ds.d, e = EX[it.id];
    if (ds.f === 'w') s.w = stepW(s.w != null ? s.w : snap(e.st || 15), dir);
    else if (ds.f === 'r') s.r = Math.max(0, (s.r || 0) + dir);
    else s.t = Math.max(5, (s.t || 0) + dir * 5);
    d.ed = 1; save(); render(true);
  },
  hold: ds => openHold(+ds.i, +ds.j),
  log: ds => {
    const { k, d } = curDay(), it = d.items[+ds.i], s = it.sets[+ds.j], e = EX[it.id];
    const i = +ds.i, b = bestOf(it.id, k);
    s.q = +ds.q; s.ok = 1; s.at = Date.now(); d.ed = 1;
    if (e.k === 'w' && s.w == null) s.w = it.tg.w;
    const last = d.items.every(x => x.sets.every(y => y.ok));
    if (last && k === today()) {
      const ts = [];
      d.items.forEach(x => x.sets.forEach(y => { if (y.at) ts.push(y.at); }));
      d.dur = Math.max(1, Math.round((Math.max(...ts) - Math.min(...ts)) / 60000) + 1);
    }
    save();
    if (b && metric(e, s) > b.m && !last) toast('New best');
    if (last) { render(true); summary(k); return; }
    // First half of a superset: go straight to the partner, rest after the pair.
    const p = partner(d.items, i);
    if (!(p > i && d.items[p].sets.some(y => !y.ok))) startRest(p >= 0 ? Math.max(REST[e.r || 'I'], REST[EX[d.items[p].id].r || 'I']) : REST[e.r || 'I']);
    render(true);
  },
  undo: ds => { const { d } = curDay(); d.items[+ds.i].sets[+ds.j].ok = 0; save(); render(true); },

  imenu: ds => {
    const { k, d } = curDay(), i = +ds.i, it = d.items[i], logged = it.sets.some(s => s.ok);
    const rows = [{ t: 'About', f: () => push({ v: 'ex', id: it.id }) }];
    if (!logged) rows.push({ t: 'Swap', f: () => push({ v: 'pick', mode: 'swap', k, i }) });
    rows.push({ t: 'Add set', f: () => { const l = it.sets[it.sets.length - 1]; it.sets.push({ w: l.w, r: l.r, t: l.t, q: null, ok: 0 }); d.ed = 1; save(); render(true); } });
    if (it.sets.length > 1 && !it.sets[it.sets.length - 1].ok) rows.push({ t: 'Remove set', f: () => { it.sets.pop(); d.ed = 1; save(); render(true); } });
    rows.push({ t: 'Remove exercise', c: 'red', f: () => { d.items.splice(i, 1); d.ed = 1; save(); render(true); } });
    sheet(EX[it.id].n, rows);
  },
  dmenu: () => {
    const { k, d } = curDay(), tr = trained(d), rows = [];
    for (const t of TYPES) rows.push({ t: cap(t), on: d && d.t === t, f: () => {
      if (tr) d.t = t; else { S.days[k] = genDay(k, t); S.days[k].ed = 1; }
      save(); render(true);
    } });
    if (!tr) rows.push({ t: 'Rest', on: d && d.t === 'rest', f: () => { S.days[k] = { t: 'rest', items: [], ed: 1 }; save(); render(); } });
    if (!tr) for (const tp of S.tpl) rows.push({ t: 'Template · ' + tp.n, f: () => { S.days[k] = genDay(k, tp.t, tp.id); S.days[k].ed = 1; save(); render(); } });
    if (!tr && d && d.t !== 'rest') rows.push({ t: 'Auto (new plan)', f: () => { S.days[k] = genDay(k, d.t, null); S.days[k].ed = 1; save(); render(); } });
    if (d) rows.push({ t: 'Clear day', c: 'red', f: () => { delete S.days[k]; save(); render(); } });
    sheet('', rows);
  },
  gen: () => { const { k } = curDay(); S.days[k] = genDay(k, typeFor(k)); S.days[k].ed = 1; save(); render(); },
  addex: () => { const { k } = curDay(); U.lq = ''; push({ v: 'pick', mode: 'add', k }); },
  pick: ds => {
    const p = U.stack[U.stack.length - 1], id = ds.id;
    if (p.mode === 'tpl') { const t = S.tpl.find(x => x.id === p.tid); t.ex.push(id); save(); back(); return; }
    const d = S.days[p.k];
    if (p.mode === 'swap') {
      const it = d.items[p.i];
      const fresh = mkItem(id, it.s, p.k);
      d.items[p.i] = fresh;
      if (d.src === 'auto' && TYPES.includes(d.t) && it.s === EX[id].s) { S.pick[d.t + ':' + it.s] = id; S.pickAt[d.t + ':' + it.s] = p.k; }
      warm(d.items);
    } else d.items.push(mkItem(id, EX[id].s, p.k));
    d.ed = 1; save(); back();
  },

  ex: ds => { U.pt = null; push({ v: 'ex', id: ds.id }); },
  lf: ds => { U.lf = ds.g; render(true); },
  lt: ds => { U.lt = ds.t; render(); },
  newtpl: () => {
    const t = { id: 't' + Date.now().toString(36), n: 'Template ' + (S.tpl.length + 1), t: 'push', ex: [] };
    S.tpl.push(t); save(); push({ v: 'tpl', id: t.id });
  },
  tpl: ds => push({ v: 'tpl', id: ds.id }),
  ttype: ds => { const t = curTpl(); if (S.use[t.t] === t.id) { delete S.use[t.t]; } t.t = ds.t; save(); render(true); },
  tuse: () => { const t = curTpl(); if (S.use[t.t] === t.id) delete S.use[t.t]; else S.use[t.t] = t.id; save(); render(true); },
  tmv: ds => { const t = curTpl(), i = +ds.i, j = i + +ds.d; if (j < 0 || j >= t.ex.length) return; [t.ex[i], t.ex[j]] = [t.ex[j], t.ex[i]]; save(); render(true); },
  trm: ds => { const t = curTpl(); t.ex.splice(+ds.i, 1); save(); render(true); },
  tadd: () => { const t = curTpl(); U.lq = ''; push({ v: 'pick', mode: 'tpl', tid: t.id }); },
  tdel: () => arm('tdel', () => { const t = curTpl(); S.tpl = S.tpl.filter(x => x !== t); for (const k in S.use) if (S.use[k] === t.id) delete S.use[k]; save(); back(); }),

  sx: ds => { U.sx = ds.id; U.pt = null; render(true); },
  bar: ds => { U.bar = +ds.i; render(true); },
  spt: ds => { U.pt = +ds.i; render(true); },
  ept: ds => { U.pt = +ds.i; render(true); },

  wt: ds => {
    const w = +ds.v, i = S.set.w.indexOf(w);
    if (i >= 0) { if (S.set.w.length > 1) S.set.w.splice(i, 1); } else S.set.w.push(w);
    save(); render(true);
  },
  wadd: () => {
    const v = parseFloat(prompt('Add weight (lb)', ''));
    if (v > 0 && v < 500 && !S.set.w.includes(v)) { S.set.w.push(v); save(); render(true); }
  },
  min: ds => { S.set.min = +ds.v; save(); render(true); },
  rest: ds => { S.set.rest = +ds.v; save(); render(true); },
  nxt: ds => { S.nx = { t: ds.v, from: today() }; save(); render(true); },
  exp: () => {
    const blob = new Blob([JSON.stringify(S)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'workout-' + today() + '.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  },
  imp: () => $('#file').click(),

  sumx: () => $('#sum').classList.remove('on'),
  avoid: ds => {
    const i = S.avoid.indexOf(ds.id);
    if (i >= 0) S.avoid.splice(i, 1); else S.avoid.push(ds.id);
    save(); render(true);
  },
  theme: ds => { S.set.theme = ds.v; save(); applyTheme(); render(true); },
  data: () => sheet('', [
    { t: 'Export backup', f: A.exp },
    { t: 'Import backup', f: A.imp },
    { t: 'Reset progress', c: 'red', f: () => confirmSheet('Erase all workouts? Settings and templates stay.', () => { backup(); S.days = {}; S.pick = {}; S.pickAt = {}; S.nx = null; save(); toast('Progress reset'); render(); }) },
    { t: 'Reset everything', c: 'red', f: () => confirmSheet('Erase everything?', () => { backup(); S = blank(); save(); applyTheme(); toast('Reset'); render(); }) },
  ]),
  shp: ds => { const r = SH[+ds.i]; closeSheet(); r.f(); },
  shx: closeSheet,
};
const curTpl = () => S.tpl.find(x => x.id === U.stack[U.stack.length - 1].id);
function backup() { try { localStorage.setItem(BAK, JSON.stringify(S)); } catch (e) { } }
let armT = 0;
function arm(name, fn) {
  if (U.armed === name) { U.armed = null; clearTimeout(armT); fn(); return; }
  U.armed = name; render(true);
  clearTimeout(armT); armT = setTimeout(() => { U.armed = null; render(true); }, 3000);
}

// ---------- wiring ----------
document.addEventListener('click', ev => {
  if (ev.target.closest('#hold')) { holdTap(); return; }
  if (ev.target.closest('#rest')) { clearInterval(RT.iv); clearTimeout(RT.iv); RT.total = 0; $('#rest').classList.remove('on', 'end'); return; }
  const nb = ev.target.closest('#nav button');
  if (nb) {
    if (nb.dataset.t === 'cal' && U.tab === 'cal') { U.year = false; U.ym = [new Date().getFullYear(), new Date().getMonth()]; }
    U.tab = nb.dataset.t; U.bar = null; U.pt = null; U.armed = null; render(); return;
  }
  const el = ev.target.closest('[data-a]');
  if (el && A[el.dataset.a]) A[el.dataset.a](el.dataset, el, ev);
});
document.addEventListener('input', ev => {
  if (ev.target.id === 'q') { U.lq = ev.target.value; const top = U.stack[U.stack.length - 1]; $('#list').innerHTML = libList(top ? 'pick' : 'ex'); }
});
document.addEventListener('change', ev => {
  const t = ev.target;
  if (t.id === 'bw') { S.set.bw = Math.max(0, parseFloat(t.value) || 0); save(); }
  if (t.id === 'tname') { const tp = curTpl(); tp.n = t.value.trim() || tp.n; save(); }
  if (t.id === 'file' && t.files[0]) {
    const r = new FileReader();
    r.onload = () => {
      try {
        const s = JSON.parse(r.result);
        if (!s || s.v !== 1 || !s.days) throw 0;
        backup(); localStorage.setItem(KEY, JSON.stringify(s)); S = load(); CACHE = null; applyTheme(); toast('Imported'); render();
      } catch (e) { toast('Not a backup file'); }
    };
    r.readAsText(t.files[0]);
  }
});

// swipe months / years on the calendar
let tx0 = null, ty0 = 0;
document.addEventListener('touchstart', ev => {
  if (U.stack.length || U.tab !== 'cal' || !ev.target.closest('.sw')) { tx0 = null; return; }
  tx0 = ev.touches[0].clientX; ty0 = ev.touches[0].clientY;
}, { passive: true });
document.addEventListener('touchend', ev => {
  if (tx0 == null) return;
  const dx = ev.changedTouches[0].clientX - tx0, dy = ev.changedTouches[0].clientY - ty0;
  tx0 = null;
  if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) A.mon({ d: (dx < 0 ? 1 : -1) * (U.year ? 12 : 1) });
}, { passive: true });

// iOS back-swipe / Android back button closes screens
window.addEventListener('popstate', () => { closeSheet(); if (U.stack.length) { U.stack.pop(); U.pt = null; render(); } });

applyTheme();
render();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
