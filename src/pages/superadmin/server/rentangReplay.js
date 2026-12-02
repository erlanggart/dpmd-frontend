// Rentang waktu replay Peta Ancaman: per hari, minggu, bulan, tahun, atau
// dari–sampai. Semua dalam waktu lokal browser (WIB bagi pegawai DPMD).

export const PERIODE = [
	{ v: "hari", l: "Hari" },
	{ v: "minggu", l: "Minggu" },
	{ v: "bulan", l: "Bulan" },
	{ v: "tahun", l: "Tahun" },
	{ v: "kustom", l: "Dari–sampai" },
];

// Batas backend: rentang paling panjang 366 hari.
export const MAKS_RENTANG_MS = 366 * 24 * 3600 * 1000;

const dua = (n) => String(n).padStart(2, "0");

/** Nilai untuk <input type="date">. */
export const keTanggal = (d) => `${d.getFullYear()}-${dua(d.getMonth() + 1)}-${dua(d.getDate())}`;

/** Nilai untuk <input type="datetime-local">. */
export const keWaktu = (d) => `${keTanggal(d)}T${dua(d.getHours())}:${dua(d.getMinutes())}`;

/**
 * Rentang { awal, akhir } (Date) periode yang memuat tanggal `acuan`
 * ("YYYY-MM-DD"). Minggu = Senin–Minggu. `akhir` adalah detik terakhir
 * periode, bukan awal periode berikutnya.
 */
export const rentangPeriode = (periode, acuan) => {
	const [y, m, d] = String(acuan).split("-").map(Number);
	let awal;
	let sesudah;
	if (periode === "minggu") {
		const senin = d - ((new Date(y, m - 1, d).getDay() + 6) % 7);
		awal = new Date(y, m - 1, senin);
		sesudah = new Date(y, m - 1, senin + 7);
	} else if (periode === "bulan") {
		awal = new Date(y, m - 1, 1);
		sesudah = new Date(y, m, 1);
	} else if (periode === "tahun") {
		awal = new Date(y, 0, 1);
		sesudah = new Date(y + 1, 0, 1);
	} else {
		awal = new Date(y, m - 1, d);
		sesudah = new Date(y, m - 1, d + 1);
	}
	return { awal, akhir: new Date(sesudah.getTime() - 1000) };
};

/** Judul singkat rentang untuk HUD replay, mis. "Bulan · November 2026". */
export const judulRentang = (periode, awal, akhir) => {
	const t = (d, o) => d.toLocaleDateString("id-ID", o);
	if (periode === "hari") return `Hari · ${t(awal, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}`;
	if (periode === "minggu") return `Minggu · ${t(awal, { day: "numeric", month: "short" })} – ${t(akhir, { day: "numeric", month: "short", year: "numeric" })}`;
	if (periode === "bulan") return `Bulan · ${t(awal, { month: "long", year: "numeric" })}`;
	if (periode === "tahun") return `Tahun · ${awal.getFullYear()}`;
	const w = (d) => `${t(d, { day: "numeric", month: "short", year: "numeric" })} ${d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}`;
	return `${w(awal)} – ${w(akhir)}`;
};

/** Pesan galat rentang, atau null bila sah untuk dikirim ke backend. */
export const galatRentang = ({ awal, akhir }, kini = new Date()) => {
	if (Number.isNaN(awal.getTime()) || Number.isNaN(akhir.getTime())) return "Isi tanggal dengan lengkap.";
	if (awal >= akhir) return "Awal harus sebelum akhir.";
	if (awal > kini) return "Rentang belum terjadi.";
	if (akhir - awal > MAKS_RENTANG_MS) return "Rentang paling panjang satu tahun.";
	return null;
};
