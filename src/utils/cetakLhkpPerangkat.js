// Cetak LHKP perangkat desa di jendela baru supaya tata letak halaman (navigasi, sidebar) tidak ikut tercetak.
// Dari dialog cetak browser, pengguna juga bisa memilih "Simpan sebagai PDF".
import { getAvatarUrl } from "./avatarUtils";

export const NAMA_BULAN = [
	"Januari", "Februari", "Maret", "April", "Mei", "Juni",
	"Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

export const LABEL_PRESENSI = [
	["hadir", "Hadir"],
	["dinas_luar", "Dinas Luar"],
	["izin", "Izin"],
	["sakit", "Sakit"],
	["cuti", "Cuti"],
	["alpha", "Alfa"],
];

// URL absolut, aman dipakai di jendela cetak.
export const urlFoto = (path) => getAvatarUrl(`/storage/${path}`);

const esc = (s) =>
	String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export const tanggalPanjang = (iso) => {
	const [y, m, d] = iso.split("-").map(Number);
	return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("id-ID", {
		weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
	});
};

/** HTML satu laporan (tanpa <html>), dipakai untuk cetak satuan maupun cetak semua. */
function htmlLhkp(lhkp, tglCetak) {
	const p = lhkp.perangkat;
	const periode = `${NAMA_BULAN[lhkp.bulan - 1]} ${lhkp.tahun}`;
	const baris = lhkp.kegiatan
		.map(
			(k, i) => `<tr>
				<td class="c">${i + 1}</td>
				<td>${esc(tanggalPanjang(k.tanggal))}</td>
				<td>${esc(k.uraian).replace(/\n/g, "<br>")}</td>
				<td>${esc(k.hasil || "-")}</td>
				<td class="c">${esc(k.volume ?? "-")} ${esc(k.satuan || "")}</td>
				<td class="c">${k.foto ? `<img src="${esc(urlFoto(k.foto))}">` : "-"}</td>
			</tr>`,
		)
		.join("");
	const presensi = LABEL_PRESENSI.map(([k, l]) => `<td><b>${lhkp.presensi[k] ?? 0}</b><br>${l}</td>`).join("");
	return `<section class="lap">
<h1>LAPORAN HASIL KINERJA PERANGKAT DESA (LHKP)</h1>
<h2>Periode ${periode}</h2>
<table class="id">
	<tr><td width="140">Nama</td><td>: ${esc(p.nama)}</td></tr>
	<tr><td>NIPD</td><td>: ${esc(p.nipd || "-")}</td></tr>
	<tr><td>Jabatan</td><td>: ${esc(p.jabatan || "-")}</td></tr>
	<tr><td>Desa</td><td>: ${esc(p.desa || "-")}</td></tr>
	<tr><td>Kecamatan</td><td>: ${esc(p.kecamatan || "-")}</td></tr>
</table>
<p style="margin:12px 0 4px"><b>A. Rekap Presensi (hari)</b></p>
<table class="pr"><tr>${presensi}</tr></table>
<p style="margin:12px 0 0"><b>B. Uraian Kegiatan</b></p>
<table class="tbl">
	<thead><tr><th width="24">No</th><th width="110">Tanggal</th><th>Uraian Kegiatan</th><th width="120">Hasil / Output</th><th width="60">Volume</th><th width="78">Bukti</th></tr></thead>
	<tbody>${baris || '<tr><td colspan="6" class="c">Belum ada kegiatan</td></tr>'}</tbody>
</table>
<table class="ttd"><tr>
	<td>Mengetahui,<br>Kepala Desa ${esc(p.desa || "")}<br><br><br><br><br>(..............................)</td>
	<td>${esc(p.desa || "")}, ${tglCetak}<br>Yang membuat laporan<br><br><br><br><br><b>${esc(p.nama)}</b><br>NIPD ${esc(p.nipd || "-")}</td>
</tr></table>
</section>`;
}

/** Cetak satu LHKP, atau daftar LHKP (satu laporan per halaman). */
export function cetakLhkpPerangkat(lhkpAtauDaftar) {
	const daftar = Array.isArray(lhkpAtauDaftar) ? lhkpAtauDaftar : [lhkpAtauDaftar];
	if (!daftar.length) return;
	const tglCetak = new Date().toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
	const pertama = daftar[0];
	const judul = daftar.length === 1
		? `LHKP ${pertama.perangkat.nama} - ${NAMA_BULAN[pertama.bulan - 1]} ${pertama.tahun}`
		: `LHKP ${daftar.length} perangkat desa - ${NAMA_BULAN[pertama.bulan - 1]} ${pertama.tahun}`;

	const w = window.open("", "_blank");
	if (!w) return alert("Izinkan pop-up untuk mencetak LHKP.");
	w.document.write(`<!doctype html><html lang="id"><head><meta charset="utf-8">
<title>${esc(judul)}</title>
<style>
	@page { size: A4; margin: 15mm; }
	body { font-family: Arial, sans-serif; font-size: 11px; color: #000; margin: 0; }
	.lap + .lap { page-break-before: always; break-before: page; }
	h1 { font-size: 14px; text-align: center; margin: 0 0 2px; }
	h2 { font-size: 12px; text-align: center; margin: 0 0 14px; font-weight: normal; }
	table { width: 100%; border-collapse: collapse; }
	.id td { padding: 2px 4px; vertical-align: top; }
	.tbl { margin-top: 10px; }
	.tbl th, .tbl td { border: 1px solid #000; padding: 4px; vertical-align: top; }
	.tbl th { background: #eee; }
	.c { text-align: center; }
	.tbl img { width: 70px; height: 52px; object-fit: cover; }
	.pr td { border: 1px solid #000; text-align: center; padding: 4px; }
	.ttd { margin-top: 28px; page-break-inside: avoid; }
	.ttd td { text-align: center; width: 50%; }
	tr { page-break-inside: avoid; }
</style></head><body>
${daftar.map((l) => htmlLhkp(l, tglCetak)).join("\n")}
</body></html>`);
	w.document.close();
	// Tunggu foto termuat supaya tidak tercetak kosong.
	w.onload = () => { w.focus(); w.print(); };
}
