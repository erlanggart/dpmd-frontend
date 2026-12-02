// Pemformat bersama halaman RKA SIPD. Angka dari API datang sebagai string.
const rp = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });

export const rupiah = (n) => rp.format(Number(n) || 0);

/** Kelas warna selisih: naik hijau, turun merah. */
export const warnaSelisih = (n) => (n > 0 ? 'text-emerald-600' : n < 0 ? 'text-rose-600' : 'text-slate-400');

export const selisihRp = (n) => (n === 0 ? '—' : `${n > 0 ? '+' : '−'}${rupiah(Math.abs(n))}`);

// Bidang DPMD yang relevan; id 7–9 (tenaga alih daya) sengaja tidak dipakai.
export const BIDANG = [
	{ id: 2, nama: 'Sekretariat' },
	{ id: 3, nama: 'SPKED' },
	{ id: 4, nama: 'KKD' },
	{ id: 5, nama: 'PMD' },
	{ id: 6, nama: 'Pemdes' },
];

export const namaBidang = (id) => BIDANG.find((b) => b.id === Number(id))?.nama || `Bidang ${id}`;
