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

// "SELAMET RIYADI" -> "Selamet Riyadi"; nama yang sudah bercampur huruf dibiarkan.
const judul = (s) => (s === s.toUpperCase() ? s.toLowerCase().replace(/(^|\s)\S/g, (h) => h.toUpperCase()) : s);
const AKUN_WILAYAH = { desa: "Desa", kelurahan: "Kel.", kecamatan: "Kec." };

/**
 * Nama singkat pelaku di arus jejak. Akun admin wilayah ditampilkan sebagai wilayahnya
 * ("Kec. Klapanunggal"), orang sebagai dua kata pertama namanya tanpa gelar.
 * u = data user online (punya desa/kecamatan), boleh kosong.
 */
export function namaPendek(a, u) {
	const nama = String(a?.nama || "").trim();
	const awalan = AKUN_WILAYAH[a?.peran];
	if (awalan || /^admin\b/i.test(nama)) {
		const wilayah = a?.peran === "kecamatan" ? u?.kecamatan?.nama : u?.desa?.nama || u?.kecamatan?.nama;
		if (wilayah) return `${awalan || (u?.desa ? "Desa" : "Kec.")} ${judul(wilayah)}`;
		return judul(nama.replace(/^admin\s+/i, "").replace(/^kecamatan\s+/i, "Kec. ").replace(/^kelurahan\s+/i, "Kel.")) || "Admin";
	}
	const inti = nama.split(",")[0].replace(/^((dr|drs|dra|ir|h|hj|prof)\.?\s+)+/i, "").trim();
	return judul(inti.split(/\s+/).slice(0, 2).join(" ")) || "Seseorang";
}

/** "Membuat absensi › perangkat desa › masuk" -> "membuat absensi perangkat desa"; halaman -> "membuka <bagian terakhir>". */
export function ringkasAksi(a) {
	if (a?.jenis === "halaman") {
		const akhir = String(a.path || "").split("/").filter((s) => s && s !== ":id").at(-1);
		return `membuka ${akhir ? akhir.replace(/[-_]/g, " ").toLowerCase() : "beranda"}`;
	}
	const [kepala, ...ekor] = String(a?.teks || "").split(" › ");
	const teks = [kepala, ekor[0]].filter(Boolean).join(" ");
	return teks.charAt(0).toLowerCase() + teks.slice(1);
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
