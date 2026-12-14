// Tumpukan koin sebagai indikator amplop & pendapatan.
// 3 tumpukan: F depan tengah (pendek), L belakang kiri (paling tinggi), R belakang kanan.
// Koin bergerak hanya saat jumlahnya berubah (masuk jatuh, keluar naik & memudar), lalu diam.
// Tidak ada loop animasi sama sekali, jadi HP tidak kerja saat aplikasi cuma dilihat.

const STEP = 5; // jarak antar koin dalam satu tumpukan
const STACK = { F: { l: 12, b: 0, z: 200 }, L: { l: 0, b: 9, z: 100 }, R: { l: 24, b: 9, z: 100 } };
// urutan koin muncul; saat berkurang dibalik (puncak tumpukan kiri hilang duluan).
// Belakang selalu lebih tinggi dari depan, kiri lebih tinggi dari kanan. Penuh: kiri 6, kanan 4, depan 3.
const ORDER = 'FLRLLRFLRLFLR'.split('');
const lvl = {};
const SLOTS = ORDER.map((k) => {
  const s = STACK[k], n = (lvl[k] = (lvl[k] ?? -1) + 1);
  return `--l:${s.l}px;--b:${s.b + n * STEP}px;--z:${s.z + n}`;
});
export const MAX = SLOTS.length;

// jumlah koin yang ditampilkan terakhir kali per kartu, supaya ganti tab/bulan
// mulai dari keadaan sebelumnya dan hanya bagian yang berubah yang beranimasi
const shown = new Map();
let still = false;

// frac: 0..1 (sisa amplop, atau porsi pendapatan terhadap target)
// plate: tampilkan piring kosong kalau habis (false untuk kategori tanpa limit)
export function coins(key, frac, { plate = true } = {}) {
  const n = Math.max(0, Math.min(MAX, Math.ceil((Number(frac) || 0) * MAX - 0.001)));
  const from = still ? n : (shown.get(key) ?? 0);
  return `<div class="pile${plate ? '' : ' no-plate'}${from === 0 ? ' empty' : ''}" data-ckey="${key}" data-n="${n}" aria-hidden="true"><i class="plate"></i>${
    SLOTS.map((st, k) => `<i class="coin${k < from ? '' : ' gone'}" style="${st}"></i>`).join('')}</div>`;
}

export function mountCoins(root, { motionOff }) {
  still = motionOff;
  root.querySelectorAll('.pile[data-ckey]').forEach((pile) => {
    const n = Number(pile.dataset.n);
    shown.set(pile.dataset.ckey, n);
    void pile.offsetWidth; // pastikan keadaan awal sudah tergambar, supaya transisi koin yang hilang jalan
    setPile(pile, n);
  });
}

function setPile(pile, n) {
  const list = pile.querySelectorAll('.coin');
  let added = 0, removed = 0;
  list.forEach((el, k) => {
    if (k < n && el.classList.contains('gone')) {
      el.classList.remove('gone');
      if (still) return;
      el.style.setProperty('--d', added++ * 60 + 'ms');
      el.classList.add('drop');
    }
  });
  for (let k = list.length - 1; k >= n; k--) { // dari puncak dulu
    const el = list[k];
    if (el.classList.contains('gone')) continue;
    el.classList.remove('drop');
    el.style.setProperty('--d', removed++ * 45 + 'ms');
    el.classList.add('gone');
  }
  pile.classList.toggle('empty', n === 0);
}
