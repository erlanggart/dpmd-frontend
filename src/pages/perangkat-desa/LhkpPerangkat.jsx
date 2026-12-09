// LHKP perangkat desa: isi kegiatan harian (foto bukti wajib), pantau kelengkapan lewat kalender,
// lalu kirim PER HARI. Kegiatan sebuah tanggal terkunci setelah dikirim sampai operator desa
// menyetujui atau menolaknya; yang ditolak terbuka lagi untuk diperbaiki dan dikirim ulang.
import React from "react";
import toast from "react-hot-toast";
import { AnimatePresence, motion } from "framer-motion";
import {
	FiAlertCircle, FiCamera, FiCheck, FiChevronLeft, FiChevronRight, FiCopy, FiEdit2,
	FiFileText, FiImage, FiPlus, FiPrinter, FiRotateCcw, FiSend, FiTrash2, FiX,
} from "react-icons/fi";
import api from "../../api";
import { cetakLhkpPerangkat, LABEL_PRESENSI, NAMA_BULAN, urlFoto } from "../../utils/cetakLhkpPerangkat";

const HARI = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];
// Status presensi yang berarti perangkat bekerja, sehingga harinya wajib berisi kegiatan.
const STATUS_KERJA = ["hadir", "dinas_luar"];
const SINGKAT_LIBUR = { izin: "I", sakit: "S", cuti: "C", alpha: "A" };
const WARNA_PRESENSI = {
	hadir: "bg-emerald-500", dinas_luar: "bg-sky-500",
	izin: "bg-amber-400", sakit: "bg-rose-500", cuti: "bg-slate-400", alpha: "bg-red-700",
};

const pad = (n) => String(n).padStart(2, "0");
// Tanggal WIB apa pun zona waktu perangkat, supaya sama dengan acuan server.
const hariIni = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const tanggalPendek = (iso) => {
	const [y, m, d] = iso.split("-").map(Number);
	return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" });
};

/** Perkecil foto kamera (bisa >5 MB) jadi JPEG ≤1280px sebelum diunggah. */
async function kompresFoto(file) {
	const img = await createImageBitmap(file);
	const skala = Math.min(1, 1280 / Math.max(img.width, img.height));
	const c = document.createElement("canvas");
	c.width = Math.round(img.width * skala);
	c.height = Math.round(img.height * skala);
	c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
	return c.toDataURL("image/jpeg", 0.8);
}

const FORM_KOSONG = { tanggal: "", uraian: "", hasil: "", volume: "", satuan: "", foto: undefined, pratinjau: null };
const KELAS_INPUT = "mt-1 w-full rounded-xl border-0 bg-slate-50 px-3.5 py-3 text-sm ring-1 ring-slate-200 focus:ring-2 focus:ring-slate-900";

// Urutan: yang perlu tindakan perangkat dulu, lalu yang menunggu operator.
const statusHari = (daftar) => ["ditolak", "draft", "dikirim"].find((s) => daftar.some((k) => k.status === s)) || "disetujui";
// Hanya kegiatan draft/ditolak yang boleh diubah, dihapus, atau dikirim.
const bisaUbah = (k) => ["draft", "ditolak"].includes(k.status);
const CHIP_STATUS = {
	draft: { label: "Belum dikirim", kelas: "bg-slate-100 text-slate-600" },
	dikirim: { label: "Menunggu", kelas: "bg-amber-100 text-amber-700" },
	disetujui: { label: "Disetujui", kelas: "bg-emerald-100 text-emerald-700" },
	ditolak: { label: "Ditolak", kelas: "bg-rose-100 text-rose-700" },
};
const TITIK_STATUS = { disetujui: "bg-emerald-500", dikirim: "bg-amber-500", ditolak: "bg-rose-500", draft: "bg-sky-600" };

/** Cincin progres kelengkapan. */
const Cincin = ({ persen }) => {
	const r = 30, k = 2 * Math.PI * r;
	return (
		<div className="relative h-[76px] w-[76px] shrink-0">
			<svg viewBox="0 0 76 76" className="h-full w-full -rotate-90">
				<circle cx="38" cy="38" r={r} fill="none" stroke="currentColor" strokeWidth="7" className="text-white/15" />
				<motion.circle
					cx="38" cy="38" r={r} fill="none" stroke="currentColor" strokeWidth="7" strokeLinecap="round"
					className="text-white" strokeDasharray={k}
					initial={{ strokeDashoffset: k }} animate={{ strokeDashoffset: k * (1 - persen / 100) }}
					transition={{ duration: 0.8, ease: "easeOut" }}
				/>
			</svg>
			<span className="absolute inset-0 flex items-center justify-center text-lg font-black">{persen}%</span>
		</div>
	);
};

const IkonAksi = ({ label, onClick, bahaya, children }) => (
	<button type="button" onClick={onClick} aria-label={label} title={label}
		className={`flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition ${bahaya ? "hover:bg-rose-50 hover:text-rose-600" : "hover:bg-slate-100 hover:text-slate-700"}`}>
		{children}
	</button>
);

const LhkpPerangkat = ({ onTutup }) => {
	const [periode, setPeriode] = React.useState(() => {
		const [tahun, bulan] = hariIni().split("-").map(Number);
		return { tahun, bulan };
	});
	const [data, setData] = React.useState(null);
	const [loading, setLoading] = React.useState(true);
	const [pilihTanggal, setPilihTanggal] = React.useState(null); // filter kalender
	const [form, setForm] = React.useState(null); // null = tertutup
	const [menyimpan, setMenyimpan] = React.useState(false);
	const [lihatFoto, setLihatFoto] = React.useState(null);
	const [mengirim, setMengirim] = React.useState(null); // tanggal yang sedang dikirim

	const muat = React.useCallback(async () => {
		setLoading(true);
		try {
			const res = await api.get("/absensi-perangkat/lhkp", { params: periode });
			setData(res.data.data);
		} catch (e) {
			setData(null);
			toast.error(e.response?.data?.message || "Gagal memuat LHKP");
		} finally {
			setLoading(false);
		}
	}, [periode]);

	React.useEffect(() => { muat(); }, [muat]);

	const [thnIni, blnIni] = hariIni().split("-").map(Number);
	const bulanIni = periode.tahun === thnIni && periode.bulan === blnIni;
	const geser = (n) => {
		setPilihTanggal(null);
		setPeriode(({ tahun, bulan }) => {
			const d = new Date(Date.UTC(tahun, bulan - 1 + n, 1));
			return { tahun: d.getUTCFullYear(), bulan: d.getUTCMonth() + 1 };
		});
	};

	const awalBulan = `${periode.tahun}-${pad(periode.bulan)}-01`;
	const jumlahHari = new Date(Date.UTC(periode.tahun, periode.bulan, 0)).getUTCDate();
	const akhirBulan = (() => {
		const d = `${periode.tahun}-${pad(periode.bulan)}-${pad(jumlahHari)}`;
		return d < hariIni() ? d : hariIni();
	})();

	// ── Turunan data untuk kalender & progres ──
	const turunan = React.useMemo(() => {
		const perTanggal = new Map();
		for (const k of data?.kegiatan || []) perTanggal.set(k.tanggal, [...(perTanggal.get(k.tanggal) || []), k]);
		const harian = data?.presensi_harian || {};
		const hariKerja = Object.keys(harian).filter((t) => STATUS_KERJA.includes(harian[t]));
		const terisi = hariKerja.filter((t) => perTanggal.has(t)).length;
		const kosong = hariKerja.filter((t) => !perTanggal.has(t)).sort();
		const belumKirim = [...perTanggal.entries()].filter(([, d]) => d.some(bisaUbah)).map(([t]) => t).sort();
		const unik = (f) => [...new Set((data?.kegiatan || []).map(f).filter(Boolean))];
		return {
			perTanggal,
			hariKerja: hariKerja.length,
			terisi,
			kosong,
			belumKirim,
			persen: hariKerja.length ? Math.round((terisi / hariKerja.length) * 100) : 0,
			jumlahFoto: (data?.kegiatan || []).filter((k) => k.foto).length,
			saranUraian: unik((k) => k.uraian),
			saranSatuan: unik((k) => k.satuan),
		};
	}, [data]);

	const daftarTampil = React.useMemo(() => {
		const semua = [...turunan.perTanggal.entries()].sort((a, b) => b[0].localeCompare(a[0]));
		return pilihTanggal ? semua.filter(([t]) => t === pilihTanggal) : semua;
	}, [turunan, pilihTanggal]);

	// ── Aksi ──
	const tanggalBawaan = () => (pilihTanggal && pilihTanggal <= akhirBulan ? pilihTanggal : akhirBulan);
	const bukaTambah = () => setForm({ ...FORM_KOSONG, tanggal: tanggalBawaan() });
	const bukaUbah = (k) => setForm({
		id: k.id, tanggal: k.tanggal, uraian: k.uraian, hasil: k.hasil || "",
		volume: k.volume ?? "", satuan: k.satuan || "", foto: undefined, pratinjau: k.foto ? urlFoto(k.foto) : null,
	});
	// Salin = kegiatan rutin; foto tidak ikut karena bukti harus dari hari itu.
	const bukaSalin = (k) => setForm({
		...FORM_KOSONG, tanggal: tanggalBawaan(), uraian: k.uraian, hasil: k.hasil || "", volume: k.volume ?? "", satuan: k.satuan || "",
	});

	const pilihFoto = async (e) => {
		const file = e.target.files?.[0];
		e.target.value = "";
		if (!file) return;
		try {
			const dataUrl = await kompresFoto(file);
			setForm((f) => ({ ...f, foto: dataUrl, pratinjau: dataUrl }));
		} catch {
			toast.error("Foto tidak bisa dibaca");
		}
	};

	const simpan = async (e) => {
		e.preventDefault();
		if (!form.uraian.trim()) return toast.error("Uraian kegiatan wajib diisi");
		if (!form.pratinjau) return toast.error("Foto bukti kegiatan wajib dilampirkan");
		setMenyimpan(true);
		const { id, foto, ...isi } = form;
		delete isi.pratinjau;
		// foto: data URL = baru/ganti, undefined = tidak diubah (server menolak null)
		const body = { ...isi, ...(foto !== undefined && { foto }) };
		try {
			if (id) await api.put(`/absensi-perangkat/lhkp/kegiatan/${id}`, body);
			else await api.post("/absensi-perangkat/lhkp/kegiatan", body);
			toast.success(id ? "Kegiatan diperbarui" : "Kegiatan ditambahkan");
			setForm(null);
			muat();
		} catch (e2) {
			toast.error(e2.response?.data?.message || "Gagal menyimpan kegiatan");
		} finally {
			setMenyimpan(false);
		}
	};

	const hapus = async (k) => {
		if (!window.confirm("Hapus kegiatan ini?")) return;
		try {
			await api.delete(`/absensi-perangkat/lhkp/kegiatan/${k.id}`);
			toast.success("Kegiatan dihapus");
			muat();
		} catch (e) {
			toast.error(e.response?.data?.message || "Gagal menghapus kegiatan");
		}
	};

	const kirim = async (tanggal) => {
		if (!window.confirm(`Kirim LHKP ${tanggalPendek(tanggal)}? Kegiatan hari itu terkunci sampai diperiksa operator desa.`)) return;
		setMengirim(tanggal);
		try {
			const res = await api.post("/absensi-perangkat/lhkp/kirim", { tanggal });
			toast.success(res.data.message || "LHKP terkirim");
			muat();
		} catch (e) {
			toast.error(e.response?.data?.message || "Gagal mengirim LHKP");
		} finally {
			setMengirim(null);
		}
	};

	// Kegiatan yang sudah dikirim/disetujui kembali jadi draft, selama bulannya belum diteruskan ke DPMD.
	const batalkan = async (tanggal) => {
		if (!window.confirm(`Batalkan pengiriman LHKP ${tanggalPendek(tanggal)}? Kegiatan hari itu (termasuk yang sudah disetujui) kembali menjadi draft dan harus dikirim ulang.`)) return;
		setMengirim(`batal:${tanggal}`);
		try {
			const res = await api.post("/absensi-perangkat/lhkp/batal", { tanggal });
			toast.success(res.data.message || "Pengiriman dibatalkan");
			muat();
		} catch (e) {
			toast.error(e.response?.data?.message || "Gagal membatalkan pengiriman");
		} finally {
			setMengirim(null);
		}
	};

	const offsetAwal = (new Date(Date.UTC(periode.tahun, periode.bulan - 1, 1)).getUTCDay() + 6) % 7;
	const adaKegiatan = (data?.kegiatan.length || 0) > 0;

	return (
		<div className="fixed inset-0 z-[70] overflow-y-auto bg-slate-50 pt-[env(safe-area-inset-top)]">
			<div className="mx-auto max-w-lg space-y-4 px-4 pb-32 pt-4">
				{/* ── Hero: periode, progres, aksi utama ── */}
				<section className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-slate-950 via-[#112642] to-slate-900 p-5 text-white shadow-xl shadow-slate-900/25">
					<div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-brand-600/25 blur-3xl" />

					<div className="relative">
						<button type="button" onClick={onTutup}
							className="mb-3 inline-flex h-8 items-center gap-1 rounded-full bg-white/10 pl-2 pr-3 text-xs font-bold ring-1 ring-white/15 transition active:scale-95">
							<FiChevronLeft className="h-4 w-4" /> Kembali
						</button>
						<div className="flex items-start justify-between gap-2">
							<div>
								<p className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/60">Laporan Hasil Kinerja</p>
								<h1 className="text-[22px] font-black leading-tight">LHKP Saya</h1>
							</div>
							{data?.diteruskan_at && (
								<span className="inline-flex items-center gap-1 rounded-full bg-sky-400/25 px-2.5 py-0.5 text-[10px] font-bold text-sky-50 ring-1 ring-sky-200/30">
									<FiSend className="h-3 w-3" /> Terkirim ke DPMD
								</span>
							)}
						</div>

						<div className="mt-4 flex items-center justify-between rounded-2xl bg-white/10 p-1 ring-1 ring-white/15 backdrop-blur">
							<button type="button" onClick={() => geser(-1)} aria-label="Bulan sebelumnya" className="flex h-10 w-10 items-center justify-center rounded-xl transition hover:bg-white/15">
								<FiChevronLeft className="h-5 w-5" />
							</button>
							<p className="text-[15px] font-extrabold">{NAMA_BULAN[periode.bulan - 1]} {periode.tahun}</p>
							<button type="button" onClick={() => geser(1)} disabled={bulanIni} aria-label="Bulan berikutnya" className="flex h-10 w-10 items-center justify-center rounded-xl transition hover:bg-white/15 disabled:opacity-25">
								<FiChevronRight className="h-5 w-5" />
							</button>
						</div>

						<div className="mt-5 flex items-center gap-4">
							<Cincin persen={loading ? 0 : turunan.persen} />
							<div className="min-w-0 space-y-1">
								<p className="text-sm font-bold">
									{loading ? "Memuat…" : `${turunan.terisi} dari ${turunan.hariKerja} hari kerja terisi`}
								</p>
								<p className="text-xs text-white/70">
									{data?.kegiatan.length || 0} kegiatan · {turunan.jumlahFoto} foto bukti
								</p>
								{data?.hari && (
									<p className="text-xs text-white/70">{data.hari.disetujui} hari disetujui · {data.hari.dikirim} menunggu</p>
								)}
								{!loading && turunan.belumKirim.length > 0 && (
									<button type="button" onClick={() => setPilihTanggal(turunan.belumKirim[0])}
										className="mt-1 mr-1 inline-flex items-center gap-1 rounded-full bg-brand-600 px-2.5 py-1 text-[11px] font-bold shadow-sm shadow-brand-600/40">
										<FiSend className="h-3 w-3" /> {turunan.belumKirim.length} hari belum dikirim
									</button>
								)}
								{!loading && turunan.kosong.length > 0 && (
									<button type="button" onClick={() => setPilihTanggal(turunan.kosong[0])}
										className="mt-1 inline-flex items-center gap-1 rounded-full bg-brand-600 px-2.5 py-1 text-[11px] font-bold shadow-sm shadow-brand-600/40">
										<FiAlertCircle className="h-3 w-3" /> {turunan.kosong.length} hari belum diisi
									</button>
								)}
							</div>
						</div>

						{adaKegiatan && (
							<div className="mt-5">
								<button type="button" onClick={() => cetakLhkpPerangkat(data)}
									className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-white/10 text-sm font-bold ring-1 ring-white/20 transition hover:bg-white/20">
									<FiPrinter className="h-4 w-4" /> Cetak / PDF
								</button>
							</div>
						)}
					</div>
				</section>

				{/* ── Kalender ── */}
				<section className="rounded-3xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
					<div className="mb-3 flex items-center justify-between">
						<h2 className="text-sm font-extrabold text-slate-900">Kalender Kegiatan</h2>
						<div className="flex items-center gap-3 text-[10px] font-semibold text-slate-500">
							<span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-emerald-500" /> Disetujui</span>
							<span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-amber-500" /> Menunggu</span>
							<span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-sky-600" /> Belum dikirim</span>
							<span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-brand-600" /> Kosong</span>
						</div>
					</div>
					<div className="grid grid-cols-7 gap-1 text-center">
						{HARI.map((h) => <div key={h} className="pb-1 text-[10px] font-bold uppercase text-slate-400">{h}</div>)}
						{Array.from({ length: offsetAwal }, (_, i) => <div key={`k${i}`} />)}
						{Array.from({ length: jumlahHari }, (_, i) => {
							const tgl = `${periode.tahun}-${pad(periode.bulan)}-${pad(i + 1)}`;
							const status = data?.presensi_harian?.[tgl];
							const kegiatanHari = turunan.perTanggal.get(tgl);
							const jumlah = kegiatanHari?.length || 0;
							const kurang = !jumlah && STATUS_KERJA.includes(status);
							const terpilih = pilihTanggal === tgl;
							const nanti = tgl > hariIni();
							return (
								<button
									key={tgl} type="button" disabled={nanti || loading}
									onClick={() => setPilihTanggal(terpilih ? null : tgl)}
									className={`relative flex aspect-square flex-col items-center justify-center rounded-xl text-[13px] font-bold transition
										${terpilih ? "bg-slate-900 text-white shadow-md"
											: jumlah ? "bg-sky-600/10 text-sky-700 hover:bg-sky-600/20"
											: kurang ? "text-slate-700 ring-1 ring-inset ring-brand-600/50 hover:bg-brand-600/5"
											: "text-slate-600 hover:bg-slate-50"}
										${nanti ? "opacity-30" : ""} ${tgl === hariIni() && !terpilih ? "underline decoration-2 underline-offset-4" : ""}`}
								>
									{i + 1}
									<span className="mt-0.5 flex h-1.5 items-center gap-0.5">
										{status && (SINGKAT_LIBUR[status]
											? <span className={`text-[8px] font-black leading-none ${terpilih ? "text-white/80" : "text-slate-400"}`}>{SINGKAT_LIBUR[status]}</span>
											: <span className={`h-1.5 w-1.5 rounded-full ${terpilih ? "bg-white" : jumlah ? TITIK_STATUS[statusHari(kegiatanHari)] : "bg-brand-600"}`} />)}
									</span>
									{jumlah > 1 && (
										<span className={`absolute right-0.5 top-0.5 rounded-full px-1 text-[8px] font-black leading-[14px] ${terpilih ? "bg-white text-slate-900" : "bg-sky-600 text-white"}`}>{jumlah}</span>
									)}
								</button>
							);
						})}
					</div>
				</section>

				{/* ── Rekap presensi ── */}
				<section>
					<div className="grid grid-cols-3 gap-2">
						{LABEL_PRESENSI.map(([k, label]) => (
							<div key={k} className="flex items-center gap-2 rounded-2xl bg-white px-3 py-2.5 shadow-sm ring-1 ring-slate-100">
								<span className={`h-2 w-2 shrink-0 rounded-full ${WARNA_PRESENSI[k]}`} />
								<div>
									<p className="text-base font-black leading-none text-slate-900">{loading ? "–" : data?.presensi[k] ?? 0}</p>
									<p className="mt-0.5 text-[10px] font-semibold text-slate-500">{label}</p>
								</div>
							</div>
						))}
					</div>
				</section>

				{/* ── Daftar kegiatan ── */}
				<section>
					<div className="mb-2 flex items-center justify-between px-1">
						<h2 className="text-sm font-extrabold text-slate-900">
							{pilihTanggal ? tanggalPendek(pilihTanggal) : "Semua Kegiatan"}
						</h2>
						{pilihTanggal && (
							<button type="button" onClick={() => setPilihTanggal(null)} className="inline-flex items-center gap-1 rounded-full bg-slate-200/70 px-2.5 py-1 text-[11px] font-bold text-slate-600">
								<FiX className="h-3 w-3" /> Semua tanggal
							</button>
						)}
					</div>

					{loading ? (
						<div className="space-y-2">{[0, 1, 2].map((i) => <div key={i} className="h-24 animate-pulse rounded-2xl bg-white" />)}</div>
					) : daftarTampil.length === 0 ? (
						<div className="rounded-3xl bg-white px-6 py-10 text-center shadow-sm ring-1 ring-slate-100">
							<div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-900/5 text-slate-700"><FiFileText className="h-6 w-6" /></div>
							<p className="mt-3 text-sm font-extrabold text-slate-800">{pilihTanggal ? "Belum ada kegiatan di tanggal ini" : "Belum ada kegiatan"}</p>
							<p className="mt-1 text-xs text-slate-500">Catat apa yang Anda kerjakan beserta foto buktinya.</p>
							<button type="button" onClick={bukaTambah} className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-bold text-white">
								<FiPlus className="h-4 w-4" /> Tambah kegiatan
							</button>
						</div>
					) : (
						<div className="space-y-4">
							{daftarTampil.map(([tgl, daftar]) => {
								const sh = statusHari(daftar);
								const bisaKirim = daftar.some(bisaUbah);
								const catatan = [...new Set(daftar.filter((k) => k.status === "ditolak" && k.catatan).map((k) => k.catatan))];
								return (
									<div key={tgl}>
										<div className="mb-1.5 flex items-center justify-between gap-2 px-1">
											<div className="flex min-w-0 items-center gap-2">
												<p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">{tanggalPendek(tgl)}</p>
												<span className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${CHIP_STATUS[sh].kelas}`}>{CHIP_STATUS[sh].label}</span>
											</div>
											<div className="flex shrink-0 items-center gap-1.5">
												{!data?.diteruskan_at && daftar.some((k) => ["dikirim", "disetujui"].includes(k.status)) && (
													<button type="button" onClick={() => batalkan(tgl)} disabled={mengirim === `batal:${tgl}`}
														className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-[11px] font-bold text-slate-700 ring-1 ring-slate-200 disabled:opacity-60">
														<FiRotateCcw className="h-3 w-3" /> {mengirim === `batal:${tgl}` ? "Membatalkan…" : "Batalkan"}
													</button>
												)}
												{bisaKirim && (
													<button type="button" onClick={() => kirim(tgl)} disabled={mengirim === tgl}
														className="inline-flex shrink-0 items-center gap-1 rounded-full bg-slate-900 px-3 py-1 text-[11px] font-bold text-white disabled:opacity-60">
														<FiSend className="h-3 w-3" /> {mengirim === tgl ? "Mengirim…" : daftar.some((k) => k.status === "ditolak") ? "Kirim ulang" : "Kirim"}
													</button>
												)}
											</div>
										</div>
										{catatan.length > 0 && (
											<div className="mb-2 rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700 ring-1 ring-rose-100">
												{catatan.map((c) => <p key={c} className="whitespace-pre-line">{c}</p>)}
												<p className="mt-1 text-rose-600/80">Perbaiki lalu tekan Kirim ulang.</p>
											</div>
										)}
										<div className="space-y-2">
											<AnimatePresence initial={false}>
												{daftar.map((k) => (
													<motion.article key={k.id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.97 }}
														className="flex gap-3 rounded-2xl bg-white p-3 shadow-sm ring-1 ring-slate-100">
														{k.foto ? (
															<button type="button" onClick={() => setLihatFoto(urlFoto(k.foto))} className="shrink-0 overflow-hidden rounded-xl">
																<img src={urlFoto(k.foto)} alt="Bukti kegiatan" loading="lazy" className="h-[72px] w-[72px] object-cover transition hover:scale-105" />
															</button>
														) : (
															<div className="flex h-[72px] w-[72px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl bg-slate-50 text-slate-300 ring-1 ring-inset ring-slate-100">
																<FiImage className="h-5 w-5" /><span className="text-[9px] font-semibold">Tanpa foto</span>
															</div>
														)}
														<div className="min-w-0 flex-1">
															<p className="line-clamp-3 whitespace-pre-line break-words text-[13px] font-semibold leading-snug text-slate-800">{k.uraian}</p>
															<div className="mt-1.5 flex flex-wrap gap-1">
																{k.hasil && <span className="rounded-md bg-sky-600/10 px-1.5 py-0.5 text-[10px] font-bold text-sky-700">{k.hasil}</span>}
																{k.volume != null && <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">{k.volume} {k.satuan}</span>}
																{k.status !== "draft" && CHIP_STATUS[k.status] && <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${CHIP_STATUS[k.status].kelas}`}>{k.status === "dikirim" ? "Menunggu" : CHIP_STATUS[k.status].label}</span>}
															</div>
															<div className="-mb-1 -ml-1.5 mt-1 flex">
																<IkonAksi label="Salin" onClick={() => bukaSalin(k)}><FiCopy className="h-3.5 w-3.5" /></IkonAksi>
																{bisaUbah(k) && (
																	<>
																		<IkonAksi label="Ubah" onClick={() => bukaUbah(k)}><FiEdit2 className="h-3.5 w-3.5" /></IkonAksi>
																		<IkonAksi label="Hapus" onClick={() => hapus(k)} bahaya><FiTrash2 className="h-3.5 w-3.5" /></IkonAksi>
																	</>
																)}
															</div>
														</div>
													</motion.article>
												))}
											</AnimatePresence>
										</div>
									</div>
								);
							})}
						</div>
					)}
				</section>
			</div>

			{/* ── Tombol tambah melayang (tak ada navigasi bawah) ── */}
			{!form && !loading && data && (
				<motion.button
					type="button" onClick={bukaTambah} aria-label="Tambah kegiatan"
					initial={{ scale: 0 }} animate={{ scale: 1 }} whileTap={{ scale: 0.92 }}
					className="fixed right-4 bottom-[calc(env(safe-area-inset-bottom)+1.25rem)] z-[75] flex h-14 items-center gap-2 rounded-2xl bg-brand-600 px-5 text-sm font-extrabold text-white shadow-xl shadow-brand-600/40"
				>
					<FiPlus className="h-5 w-5" /> Kegiatan
				</motion.button>
			)}

			{/* ── Form tambah/ubah (bottom sheet) ── */}
			<AnimatePresence>
				{form && (
					<motion.div className="fixed inset-0 z-[80] flex items-end justify-center bg-slate-900/50 backdrop-blur-[2px] sm:items-center"
						initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
						onClick={() => !menyimpan && setForm(null)}>
						<motion.form onSubmit={simpan} onClick={(e) => e.stopPropagation()}
							initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 60, opacity: 0 }} transition={{ type: "spring", damping: 28, stiffness: 320 }}
							className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-[28px] bg-white px-5 pb-6 pt-3 sm:rounded-[28px]">
							<div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-200 sm:hidden" />
							<div className="mb-4 flex items-center justify-between">
								<h3 className="text-lg font-black text-slate-900">{form.id ? "Ubah Kegiatan" : "Kegiatan Baru"}</h3>
								<button type="button" onClick={() => setForm(null)} aria-label="Tutup" className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-600"><FiX className="h-5 w-5" /></button>
							</div>

							<div className="space-y-3.5">
								{/* Foto di atas: bukti adalah bagian utama laporan dan wajib */}
								{form.pratinjau ? (
									<div className="relative overflow-hidden rounded-2xl">
										<img src={form.pratinjau} alt="Pratinjau foto" className="h-48 w-full object-cover" />
										<div className="absolute right-2 top-2 flex gap-1.5">
											<label className="flex h-9 cursor-pointer items-center gap-1 rounded-xl bg-black/55 px-3 text-xs font-bold text-white backdrop-blur">
												<FiCamera className="h-4 w-4" /> Ganti
												<input type="file" accept="image/*" onChange={pilihFoto} className="sr-only" />
											</label>
										</div>
									</div>
								) : (
									<label className="flex h-32 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-brand-600/40 bg-brand-600/5 text-brand-700 transition hover:bg-brand-600/10">
										<span className="flex h-11 w-11 items-center justify-center rounded-full bg-white shadow-sm"><FiCamera className="h-5 w-5" /></span>
										<span className="text-xs font-bold">Ambil / pilih foto bukti (wajib)</span>
										<input type="file" accept="image/*" onChange={pilihFoto} className="sr-only" />
									</label>
								)}

								<label className="block">
									<span className="text-xs font-bold text-slate-500">Tanggal</span>
									<input type="date" required value={form.tanggal} min={awalBulan} max={akhirBulan} onChange={(e) => setForm({ ...form, tanggal: e.target.value })}
										className={`${KELAS_INPUT} font-semibold`} />
								</label>
								<label className="block">
									<span className="text-xs font-bold text-slate-500">Uraian kegiatan <span className="text-brand-600">*</span></span>
									<textarea required rows={3} maxLength={2000} value={form.uraian} onChange={(e) => setForm({ ...form, uraian: e.target.value })}
										placeholder="Apa yang Anda kerjakan?"
										className={`${KELAS_INPUT} resize-none`} />
								</label>
								{/* Saran dari kegiatan sebelumnya: cukup ketuk untuk tugas rutin */}
								{!form.id && !form.uraian && turunan.saranUraian.length > 0 && (
									<div className="-mt-1 flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none]">
										{turunan.saranUraian.slice(0, 8).map((u) => (
											<button key={u} type="button" onClick={() => setForm({ ...form, uraian: u })}
												className="max-w-[220px] shrink-0 truncate rounded-full bg-slate-100 px-3 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-200">
												{u}
											</button>
										))}
									</div>
								)}
								<label className="block">
									<span className="text-xs font-bold text-slate-500">Hasil / output</span>
									<input maxLength={255} value={form.hasil} onChange={(e) => setForm({ ...form, hasil: e.target.value })} placeholder="Contoh: Notulen rapat"
										className={KELAS_INPUT} />
								</label>
								<div className="grid grid-cols-2 gap-3">
									<label className="block">
										<span className="text-xs font-bold text-slate-500">Volume</span>
										<input type="number" min={0} inputMode="numeric" value={form.volume} onChange={(e) => setForm({ ...form, volume: e.target.value })} placeholder="1"
											className={KELAS_INPUT} />
									</label>
									<label className="block">
										<span className="text-xs font-bold text-slate-500">Satuan</span>
										<input maxLength={50} list="lhkp-satuan" value={form.satuan} onChange={(e) => setForm({ ...form, satuan: e.target.value })} placeholder="dokumen"
											className={KELAS_INPUT} />
										<datalist id="lhkp-satuan">
											{[...new Set([...turunan.saranSatuan, "dokumen", "kegiatan", "laporan", "berkas", "data"])].map((s) => <option key={s} value={s} />)}
										</datalist>
									</label>
								</div>
							</div>

							<button type="submit" disabled={menyimpan}
								className="mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-slate-900 text-sm font-extrabold text-white shadow-lg shadow-slate-900/25 disabled:opacity-60">
								<FiCheck className="h-4 w-4" /> {menyimpan ? "Menyimpan…" : "Simpan Kegiatan"}
							</button>
						</motion.form>
					</motion.div>
				)}
			</AnimatePresence>

			{/* ── Lihat foto penuh ── */}
			<AnimatePresence>
				{lihatFoto && (
					<motion.div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/90 p-4" onClick={() => setLihatFoto(null)}
						initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
						<motion.img src={lihatFoto} alt="Bukti kegiatan" className="max-h-full max-w-full rounded-2xl" initial={{ scale: 0.92 }} animate={{ scale: 1 }} />
					</motion.div>
				)}
			</AnimatePresence>
		</div>
	);
};

export default LhkpPerangkat;
