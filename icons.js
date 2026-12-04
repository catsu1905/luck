// Ikon garis 24x24, stroke 1.75, satu gaya untuk seluruh aplikasi.
// Kategori: kunci di CATEGORY_ICONS bisa dipilih user di menu Amplop.
const P = (d) => d.map((x) => (x.startsWith('<') ? x : `<path d="${x}"/>`)).join('');

export const CATEGORY_ICONS = {
  rokok: P(['M17 12H3a1 1 0 0 0-1 1v2a1 1 0 0 0 1 1h14', 'M18 8c0-2.5-2-2.5-2-5', 'M21 16a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1', 'M22 8c0-2.5-2-2.5-2-5', 'M7 12v4']),
  makan: P(['M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2', 'M7 2v20', 'M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7']),
  kopi: P(['M10 2v2', 'M14 2v2', 'M6 2v2', 'M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1']),
  bensin: P(['M3 22h12', 'M4 9h10', 'M14 22V4a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v18', 'M14 13h2a2 2 0 0 1 2 2v2a2 2 0 0 0 4 0V9.83a2 2 0 0 0-.59-1.42L18 5']),
  kuota: P(['M12 20h.01', 'M2 8.82a15 15 0 0 1 20 0', 'M5 12.86a10 10 0 0 1 14 0', 'M8.5 16.43a5 5 0 0 1 7 0']),
  tagihan: P(['M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z', 'M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8', 'M12 17.5v-11']),
  belanja: P(['M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z', 'M3 6h18', 'M16 10a4 4 0 0 1-8 0']),
  rumah: P(['M3 10 12 3l9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z', 'M9 22V12h6v10']),
  transport: P(['M5 11l1.5-4.5h11L19 11', 'M3 11h18v6H3Z', 'M6.5 17v2', 'M17.5 17v2', 'M7 14h.01', 'M17 14h.01']),
  kesehatan: P(['M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z']),
  hiburan: P(['M6 11h4', 'M8 9v4', 'M15 12h.01', 'M18 10h.01', 'M17.32 5H6.68a4 4 0 0 0-3.98 3.59l-.6 5.4A3 3 0 0 0 5.08 17.5c1 0 1.9-.6 2.3-1.5l.7-1.5h7.84l.7 1.5c.4.9 1.3 1.5 2.3 1.5a3 3 0 0 0 2.98-3.51l-.6-5.4A4 4 0 0 0 17.32 5Z']),
  pendidikan: P(['M4 19.5V5a2 2 0 0 1 2-2h14v16H6.5a2.5 2.5 0 0 0 0 5H20v-5']),
  pakaian: P(['M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23Z']),
  hadiah: P(['M3 8h18v4H3Z', 'M12 8v13', 'M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7', 'M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5']),
  kirim: P(['M22 2 11 13', 'M22 2l-7 20-4-9-9-4Z']),
  tabungan: P(['M4 7c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3Z', 'M4 7v5c0 1.7 3.6 3 8 3s8-1.3 8-3V7', 'M4 12v5c0 1.7 3.6 3 8 3s8-1.3 8-3v-5']),
  gaji: P(['M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0 0 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5', 'M17 14h.01']),
  bisnis: P(['M4 4h16l1 5H3Z', 'M5 9v11h14V9', 'M10 20v-5h4v5']),
  bonus: P(['M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9Z']),
  investasi: P(['M3 17l6-6 4 4 8-8', 'M14 7h7v7']),
  lainnya: P(['M5 12h.01', 'M12 12h.01', 'M19 12h.01']),
};

export const UI = {
  home: P(['M3 10 12 3l9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z', 'M9 22V12h6v10']),
  list: P(['M8 6h13', 'M8 12h13', 'M8 18h13', 'M3 6h.01', 'M3 12h.01', 'M3 18h.01']),
  plus: P(['M12 5v14', 'M5 12h14']),
  amplop: P(['M3 6h18v12H3Z', 'M3 6l9 7 9-7']),
  atur: P(['M4 21v-7', 'M4 10V3', 'M12 21v-9', 'M12 8V3', 'M20 21v-5', 'M20 12V3', 'M2 14h4', 'M10 8h4', 'M18 16h4']),
  left: P(['M15 18l-6-6 6-6']),
  right: P(['M9 18l6-6-6-6']),
  moon: P(['M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z']),
  sun: P(['<circle cx="12" cy="12" r="4"/>', 'M12 2v2', 'M12 20v2', 'M4.93 4.93l1.41 1.41', 'M17.66 17.66l1.41 1.41', 'M2 12h2', 'M20 12h2', 'M6.34 17.66l-1.41 1.41', 'M19.07 4.93l-1.41 1.41']),
  masuk: P(['M17 7 7 17', 'M17 17H7V7']),
  keluar: P(['M7 17 17 7', 'M7 7h10v10']),
  kembali: P(['M9 14 4 9l5-5', 'M4 9h10.5a5.5 5.5 0 0 1 0 11H11']),
  x: P(['M18 6 6 18', 'M6 6l12 12']),
  check: P(['M20 6 9 17l-5-5']),
  sync: P(['M21 12a9 9 0 1 1-3-6.7L21 8', 'M21 3v5h-5']),
  eye: P(['M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z', '<circle cx="12" cy="12" r="3"/>']),
  eyeOff: P(['M3 3l18 18', 'M10.6 5.1A10.4 10.4 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-2.8 3.8', 'M6.6 6.6C3.7 8.4 2 12 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6', 'M9.9 9.9a3 3 0 0 0 4.2 4.2']),
  tren: P(['M3 3v18h18', 'M7 16v-4', 'M11 16V8', 'M15 16v-6', 'M19 16V5']),
  up: P(['M12 19V5', 'M5 12l7-7 7 7']),
  down: P(['M12 5v14', 'M19 12l-7 7-7-7']),
  target: P(['<circle cx="12" cy="12" r="9"/>', '<circle cx="12" cy="12" r="5"/>', '<circle cx="12" cy="12" r="1"/>']),
};

export function icon(svgInner, cls = '', style = '') {
  return `<svg class="ic ${cls}" style="${style}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${svgInner}</svg>`;
}

export function catIcon(name, cls = '', style = '') {
  return icon(CATEGORY_ICONS[name] || CATEGORY_ICONS.lainnya, cls, style);
}
