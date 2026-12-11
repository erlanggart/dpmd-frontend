// Hitungan murni dashboard super admin; diuji scripts/uji-dashboard-superadmin.mjs.

export const norm = (s) => String(s ?? "").toLowerCase().replace(/[^a-z]/g, "");

// Pegawai DPMD dan dinas tidak punya kecamatan di akunnya; kantornya di kompleks Pemda Cibinong.
export const KANTOR = "cibinong";

/** Kecamatan (nama ternormalisasi) -> daftar user online di sana. */
export function kelompokkanOnline(users) {
	const peta = new Map();
	for (const u of users) {
		const kunci = norm(u.kecamatan?.nama) || KANTOR;
		if (!peta.has(kunci)) peta.set(kunci, []);
		peta.get(kunci).push(u);
	}
	return peta;
}

/** Menit sejak 00.00 WIB, atau null. */
export function menitWib(iso) {
	const t = iso ? new Date(iso) : null;
	if (!t || Number.isNaN(t.getTime())) return null;
	return (t.getUTCHours() * 60 + t.getUTCMinutes() + 420) % 1440;
}

/**
 * Sebaran titik: tiap catatan jadi satu titik di sumbu jam, yang berdekatan ditumpuk
 * ke atas. Jari-jari dikecilkan sampai tumpukan tertinggi muat.
 */
export function susunTitik(catatan, { lebar, tinggi, dari, sampai }) {
	for (let r = 6; ; r -= 0.5) {
		const langkah = r * 2 + 1.5;
		const kolom = Math.max(1, Math.floor(lebar / langkah));
		const isi = new Array(kolom).fill(0);
		const titik = catatan.map((c) => {
			const bagian = (Math.min(sampai, Math.max(dari, c.menit)) - dari) / (sampai - dari);
			const k = Math.min(kolom - 1, Math.floor(bagian * kolom));
			return { ...c, x: (k + 0.5) * (lebar / kolom), tumpuk: isi[k]++ };
		});
		const puncak = Math.max(1, ...isi);
		if (r > 2 && puncak * langkah > tinggi) continue;
		const naik = Math.min(langkah, (tinggi - r * 2) / Math.max(1, puncak - 1)); // sudah paling kecil: rapatkan
		return { r, titik: titik.map(({ tumpuk, ...t }) => ({ ...t, y: tinggi - r - tumpuk * naik })) };
	}
}
