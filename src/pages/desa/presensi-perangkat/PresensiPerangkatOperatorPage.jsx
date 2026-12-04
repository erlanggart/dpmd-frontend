// Presensi perangkat desa untuk operator desa (izin Aparatur Desa).
// Laporan harian/bulanan desanya sendiri (hanya baca) dan persetujuan pengajuan cuti.
// Server mengunci data ke desa operator, jadi tidak ada filter wilayah di sini.
import React from "react";
import toast from "react-hot-toast";
import { motion } from "framer-motion";
import {
	FiAlertCircle,
	FiCalendar,
	FiCheckCircle,
	FiChevronLeft,
	FiChevronRight,
	FiClock,
	FiDownload,
	FiFileText,
	FiLock,
	FiMapPin,
	FiPaperclip,
	FiRefreshCw,
	FiSearch,
	FiSlash,
	FiX,
} from "react-icons/fi";
import api from "../../../api";
import { useAuth } from "../../../context/AuthContext";
import { getAvatarUrl } from "../../../utils/avatarUtils";
import Modal from "./Modal";
import PengajuanCutiPanel from "./PengajuanCutiPanel";
import { Avatar, Badge, Button, Card, EmptyState, Input, Select, Skeleton } from "./ui";

const BASE = "/absensi-perangkat/admin";

// ─── Helper (disalin dari AbsensiManagementPage agar halaman ini mandiri) ───
const STATUS_MAP = {
	hadir: { label: "Hadir" },
	izin: { label: "Izin" },
	sakit: { label: "Sakit" },
	alpha: { label: "Alpha" },
	cuti: { label: "Cuti" },
	dinas_luar: { label: "Dinas Luar" },
	wfh: { label: "WFH" },
	wfa: { label: "WFA" },
};
const PRESENT_STATUSES = ["hadir", "wfh", "wfa", "dinas_luar"];
const MONTHS = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

const getDateKey = (value) => {
	if (!value) return "";
	if (typeof value === "string") return value.slice(0, 10);
	return new Date(value).toISOString().slice(0, 10);
};

const getTodayKeyWIB = () =>
	new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

const formatTime = (timeStr) => {
	if (!timeStr) return "-";
	const d = new Date(timeStr);
	return d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
};

const formatDayCellPDF = (record) => {
	if (!record) return "-";
	const masuk = formatTime(record.jam_masuk);
	const keluar = formatTime(record.jam_keluar);
	if (masuk === "-" && keluar === "-") return "-";
	return `${masuk}\n${keluar}`;
};

// Hari kerja yang sudah lewat tanpa catatan "masuk" dihitung tidak masuk.
const computeKehadiran = (pegawai, calendarDays, todayKey) => {
	let masuk = 0;
	let tidakMasuk = 0;
	(calendarDays || []).forEach((day) => {
		const key = getDateKey(day.date);
		if (todayKey && key > todayKey) return;
		const record = pegawai.daily?.[key];
		if (record && PRESENT_STATUSES.includes(record.status)) masuk += 1;
		else tidakMasuk += 1;
	});
	return { masuk, tidakMasuk };
};

// ─── Tampilan ───
const TAB = [
	{ kunci: "belum", label: "Belum", icon: FiAlertCircle },
	{ kunci: "sudah", label: "Sudah", icon: FiCheckCircle },
	{ kunci: "pengajuan", label: "Izin/Sakit/Cuti", icon: FiFileText },
	{ kunci: "alfa", label: "Alfa", icon: FiSlash },
];

const TONE_STATUS = {
	hadir: "green",
	dinas_luar: "indigo",
	wfh: "blue",
	wfa: "indigo",
	izin: "amber",
	sakit: "rose",
	cuti: "blue",
	alpha: "slate",
};

const labelStatus = (rec) =>
	rec.status === "alpha" && rec.status_pengajuan
		? "Alfa (izin/sakit tanpa surat)"
		: rec.status === "alpha"
			? "Alfa"
			: STATUS_MAP[rec.status]?.label || rec.status || "-";

const namaDari = (u) => u?.pegawai?.nama_pegawai || u?.name || "-";
const urlSurat = (rec) => (rec.surat_izin ? getAvatarUrl(`/storage/${rec.surat_izin}`) : null);

const geserTanggal = (iso, hari) => {
	const [y, m, d] = iso.split("-").map(Number);
	const t = new Date(Date.UTC(y, m - 1, d));
	t.setUTCDate(t.getUTCDate() + hari);
	return t.toISOString().slice(0, 10);
};

const tanggalPanjang = (iso) => {
	const [y, m, d] = iso.split("-").map(Number);
	return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("id-ID", {
		weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
	});
};

const tanggalPendek = (iso) =>
	new Date(`${String(iso).slice(0, 10)}T00:00:00Z`).toLocaleDateString("id-ID", {
		weekday: "short", day: "numeric", month: "short", timeZone: "UTC",
	});

// "1.234 menit" + padanan jam, agar angka besar tetap mudah dibaca.
const formatMenit = (m) => {
	const n = Math.round(Number(m) || 0);
	return n.toLocaleString("id-ID") + " menit";
};
const formatJamMenit = (m) => {
	const n = Math.round(Number(m) || 0);
	return n >= 60 ? `≈ ${Math.floor(n / 60)} j ${n % 60} m` : "";
};
const MENIT_KOSONG = { menit: 0, menit_tanpa_pulang: 0, hari_tanpa_pulang: 0 };

const gabung = (grouped, kunci) => kunci.flatMap((k) => grouped?.[k] || []);

const PresensiPerangkatOperatorPage = () => {
	const { user: authUser } = useAuth();
	const [tanggal, setTanggal] = React.useState(getTodayKeyWIB);
	const [tab, setTab] = React.useState("sudah");
	const [cari, setCari] = React.useState("");
	const [grouped, setGrouped] = React.useState({});
	const [belum, setBelum] = React.useState([]);
	const [menitUser, setMenitUser] = React.useState({}); // user_id -> { hari, minggu, bulan, tahun }
	const [loading, setLoading] = React.useState(true);
	const [refreshing, setRefreshing] = React.useState(false);
	const [tanpaAkses, setTanpaAkses] = React.useState(false);
	const [exportBulan, setExportBulan] = React.useState(() => Number(getTodayKeyWIB().slice(5, 7)));
	const [exportTahun, setExportTahun] = React.useState(() => Number(getTodayKeyWIB().slice(0, 4)));
	const [mengekspor, setMengekspor] = React.useState(false);
	const [riwayat, setRiwayat] = React.useState(null); // { user, records, loading }

	const hariIni = getTodayKeyWIB();

	const muat = React.useCallback(async (tgl, { silent = false } = {}) => {
		if (silent) setRefreshing(true);
		else setLoading(true);
		try {
			const [dash, kosong, menit] = await Promise.all([
				api.get(`${BASE}/dashboard-hari-ini`, { params: { periode: "hari", tanggal: tgl } }),
				api.get(`${BASE}/presensi-kosong`, { params: { tanggal: tgl } }),
				// Menit kerja pelengkap: bila gagal, halaman tetap tampil tanpa angka menit.
				api.get(`${BASE}/menit-kerja`, { params: { tanggal: tgl } }).catch(() => null),
			]);
			setMenitUser(Object.fromEntries((menit?.data?.data?.per_user || []).map((m) => [String(m.user_id), m])));
			setGrouped(dash.data?.data?.grouped || {});
			setBelum(kosong.data?.data || []);
			setTanpaAkses(false);
		} catch (error) {
			if (error.response?.status === 403) setTanpaAkses(true);
			else toast.error(error.response?.data?.message || "Gagal memuat presensi");
		} finally {
			setLoading(false);
			setRefreshing(false);
		}
	}, []);

	React.useEffect(() => {
		muat(tanggal);
	}, [tanggal, muat]);

	// Baris seragam: { id, user, rec } — rec kosong untuk yang belum presensi.
	const daftar = React.useMemo(() => {
		const dariRec = (kunci) => gabung(grouped, kunci).map((rec) => ({ id: rec.user?.id ?? rec.user_id, user: rec.user, rec }));
		return {
			belum: belum.map((u) => ({ id: u.id, user: u, rec: null })),
			sudah: dariRec(["hadir", "dinas_luar", "wfh", "wfa"]),
			pengajuan: dariRec(["izin", "sakit", "cuti"]),
			alfa: dariRec(["alpha"]),
		};
	}, [grouped, belum]);

	const semuaPerangkat = React.useMemo(
		() => [...daftar.belum, ...daftar.sudah, ...daftar.pengajuan, ...daftar.alfa],
		[daftar],
	);
	const menitDari = (id, periode) => menitUser[String(id)]?.[periode] || MENIT_KOSONG;

	const tampil = React.useMemo(() => {
		const kata = cari.trim().toLowerCase();
		return daftar[tab].filter(
			({ user }) => !kata || namaDari(user).toLowerCase().includes(kata) || String(user?.pegawai?.nip || "").includes(kata),
		);
	}, [daftar, tab, cari]);

	const namaDesa =
		authUser?.desa?.nama ||
		Object.values(daftar).flat().find((b) => b.user?.desa?.nama)?.user.desa.nama ||
		"";

	const eksporPdf = () => {
		const semua = [...daftar.sudah, ...daftar.pengajuan, ...daftar.alfa, ...daftar.belum];
		if (semua.length === 0) {
			toast.error("Tidak ada data untuk diekspor");
			return;
		}
		Promise.all([import("jspdf"), import("jspdf-autotable")]).then(([{ default: jsPDF }, { default: autoTable }]) => {
			const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
			const lebar = doc.internal.pageSize.getWidth();
			doc.setFont("helvetica", "bold");
			doc.setFontSize(14);
			doc.text("PRESENSI PERANGKAT DESA", lebar / 2, 14, { align: "center" });
			doc.setFontSize(10);
			doc.text(`${namaDesa ? `${namaDesa} — ` : ""}${tanggalPanjang(tanggal)}`, lebar / 2, 20, { align: "center" });
			doc.setFont("helvetica", "normal");
			doc.setFontSize(8);
			doc.setTextColor(110);
			doc.text("DPMD Kabupaten Bogor", 14, 27);
			doc.text(`Jumlah: ${semua.length} perangkat`, lebar - 14, 27, { align: "right" });

			autoTable(doc, {
				startY: 31,
				head: [["No", "Nama", "NIPD", "Jabatan", "Status", "Masuk", "Pulang", "Menit hari ini", "Menit bulan ini", "Keterangan"]],
				body: semua.map(({ user, rec }, i) => [
					i + 1,
					namaDari(user),
					String(user?.pegawai?.nip || "-"),
					user?.pegawai?.jabatan || "-",
					rec ? labelStatus(rec) : "BELUM PRESENSI",
					rec ? formatTime(rec.jam_masuk) : "-",
					rec ? formatTime(rec.jam_keluar) : "-",
					formatMenit(menitDari(user?.id, "hari").menit),
					formatMenit(menitDari(user?.id, "bulan").menit),
					rec?.keterangan || "-",
				]),
				styles: { fontSize: 7.5, cellPadding: 1.8, overflow: "linebreak", textColor: 30 },
				headStyles: { fillColor: [17, 38, 66], textColor: 255, fontStyle: "bold", fontSize: 8 },
				alternateRowStyles: { fillColor: [246, 248, 251] },
				columnStyles: {
					0: { cellWidth: 10, halign: "center" },
					2: { cellWidth: 34 },
					5: { cellWidth: 16, halign: "center" },
					6: { cellWidth: 16, halign: "center" },
					7: { cellWidth: 24, halign: "center" },
					8: { cellWidth: 24, halign: "center" },
				},
				margin: { left: 14, right: 14 },
			});
			doc.save(`presensi-perangkat-${tanggal}.pdf`);
			toast.success(`${semua.length} baris diekspor`);
		});
	};

	const eksporExcel = async () => {
		setMengekspor(true);
		try {
			const res = await api.get(`${BASE}/rekap-pegawai`, { params: { periode: "bulan", bulan: exportBulan, tahun: exportTahun } });
			const rekap = res.data?.data;
			if (!rekap?.pegawai?.length) {
				toast.error("Tidak ada data pada bulan ini");
				return;
			}
			const hariKalender = rekap.calendar_days || [];
			const todayKey = getTodayKeyWIB();
			const gs = rekap.global_summary || {};
			const hitung = rekap.pegawai.map((p) => computeKehadiran(p, hariKalender, todayKey));
			const now = new Date();
			const { eksporRekapExcel } = await import("../../bidang/sekretariat/rekapPegawaiExcel");
			const fileName = await eksporRekapExcel({
				periode: rekap.periode_label || `${MONTHS[exportBulan - 1]} ${exportTahun}`,
				dicetak: `${now.toLocaleDateString("id-ID", { day: "2-digit", month: "long", year: "numeric" })} ${now.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })} WIB`,
				grafik: {},
				hari: hariKalender.map((d) => ({ kepala: `${d.day_label}\n${String(d.day).padStart(2, "0")}` })),
				labelNama: "Nama Perangkat Desa",
				labelNip: "NIPD",
				baris: rekap.pegawai.map((p, i) => ({
					nama: namaDari(p.user),
					nip: p.user?.pegawai?.nip || "-",
					jabatan: p.user?.pegawai?.jabatan || "-",
					sel: hariKalender.map((day) => {
						const record = p.daily?.[getDateKey(day.date)];
						return { teks: formatDayCellPDF(record), telat: record?.telat_masuk_menit > 0 };
					}),
					masuk: hitung[i].masuk,
					tidakMasuk: hitung[i].tidakMasuk,
					telat: p.summary?.telat || 0,
					totalCatatan: p.total_records || 0,
					menitKerja: p.summary?.menit_kerja,
					menitTanpaPulang: p.summary?.menit_tanpa_pulang,
				})),
				total: {
					masuk: hitung.reduce((s, h) => s + h.masuk, 0),
					tidakMasuk: hitung.reduce((s, h) => s + h.tidakMasuk, 0),
					telat: gs.telat || 0,
					catatan: gs.total || 0,
					menitKerja: rekap.pegawai.reduce((s, p) => s + (p.summary?.menit_kerja || 0), 0),
					menitTanpaPulang: rekap.pegawai.reduce((s, p) => s + (p.summary?.menit_tanpa_pulang || 0), 0),
				},
			});
			toast.success(`File ${fileName} berhasil diunduh`);
		} catch (error) {
			console.error("Ekspor rekap bulanan gagal:", error);
			toast.error(error.response?.data?.message || "Gagal mengekspor Excel");
		} finally {
			setMengekspor(false);
		}
	};

	const bukaRiwayat = async (user) => {
		setRiwayat({ user, records: [], summary: null, loading: true });
		const [tahun, bulan] = hariIni.split("-").map(Number);
		try {
			const res = await api.get(`${BASE}/history/${user.id}`, { params: { periode: "bulan", bulan, tahun } });
			setRiwayat({ user, records: res.data?.data?.records || [], summary: res.data?.data?.summary || null, loading: false });
		} catch (error) {
			toast.error(error.response?.data?.message || "Gagal memuat riwayat");
			setRiwayat(null);
		}
	};

	if (tanpaAkses) {
		return (
			<div className="mx-auto w-full max-w-[1400px] px-4 py-5 sm:px-6">
				<Card>
					<EmptyState icon={FiLock} title="Akun Anda tidak memiliki akses Aparatur Desa" description="Hubungi admin DPMD bila ini keliru." />
				</Card>
			</div>
		);
	}

	const fade = { initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0 } };

	return (
		<div className="mx-auto w-full max-w-[1400px] space-y-4 px-4 py-5 sm:px-6">
			{/* ── Judul + ekspor ── */}
			<motion.div {...fade} className="flex flex-wrap items-start justify-between gap-3">
				<div>
					<h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">Presensi Perangkat Desa</h1>
					<p className="mt-1 text-sm text-slate-500">{namaDesa || "Laporan presensi perangkat desa Anda."}</p>
				</div>
				<div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
					<Button variant="secondary" onClick={eksporPdf} disabled={loading} className="flex-1 sm:flex-none" title="Ekspor daftar tanggal terpilih ke PDF">
						<FiDownload className="h-4 w-4" />
						PDF harian
					</Button>
					{/* Rekap bulanan: bulan, tahun, dan tombolnya satu kelompok; di HP turun ke baris sendiri */}
					<div className="order-last flex min-w-0 basis-full items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-sm shadow-slate-900/[0.03] focus-within:border-slate-300 sm:order-none sm:basis-auto">
						<FiCalendar className="ml-2 hidden h-4 w-4 shrink-0 text-slate-400 sm:block" />
						<Select
							value={exportBulan}
							onChange={(e) => setExportBulan(Number(e.target.value))}
							className="h-8 min-w-0 flex-1 border-0 bg-transparent pl-1.5! pr-6! font-medium shadow-none hover:bg-slate-50 focus:ring-0 sm:w-[9rem]! sm:flex-none"
							aria-label="Bulan ekspor"
						>
							{MONTHS.map((m, i) => (
								<option key={m} value={i + 1}>{m}</option>
							))}
						</Select>
						<span className="h-5 w-px shrink-0 bg-slate-200" aria-hidden="true" />
						<Input
							type="number"
							value={exportTahun}
							min={2024}
							max={Number(hariIni.slice(0, 4))}
							onChange={(e) => e.target.value && setExportTahun(Number(e.target.value))}
							className="h-8 w-[4.5rem]! shrink-0 border-0 bg-transparent px-2 font-medium [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none tabular-nums hover:bg-slate-50 focus:ring-0"
							aria-label="Tahun ekspor"
						/>
						<Button size="sm" onClick={eksporExcel} disabled={mengekspor}>
							<FiDownload className="h-3.5 w-3.5" />
							{mengekspor ? "Menyiapkan…" : <>Excel<span className="hidden sm:inline"> bulanan</span></>}
						</Button>
					</div>
					<Button variant="secondary" size="icon" onClick={() => muat(tanggal, { silent: true })} disabled={refreshing} title="Segarkan">
						<FiRefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
					</Button>
				</div>
			</motion.div>

			{/* ── Pengajuan cuti ── */}
			<motion.div {...fade} transition={{ delay: 0.02 }}>
				<PengajuanCutiPanel onBerubah={() => muat(tanggal, { silent: true })} />
			</motion.div>

			{/* ── Navigasi tanggal ── */}
			<motion.div {...fade} transition={{ delay: 0.04 }}>
				<Card className="flex flex-wrap items-center justify-between gap-3 p-3">
					<div className="flex items-center gap-2">
						<Button variant="secondary" size="iconSm" onClick={() => setTanggal((t) => geserTanggal(t, -1))} title="Hari sebelumnya">
							<FiChevronLeft className="h-4 w-4" />
						</Button>
						<Input
							type="date"
							value={tanggal}
							max={hariIni}
							onChange={(e) => e.target.value && e.target.value <= hariIni && setTanggal(e.target.value)}
							className="w-auto"
						/>
						<Button
							variant="secondary"
							size="iconSm"
							onClick={() => setTanggal((t) => geserTanggal(t, 1))}
							title="Hari berikutnya"
							disabled={tanggal >= hariIni}
						>
							<FiChevronRight className="h-4 w-4" />
						</Button>
						{tanggal !== hariIni && (
							<Button variant="ghost" size="sm" onClick={() => setTanggal(hariIni)}>
								Hari ini
							</Button>
						)}
					</div>
					<p className="text-xs font-semibold text-slate-500">{tanggalPanjang(tanggal)}</p>
				</Card>
			</motion.div>

			{/* ── Tile statistik = tab ── */}
			<div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
				{TAB.map((t, i) => {
					const Icon = t.icon;
					const aktif = tab === t.kunci;
					return (
						<motion.button
							key={t.kunci}
							type="button"
							{...fade}
							transition={{ delay: 0.08 + i * 0.04 }}
							whileHover={{ y: -2 }}
							whileTap={{ scale: 0.98 }}
							onClick={() => setTab(t.kunci)}
							className={`rounded-2xl border p-4 text-left transition-colors ${
								aktif
									? "border-slate-900 bg-slate-900 text-white shadow-lg shadow-slate-900/20"
									: "border-slate-200/70 bg-white hover:border-slate-300"
							}`}
						>
							<div className="flex items-center gap-2">
								<Icon className={`h-3.5 w-3.5 ${aktif ? "text-white/70" : "text-slate-400"}`} />
								<span className={`truncate text-[11px] font-bold uppercase tracking-wide ${aktif ? "text-white/70" : "text-slate-500"}`}>
									{t.label}
								</span>
							</div>
							{loading ? (
								<Skeleton className={`mt-2 h-8 w-12 ${aktif ? "bg-white/20" : ""}`} />
							) : (
								<p className={`mt-1 text-[30px] font-semibold leading-none tabular-nums ${aktif ? "text-white" : "text-slate-900"}`}>
									{daftar[t.kunci].length}
								</p>
							)}
						</motion.button>
					);
				})}
			</div>

			{/* ── Pencarian ── */}
			<motion.div {...fade} transition={{ delay: 0.2 }}>
				<Card className="p-3">
					<div className="relative">
						<FiSearch className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
						<Input value={cari} onChange={(e) => setCari(e.target.value)} placeholder="Cari nama atau NIPD…" className="pl-10 pr-9" />
						{cari && (
							<button
								type="button"
								onClick={() => setCari("")}
								aria-label="Bersihkan pencarian"
								className="absolute right-2.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100"
							>
								<FiX className="h-4 w-4" />
							</button>
						)}
					</div>
				</Card>
			</motion.div>

			{/* ── Daftar ── */}
			<motion.div {...fade} transition={{ delay: 0.24 }}>
				<Card className="overflow-hidden">
					<div className="border-b border-slate-100 px-5 py-3">
						<p className="text-xs font-semibold text-slate-500">
							Menampilkan <span className="font-bold text-slate-900">{tampil.length}</span> perangkat desa
						</p>
					</div>

					{loading ? (
						<div className="space-y-2 p-4">
							{[0, 1, 2, 3, 4].map((i) => (
								<Skeleton key={i} className="h-14 w-full" />
							))}
						</div>
					) : tampil.length === 0 ? (
						<EmptyState
							icon={tab === "belum" ? FiCheckCircle : FiCalendar}
							title={tab === "belum" ? "Semua sudah presensi" : "Tidak ada data"}
							description={
								tab === "belum"
									? "Tidak ada perangkat desa yang belum presensi pada tanggal ini."
									: "Coba ubah tanggal atau kata kunci."
							}
						/>
					) : (
						<ul className="divide-y divide-slate-100">
							{tampil.map(({ id, user, rec }) => {
								const surat = rec && urlSurat(rec);
								const menit = Math.round(Number(menitDari(id, "hari").menit) || 0);
								return (
									<li key={id}>
										{/* Grid: di layar lebar satu baris; di layar sempit sel jam turun ke baris kedua */}
										<div
											role="button"
											tabIndex={0}
											onClick={() => bukaRiwayat(user)}
											onKeyDown={(e) => e.key === "Enter" && bukaRiwayat(user)}
											className="group grid cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 px-4 py-3.5 transition-colors hover:bg-slate-50/80 sm:px-5 lg:grid-cols-[auto_minmax(0,1fr)_auto_auto]"
										>
											<Avatar
												name={namaDari(user)}
												src={user?.avatar ? getAvatarUrl(user.avatar) : null}
												size="lg"
												className="ring-2 ring-white shadow-sm shadow-slate-900/10"
											/>
											<div className="min-w-0">
												<p className="line-clamp-2 text-sm font-semibold text-slate-900 group-hover:text-slate-950">{namaDari(user)}</p>
												<p className="mt-0.5 line-clamp-2 text-xs text-slate-500">{user?.pegawai?.jabatan || "-"}</p>
												<p className="mt-0.5 truncate font-mono text-[11px] tabular-nums text-slate-400">{user?.pegawai?.nip || "-"}</p>
											</div>

											<div className="flex flex-col items-end gap-1 text-right lg:w-44">
												{rec ? (
													<Badge tone={TONE_STATUS[rec.status] || "slate"}>{labelStatus(rec)}</Badge>
												) : (
													<Badge tone="rose">Belum presensi</Badge>
												)}
												{rec?.jarak_masuk != null && (
													<span
														className="inline-flex items-center gap-1 whitespace-nowrap text-[11px] text-slate-400"
														title="Jarak dari kantor desa saat absen masuk"
													>
														<FiMapPin className="h-3 w-3" />
														{Math.round(rec.jarak_masuk).toLocaleString("id-ID")} m
														<span className="hidden sm:inline">dari kantor</span>
													</span>
												)}
												{surat && (
													<a
														href={surat}
														target="_blank"
														rel="noreferrer"
														onClick={(e) => e.stopPropagation()}
														className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-700 hover:underline"
													>
														<FiPaperclip className="h-3 w-3" />
														Surat
													</a>
												)}
											</div>

											{rec && (
												<div className="col-span-2 col-start-2 flex flex-wrap gap-2 lg:col-span-1 lg:col-start-auto lg:justify-end">
													{[
														["Masuk", rec.jam_masuk, rec.telat_masuk_menit > 0],
														["Pulang", rec.jam_keluar, false],
													].map(([label, jam, telat]) => (
														<div
															key={label}
															title={telat ? `Telat ${rec.telat_masuk_menit} menit` : undefined}
															className={`w-[4.75rem] rounded-xl px-3 py-1.5 ring-1 ring-inset ${
																telat ? "bg-rose-50 ring-rose-200" : "bg-slate-50 ring-slate-200/70"
															}`}
														>
															<p className={`text-[10px] font-semibold uppercase tracking-wider ${telat ? "text-rose-400" : "text-slate-400"}`}>
																{telat ? "Telat" : label}
															</p>
															<p className={`font-mono text-sm font-semibold tabular-nums ${telat ? "text-rose-600" : jam ? "text-slate-900" : "text-slate-300"}`}>
																{jam ? formatTime(jam) : "--:--"}
															</p>
														</div>
													))}
													<div
														className="w-[7rem] whitespace-nowrap rounded-xl bg-slate-900 px-3 py-1.5 text-white shadow-sm shadow-slate-900/20"
														title={formatJamMenit(menit) || undefined}
													>
														<p className="text-[10px] font-semibold uppercase tracking-wider text-white/60">Kerja</p>
														<p className="text-sm font-semibold tabular-nums">
															{menit.toLocaleString("id-ID")}
															<span className="ml-1 text-[11px] font-medium text-white/60">menit</span>
														</p>
													</div>
												</div>
											)}
										</div>
									</li>
								);
							})}
						</ul>
					)}
				</Card>
			</motion.div>

			{/* ── Menit kerja ── */}
			<motion.div {...fade} transition={{ delay: 0.28 }}>
				<Card className="overflow-hidden">
					<div className="border-b border-slate-100 px-5 py-3">
						<p className="text-sm font-semibold text-slate-900">Menit kerja</p>
						<p className="text-xs text-slate-500">
							Per {tanggalPanjang(tanggal)} · dihitung dari jam masuk sampai jam pulang; bila lupa absen pulang, menit berjalan sampai absen masuk berikutnya.
						</p>
					</div>
					{loading ? (
						<div className="space-y-2 p-4">
							{[0, 1, 2].map((i) => (
								<Skeleton key={i} className="h-10 w-full" />
							))}
						</div>
					) : semuaPerangkat.length === 0 ? (
						<EmptyState icon={FiClock} title="Tidak ada data" />
					) : (
						<div className="overflow-x-auto">
							<table className="w-full min-w-[640px] text-left text-xs">
								<thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
									<tr>
										<th className="px-4 py-2 font-semibold">Perangkat desa</th>
										{[["hari", "Hari ini"], ["minggu", "Minggu ini"], ["bulan", "Bulan ini"], ["tahun", "Tahun ini"]].map(([k, l]) => (
											<th key={k} className="px-3 py-2 text-right font-semibold">{l}</th>
										))}
									</tr>
								</thead>
								<tbody className="divide-y divide-slate-100">
									{semuaPerangkat.map(({ id, user }) => (
										<tr key={id}>
											<td className="min-w-[9rem] px-4 py-2.5">
												<p className="font-semibold text-slate-900">{namaDari(user)}</p>
												<p className="font-mono text-[11px] tabular-nums text-slate-400">{user?.pegawai?.nip || "-"}</p>
											</td>
											{["hari", "minggu", "bulan", "tahun"].map((k) => {
												const m = menitDari(id, k);
												return (
													<td key={k} className="whitespace-nowrap px-3 py-2.5 text-right align-top">
														<p className="font-semibold tabular-nums text-slate-800">{formatMenit(m.menit)}</p>
														<p className="text-[10px] text-slate-400">{formatJamMenit(m.menit)}</p>
														{m.menit_tanpa_pulang > 0 && (
															<p className="text-[10px] font-medium text-rose-600">
																{formatMenit(m.menit_tanpa_pulang)} tanpa absen pulang
															</p>
														)}
													</td>
												);
											})}
										</tr>
									))}
								</tbody>
							</table>
						</div>
					)}
				</Card>
			</motion.div>

			{/* ── Riwayat bulan berjalan (hanya baca) ── */}
			<Modal
				open={!!riwayat}
				onClose={() => setRiwayat(null)}
				title={riwayat ? namaDari(riwayat.user) : ""}
				description={`Riwayat presensi ${MONTHS[Number(hariIni.slice(5, 7)) - 1]} ${hariIni.slice(0, 4)}`}
				icon={FiClock}
				size="md"
			>
				{riwayat?.loading ? (
					<div className="space-y-2">
						{[0, 1, 2, 3].map((i) => (
							<Skeleton key={i} className="h-12 w-full" />
						))}
					</div>
				) : !riwayat?.records.length ? (
					<EmptyState icon={FiCalendar} title="Belum ada catatan" description="Belum ada presensi pada bulan ini." />
				) : (
					<>
					<div className="mb-3 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
						<span className="font-semibold text-slate-900">Total {formatMenit(riwayat.summary?.menit_kerja)} bulan ini</span>
						{riwayat.summary?.menit_tanpa_pulang > 0 && (
							<span className="ml-2 text-rose-600">· {formatMenit(riwayat.summary.menit_tanpa_pulang)} tanpa absen pulang</span>
						)}
					</div>
					<ul className="divide-y divide-slate-100">
						{riwayat.records.map((rec) => {
							const surat = urlSurat(rec);
							return (
								<li key={rec.id || rec.tanggal} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
									<p className="w-24 shrink-0 text-xs font-semibold text-slate-700">{tanggalPendek(rec.tanggal)}</p>
									<Badge tone={TONE_STATUS[rec.status] || "slate"}>{labelStatus(rec)}</Badge>
									<p className="font-mono text-xs tabular-nums text-slate-600">
										<span
											className={rec.telat_masuk_menit > 0 ? "font-semibold text-rose-600" : ""}
											title={rec.telat_masuk_menit > 0 ? `Telat ${rec.telat_masuk_menit} menit` : undefined}
										>
											{formatTime(rec.jam_masuk)}
										</span>{" "}
										/ {formatTime(rec.jam_keluar)}
									</p>
									{rec.menit_kerja != null && (
										<span className="text-[11px] font-medium text-slate-500">{formatMenit(rec.menit_kerja)}</span>
									)}
									{rec.menit_berjalan && <Badge tone="blue">sedang berjalan</Badge>}
									{rec.tanpa_pulang && !rec.menit_berjalan && (
										<span className="text-[11px] font-medium text-rose-600">Lupa absen pulang · tidak terdeteksi di kantor</span>
									)}
									{surat && (
										<a href={surat} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-700 hover:underline">
											<FiPaperclip className="h-3 w-3" />
											Surat
										</a>
									)}
									{rec.keterangan && <p className="basis-full text-[11px] text-slate-500">{rec.keterangan}</p>}
								</li>
							);
						})}
					</ul>
					</>
				)}
			</Modal>
		</div>
	);
};

export default PresensiPerangkatOperatorPage;
