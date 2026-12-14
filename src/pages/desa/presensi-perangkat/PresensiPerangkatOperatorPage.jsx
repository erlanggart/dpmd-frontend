// Presensi perangkat desa untuk operator desa (izin Aparatur Desa).
// Laporan harian/bulanan desanya sendiri (hanya baca) dan persetujuan pengajuan cuti.
// Server mengunci data ke desa operator, jadi tidak ada filter wilayah di sini.
import React from "react";
import toast from "react-hot-toast";
import { motion } from "framer-motion";
import { LuTrophy } from "react-icons/lu";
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
import AbsenDitolakPanel from "./AbsenDitolakPanel";
import AttendanceLeaderboardModal from "../../../components/AttendanceLeaderboardModal";
import { Avatar, Badge, Button, Card, EmptyState, Input, Skeleton } from "./ui";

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
// Kartu statistik sekaligus penyaring daftar; tanpa pilihan = semua perangkat.
const TAB = [
	{ kunci: "belum", label: "Belum presensi", icon: FiAlertCircle, warna: "bg-rose-50 text-rose-600" },
	{ kunci: "sudah", label: "Hadir", icon: FiCheckCircle, warna: "bg-emerald-50 text-emerald-600" },
	{ kunci: "pengajuan", label: "Izin/Sakit/Cuti", icon: FiFileText, warna: "bg-amber-50 text-amber-600" },
	{ kunci: "alfa", label: "Alfa", icon: FiSlash, warna: "bg-slate-100 text-slate-600" },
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
	const [tab, setTab] = React.useState(null); // null = semua perangkat
	const [cutiMenunggu, setCutiMenunggu] = React.useState(0);
	const cutiRef = React.useRef(null);
	const [cari, setCari] = React.useState("");
	const [peringkatBuka, setPeringkatBuka] = React.useState(false);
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
		return (tab ? daftar[tab] : semuaPerangkat).filter(
			({ user }) => !kata || namaDari(user).toLowerCase().includes(kata) || String(user?.pegawai?.nip || "").includes(kata),
		);
	}, [daftar, semuaPerangkat, tab, cari]);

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
	const kaca = "inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-xl font-medium text-white transition disabled:pointer-events-none disabled:opacity-40";
	const kacaTombol = `${kaca} bg-white/10 px-3.5 text-[13px] ring-1 ring-inset ring-white/15 hover:bg-white/20`;
	const kacaIkon = `${kaca} w-9 bg-white/10 ring-1 ring-inset ring-white/15 hover:bg-white/20`;
	const kacaPolos = `${kaca} w-9 hover:bg-white/15`;

	const totalPerangkat = semuaPerangkat.length;
	const jumlahHadir = daftar.sudah.length;
	const persenHadir = totalPerangkat ? Math.round((jumlahHadir / totalPerangkat) * 100) : 0;
	const judulDesa = !namaDesa ? "Desa Anda" : /^desa\b/i.test(namaDesa) ? namaDesa : `Desa ${namaDesa}`;

	// Pemilih bulan rekap: indeks bulan absolut agar pergantian tahun otomatis.
	const indeksBulan = exportTahun * 12 + exportBulan - 1;
	const indeksBulanIni = Number(hariIni.slice(0, 4)) * 12 + Number(hariIni.slice(5, 7)) - 1;
	const geserBulan = (d) => {
		const i = indeksBulan + d;
		setExportTahun(Math.floor(i / 12));
		setExportBulan((i % 12) + 1);
	};

	return (
		<div className="mx-auto w-full max-w-[1400px] space-y-4 px-4 py-5 sm:px-6">
			{/* ── Hero: desa, tanggal, kehadiran ── */}
			<motion.section
				{...fade}
				className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-[#112642] to-slate-800 p-5 text-white shadow-xl shadow-slate-900/20 sm:p-6"
			>
				<span className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full bg-sky-400/20 blur-3xl" />
				<span className="pointer-events-none absolute -bottom-28 left-1/3 h-56 w-56 rounded-full bg-indigo-500/20 blur-3xl" />

				<div className="relative flex flex-wrap items-start justify-between gap-4">
					<div className="min-w-0">
						<p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-sky-200/80">Presensi Perangkat Desa</p>
						<h1 className="mt-1 truncate text-2xl font-semibold tracking-tight sm:text-3xl">{judulDesa}</h1>
						<p className="mt-1 text-sm text-white/60">
							{tanggalPanjang(tanggal)}
							{tanggal === hariIni && <span className="ml-2 rounded-full bg-emerald-400/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">Hari ini</span>}
						</p>
					</div>
					<div className="flex items-center gap-2">
						<button type="button" onClick={eksporPdf} disabled={loading} className={kacaTombol} title="Unduh daftar tanggal ini sebagai PDF">
							<FiDownload className="h-4 w-4" />
							PDF harian
						</button>
						<button
							type="button"
							onClick={() => setPeringkatBuka(true)}
							className={kacaIkon}
							title="Peringkat"
							aria-label="Peringkat"
						>
							<LuTrophy className="h-4 w-4" />
						</button>
						<button
							type="button"
							onClick={() => muat(tanggal, { silent: true })}
							disabled={refreshing}
							className={kacaIkon}
							title="Segarkan"
							aria-label="Segarkan"
						>
							<FiRefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
						</button>
					</div>
				</div>

				<div className="relative mt-6 flex flex-wrap items-end justify-between gap-4">
					{/* Navigasi tanggal */}
					<div className="flex items-center gap-1 rounded-2xl bg-white/10 p-1 ring-1 ring-inset ring-white/15 backdrop-blur">
						<button type="button" onClick={() => setTanggal((t) => geserTanggal(t, -1))} className={kacaPolos} aria-label="Hari sebelumnya">
							<FiChevronLeft className="h-4 w-4" />
						</button>
						<input
							type="date"
							value={tanggal}
							max={hariIni}
							onChange={(e) => e.target.value && e.target.value <= hariIni && setTanggal(e.target.value)}
							className="h-9 rounded-xl bg-transparent px-2 text-sm font-medium tabular-nums text-white outline-none [color-scheme:dark] focus:bg-white/10"
							aria-label="Pilih tanggal"
						/>
						<button
							type="button"
							onClick={() => setTanggal((t) => geserTanggal(t, 1))}
							disabled={tanggal >= hariIni}
							className={kacaPolos}
							aria-label="Hari berikutnya"
						>
							<FiChevronRight className="h-4 w-4" />
						</button>
						{tanggal !== hariIni && (
							<button type="button" onClick={() => setTanggal(hariIni)} className="inline-flex h-8 items-center rounded-lg bg-white px-3 text-[13px] font-medium text-slate-900 transition hover:bg-white/90">
								Hari ini
							</button>
						)}
					</div>

					{/* Bilah kehadiran */}
					<div className="w-full sm:w-80">
						<div className="flex items-baseline justify-between gap-3">
							<span className="text-xs font-medium text-white/60">Kehadiran</span>
							<span className="text-xs text-white/60">
								<span className="text-lg font-semibold tabular-nums text-white">{loading ? "–" : jumlahHadir}</span> / {loading ? "–" : totalPerangkat} perangkat
							</span>
						</div>
						<div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10">
							<motion.div
								className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-sky-400"
								initial={{ width: 0 }}
								animate={{ width: `${loading ? 0 : persenHadir}%` }}
								transition={{ duration: 0.6, ease: "easeOut" }}
							/>
						</div>
					</div>
				</div>
			</motion.section>

			{/* ── Banner cuti menunggu ── */}
			{cutiMenunggu > 0 && (
				<motion.button
					{...fade}
					type="button"
					onClick={() => cutiRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
					className="flex w-full items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-left transition-colors hover:bg-amber-100/70"
				>
					<span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-600">
						<FiCalendar className="h-4 w-4" />
					</span>
					<span className="min-w-0 flex-1">
						<span className="block text-sm font-semibold text-amber-900">{cutiMenunggu} pengajuan cuti menunggu keputusan Anda</span>
						<span className="block text-xs text-amber-700">Setujui atau tolak di panel Pengajuan Cuti.</span>
					</span>
					<span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-amber-800">
						Tinjau <FiChevronRight className="h-4 w-4" />
					</span>
				</motion.button>
			)}

			{/* ── Kartu statistik = penyaring ── */}
			<div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
				{TAB.map((t, i) => {
					const Icon = t.icon;
					const aktif = tab === t.kunci;
					return (
						<motion.button
							key={t.kunci}
							type="button"
							{...fade}
							transition={{ delay: 0.06 + i * 0.04 }}
							whileHover={{ y: -2 }}
							whileTap={{ scale: 0.98 }}
							onClick={() => setTab(aktif ? null : t.kunci)}
							aria-pressed={aktif}
							className={`rounded-2xl border bg-white p-4 text-left transition-[border-color,box-shadow] ${
								aktif
									? "border-slate-900 shadow-lg shadow-slate-900/10 ring-2 ring-slate-900/10"
									: "border-slate-200/70 shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:border-slate-300 hover:shadow-md hover:shadow-slate-900/5"
							}`}
						>
							<div className="flex items-center justify-between gap-2">
								<span className="min-w-0 text-xs font-semibold leading-tight text-slate-500">{t.label}</span>
								<span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${t.warna}`}>
									<Icon className="h-4 w-4" />
								</span>
							</div>
							{loading ? (
								<Skeleton className="mt-2 h-8 w-12" />
							) : (
								<p className="mt-1 text-[30px] font-semibold leading-none tabular-nums text-slate-900">{daftar[t.kunci].length}</p>
							)}
							<p className="mt-2 h-4 truncate text-[11px] font-medium text-slate-400">{aktif && "Disaring · ketuk lagi untuk semua"}</p>
						</motion.button>
					);
				})}
			</div>

			{/* ── Daftar ── */}
			<motion.div {...fade} transition={{ delay: 0.2 }}>
				<Card className="overflow-hidden">
					<div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
						<div className="min-w-0">
							<h2 className="text-sm font-semibold text-slate-900">{tab ? TAB.find((t) => t.kunci === tab)?.label : "Semua perangkat desa"}</h2>
							<p className="mt-0.5 text-xs text-slate-500">
								{tampil.length} perangkat
								{tab && (
									<>
										{" · "}
										<button type="button" onClick={() => setTab(null)} className="font-semibold text-slate-700 underline-offset-2 hover:underline">
											tampilkan semua
										</button>
									</>
								)}
							</p>
						</div>
						<div className="relative w-full sm:w-72">
							<FiSearch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
							<Input value={cari} onChange={(e) => setCari(e.target.value)} placeholder="Cari nama atau NIPD…" className="pl-9 pr-9" />
							{cari && (
								<button
									type="button"
									onClick={() => setCari("")}
									aria-label="Bersihkan pencarian"
									className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100"
								>
									<FiX className="h-4 w-4" />
								</button>
							)}
						</div>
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

			{/* ── Pengajuan cuti + rekap bulanan ── */}
			<div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
				<motion.div {...fade} transition={{ delay: 0.24 }} ref={cutiRef} className="scroll-mt-4">
					<PengajuanCutiPanel onBerubah={() => muat(tanggal, { silent: true })} onMenunggu={setCutiMenunggu} />
				</motion.div>

				<motion.div {...fade} transition={{ delay: 0.26 }}>
					<Card className="p-5">
						<div className="flex items-start gap-3">
							<span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
								<FiDownload className="h-[18px] w-[18px]" />
							</span>
							<div className="min-w-0">
								<h2 className="text-sm font-semibold text-slate-900">Rekap bulanan</h2>
								<p className="mt-0.5 text-xs text-slate-500">Unduh rekap presensi satu bulan dalam format Excel.</p>
							</div>
						</div>
						<div className="mt-4 flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-1">
							<Button variant="ghost" size="iconSm" onClick={() => geserBulan(-1)} disabled={indeksBulan <= 2024 * 12} aria-label="Bulan sebelumnya">
								<FiChevronLeft className="h-4 w-4" />
							</Button>
							<span className="text-sm font-semibold tabular-nums text-slate-900">
								{MONTHS[exportBulan - 1]} {exportTahun}
							</span>
							<Button variant="ghost" size="iconSm" onClick={() => geserBulan(1)} disabled={indeksBulan >= indeksBulanIni} aria-label="Bulan berikutnya">
								<FiChevronRight className="h-4 w-4" />
							</Button>
						</div>
						<Button onClick={eksporExcel} disabled={mengekspor} className="mt-3 w-full">
							<FiDownload className="h-4 w-4" />
							{mengekspor ? "Menyiapkan…" : "Unduh Excel"}
						</Button>
					</Card>
				</motion.div>
			</div>

			{/* ── Absen ditolak sistem ── */}
			<motion.div {...fade} transition={{ delay: 0.27 }}>
				<AbsenDitolakPanel base="/absensi-perangkat/admin" tanggalAwal={tanggal} />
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

			<AttendanceLeaderboardModal open={peringkatBuka} onClose={() => setPeringkatBuka(false)} base="/absensi-perangkat/admin" judul="Peringkat Presensi Desa" />
		</div>
	);
};

export default PresensiPerangkatOperatorPage;
