// LUCK Widget untuk Scriptable (iPhone).
// Menampilkan saldo dari Google Sheets LUCK, plus masuk/keluar bulan ini.
//
// Cara pasang:
// 1. Buka Scriptable → tombol + → tempel seluruh isi file ini → beri nama "LUCK".
// 2. Jalankan sekali di dalam Scriptable (tombol ▶). Isi URL /exec dan PIN kamu.
//    Keduanya disimpan di Keychain HP, tidak ditulis di skrip.
// 3. Di Home Screen: tahan layar → + → Scriptable → pilih ukuran Kecil/Sedang → Add.
//    Tahan widget → Edit Widget → Script: LUCK.
//    Opsional, Parameter: "sembunyi" untuk menyamarkan angka.
// 4. Mau ganti URL/PIN: jalankan lagi skripnya di Scriptable → pilih "Ganti URL & PIN".

const APP_URL = 'https://catsu1905.github.io/luck/';
const K_URL = 'luck_url', K_PIN = 'luck_pin';
const fm = FileManager.local();
const CACHE = fm.joinPath(fm.documentsDirectory(), 'luck-cache.json');

// ---------- data ----------
async function askConfig() {
  const a = new Alert();
  a.title = 'Sambungkan LUCK';
  a.message = 'Isi URL Web App (/exec) dan PIN yang sama dengan di aplikasi.';
  a.addTextField('https://script.google.com/macros/s/.../exec', Keychain.contains(K_URL) ? Keychain.get(K_URL) : '');
  a.addSecureTextField('PIN', '');
  a.addAction('Simpan');
  a.addCancelAction('Batal');
  if ((await a.present()) === -1) return false;
  const url = a.textFieldValue(0).trim(), pin = a.textFieldValue(1).trim();
  if (!/^https:\/\/script\.google\.com\/.+\/exec$/.test(url) || !pin) {
    const e = new Alert(); e.title = 'Belum lengkap'; e.message = 'URL harus berakhiran /exec dan PIN wajib diisi.'; e.addAction('OK'); await e.present();
    return false;
  }
  Keychain.set(K_URL, url); Keychain.set(K_PIN, pin);
  return true;
}

async function fetchData() {
  const req = new Request(Keychain.get(K_URL));
  req.method = 'POST';
  req.headers = { 'Content-Type': 'text/plain;charset=utf-8' };
  req.body = JSON.stringify({ pin: Keychain.get(K_PIN), action: 'getAll', payload: {} });
  req.timeoutInterval = 20;
  const j = await req.loadJSON();
  if (!j.ok) throw new Error(j.error || 'Ditolak server');
  fm.writeString(CACHE, JSON.stringify({ at: Date.now(), data: j.data }));
  return { at: Date.now(), data: j.data, stale: false };
}

function readCache() {
  if (!fm.fileExists(CACHE)) return null;
  try { return { ...JSON.parse(fm.readString(CACHE)), stale: true }; } catch (e) { return null; }
}

// ---------- hitungan (sama dengan aplikasi) ----------
function localDay(v) {
  const x = String(v == null ? '' : v);
  if (!/T.*(Z|[+-]\d\d:?\d\d)$/.test(x)) return x.slice(0, 10);
  const d = new Date(x);
  if (isNaN(d)) return x.slice(0, 10);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function thisMonth() { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); }

function summarize(data) {
  const m = thisMonth();
  let bal = Number((data.settings || {}).saldoAwal) || 0, inc = 0, out = 0;
  for (const t of data.transactions || []) {
    const a = Number(t.amount) || 0;
    bal += t.type === 'keluar' ? -a : a;               // sisa kembali menambah saldo
    if (localDay(t.date).slice(0, 7) !== m) continue;
    if (t.type === 'masuk') inc += a;
    else if (t.type === 'keluar') out += a;
    else if (t.type === 'kembali') out -= a;           // pengeluaran bersih
  }
  let target = 0, best = null;
  for (const x of data.targets || []) {
    const xm = localDay(x.month).slice(0, 7);
    if (xm <= m && (!best || xm >= best)) { best = xm; target = Number(x.target) || 0; }
  }
  return { bal, inc, out, target, pct: target ? Math.round((inc / target) * 100) : null };
}

// ---------- tampilan ----------
const rp = (n) => (n < 0 ? '-Rp ' : 'Rp ') + Math.abs(Math.round(n)).toLocaleString('id-ID');
function short(n) {
  const a = Math.abs(n), s = n < 0 ? '-' : '';
  if (a >= 1e6) return s + (a / 1e6).toFixed(a >= 1e7 ? 0 : 1).replace('.', ',').replace(',0', '') + 'jt';
  if (a >= 1e3) return s + Math.round(a / 1e3) + 'rb';
  return s + Math.round(a);
}
const WHITE = Color.white(), MUTED = new Color('#ffffff', 0.72);
const IN = new Color('#5CF2C7'), OUT = new Color('#FFB38A'), BAD = new Color('#FF9A9A');

function text(stack, str, size, weight, color) {
  const t = stack.addText(str);
  t.font = weight === 'bold' ? Font.boldRoundedSystemFont(size) : weight === 'semibold' ? Font.semiboldRoundedSystemFont(size) : Font.mediumRoundedSystemFont(size);
  t.textColor = color || WHITE;
  t.lineLimit = 1; t.minimumScaleFactor = 0.5;
  return t;
}

function bar(stack, pct, w) {
  const h = 6, ctx = new DrawContext();
  ctx.size = new Size(w, h); ctx.opaque = false; ctx.respectScreenScale = true;
  const bg = new Path(); bg.addRoundedRect(new Rect(0, 0, w, h), 3, 3);
  ctx.addPath(bg); ctx.setFillColor(new Color('#ffffff', 0.22)); ctx.fillPath();
  const fw = Math.max(h, Math.min(1, pct / 100) * w);
  const fg = new Path(); fg.addRoundedRect(new Rect(0, 0, fw, h), 3, 3);
  ctx.addPath(fg); ctx.setFillColor(IN); ctx.fillPath();
  stack.addImage(ctx.getImage()).imageSize = new Size(w, h);
}

function build(res, hide, err) {
  const fam = config.widgetFamily || 'medium';
  const w = new ListWidget();
  w.url = APP_URL;
  w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);

  // layar kunci
  if (fam === 'accessoryInline') { w.addText(res ? 'LUCK ' + (hide ? 'Rp ••••' : short(summarize(res.data).bal)) : 'LUCK'); return w; }
  if (fam === 'accessoryCircular' || fam === 'accessoryRectangular') {
    const s = res ? summarize(res.data) : null;
    const t1 = w.addText('Saldo'); t1.font = Font.mediumSystemFont(11);
    const t2 = w.addText(s ? (hide ? '••••' : (fam === 'accessoryCircular' ? short(s.bal) : rp(s.bal))) : '-');
    t2.font = Font.boldRoundedSystemFont(fam === 'accessoryCircular' ? 13 : 18); t2.minimumScaleFactor = 0.5; t2.lineLimit = 1;
    return w;
  }

  const g = new LinearGradient();
  g.colors = [new Color('#082F73'), new Color('#1F6FE5')];
  g.locations = [0, 1];
  g.startPoint = new Point(0, 0); g.endPoint = new Point(0, 1);
  w.backgroundGradient = g;
  w.setPadding(14, 16, 14, 16);

  const head = w.addStack(); head.centerAlignContent();
  text(head, 'LUCK', 12, 'bold', MUTED);
  head.addSpacer();
  if (res) text(head, (res.stale ? '⚠︎ ' : '') + new Date(res.at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }), 10, 'medium', MUTED);

  if (!res) {
    w.addSpacer();
    text(w, err || 'Buka Scriptable dan jalankan skrip LUCK untuk menyambungkan.', 12, 'medium', MUTED).lineLimit = 3;
    w.addSpacer();
    return w;
  }
  const s = summarize(res.data);
  const v = (n, f) => (hide ? '••••' : f(n));

  w.addSpacer();
  text(w, 'Saldo saat ini', 11, 'medium', MUTED);
  w.addSpacer(2);
  text(w, v(s.bal, fam === 'small' ? short : rp), fam === 'small' ? 30 : 32, 'bold', s.bal < 0 ? BAD : WHITE);
  w.addSpacer();

  const row = w.addStack(); row.bottomAlignContent();
  const col = (label, val, color) => {
    const c = row.addStack(); c.layoutVertically();
    text(c, label, 10, 'medium', MUTED);
    text(c, val, fam === 'small' ? 13 : 15, 'semibold', color);
    return c;
  };
  col('↓ Masuk', v(s.inc, short), IN);
  row.addSpacer(fam === 'small' ? 10 : 18);
  col('↑ Keluar', v(s.out, short), OUT);
  if (fam !== 'small' && s.pct !== null) {
    row.addSpacer();
    const c = row.addStack(); c.layoutVertically();
    text(c, 'Target ' + s.pct + '%', 10, 'medium', MUTED);
    c.addSpacer(5);
    bar(c, s.pct, 96);
  }
  return w;
}

// ---------- jalankan ----------
async function main() {
  const hide = /sembunyi|hide/i.test(args.widgetParameter || '');
  if (config.runsInApp && !config.runsInWidget) {
    if (!Keychain.contains(K_URL) || !Keychain.contains(K_PIN)) { if (!(await askConfig())) return Script.complete(); }
    else {
      const a = new Alert(); a.title = 'LUCK Widget';
      a.addAction('Lihat pratinjau'); a.addAction('Ganti URL & PIN'); a.addCancelAction('Tutup');
      const i = await a.present();
      if (i === -1) return Script.complete();
      if (i === 1 && !(await askConfig())) return Script.complete();
    }
  }
  let res = null, err = null;
  if (Keychain.contains(K_URL) && Keychain.contains(K_PIN)) {
    try { res = await fetchData(); }
    catch (e) { res = readCache(); err = 'Tidak bisa terhubung: ' + e.message; }
  }
  const w = build(res, hide, err);
  if (config.runsInWidget) Script.setWidget(w);
  else await w.presentMedium();
  Script.complete();
}
await main();
