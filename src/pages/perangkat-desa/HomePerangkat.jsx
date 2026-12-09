import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { FiFileText, FiChevronRight } from "react-icons/fi";
import { LuTrophy, LuSparkles } from "react-icons/lu";
import api from "../../api";
import { useAuth } from "../../context/AuthContext";
import { getAvatarUrl } from "../../utils/avatarUtils";

// Tab Home PWA perangkat desa: padanan dashboard pegawai DPMD, isinya disesuaikan
// dengan yang dimiliki perangkat desa (rekap bulan, peringkat, LHKP); presensi sengaja hanya lewat lonceng di bottom bar.

const BASE = "/absensi-perangkat";
const HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
// Kata penyemangat untuk desa, berganti tiap hari (urut hari dalam setahun).
const SEMANGAT = [
	"Desa yang kuat lahir dari perangkat yang hadir dan melayani dengan hati.",
	"Setiap warga yang terlayani hari ini adalah langkah kecil menuju desa yang maju.",
	"Datang tepat waktu adalah cara paling sederhana menghormati warga.",
	"Bekerja untuk desa adalah ibadah; kerjakan dengan ikhlas dan sepenuh hati.",
	"Pelayanan yang ramah hari ini menumbuhkan kepercayaan warga esok hari.",
	"Desa maju bukan mimpi, tapi hasil kerja rapi yang dilakukan setiap hari.",
	"Kantor desa adalah rumah warga; sambut mereka dengan senyum dan solusi.",
	"Satu urusan warga yang tuntas hari ini lebih berarti dari seribu rencana.",
	"Gotong royong dimulai dari kita yang hadir lebih dulu.",
	"Catat kerjamu, rawat amanahmu, banggakan desamu.",
	"Perangkat yang disiplin, desa yang sejahtera.",
	"Hari ini kesempatan baru untuk membuat desa sedikit lebih baik dari kemarin.",
	"Kerja hebat tidak selalu terlihat, tapi selalu dirasakan warga.",
	"Bersama kita jaga desa: tertib administrasi, cepat melayani, jujur bekerja.",
	"Senyum, sapa, dan layani. Desa kita layak mendapat yang terbaik.",
	"Langkah kecil yang konsisten membawa perubahan besar untuk desa.",
	"Jadilah alasan warga bangga pada pemerintah desanya.",
	"Melayani warga dengan cepat adalah wujud nyata cinta pada desa.",
	"Semangat pagi, perangkat desa! Warga menanti pelayanan terbaikmu.",
	"Dari desa yang tertib lahir Kabupaten Bogor yang maju.",
	"Integritas hari ini adalah warisan untuk generasi desa berikutnya.",
];

// Jam dan tanggal menurut WIB, apa pun zona waktu HP.
const sekarangWIB = () => new Date(Date.now() + 7 * 3600e3);
const sapaan = () => {
	const j = sekarangWIB().getUTCHours();
	return j < 11 ? "Selamat pagi" : j < 15 ? "Selamat siang" : j < 18 ? "Selamat sore" : "Selamat malam";
};

const Bagian = ({ judul, aksi, onAksi, children, delay = 0 }) => (
	<motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: "easeOut", delay }}>
		<div className="mb-2.5 flex items-end justify-between gap-3 px-1">
			<h2 className="text-sm font-bold tracking-tight text-slate-900">{judul}</h2>
			{aksi && (
				<button type="button" onClick={onAksi} className="flex items-center gap-0.5 text-xs font-semibold text-brand-600">
					{aksi} <FiChevronRight className="h-3.5 w-3.5" />
				</button>
			)}
		</div>
		{children}
	</motion.section>
);

const HomePerangkat = ({ pindah }) => {
	const { user } = useAuth();
	const [profil, setProfil] = useState(null);
	const [rekap, setRekap] = useState(null);
	const [menit, setMenit] = useState(null);
	const [peringkat, setPeringkat] = useState(null);

	useEffect(() => {
		const w = sekarangWIB();
		const bulan = w.getUTCMonth() + 1;
		const tahun = w.getUTCFullYear();
		const ambil = (url, set, pilih = (d) => d) =>
			api.get(url).then((res) => set(pilih(res.data))).catch(() => {}); // kartu yang gagal dimuat cukup kosong
		ambil(`${BASE}/check-eligible?_t=${Date.now()}`, setProfil, (d) => d.data);
		ambil(`${BASE}/history?bulan=${bulan}&tahun=${tahun}`, setRekap, (d) => d.data?.summary || {});
		ambil(`${BASE}/menit-kerja`, setMenit, (d) => d.data);
		ambil(`${BASE}/leaderboard?periode=bulan&bulan=${bulan}&tahun=${tahun}`, setPeringkat, (d) => d.data);
	}, []);

	const w = sekarangWIB();
	const nama = profil?.nama || user?.name || "";
	const foto = getAvatarUrl(profil?.foto || user?.avatar);
	const kecamatan = profil?.desa?.kecamatan?.nama || (typeof profil?.desa?.kecamatan === "string" ? profil.desa.kecamatan : "");
	const hariKe = Math.floor((w - Date.UTC(w.getUTCFullYear(), 0, 0)) / 864e5);
	const semangat = SEMANGAT[hariKe % SEMANGAT.length];

	// Posisi di cakupan desa sendiri (kategori pertama untuk akun perangkat).
	const kat = peringkat?.categories?.[0];
	const posisi = kat?.ranking?.find((r) => String(r.user_id) === String(peringkat?.saya?.user_id));

	const STAT = [
		{ label: "Hadir", nilai: rekap?.hadir, warna: "text-emerald-600" },
		{ label: "Izin/Sakit/Cuti", nilai: rekap && (rekap.izin || 0) + (rekap.sakit || 0) + (rekap.cuti || 0), warna: "text-sky-600" },
		{ label: "Alfa", nilai: rekap?.alpha, warna: "text-red-500" },
		{ label: "Telat", nilai: rekap?.telat, warna: "text-amber-600" },
	];

	return (
		<div className="fixed inset-0 z-[70] overflow-y-auto overscroll-contain bg-slate-50">
			{/* ── Hero ── */}
			<header className="relative overflow-hidden rounded-b-[2rem] bg-gradient-to-br from-slate-950 via-[#112642] to-slate-900 pt-[env(safe-area-inset-top)] text-white">
				<div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-brand-600/25 blur-3xl" />
				<div className="pointer-events-none absolute -bottom-24 -left-10 h-48 w-48 rounded-full bg-sky-500/15 blur-3xl" />
				<div className="relative mx-auto flex max-w-lg items-start justify-between gap-4 px-5 pb-14 pt-7">
					<motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className="min-w-0 flex-1">
						<p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/50">{sapaan()}</p>
						<h1 className="mt-1 text-[22px] font-black leading-tight">{nama || " "}</h1>
						{profil?.jabatan && <p className="mt-0.5 text-sm text-white/70">{profil.jabatan}</p>}
						{profil?.desa?.nama && (
							<p className="text-xs text-white/50">Desa {profil.desa.nama}{kecamatan && `, Kec. ${kecamatan}`}</p>
						)}
						{profil?.nipd && (
							<span className="mt-2.5 inline-flex rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-bold tabular-nums tracking-wide ring-1 ring-white/15">NIPD {profil.nipd}</span>
						)}
					</motion.div>
					<motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, delay: 0.05 }} className="shrink-0">
						{foto ? (
							<img src={foto} alt="" className="h-28 w-[5.5rem] rounded-2xl object-cover ring-2 ring-white/20 shadow-xl shadow-black/30" />
						) : (
							<div className="grid h-28 w-[5.5rem] place-items-center rounded-2xl bg-white/10 text-4xl font-black text-white/30 ring-2 ring-white/15">
								{nama.charAt(0).toUpperCase()}
							</div>
						)}
					</motion.div>
				</div>
			</header>

			<main className="relative mx-auto max-w-lg space-y-6 px-4 pb-[calc(6rem+env(safe-area-inset-bottom))]">
				{/* ── Semangat hari ini: kartu putih menimpa hero ── */}
				<motion.section initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: 0.08 }}
					className="relative -mt-9 overflow-hidden rounded-3xl bg-white p-5 shadow-[0_12px_32px_-12px_rgba(15,23,42,0.25)] ring-1 ring-slate-100">
					<span aria-hidden className="pointer-events-none absolute right-3 -top-3 select-none font-serif text-[120px] leading-none text-brand-600/10">&rdquo;</span>
					<p className="relative flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-brand-600">
						<LuSparkles className="h-3.5 w-3.5" /> Semangat hari ini
					</p>
					<p className="relative mt-2 text-[15px] font-bold leading-relaxed text-slate-800">{semangat}</p>
					<p className="relative mt-2 text-[11px] font-medium text-slate-400">{HARI[w.getUTCDay()]}, {w.getUTCDate()} {BULAN[w.getUTCMonth()]} {w.getUTCFullYear()}</p>
				</motion.section>

				{/* ── Rekap bulan ini ── */}
				<Bagian judul={`Rekap ${BULAN[w.getUTCMonth()]}`} aksi="Riwayat" onAksi={() => pindah("riwayat")} delay={0.14}>
					<div className="grid grid-cols-4 gap-2">
						{STAT.map((s) => (
							<div key={s.label} className="rounded-2xl bg-white px-2 py-3 text-center ring-1 ring-slate-100">
								<p className={`text-xl font-black tabular-nums ${s.warna}`}>{rekap ? s.nilai || 0 : "–"}</p>
								<p className="mt-0.5 text-[10px] font-semibold leading-tight text-slate-400">{s.label}</p>
							</div>
						))}
					</div>
					{menit?.bulan && (
						<p className="mt-2 px-1 text-xs text-slate-500">
							Menit kerja bulan ini: <b className="tabular-nums text-slate-800">{(menit.bulan.menit || 0).toLocaleString("id-ID")} menit</b>
						</p>
					)}
				</Bagian>

				{/* ── Peringkat ── */}
				<Bagian judul="Peringkat bulan ini" aksi="Lihat semua" onAksi={() => pindah("peringkat")} delay={0.18}>
					<button type="button" onClick={() => pindah("peringkat")}
						className="relative flex w-full items-center gap-3 overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-[#112642] to-slate-900 p-4 text-left text-white">
						<div className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-amber-400/20 blur-2xl" />
						<span className="relative grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-amber-400/15 ring-1 ring-amber-300/30">
							<LuTrophy className="h-6 w-6 text-amber-300" />
						</span>
						<span className="relative min-w-0 flex-1">
							<span className="block text-[11px] font-semibold text-white/55">{kat?.label || "Desa Anda"}</span>
							<span className="block truncate text-base font-black">
								{posisi ? <>Posisi #{posisi.rank} <span className="font-semibold text-white/55">dari {kat.ranking.length}</span></> : "Belum ada peringkat"}
							</span>
						</span>
						{posisi && <span className="relative shrink-0 text-right text-lg font-black tabular-nums text-amber-300">{posisi.score}<span className="block text-[10px] font-semibold text-white/50">poin</span></span>}
					</button>
				</Bagian>

				{/* ── LHKP ── */}
				<Bagian judul="Laporan kinerja" delay={0.22}>
					<button type="button" onClick={() => pindah("lhkp")}
						className="flex w-full items-center gap-3 rounded-3xl bg-white p-4 text-left ring-1 ring-slate-100 active:bg-slate-50">
						<span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-600"><FiFileText className="h-5 w-5" /></span>
						<span className="min-w-0 flex-1">
							<span className="block text-sm font-bold text-slate-800">Isi LHKP hari ini</span>
							<span className="block text-xs text-slate-500">Catat kegiatan dan kirim ke operator desa.</span>
						</span>
						<FiChevronRight className="h-5 w-5 shrink-0 text-slate-300" />
					</button>
				</Bagian>
			</main>
		</div>
	);
};

export default HomePerangkat;
