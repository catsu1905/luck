import { CATEGORY_ICONS, UI, icon, catIcon } from './icons.js';
import { mountWater } from './water.js';

/* =========================================================
   Penyimpanan & status
   ========================================================= */
const K = { motion: 'kantong.motion', data: 'kantong.data', queue: 'kantong.queue', conn: 'kantong.conn', theme: 'kantong.theme', hide: 'kantong.hide' };
const load = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
const save = (k, v) => localStorage.setItem(k, JSON.stringify(v));

const TINTS = ['#0A5BD3', '#0E9F8E', '#7A4DE0', '#E0662A', '#D63C83', '#3E8E2F', '#B8860B', '#4B5D7A'];

const state = {
  data: load(K.data, null),
  queue: load(K.queue, []),
  conn: load(K.conn, { url: '', pin: '' }),
  view: 'home',
  month: monthOf(today()),
  filter: 'semua',
  hide: load(K.hide, false),
  syncing: false,
};
if (!state.data) state.data = demoData();
const remote = () => !!(state.conn.url && state.conn.pin);

/* =========================================================
   Util tanggal & angka
   ========================================================= */
function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function monthOf(date) { return String(date).slice(0, 7); }
function shiftMonth(m, n) {
  const [y, mo] = m.split('-').map(Number);
  const d = new Date(y, mo - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
function monthLabel(m, long = false) {
  const [y, mo] = m.split('-').map(Number);
  return new Date(y, mo - 1, 1).toLocaleDateString('id-ID', { month: long ? 'long' : 'short', year: 'numeric' });
}
function dayLabel(date) {
  const [y, m, d] = date.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  if (date === today()) return 'Hari ini';
  const yest = new Date(); yest.setDate(yest.getDate() - 1);
  if (dt.toDateString() === yest.toDateString()) return 'Kemarin';
  return dt.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'short' });
}
const rp = (n) => (n < 0 ? '-Rp ' : 'Rp ') + Math.abs(Math.round(n)).toLocaleString('id-ID');
function short(n) {
  const a = Math.abs(n), s = n < 0 ? '-' : '';
  if (a >= 1e6) return s + (a / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + 'jt';
  if (a >= 1e3) return s + Math.round(a / 1e3).toLocaleString('id-ID') + 'rb';
  return s + Math.round(a);
}
const digits = (s) => Number(String(s).replace(/[^\d]/g, '')) || 0;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

/* =========================================================
   Hitungan: amplop dengan rollover, target, saldo
   ========================================================= */
const cats = () => [...state.data.categories].sort((a, b) => a.order - b.order);
const catById = (id) => state.data.categories.find((c) => c.id === id);

function valueAt(list, month) {
  let best = null;
  // baris belakangan menang kalau bulannya sama (data lama di Sheets bisa punya baris dobel)
  for (const x of list) if (x.month <= month && (!best || x.month >= best.month)) best = x;
  return best ? best.v : 0;
}
const limitList = (catId) => state.data.limits.filter((l) => l.categoryId === catId).map((l) => ({ month: l.month, v: l.limit }));
const limitAt = (catId, month) => valueAt(limitList(catId), month);
const targetAt = (month) => valueAt(state.data.targets.map((t) => ({ month: t.month, v: t.target })), month);

function sumMonth(month, fn) {
  let s = 0;
  for (const t of state.data.transactions) if (monthOf(t.date) === month && fn(t)) s += t.amount;
  return s;
}

// Sisa bulan lalu (plus atau minus) dibawa ke bulan berikutnya, kecuali toggle-nya dimatikan per kategori
// (disimpan di Pengaturan sebagai carry.<id> = off).
const carryOn = (catId) => state.data.settings['carry.' + catId] !== 'off';
// "Sisa kembali" mengurangi pemakaian amplop, bukan dihitung pemasukan.
function envelope(catId, month) {
  const lims = limitList(catId);
  if (!lims.length) return { base: 0, carry: 0, budget: 0, spent: sumNet(catId, month) };
  let m = lims.map((l) => l.month).sort()[0];
  let carry = 0;
  let res = { base: 0, carry: 0, budget: 0, spent: 0 };
  if (m > month) return { ...res, spent: sumNet(catId, month) };
  while (m <= month) {
    const base = valueAt(lims, m);
    const spent = sumNet(catId, m);
    res = { base, carry, budget: base + carry, spent };
    carry = carryOn(catId) ? base + carry - spent : 0;
    m = shiftMonth(m, 1);
  }
  return res;
}
function sumNet(catId, month) {
  return sumMonth(month, (t) => t.categoryId === catId && t.type === 'keluar') -
         sumMonth(month, (t) => t.categoryId === catId && t.type === 'kembali');
}
function balance() {
  let s = Number(state.data.settings.saldoAwal) || 0;
  for (const t of state.data.transactions) s += t.type === 'keluar' ? -t.amount : t.amount;
  return s;
}
function level(pct) { return pct >= 90 ? 'bad' : pct >= 70 ? 'warn' : 'ok'; }

function catColor(cat) {
  const i = Math.max(0, cats().findIndex((c) => c.id === cat?.id));
  const c = cat?.color || TINTS[i % TINTS.length];
  return `color-mix(in srgb, ${c} 78%, var(--text))`;
}
// ikon kategori tanpa kotak, diwarnai sesuai kategori
const chip = (cat) => catIcon(cat?.icon, '', `--mark:${catColor(cat)}`);
// air: lvl 0-100, kelas ok/warn/bad/target, key untuk animasi dari level sebelumnya
const water = (key, lvl, cls) => `<canvas class="water water-cv" aria-hidden="true" data-wkey="${key}" data-kind="${cls}" data-lvl="${Math.max(0, Math.min(100, Math.round(lvl)))}"></canvas>`;

/* =========================================================
   Data: lokal dulu, lalu antre ke Google Sheets
   ========================================================= */
function persist() { save(K.data, state.data); save(K.queue, state.queue); }

function mutate(action, payload, applyLocal) {
  applyLocal();
  if (remote()) state.queue.push({ action, payload });
  persist();
  render();
  if (remote()) flush();
}

async function api(action, payload = {}) {
  const res = await fetch(state.conn.url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // text/plain: hindari preflight CORS
    body: JSON.stringify({ pin: state.conn.pin, action, payload }),
  });
  const j = await res.json();
  if (!j.ok) throw Object.assign(new Error(j.error || 'Gagal'), { server: true });
  return j;
}

async function flush() {
  if (state.syncing || !remote()) return;
  state.syncing = true; renderSync();
  try {
    while (state.queue.length) {
      const item = state.queue[0];
      try { await api(item.action, item.payload); }
      catch (e) {
        if (!e.server) throw e;                // offline: berhenti, coba lagi nanti
        toast('Ditolak server: ' + e.message);  // data salah: buang dari antrean
        state.resync = true;
      }
      state.queue.shift(); persist();
    }
  } catch { /* offline */ }
  state.syncing = false; renderSync();
  // ada yang ditolak: ambil ulang data dari Sheets supaya tampilan sama dengan isi Sheets
  if (state.resync && !state.queue.length) { state.resync = false; pull(); }
}

async function pull(silent = true) {
  if (!remote()) return;
  await flush();
  if (state.queue.length) return; // masih offline
  try {
    state.syncing = true; renderSync();
    const j = await api('getAll');
    state.data = normalize(j.data);
    persist(); render();
    if (!silent) toast('Data tersinkron');
  } catch (e) {
    if (!silent) toast(e.server ? e.message : 'Tidak bisa terhubung');
  } finally { state.syncing = false; renderSync(); }
}

// Sheets kadang menyimpan "2026-12" / "2026-12-04" sebagai tanggal, lalu API mengirimnya sebagai
// timestamp UTC ("2026-12-03T17:00:00.000Z" = 4 Des di WIB). Ubah balik ke tanggal lokal.
function localDay(v) {
  const x = String(v ?? '');
  if (!/T.*(Z|[+-]\d\d:?\d\d)$/.test(x)) return x.slice(0, 10);
  const d = new Date(x);
  if (isNaN(d)) return x.slice(0, 10);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
const localMonth = (v) => localDay(v).slice(0, 7);

function normalize(d) {
  return {
    categories: (d.categories || []).map((c) => ({ ...c, order: Number(c.order) || 0, active: c.active !== false, home: c.home !== false })),
    limits: (d.limits || []).map((l) => ({ ...l, month: localMonth(l.month), limit: Number(l.limit) || 0 })),
    targets: (d.targets || []).map((t) => ({ ...t, month: localMonth(t.month), target: Number(t.target) || 0 })),
    transactions: (d.transactions || []).map((t) => ({ ...t, amount: Number(t.amount) || 0, date: localDay(t.date) })),
    settings: d.settings || {},
  };
}

const actions = {
  addTx(tx) { mutate('addTx', tx, () => state.data.transactions.push(tx)); },
  updateTx(tx) { mutate('updateTx', tx, () => { const i = state.data.transactions.findIndex((t) => t.id === tx.id); state.data.transactions[i] = { ...state.data.transactions[i], ...tx }; }); },
  deleteTx(id) { mutate('deleteTx', { id }, () => { state.data.transactions = state.data.transactions.filter((t) => t.id !== id); }); },
  saveCategory(c) {
    mutate('saveCategory', c, () => {
      const i = state.data.categories.findIndex((x) => x.id === c.id);
      if (i >= 0) state.data.categories[i] = { ...state.data.categories[i], ...c }; else state.data.categories.push(c);
    });
  },
  deleteCategory(id) {
    mutate('deleteCategory', { id }, () => {
      state.data.categories = state.data.categories.filter((c) => c.id !== id);
      state.data.limits = state.data.limits.filter((l) => l.categoryId !== id);
      delete state.data.settings['carry.' + id];
    });
  },
  setLimit(l) {
    mutate('setLimit', l, () => {
      const x = state.data.limits.findLast((y) => y.month === l.month && y.categoryId === l.categoryId);
      if (x) x.limit = l.limit; else state.data.limits.push(l);
    });
  },
  setTarget(t) {
    mutate('setTarget', t, () => {
      const x = state.data.targets.findLast((y) => y.month === t.month);
      if (x) x.target = t.target; else state.data.targets.push(t);
    });
  },
  setSetting(key, value) { mutate('setSetting', { key, value }, () => { state.data.settings[key] = value; }); },
};

/* =========================================================
   Render
   ========================================================= */
const $ = (s, r = document) => r.querySelector(s);
const app = $('#app');

let lastScreen = '';
function render() {
  const v = state.view;
  const screen = v + '|' + state.month;
  const entering = screen !== lastScreen;
  lastScreen = screen;
  app.innerHTML = v === 'home' ? viewHome() : v === 'riwayat' ? viewRiwayat() : v === 'amplop' ? viewAmplop() : v === 'tren' ? viewTren() : viewAtur();
  document.querySelectorAll('.nav a').forEach((a) => a.classList.toggle('on', a.dataset.view === v));
  renderSync();
  fillWater();
  runCounters();
  app.classList.toggle('enter', entering);
  if (entering) {
    app.querySelectorAll('.page-head, .filters, .lift, .sec-head, .env, .wrap > .glass, .day-label, .wrap > .seg, .wrap > .lbl, .wrap > .btn, .wrap > p')
      .forEach((el, i) => { el.classList.add('anim'); el.style.setProperty('--i', Math.min(i, 14)); });
  }
}

// angka menghitung naik/turun dari nilai sebelumnya
const lastNum = {};
function count(key, value, fmt) {
  return `<span data-count="${key}" data-to="${value}" data-fmt="${fmt}">${fmt === 'rp' ? rp(lastNum[key] ?? 0) : short(lastNum[key] ?? 0)}</span>`;
}
function runCounters() {
  const reduce = motionOff();
  app.querySelectorAll('[data-count]').forEach((el) => {
    const key = el.dataset.count, to = Number(el.dataset.to), from = lastNum[key] ?? 0;
    const f = el.dataset.fmt === 'rp' ? rp : short;
    lastNum[key] = to;
    if (reduce || from === to) { el.textContent = f(to); return; }
    const t0 = performance.now(), dur = 800;
    const step = (now) => {
      const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      el.textContent = f(from + (to - from) * e);
      if (k < 1 && el.isConnected) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

function fillWater() { mountWater(app, { motionOff: motionOff() }); }


function monthPill() {
  const isNow = state.month === monthOf(today());
  return `<div class="month-pill ${state.view === 'home' ? 'hglass' : 'glass'}">
    <button data-act="prev" aria-label="Bulan sebelumnya">${icon(UI.left)}</button>
    <span>${isNow ? 'Bulan ini' : monthLabel(state.month)}</span>
    <button data-act="next" aria-label="Bulan berikutnya" ${isNow ? 'disabled style="opacity:.35"' : ''}>${icon(UI.right)}</button>
  </div>`;
}

// kartu amplop berisi air: air = sisa amplop, makin dipakai makin surut.
// mode 'cat' (Beranda) → ketuk untuk catat; mode 'edit' (tab Amplop) → ketuk untuk ubah kategori
function envCard(c, e, mode) {
  const used = e.budget > 0 ? Math.round((e.spent / e.budget) * 100) : (e.spent > 0 ? 100 : 0);
  const rest = e.budget > 0 ? Math.max(0, 100 - used) : 0;
  const lv = rest > 30 ? 'ok' : rest > 10 ? 'warn' : 'bad';
  const left = e.budget - e.spent;
  const carry = e.carry ? `<div class="fig num">${e.carry > 0 ? 'termasuk +' + short(e.carry) : 'dipotong ' + short(-e.carry)} bln lalu</div>` : '';
  const attr = mode === 'edit' ? `data-edit-cat="${c.id}"` : `data-cat="${c.id}"`;
  const off = mode === 'edit' && !c.active;
  const tags = mode === 'edit' ? (off ? 'Nonaktif' : c.home === false ? 'Tidak di Beranda' : '') : '';
  const foot = e.budget > 0 ? used + '% terpakai' : 'Tanpa limit';
  const big = e.budget > 0 || mode !== 'edit'
    ? `${count('env-' + c.id, left, 'short')}<small>${left >= 0 ? 'sisa' : 'lewat'}</small>`
    : `${count('env-' + c.id, e.spent, 'short')}<small>terpakai</small>`;
  return `<button class="env glass tank${off ? ' off' : ''}" ${attr}>
    ${water('env-' + c.id, rest, lv)}
    <span class="mark" style="--mark:${catColor(c)}">${catIcon(c.icon)}</span>
    <div class="name">${esc(c.name)}</div>
    <div class="big num ${left < 0 && e.budget > 0 ? 't-bad' : ''}">${big}</div>
    <div class="fig num">${e.budget > 0 ? 'dari ' + short(e.budget) : mode === 'edit' ? 'ketuk untuk atur limit' : ''}</div>${carry}
    <div class="foot"><span class="num t-${lv}">${foot}</span>${tags ? `<span>${tags}</span>` : ''}</div>
  </button>`;
}

// kartu pemasukan: air naik sesuai porsinya terhadap target bulan itu
function incomeCard(c, m, tgt) {
  const n = sumMonth(m, (t) => t.categoryId === c.id && t.type === 'masuk');
  const pct = tgt ? Math.min(100, Math.round((n / tgt) * 100)) : (n ? 100 : 0);
  return `<button class="env glass tank${c.active ? '' : ' off'}" data-edit-cat="${c.id}">
    ${water('inc-' + c.id, pct, 'target')}
    <span class="mark" style="--mark:${catColor(c)}">${catIcon(c.icon)}</span>
    <div class="name">${esc(c.name)}</div>
    <div class="big num">${count('inc-' + c.id, n, 'short')}<small>masuk</small></div>
    <div class="fig num">${tgt ? pct + '% dari target' : 'bulan ini'}</div>
    <div class="foot"><span class="num">${c.active ? '' : 'Nonaktif'}</span></div>
  </button>`;
}

function targetCard(m) {
  const inc = sumMonth(m, (t) => t.type === 'masuk');
  const tgt = targetAt(m);
  const isPast = m < monthOf(today());
  const tPct = tgt ? Math.round((inc / tgt) * 100) : 0;

  const tMark = `<span class="mark">${icon(UI.target)}</span>`;
  let targetHtml;
  if (!tgt) {
    targetHtml = `${tMark}<div class="target-row"><span class="t-label">Target pendapatan</span>
      <button class="link" data-act="target">Atur target</button></div>
      <div class="sub">Belum ada target untuk ${monthLabel(m, true)}.</div>`;
  } else {
    const done = inc >= tgt;
    const status = done ? `<span class="t-ok">Tercapai</span>` : isPast ? `<span class="t-bad">Tidak tercapai, kurang ${rp(tgt - inc)}</span>` : `Kurang ${rp(tgt - inc)} lagi`;
    // air naik: makin penuh makin dekat target
    targetHtml = `${water('target', tPct, 'target')}${tMark}
      <div class="target-row"><span class="t-label">Target pendapatan</span>
        <span class="pct num ${done ? 't-ok' : ''}">${tPct}%</span></div>
      <div class="target-val num">${count('tinc', inc, 'rp')} <span class="suf">/ ${short(tgt)}</span></div>
      <div class="sub">${status}</div>`;
  }

  return targetHtml;
}

function viewHome() {
  const m = state.month;
  const inc = sumMonth(m, (t) => t.type === 'masuk');
  const out = sumMonth(m, (t) => t.type === 'keluar') - sumMonth(m, (t) => t.type === 'kembali');
  const envs = cats().filter((c) => c.type === 'keluar' && c.active && c.home !== false)
    .map((c) => ({ c, e: envelope(c.id, m) }))
    .filter(({ e }) => e.budget > 0 || e.spent > 0);
  const totalLeft = envs.reduce((s, { e }) => s + Math.max(0, e.budget - e.spent), 0);

  const envHtml = envs.length ? envs.map(({ c, e }) => envCard(c, e, 'cat')).join('') : `<div class="empty" style="grid-column:1/-1">Belum ada amplop. Buat di menu <b>Amplop</b>.</div>`;

  const recent = txOfMonth(m).slice(0, 5);
  const bal = balance();

  return `
  <header class="head">
    <div class="head-top">
      <div class="brand"><div class="logo-txt">LUCK<small><span class="sync-dot" id="syncDot"></span> <span id="syncText"></span></small></div></div>
      <div style="display:flex;gap:8px;align-items:center">${monthPill()}
        <button class="round-btn hglass" data-act="theme" aria-label="Ganti tema">${icon(isDark() ? UI.sun : UI.moon)}</button></div>
    </div>
    <div class="balance">
      <label>Saldo saat ini <button data-act="hide" aria-label="Sembunyikan saldo">${icon(state.hide ? UI.eyeOff : UI.eye)}</button></label>
      <div class="amount num">${state.hide ? 'Rp ••••••' : count('bal', bal, 'rp')}</div>
    </div>
    <div class="flow">
      <div>Masuk ${m === monthOf(today()) ? 'bulan ini' : monthLabel(m)}<b class="num">${state.hide ? '••••' : count('inc', inc, 'rp')}</b></div>
      <div>Keluar bersih<b class="num">${state.hide ? '••••' : count('out', out, 'rp')}</b></div>
    </div>
  </header>
  <div class="wrap">
    <div class="glass tank target lift">${targetCard(m)}</div>
    <div class="sec-head"><h2>Amplop</h2><span class="aside num">Sisa total ${short(totalLeft)}</span></div>
    <div class="env-grid">${envHtml}</div>
    <div class="sec-head"><h2>Transaksi terakhir</h2><button class="link" data-go="riwayat">Lihat semua</button></div>
    <div class="glass">${recent.length ? `<div class="tx-list">${recent.map(txRow).join('')}</div>` : `<div class="empty">Belum ada transaksi di ${monthLabel(m, true)}.</div>`}</div>
  </div>`;
}

function txOfMonth(m) {
  return state.data.transactions.filter((t) => monthOf(t.date) === m)
    .sort((a, b) => (b.date + (b.created || '')).localeCompare(a.date + (a.created || '')));
}

function txRow(t) {
  const c = catById(t.categoryId);
  const sign = t.type === 'keluar' ? '-' : '+';
  const cls = t.type === 'masuk' ? 'in' : t.type === 'kembali' ? 'back' : '';
  const kind = { keluar: 'Pengeluaran', masuk: 'Pemasukan', kembali: 'Sisa kembali' }[t.type];
  const sub = t.note ? (t.type === 'kembali' ? 'Sisa kembali · ' : '') + (c?.name || '-') : kind;
  return `<button class="tx" data-tx="${t.id}">${chip(c)}
    <div class="mid"><b>${esc(t.note || c?.name || 'Tanpa kategori')}</b><small>${esc(sub)}</small></div>
    <span class="amt num ${cls}">${sign}${state.hide ? '•••' : rp(t.amount).replace('Rp ', 'Rp')}</span></button>`;
}

function viewRiwayat() {
  const m = state.month;
  const f = state.filter;
  const list = txOfMonth(m).filter((t) => f === 'semua' || t.type === f);
  const groups = {};
  list.forEach((t) => (groups[t.date] ||= []).push(t));
  const pills = [['semua', 'Semua'], ['keluar', 'Pengeluaran'], ['masuk', 'Pemasukan'], ['kembali', 'Sisa kembali']]
    .map(([k, l]) => `<button class="pill ${f === k ? 'on' : ''}" data-filter="${k}">${l}</button>`).join('');
  const body = Object.keys(groups).length ? Object.entries(groups).map(([d, ts]) =>
    `<div class="day-label">${dayLabel(d)}</div><div class="glass"><div class="tx-list">${ts.map(txRow).join('')}</div></div>`).join('')
    : `<div class="empty">Tidak ada transaksi.</div>`;
  return `<div class="page-head"><h1>Riwayat</h1>${monthPill()}</div>
    <div class="wrap"><div class="filters">${pills}</div>${body}</div>`;
}

function viewAmplop() {
  const m = state.month;
  const tgt = targetAt(m);
  const out = cats().filter((c) => c.type === 'keluar' && c.active);
  const inc = cats().filter((c) => c.type === 'masuk' && c.active);
  const off = cats().filter((c) => !c.active);
  const totalBudget = out.filter((c) => c.active).reduce((s, c) => s + (limitAt(c.id, m) || 0), 0);
  const empty = '<div class="empty" style="grid-column:1/-1">Belum ada.</div>';
  return `<div class="page-head"><h1>Amplop</h1>${monthPill()}</div>
  <div class="wrap">
    <div class="glass tank target">${targetCard(m)}${tgt ? '<button class="link t-edit" data-act="target">Ubah target</button>' : ''}</div>
    <div class="sec-head"><h2>Pengeluaran</h2><span class="aside num">Budget ${short(totalBudget)}/bln</span></div>
    <div class="env-grid">${out.map((c) => envCard(c, envelope(c.id, m), 'edit')).join('') || empty}</div>
    <div class="sec-head"><h2>Pemasukan</h2></div>
    <div class="env-grid">${inc.map((c) => incomeCard(c, m, tgt)).join('') || empty}</div>
    ${off.length ? `<details class="off-group"><summary class="sec-head"><h2>Nonaktif</h2><span class="aside">${off.length} kategori</span></summary>
      <div class="env-grid">${off.map((c) => (c.type === 'masuk' ? incomeCard(c, m, tgt) : envCard(c, envelope(c.id, m), 'edit'))).join('')}</div></details>` : ''}
    <button class="btn" data-act="new-cat">Tambah kategori</button>
    <p class="sub" style="padding:0 4px">Ketuk kotak untuk ubah nama, limit, ikon, atau hapus. Kategori yang dimatikan pindah ke bagian Nonaktif. Sisa amplop otomatis pindah ke bulan berikutnya. Kalau lewat budget, kelebihannya ikut mengurangi amplop bulan depan.</p>
  </div>`;
}

/* =========================================================
   Tren: pendapatan vs pengeluaran 6 bulan
   ========================================================= */
function monthFlow(m) {
  const inc = sumMonth(m, (t) => t.type === 'masuk');
  const out = sumMonth(m, (t) => t.type === 'keluar') - sumMonth(m, (t) => t.type === 'kembali');
  return { m, inc, out };
}
const pctChange = (cur, prev) => (prev ? Math.round(((cur - prev) / prev) * 100) : null);

// naik/turun dibanding bulan lalu. goodUp: untuk pendapatan naik = bagus, untuk pengeluaran turun = bagus
function changeChip(cur, prev, goodUp, prevM) {
  const p = pctChange(cur, prev);
  const pm = monthLabel(prevM).split(' ')[0];
  if (p === null) return `<span class="chg">Belum ada data ${pm}</span>`;
  if (p === 0) return `<span class="chg">Sama dengan ${pm}</span>`;
  const good = goodUp ? p > 0 : p < 0;
  return `<span class="chg ${good ? 't-ok' : 't-bad'}">${icon(p > 0 ? UI.up : UI.down)}${Math.abs(p)}% dari ${pm}</span>`;
}

function trenChart(rows, sel) {
  const W = 340, H = 190, L = 34, R = 4, T = 14, B = 22;
  const pw = W - L - R, ph = H - T - B;
  const max = Math.max(1, ...rows.flatMap((r) => [r.inc, r.out]));
  const stepRaw = max / 3, mag = Math.pow(10, Math.floor(Math.log10(stepRaw)));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((v) => v >= stepRaw);
  const top = step * 3;
  const y = (v) => T + ph - (v / top) * ph;
  const gw = pw / rows.length, bw = Math.min(16, (gw - 14) / 2);
  const bar = (x, v, cls, i) => {
    if (v <= 0) return '';
    const h = Math.max(2, (v / top) * ph), yy = T + ph - h, r = Math.min(4, h / 2);
    return `<path class="bar ${cls}" style="--i:${i}" d="M${x} ${T + ph}V${yy + r}q0-${r} ${r}-${r}h${bw - 2 * r}q${r} 0 ${r} ${r}V${T + ph}Z"/>`;
  };
  let g = '';
  for (let k = 0; k <= 3; k++) {
    const yy = y(step * k);
    g += `<line class="grid${k ? '' : ' base'}" x1="${L}" x2="${W - R}" y1="${yy}" y2="${yy}"/><text class="ax" x="${L - 6}" y="${yy + 3.5}" text-anchor="end">${k ? short(step * k) : '0'}</text>`;
  }
  rows.forEach((r, i) => {
    const cx = L + gw * i + gw / 2, x1 = cx - bw - 1, x2 = cx + 1;
    const on = r.m === sel;
    g += `<g class="grp${on ? ' on' : ''}" data-tren="${r.m}">
      <rect class="hit" x="${L + gw * i}" y="${T}" width="${gw}" height="${ph + B}"/>
      ${bar(x1, r.inc, 's-in', i)}${bar(x2, r.out, 's-out', i)}
      ${on && r.inc > 0 ? `<text class="dl" x="${x1 + bw / 2}" y="${y(r.inc) - 4}" text-anchor="middle">${short(r.inc)}</text>` : ''}
      ${on && r.out > 0 ? `<text class="dl" x="${x2 + bw / 2}" y="${y(r.out) - 4}" text-anchor="middle">${short(r.out)}</text>` : ''}
      <text class="mx${on ? ' on' : ''}" x="${cx}" y="${H - 6}" text-anchor="middle">${monthLabel(r.m).split(' ')[0]}</text>
    </g>`;
  });
  return `<svg class="tren-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Grafik pendapatan dan pengeluaran 6 bulan">${g}</svg>`;
}

function viewTren() {
  const end = state.month;
  const rows = [];
  for (let k = 5; k >= 0; k--) rows.push(monthFlow(shiftMonth(end, -k)));
  const sel = rows.find((r) => r.m === state.trenSel) ? state.trenSel : end;
  const cur = monthFlow(sel), prevM = shiftMonth(sel, -1), prev = monthFlow(prevM);
  const diff = cur.inc - cur.out;
  const ratio = cur.inc ? Math.round((cur.out / cur.inc) * 100) : null;
  const withData = rows.filter((r) => r.inc || r.out);
  const avg = (k) => (withData.length ? withData.reduce((s, r) => s + r[k], 0) / withData.length : 0);
  const table = [...rows].reverse().map((r) => {
    const d = r.inc - r.out;
    return `<button class="t-row${r.m === sel ? ' on' : ''}" data-tren="${r.m}">
      <span>${monthLabel(r.m)}</span><span class="num">${short(r.inc)}</span><span class="num">${short(r.out)}</span>
      <span class="num ${d < 0 ? 't-bad' : d > 0 ? 't-ok' : ''}">${d > 0 ? '+' : ''}${short(d)}</span></button>`;
  }).join('');
  return `<div class="page-head"><h1>Tren</h1>${monthPill()}</div>
  <div class="wrap tren">
    <div class="glass card-pad">
      <div class="t-label">${monthLabel(sel, true)}</div>
      <div class="flow2">
        <div><small><i class="sw s-in"></i>Pendapatan</small><b class="num">${count('tr-in', cur.inc, 'short')}</b>${changeChip(cur.inc, prev.inc, true, prevM)}</div>
        <div><small><i class="sw s-out"></i>Pengeluaran</small><b class="num">${count('tr-out', cur.out, 'short')}</b>${changeChip(cur.out, prev.out, false, prevM)}</div>
      </div>
      <div class="sub">${diff >= 0 ? `<span class="t-ok">Surplus ${rp(diff)}</span>` : `<span class="t-bad">Defisit ${rp(-diff)}</span>`}${ratio !== null ? ` · pengeluaran ${ratio}% dari pendapatan` : ''}</div>
    </div>
    <div class="glass card-pad">
      <div class="legend"><span><i class="sw s-in"></i>Pendapatan</span><span><i class="sw s-out"></i>Pengeluaran bersih</span></div>
      ${trenChart(rows, sel)}
      <div class="sub">Ketuk bulan di grafik untuk lihat detailnya. Pengeluaran bersih = keluar dikurangi sisa kembali.</div>
    </div>
    <div class="sec-head"><h2>6 bulan terakhir</h2><span class="aside num">Rata-rata ${short(avg('inc'))} / ${short(avg('out'))}</span></div>
    <div class="glass group"><div class="t-row t-head"><span>Bulan</span><span>Masuk</span><span>Keluar</span><span>Selisih</span></div>${table}</div>
  </div>`;
}

function viewAtur() {
  const th = load(K.theme, 'auto');
  const seg = [['auto', 'Otomatis'], ['light', 'Terang'], ['dark', 'Gelap']]
    .map(([k, l]) => `<button class="${th === k ? 'on' : ''}" data-theme-set="${k}">${l}</button>`).join('');
  return `<div class="page-head"><h1>Atur</h1></div>
  <div class="wrap">
    <label class="lbl">Tampilan</label>
    <div class="seg">${seg}</div>

    <label class="lbl">Animasi</label>
    <div class="seg two">${[['on', 'Selalu nyala'], ['system', 'Ikut pengaturan HP']].map(([k, l]) => `<button class="${load(K.motion, 'on') === k ? 'on' : ''}" data-motion-set="${k}">${l}</button>`).join('')}</div>

    <label class="lbl">Saldo</label>
    <div class="glass group"><button class="row" data-act="saldo-awal"><div class="mid"><b>Saldo awal</b><small>Uang yang sudah ada sebelum mulai mencatat</small></div>
      <span class="end num">${short(Number(state.data.settings.saldoAwal) || 0)}${icon(UI.right)}</span></button></div>

    <label class="lbl">Sumber data</label>
    <div class="glass card-pad">
      <div style="display:flex;align-items:center;gap:8px;font-weight:600">${remote() ? '<span class="sync-dot"></span> Google Sheets' : '<span class="sync-dot pending"></span> Lokal di HP ini'}</div>
      <p class="sub" style="margin-top:6px">${remote() ? 'Semua catatan tersimpan di Sheets kamu. Kalau offline, catatan diantre lalu dikirim otomatis.' : 'Data sekarang masih contoh dan hanya tersimpan di browser ini. Sambungkan ke Google Sheets supaya aman.'}</p>
      <label class="lbl">URL Web App (Apps Script)</label>
      <input class="field" id="cUrl" placeholder="https://script.google.com/macros/s/.../exec" value="${esc(state.conn.url)}" autocomplete="off" />
      <label class="lbl">PIN</label>
      <input class="field" id="cPin" type="password" inputmode="numeric" placeholder="PIN yang kamu set di Apps Script" value="${esc(state.conn.pin)}" autocomplete="off" />
      <button class="btn" data-act="connect">${remote() ? 'Simpan & sinkron ulang' : 'Sambungkan'}</button>
      ${remote() ? '<button class="btn ghost" data-act="disconnect">Putuskan (kembali ke lokal)</button>' : ''}
    </div>

    <label class="lbl">Lainnya</label>
    <div class="glass group">
      <button class="row" data-act="export"><div class="mid"><b>Ekspor CSV</b><small>Semua transaksi, bisa dibuka di Excel/Sheets</small></div><span class="end">${icon(UI.right)}</span></button>
      ${remote() ? '' : '<button class="row" data-act="reset"><div class="mid"><b>Muat ulang data contoh</b><small>Menghapus data lokal di browser ini</small></div><span class="end">' + icon(UI.right) + '</span></button>'}
    </div>
    <p class="sub" style="text-align:center;margin-top:24px">LUCK · catatan keuangan pribadi</p>
  </div>`;
}

function renderSync() {
  const dot = $('#syncDot'), txt = $('#syncText');
  if (!dot) return;
  dot.className = 'sync-dot ' + (!remote() ? 'local' : state.queue.length || state.syncing ? 'pending' : '');
  txt.textContent = !remote() ? 'Mode lokal' : state.syncing ? 'Menyinkron…' : state.queue.length ? `${state.queue.length} menunggu sinyal` : 'Tersinkron';
}

/* =========================================================
   Bottom sheet
   ========================================================= */
const scrim = $('#scrim'), sheet = $('#sheet');
function openSheet(html, mount) {
  // isi sheet dibuat elemen baru tiap buka, supaya listener klik sheet sebelumnya ikut terbuang
  // (dulu listener menumpuk di #sheet: simpan kategori B ikut menimpa kategori A yang dibuka sebelumnya)
  const body = document.createElement('div');
  body.className = 'sheet-body';
  body.innerHTML = `<div class="grab"></div>${html}`;
  sheet.replaceChildren(body);
  scrim.classList.remove('hidden'); sheet.classList.remove('hidden');
  requestAnimationFrame(() => { scrim.classList.add('show'); sheet.classList.add('show'); });
  mount?.(body);
}
function closeSheet() {
  scrim.classList.remove('show'); sheet.classList.remove('show');
  setTimeout(() => { scrim.classList.add('hidden'); sheet.classList.add('hidden'); sheet.innerHTML = ''; }, 280);
}
scrim.addEventListener('click', closeSheet);

function bindAmount(input) {
  input.addEventListener('input', () => {
    const n = digits(input.value);
    input.value = n ? n.toLocaleString('id-ID') : '';
  });
}

function txSheet(existing, presetType) {
  const t = existing || { type: presetType || 'keluar', date: today(), amount: 0, note: '', categoryId: '' };
  let type = t.type, catId = t.categoryId;
  const typeLabel = { keluar: 'Pengeluaran', masuk: 'Pemasukan', kembali: 'Sisa kembali' };
  const draw = (root) => {
    const want = type === 'masuk' ? 'masuk' : 'keluar';
    const list = cats().filter((c) => c.type === want && (c.active || c.id === catId));
    if (!list.find((c) => c.id === catId)) catId = '';
    root.querySelector('#seg').innerHTML = Object.entries(typeLabel).map(([k, l]) => `<button class="${k === type ? 'on' : ''}" data-type="${k}">${l}</button>`).join('');
    root.querySelector('#hint').innerHTML = type === 'kembali'
      ? `<div class="note" style="margin-top:14px">Uang sisa yang balik dari pengeluaran sebelumnya. Mengurangi pemakaian amplop dan <b>tidak</b> dihitung sebagai pemasukan.</div>` : '';
    root.querySelector('#cats').innerHTML = list.map((c) => `<button class="${c.id === catId ? 'on' : ''}" data-pick="${c.id}">${chip(c)}<span>${esc(c.name)}</span></button>`).join('')
      || `<div class="sub" style="grid-column:1/-1">Belum ada kategori ${want === 'masuk' ? 'pemasukan' : 'pengeluaran'}.</div>`;
    root.querySelector('#catLbl').textContent = type === 'kembali' ? 'Kembali ke amplop' : 'Kategori';
  };
  openSheet(`
    <h3>${existing ? 'Ubah transaksi' : 'Catat transaksi'}<button data-close aria-label="Tutup">${icon(UI.x)}</button></h3>
    <div class="seg" id="seg"></div>
    <div id="hint"></div>
    <div class="amount-in"><span>Rp</span><input id="amt" inputmode="numeric" placeholder="0" value="${t.amount ? t.amount.toLocaleString('id-ID') : ''}" /></div>
    <label class="lbl" id="catLbl">Kategori</label>
    <div class="cat-pick" id="cats"></div>
    <label class="lbl">Catatan</label>
    <input class="field" id="note" placeholder="Opsional, misal: Sampoerna 2 bungkus" value="${esc(t.note)}" />
    <label class="lbl">Tanggal</label>
    <input class="field" id="date" type="date" value="${t.date}" />
    <button class="btn" id="saveTx">Simpan</button>
    ${existing ? '<button class="btn ghost" id="delTx">Hapus transaksi</button>' : ''}
  `, (root) => {
    draw(root);
    const amt = root.querySelector('#amt'); bindAmount(amt);
    if (!existing) setTimeout(() => amt.focus(), 300);
    root.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.type) { type = b.dataset.type; draw(root); }
      if (b.dataset.pick) { catId = b.dataset.pick; draw(root); }
      if (b.hasAttribute('data-close')) closeSheet();
      if (b.id === 'delTx' && confirm('Hapus transaksi ini?')) { actions.deleteTx(existing.id); closeSheet(); toast('Transaksi dihapus'); }
      if (b.id === 'saveTx') {
        const amount = digits(amt.value);
        if (!amount) return toast('Isi nominalnya dulu');
        if (!catId) return toast('Pilih kategorinya');
        const tx = { id: existing?.id || uid('t'), type, categoryId: catId, amount, note: root.querySelector('#note').value.trim(),
                     date: root.querySelector('#date').value || today(), source: 'pwa', created: existing?.created || new Date().toISOString() };
        existing ? actions.updateTx(tx) : actions.addTx(tx);
        closeSheet();
        toast(existing ? 'Tersimpan' : afterAddMessage(tx));
      }
    });
  });
}

function afterAddMessage(tx) {
  const c = catById(tx.categoryId);
  if (tx.type === 'masuk') return `Pemasukan ${rp(tx.amount)} dicatat`;
  const e = envelope(tx.categoryId, monthOf(tx.date));
  if (!e.budget) return 'Tersimpan';
  const left = e.budget - e.spent;
  return `${c.name}: ${left >= 0 ? 'sisa ' + short(left) : 'lewat ' + short(-left)} (${Math.round((e.spent / e.budget) * 100)}%)`;
}

function catSheet(cat) {
  const isNew = !cat;
  const c = cat || { id: uid('k'), name: '', type: 'keluar', icon: 'lainnya', color: '', order: cats().length, active: true };
  let type = c.type, ic = c.icon;
  const m = state.month;
  const curLimit = isNew ? 0 : limitAt(c.id, m);
  const draw = (root) => {
    root.querySelector('#ctype').innerHTML = [['keluar', 'Pengeluaran'], ['masuk', 'Pemasukan']].map(([k, l]) => `<button class="${k === type ? 'on' : ''}" data-ctype="${k}">${l}</button>`).join('');
    root.querySelector('#icons').innerHTML = Object.keys(CATEGORY_ICONS).map((k) => `<button class="${k === ic ? 'on' : ''}" data-icon="${k}" aria-label="${k}">${catIcon(k)}</button>`).join('');
    root.querySelector('#limitBox').classList.toggle('hidden', type !== 'keluar');
    root.querySelector('#homeRow').classList.toggle('hidden', type !== 'keluar');
    root.querySelector('#carryRow').classList.toggle('hidden', type !== 'keluar');
  };
  openSheet(`
    <h3>${isNew ? 'Kategori baru' : 'Ubah kategori'}<button data-close aria-label="Tutup">${icon(UI.x)}</button></h3>
    <div class="seg two" id="ctype"></div>
    <label class="lbl">Nama</label>
    <input class="field" id="cname" placeholder="Misal: Rokok" value="${esc(c.name)}" />
    <div id="limitBox">
      <label class="lbl">Limit per bulan (mulai ${monthLabel(m)})</label>
      <div class="amount-in" style="margin-top:0"><span>Rp</span><input id="climit" inputmode="numeric" placeholder="0" value="${curLimit ? curLimit.toLocaleString('id-ID') : ''}" /></div>
    </div>
    <label class="lbl">Ikon</label>
    <div class="icon-pick" id="icons"></div>
    <div class="row" id="homeRow" style="padding:16px 0 0"><div class="mid"><b>Tampil di Beranda</b><small>Matikan kalau amplop ini tidak perlu dipantau tiap hari</small></div>
      <label class="toggle"><input type="checkbox" id="chome" ${c.home !== false ? 'checked' : ''}/><i></i></label></div>
    <div class="row" id="carryRow" style="padding:16px 0 0"><div class="mid"><b>Sisa pindah ke bulan depan</b><small>Sisa (atau kelebihan) bulan lalu ikut dihitung ke jatah bulan ini</small></div>
      <label class="toggle"><input type="checkbox" id="ccarry" ${carryOn(c.id) ? 'checked' : ''}/><i></i></label></div>
    ${isNew ? '' : `<div class="row" style="padding:16px 0 0"><div class="mid"><b>Aktif</b><small>Nonaktifkan untuk menyembunyikan tanpa menghapus riwayat</small></div>
      <label class="toggle"><input type="checkbox" id="cactive" ${c.active ? 'checked' : ''}/><i></i></label></div>`}
    <button class="btn" id="saveCat">Simpan</button>
    ${isNew ? '' : '<button class="btn ghost danger" id="delCat">Hapus kategori</button>'}
  `, (root) => {
    draw(root);
    bindAmount(root.querySelector('#climit'));
    root.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.ctype) { type = b.dataset.ctype; draw(root); }
      if (b.dataset.icon) { ic = b.dataset.icon; draw(root); }
      if (b.hasAttribute('data-close')) closeSheet();
      if (b.id === 'delCat') {
        const n = state.data.transactions.filter((t) => t.categoryId === c.id).length;
        if (n) return toast(`Masih ada ${n} transaksi di kategori ini. Matikan "Aktif" supaya pindah ke bawah.`);
        if (!confirm(`Hapus kategori ${c.name}? Limitnya ikut terhapus.`)) return;
        actions.deleteCategory(c.id); closeSheet(); toast('Kategori dihapus');
        return;
      }
      if (b.id === 'saveCat') {
        const name = root.querySelector('#cname').value.trim();
        if (!name) return toast('Isi nama kategorinya');
        const active = isNew ? true : root.querySelector('#cactive').checked;
        const home = root.querySelector('#chome').checked;
        actions.saveCategory({ id: c.id, name, type, icon: ic, color: c.color || '', order: c.order, active, home });
        const lim = digits(root.querySelector('#climit').value);
        if (type === 'keluar' && lim !== curLimit) actions.setLimit({ month: m, categoryId: c.id, limit: lim });
        const carry = root.querySelector('#ccarry').checked;
        if (type === 'keluar' && carry !== carryOn(c.id)) actions.setSetting('carry.' + c.id, carry ? 'on' : 'off');
        closeSheet(); toast('Kategori tersimpan');
      }
    });
  });
}

function amountSheet(title, hintText, value, onSave) {
  openSheet(`
    <h3>${title}<button data-close aria-label="Tutup">${icon(UI.x)}</button></h3>
    <p class="sub" style="margin-top:-8px">${hintText}</p>
    <div class="amount-in"><span>Rp</span><input id="val" inputmode="numeric" placeholder="0" value="${value ? value.toLocaleString('id-ID') : ''}" /></div>
    <button class="btn" id="saveVal">Simpan</button>`, (root) => {
    const inp = root.querySelector('#val'); bindAmount(inp); setTimeout(() => inp.focus(), 300);
    root.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.hasAttribute('data-close')) closeSheet();
      if (b.id === 'saveVal') { onSave(digits(inp.value)); closeSheet(); toast('Tersimpan'); }
    });
  });
}

/* =========================================================
   Event global
   ========================================================= */
document.addEventListener('click', async (e) => {
  if (sheet.contains(e.target)) return;
  const tr = e.target.closest('[data-tren]'); // bulan di grafik Tren (elemen SVG, bukan tombol)
  if (tr) { state.trenSel = tr.dataset.tren; render(); return; }
  const b = e.target.closest('button, a'); if (!b) return;
  const d = b.dataset;
  if (d.view) { e.preventDefault(); go(d.view); return; }
  if (d.go) { go(d.go); return; }
  if (d.cat) { const c = catById(d.cat); txSheet(null, 'keluar'); setTimeout(() => sheet.querySelector(`[data-pick="${c.id}"]`)?.click(), 0); return; }
  if (d.tx) { txSheet(state.data.transactions.find((t) => t.id === d.tx)); return; }
  if (d.filter) { state.filter = d.filter; render(); return; }
  if (d.editCat) { catSheet(catById(d.editCat)); return; }
  if (d.themeSet) { switchTheme(d.themeSet, b); return; }
  if (d.motionSet) { save(K.motion, d.motionSet); applyMotion(); render(); return; }
  switch (d.act) {
    case 'add': txSheet(null, 'keluar'); break;
    case 'prev': state.month = shiftMonth(state.month, -1); render(); break;
    case 'next': if (state.month < monthOf(today())) { state.month = shiftMonth(state.month, 1); render(); } break;
    case 'theme': switchTheme(isDark() ? 'light' : 'dark', b); break;
    case 'hide': state.hide = !state.hide; save(K.hide, state.hide); render(); break;
    case 'target': amountSheet('Target pendapatan', `Berlaku mulai ${monthLabel(state.month, true)} sampai kamu ubah lagi. Dinilai di akhir bulan.`, targetAt(state.month),
      (v) => actions.setTarget({ month: state.month, target: v })); break;
    case 'new-cat': catSheet(null); break;
    case 'saldo-awal': amountSheet('Saldo awal', 'Jumlah uang yang kamu pegang sebelum mulai mencatat di aplikasi ini.', Number(state.data.settings.saldoAwal) || 0,
      (v) => actions.setSetting('saldoAwal', v)); break;
    case 'connect': await connect(); break;
    case 'disconnect':
      if (confirm('Putuskan dari Google Sheets? Data di Sheets tetap aman.')) { state.conn = { url: '', pin: '' }; state.queue = []; save(K.conn, state.conn); persist(); render(); }
      break;
    case 'export': exportCsv(); break;
    case 'reset': if (confirm('Hapus data lokal dan muat data contoh?')) { state.data = demoData(); persist(); render(); toast('Data contoh dimuat'); } break;
  }
});

async function connect() {
  const url = $('#cUrl').value.trim(), pin = $('#cPin').value.trim();
  if (!/^https:\/\/script\.google\.com\/.+\/exec$/.test(url)) return toast('URL harus berakhiran /exec');
  if (!pin) return toast('Isi PIN-nya');
  const prev = state.conn;
  state.conn = { url, pin };
  try {
    toast('Menghubungkan…');
    const j = await api('getAll');
    save(K.conn, state.conn);
    state.queue = [];
    state.data = normalize(j.data);
    persist(); render(); toast('Tersambung ke Google Sheets');
  } catch (err) {
    state.conn = prev;
    toast(err.server ? err.message : 'Gagal terhubung. Cek URL & koneksi.');
  }
}

function exportCsv() {
  const rows = [['Tanggal', 'Jenis', 'Kategori', 'Nominal', 'Catatan']];
  [...state.data.transactions].sort((a, b) => a.date.localeCompare(b.date))
    .forEach((t) => rows.push([t.date, t.type, catById(t.categoryId)?.name || '', t.amount, t.note || '']));
  const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' }));
  a.download = `luck-${today()}.csv`; a.click();
}

function go(view) { state.view = view; render(); window.scrollTo(0, 0); }

let toastTimer;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2400);
}

/* =========================================================
   Tema
   ========================================================= */
const mq = matchMedia('(prefers-color-scheme: dark)');
function isDark() { return document.documentElement.dataset.theme === 'dark'; }
function applyTheme() {
  const pref = load(K.theme, 'auto');
  const dark = pref === 'dark' || (pref === 'auto' && mq.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  $('meta[name="theme-color"]').setAttribute('content', dark ? '#121215' : '#082F73');
}
function setTheme(t) { save(K.theme, t); applyTheme(); }

// animasi: 'on' (default, selalu nyala) atau 'system' (ikut setting "kurangi gerakan" di HP/laptop)
const mqMotion = matchMedia('(prefers-reduced-motion: reduce)');
function motionOff() { return load(K.motion, 'on') === 'system' && mqMotion.matches; }
function applyMotion() { document.documentElement.dataset.motion = motionOff() ? 'off' : 'on'; }
mqMotion.addEventListener('change', applyMotion);

// lingkaran warna tema baru menyebar dari tombol yang ditekan
function switchTheme(t, from) {
  // ikon tema ikut berputar di DOM baru, jadi animasinya kelihatan di dalam lingkaran yang tumbuh
  const apply = () => { setTheme(t); render(); app.classList.add('theme-spin'); setTimeout(() => app.classList.remove('theme-spin'), 900); };
  const reduce = motionOff();
  if (!document.startViewTransition || reduce) {
    document.body.classList.add('theme-fade'); apply();
    setTimeout(() => document.body.classList.remove('theme-fade'), 500);
    return;
  }
  // lingkaran tema baru tumbuh dari tombol yang ditekan, mulai seukuran tombol itu
  const r = from.getBoundingClientRect();
  const x = r.left + r.width / 2, y = r.top + r.height / 2;
  const start = Math.max(r.width, r.height) / 2;
  const end = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  const vt = document.startViewTransition(apply);
  vt.ready.then(() => {
    document.documentElement.animate(
      { clipPath: [`circle(${start}px at ${x}px ${y}px)`, `circle(${end}px at ${x}px ${y}px)`] },
      { duration: 650, easing: 'cubic-bezier(.65,0,.35,1)', pseudoElement: '::view-transition-new(root)' });
  });
}
mq.addEventListener('change', applyTheme);

/* =========================================================
   Data contoh (mode lokal sebelum disambungkan)
   ========================================================= */
function demoData() {
  const m0 = monthOf(today()), m1 = shiftMonth(m0, -1), m2 = shiftMonth(m0, -2);
  const C = [
    ['k1', 'Rokok', 'keluar', 'rokok', 400000], ['k2', 'Makan', 'keluar', 'makan', 1500000],
    ['k3', 'Kopi & Jajan', 'keluar', 'kopi', 300000], ['k4', 'Bensin', 'keluar', 'bensin', 300000],
    ['k5', 'Kuota', 'keluar', 'kuota', 100000], ['k6', 'Tagihan', 'keluar', 'tagihan', 500000],
    ['k7', 'Gaji', 'masuk', 'gaji', 0], ['k8', 'Freelance', 'masuk', 'bisnis', 0],
  ];
  const day = (m, d) => `${m}-${String(Math.min(d, Number(today().slice(8)) || 1)).padStart(2, '0')}`;
  const dd = (m, d) => (m === m0 ? day(m, d) : `${m}-${String(d).padStart(2, '0')}`);
  let n = 0;
  const T = (m, d, type, cat, amount, note) => ({ id: 'd' + n++, date: dd(m, d), type, categoryId: cat, amount, note, source: 'demo', created: `2026-01-01T00:00:${String(n).padStart(2, '0')}` });
  const tx = [];
  for (const m of [m2, m1]) {
    tx.push(T(m, 1, 'masuk', 'k7', 4500000, 'Gaji'), T(m, 15, 'masuk', 'k8', 750000, 'Desain logo'),
      T(m, 3, 'keluar', 'k1', 360000, 'Rokok seminggu x3'), T(m, 5, 'keluar', 'k2', 1350000, 'Makan sebulan'),
      T(m, 7, 'keluar', 'k3', 260000, 'Kopi'), T(m, 9, 'keluar', 'k4', 280000, 'Bensin'),
      T(m, 2, 'keluar', 'k5', 100000, 'Paket data'), T(m, 10, 'keluar', 'k6', 480000, 'Listrik & air'));
  }
  tx.push(
    T(m0, 1, 'masuk', 'k7', 4500000, 'Gaji'),
    T(m0, 1, 'keluar', 'k5', 100000, 'Paket data'),
    T(m0, 2, 'keluar', 'k1', 120000, 'Rokok 4 bungkus'),
    T(m0, 2, 'keluar', 'k2', 600000, 'Tarik buat belanja dapur'),
    T(m0, 3, 'kembali', 'k2', 300000, 'Sisa belanja dapur'),
    T(m0, 3, 'keluar', 'k3', 85000, 'Kopi susu & roti'),
    T(m0, 3, 'keluar', 'k1', 250000, 'Rokok slop'),
    T(m0, 4, 'keluar', 'k4', 150000, 'Isi bensin'),
    T(m0, 4, 'keluar', 'k6', 410000, 'Listrik'),
  );
  return {
    categories: C.map(([id, name, type, ic], i) => ({ id, name, type, icon: ic, color: '', order: i, active: true })),
    limits: C.filter((c) => c[2] === 'keluar').map(([id, , , , lim]) => ({ month: m2, categoryId: id, limit: lim })),
    targets: [{ month: m2, target: 6000000 }],
    transactions: tx,
    settings: { saldoAwal: 1200000 },
  };
}

/* =========================================================
   Mulai
   ========================================================= */
applyTheme();
applyMotion();
// navbar: 5 tab dengan Beranda di tengah, tombol + terpisah di kanan (dekat jempol)
document.querySelector('.nav').innerHTML = `<div class="nav-in glass">
  <a href="#" data-view="riwayat" aria-label="Riwayat">${icon(UI.list)}<span class="lb">Riwayat</span></a>
  <a href="#" data-view="tren" aria-label="Tren">${icon(UI.tren)}<span class="lb">Tren</span></a>
  <a href="#" data-view="home" aria-label="Beranda">${icon(UI.home)}<span class="lb">Beranda</span></a>
  <a href="#" data-view="amplop" aria-label="Amplop">${icon(UI.amplop)}<span class="lb">Amplop</span></a>
  <a href="#" data-view="atur" aria-label="Atur">${icon(UI.atur)}<span class="lb">Atur</span></a></div>
  <button class="fab" data-act="add" aria-label="Catat transaksi">${icon(UI.plus)}</button>`;

const params = new URLSearchParams(location.search);
if (['home', 'riwayat', 'tren', 'amplop', 'atur'].includes(params.get('view'))) state.view = params.get('view');
render();
if (['keluar', 'masuk', 'kembali'].includes(params.get('add'))) txSheet(null, params.get('add'));
if (params.toString()) history.replaceState(null, '', location.pathname);

pull();
addEventListener('online', flush);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') pull(); });

// Service worker: begitu versi baru aktif, muat ulang sekali supaya langsung kepakai
// (tanpa ini perlu tutup-buka app dua kali). Saat lembar input terbuka, tunggu sampai ditutup.
if ('serviceWorker' in navigator) {
  let hadController = !!navigator.serviceWorker.controller;
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) { hadController = true; return; } // pemasangan pertama: tidak perlu muat ulang
    if (reloaded) return;
    reloaded = true;
    const go = () => (sheet.classList.contains('hidden') ? location.reload() : setTimeout(go, 1000));
    go();
  });
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
    .then((reg) => document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); }))
    .catch(() => {});
}
