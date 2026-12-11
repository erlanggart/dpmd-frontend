// src/pages/superadmin/SuperadminDashboard.jsx
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from "framer-motion";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowUpRight, RefreshCw } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import api from "../../api";
import MonitorUserOnline from "../../components/users/MonitorUserOnline";
import { labelHalaman, timeAgo } from "../../components/users/peranPengguna";
import PetaHidup from "./dashboard/PetaHidup";
import SebaranPresensi from "./dashboard/SebaranPresensi";
import Wajah from "./dashboard/Wajah";
import { KANTOR, kelompokkanOnline, norm } from "./dashboard/hitung";
import "./dashboard/dashboard.css";

/* ───────────────────────────── Helper ───────────────────────────── */

const angka = (v) => (v === null || v === undefined ? "–" : Number(v).toLocaleString("id-ID"));
const PEGAS = { type: "spring", stiffness: 170, damping: 22 };

const ambil = (url, params) =>
	api.get(url, { params }).then((r) => (r.data?.success ? r.data.data : null)).catch(() => null);

// kunci data -> [url, params]
const SUMBER = {
	general: ["/chatbot/stats"],
	users: ["/users/stats"],
	berita: ["/berita/admin/stats"],
	absensi: ["/absensi/admin/dashboard-hari-ini"],
	server: ["/superadmin/server/overview"],
	aktivitas: ["/activity-logs", { limit: 5 }],
	statAktivitas: ["/activity-logs/stats"],
};
// yang berubah dari menit ke menit; sisanya (hitungan total) cukup dimuat sekali atau lewat tombol segarkan
const SUMBER_HIDUP = ["server", "absensi", "aktivitas", "statAktivitas"];

const TOTAL = [
	{ k: "totalDesaDanKelurahan", l: "Desa & kelurahan", ke: "/core-dashboard" },
	{ k: "totalKecamatan", l: "Kecamatan", ke: "/core-dashboard" },
	{ k: "totalAparatur", l: "Aparatur desa", ke: "/core-dashboard" },
	{ k: "totalBumdes", l: "BUMDes", ke: "/core-dashboard" },
	{ k: "totalProdukHukum", l: "Produk hukum", ke: "/core-dashboard" },
	{ k: "totalPegawai", l: "Pegawai DPMD", ke: "/superadmin/kepegawaian" },
	{ k: "totalKegiatan", l: "Kegiatan", ke: "/superadmin/bidang/sekretariat/jadwal-kegiatan" },
	{ k: "totalSurat", l: "Surat masuk", ke: "/superadmin/bidang/sekretariat/disposisi" },
];

const STATUS_PRESENSI = [
	["hadir", "Hadir"],
	["dinas_luar", "Dinas luar"],
	["wfh", "WFH"],
	["wfa", "WFA"],
	["izin", "Izin"],
	["sakit", "Sakit"],
	["cuti", "Cuti"],
	["alpha", "Alpa"],
];

const PEGAWAI = ["pegawai", "ketua_tim", "kepala_bidang", "sekretaris_dinas", "kepala_dinas"];

/* ──────────────────────────── Keping kecil ──────────────────────────── */

/** Angka yang tiap digitnya berputar seperti roda odometer. */
const Gulir = ({ nilai, tunda = 0 }) => {
	const tenang = useReducedMotion();
	const teks = angka(nilai);
	return (
		<span className="sd-gulir">
			<span className="sr-only">{teks}</span>
			{[...teks].map((c, i) =>
				/\d/.test(c) ? (
					// digit tersembunyi memberi lebar kolom: angka Poppins tidak sama lebar
					<span key={teks.length - i} className="sd-roda" aria-hidden="true">
						<span>{c}</span>
						<motion.span
							initial={tenang ? false : { y: "0%" }}
							animate={{ y: `-${c}0%` }}
							transition={{ type: "spring", stiffness: 70, damping: 15, delay: tunda + i * 0.06 }}
						>
							{[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => <i key={d}>{d}</i>)}
						</motion.span>
					</span>
				) : (
					<span key={teks.length - i} aria-hidden="true">{c}</span>
				),
			)}
		</span>
	);
};

const Panel = ({ judul, ke, aksi, className = "", children }) => (
	<motion.section
		initial={{ opacity: 0, y: 36 }}
		whileInView={{ opacity: 1, y: 0 }}
		viewport={{ once: true, margin: "-60px" }}
		transition={PEGAS}
		className={`sd-panel ${className}`}
	>
		<header>
			<h2>{judul}</h2>
			{ke && (
				<Link to={ke}>
					{aksi}
					<ArrowUpRight />
				</Link>
			)}
		</header>
		{children}
	</motion.section>
);

const Hampa = ({ data, pesan }) => <p className="sd-hampa">{data === undefined ? "Memuat…" : pesan}</p>;

const Batang = ({ bagian }) => (
	<motion.span className="sd-rel" initial="kosong" whileInView="isi" viewport={{ once: true }}>
		<motion.i
			variants={{ kosong: { scaleX: 0 }, isi: { scaleX: Math.max(0.006, bagian) } }}
			transition={{ ...PEGAS, stiffness: 90, delay: 0.1 }}
		/>
	</motion.span>
);

const Jam = () => {
	const [kini, setKini] = useState(new Date());
	useEffect(() => {
		const t = setInterval(() => setKini(new Date()), 10000);
		return () => clearInterval(t);
	}, []);
	return (
		<time>
			{kini.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long" })}, {kini.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}
		</time>
	);
};

const sapaan = () => {
	const j = new Date().getHours();
	return j < 11 ? "Selamat pagi" : j < 15 ? "Selamat siang" : j < 18 ? "Selamat sore" : "Selamat malam";
};

/* ──────────────────────────── Data langsung ──────────────────────────── */

const terlihat = () => document.visibilityState === "visible";

/** User online (tiap 30 detik) dan jejak aktivitasnya (tiap 5 detik), hanya selama tab terlihat. */
function usePantauan(saatBeraksi) {
	const [online, setOnline] = useState(undefined);
	const [jejak, setJejak] = useState(undefined);
	const onlineRef = useRef([]);
	const beraksi = useRef(saatBeraksi);
	beraksi.current = saatBeraksi;

	useEffect(() => {
		let batal = false;
		const jeda = [];
		let terakhir = 0;

		const tarikUser = async () => {
			if (!terlihat()) return;
			const d = await ambil("/settings/online-users", { limit: 500, minutes: 5 });
			if (batal) return;
			if (d) onlineRef.current = d.users;
			setOnline((lama) => d?.users ?? lama ?? null);
		};
		const tarikJejak = async () => {
			if (!terlihat()) return;
			const baru = await ambil("/settings/online-activity", { setelah: terakhir, batas: 30 });
			if (batal) return;
			if (!baru?.length) return setJejak((l) => l ?? []);
			const pertama = terakhir === 0;
			terakhir = baru[0].id;
			setJejak((l) => [...baru, ...(l || [])].slice(0, 5));
			if (pertama) return;
			const belumDikenal = baru.some((a) => !onlineRef.current.some((u) => u.id === a.user_id));
			if (belumDikenal) tarikUser(); // ada yang baru masuk
			baru.slice(0, 5).reverse().forEach((a, i) => {
				const u = onlineRef.current.find((o) => o.id === a.user_id);
				if (u) jeda.push(setTimeout(() => beraksi.current(norm(u.kecamatan?.nama) || KANTOR), i * 380));
			});
		};

		tarikUser();
		tarikJejak();
		const t1 = setInterval(tarikUser, 30000);
		const t2 = setInterval(tarikJejak, 5000);
		return () => {
			batal = true;
			[t1, t2].forEach(clearInterval);
			jeda.forEach(clearTimeout);
		};
	}, []);

	return { online, jejak };
}

/* ──────────────────────────── Panel ──────────────────────────── */

const nada = (p) => (p >= 85 ? "kritis" : p >= 70 ? "tinggi" : "normal");

const KeteranganGrafik = ({ active, payload }) =>
	active && payload?.length ? (
		<div className="sd-tip">
			<b>{new Date(payload[0].payload.t).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}</b>
			{payload.map((p) => <span key={p.dataKey}>{p.name} {Math.round(p.value)}%</span>)}
		</div>
	) : null;

const PanelServer = ({ server }) => {
	const riwayat = useMemo(
		() =>
			(server?.history || []).map((p) => ({
				t: p.t,
				cpu: typeof p.cpu === "number" ? p.cpu : null,
				memory: typeof p.memory === "number" ? p.memory : p.memory?.percent ?? null,
			})),
		[server],
	);
	const peringatan = Array.isArray(server?.alerts) ? server.alerts : [];
	const { database: db, apps, traffic } = server || {};

	return (
		<Panel judul="Server" ke="/superadmin/server" aksi="Kelola" className="sd-server">
			{!server ? (
				<Hampa data={server} pesan="Metrik server tidak terbaca. Cek modul Manajemen Server di backend." />
			) : (
				<>
					{peringatan.length > 0 && (
						<ul className="sd-awas">
							{peringatan.slice(0, 3).map((a, i) => <li key={a.id || a.key || i}>{a.message || a.title || a.label || a.key || "Peringatan server"}</li>)}
						</ul>
					)}
					<dl className="sd-beban">
						{[["CPU", server.latest?.cpu, "cpu"], ["Memori", server.latest?.memory?.percent, "memori"], ["Disk", server.latest?.disk?.percent, "disk"]].map(([l, p, k], i) => (
							<div key={l} data-nada={nada(p)} data-jenis={k}>
								<dt>{l}</dt>
								<dd>
									<Gulir nilai={p == null ? null : Math.round(p)} tunda={0.2 + i * 0.1} />
									{p != null && <small>%</small>}
								</dd>
								<Batang bagian={(p || 0) / 100} />
							</div>
						))}
					</dl>
					<dl className="sd-vital">
						{[
							["Database", db?.connected === false ? "Terputus" : db?.connected ? `${db.latency_ms ?? "–"} ms` : "–", db?.connected === false],
							["Aplikasi", apps?.pm2_available ? `${apps.online} dari ${apps.total} jalan` : "–", apps?.pm2_available && apps.online < apps.total],
							["Permintaan", traffic?.rpm != null ? `${angka(Math.round(traffic.rpm))} per menit` : "–"],
							["Respons p95", traffic?.p95 != null ? `${angka(Math.round(traffic.p95))} ms` : "–"],
						].map(([l, v, buruk]) => (
							<div key={l} data-nada={buruk ? "kritis" : undefined}>
								<dt>{l}</dt>
								<dd>{v}</dd>
							</div>
						))}
					</dl>
					{riwayat.length > 1 && (
						<div className="sd-grafik">
							<ResponsiveContainer width="100%" height="100%">
								<AreaChart data={riwayat} margin={{ top: 6, right: 0, left: 0, bottom: 0 }}>
									<XAxis dataKey="t" hide />
									<YAxis domain={[0, 100]} hide />
									<Tooltip content={<KeteranganGrafik />} cursor={{ strokeDasharray: "3 3" }} />
									<Area type="monotone" dataKey="memory" name="Memori" className="sd-garis-memori" strokeWidth={2} animationDuration={1400} />
									<Area type="monotone" dataKey="cpu" name="CPU" className="sd-garis-cpu" strokeWidth={2} animationDuration={1400} />
								</AreaChart>
							</ResponsiveContainer>
							<p><span data-jenis="cpu">CPU</span><span data-jenis="memori">Memori</span><em>{Math.max(1, Math.round((riwayat.at(-1).t - riwayat[0].t) / 60000)) || ""} menit terakhir</em></p>
						</div>
					)}
				</>
			)}
		</Panel>
	);
};

const PanelPresensi = ({ absensi }) => {
	const ringkas = absensi?.summary;
	const total = absensi?.total_records || 0;
	const belum = Array.isArray(absensi?.belum_absen) ? absensi.belum_absen.length : absensi?.belum_absen;
	const catatan = useMemo(
		() => Object.values(absensi?.grouped || {}).flat().filter((c) => c.jam_masuk),
		[absensi],
	);
	return (
		<Panel judul="Presensi hari ini" ke="/superadmin/bidang/sekretariat/absensi-management" aksi="Rekap" className="sd-presensi">
			{!total ? (
				<Hampa data={absensi} pesan={absensi ? "Belum ada yang presensi hari ini." : "Data presensi tidak terbaca."} />
			) : (
				<>
					<p className="sd-kalimat">
						<Gulir nilai={ringkas?.hadir || 0} /> hadir
						{ringkas?.telat > 0 && <span className="sd-telat">{angka(ringkas.telat)} telat</span>}
						{belum > 0 && <span>{angka(belum)} belum absen</span>}
					</p>
					{catatan.length > 0 && <SebaranPresensi catatan={catatan} jamMasuk={absensi.settings?.jam_masuk} />}
					<dl className="sd-vital">
						{STATUS_PRESENSI.slice(1).filter(([k]) => ringkas?.[k] > 0).map(([k, l]) => (
							<div key={k}>
								<dt>{l}</dt>
								<dd>{angka(ringkas[k])}</dd>
							</div>
						))}
					</dl>
				</>
			)}
		</Panel>
	);
};

const PanelAkun = ({ users }) => {
	const baris = useMemo(() => {
		if (!users) return [];
		const n = (k) => Number(users[k]) || 0;
		const dikenal = [
			["Desa", n("desa")],
			["Kelurahan", n("kelurahan")],
			["Kecamatan", n("kecamatan")],
			["Pegawai DPMD", PEGAWAI.reduce((t, k) => t + n(k), 0)],
			["Super admin", n("superadmin")],
		];
		const lain = (users.total || 0) - dikenal.reduce((t, b) => t + b[1], 0);
		return [...dikenal, ["Peran lain", lain]].filter((b) => b[1] > 0).sort((a, b) => b[1] - a[1]);
	}, [users]);
	return (
		<Panel judul="Akun" ke="/superadmin/users" aksi="Kelola" className="sd-akun">
			{!users ? (
				<Hampa data={users} pesan="Data akun tidak terbaca." />
			) : (
				<>
					<p className="sd-kalimat"><Gulir nilai={users.total} /> akun terdaftar</p>
					<ul className="sd-batang">
						{baris.map(([label, jumlah]) => (
							<li key={label}>
								<span>{label}</span>
								<b>{angka(jumlah)}</b>
								<Batang bagian={jumlah / baris[0][1]} />
							</li>
						))}
					</ul>
				</>
			)}
		</Panel>
	);
};

const PanelJejak = ({ aktivitas, stat }) => (
	<Panel judul="Jejak audit" ke="/superadmin/activity-logs" aksi="Semua log" className="sd-jejak">
		{stat && (
			<dl className="sd-vital">
				{[["Hari ini", stat.today], ["7 hari", stat.thisWeek], ["Bulan ini", stat.thisMonth]].map(([l, v]) => (
					<div key={l}>
						<dt>{l}</dt>
						<dd>{angka(v)}</dd>
					</div>
				))}
			</dl>
		)}
		{aktivitas?.length > 0 ? (
			<ol>
				{aktivitas.map((log, i) => (
					<motion.li
						key={log.id}
						initial={{ opacity: 0, x: -18 }}
						whileInView={{ opacity: 1, x: 0 }}
						viewport={{ once: true }}
						transition={{ ...PEGAS, delay: 0.1 + i * 0.05 }}
					>
						<p><b>{log.userName || "Sistem"}</b> {log.description || `${log.action} ${log.entityName || log.entityType || ""}`}</p>
						<small>{[log.module, timeAgo(log.createdAt)].filter(Boolean).join(", ")}</small>
					</motion.li>
				))}
			</ol>
		) : (
			<Hampa data={aktivitas} pesan="Belum ada aktivitas tercatat." />
		)}
	</Panel>
);

const PanelBerita = ({ berita }) => (
	<Panel judul="Berita" ke="/superadmin/berita" aksi="Kelola" className="sd-berita">
		{!berita ? (
			<Hampa data={berita} pesan="Data berita tidak terbaca." />
		) : (
			<>
				<p className="sd-kalimat">
					<Gulir nilai={berita.published || 0} /> terbit
					{berita.draft > 0 && <span>{angka(berita.draft)} draf</span>}
				</p>
				<ul className="sd-batang">
					{(berita.by_kategori || []).slice(0, 5).map((k, i, a) => (
						<li key={k.kategori || i}>
							<span>{k.kategori || "Umum"}</span>
							<b>{angka(k._count?.id ?? 0)}</b>
							<Batang bagian={(k._count?.id ?? 0) / Math.max(1, ...a.map((x) => x._count?.id ?? 0))} />
						</li>
					))}
				</ul>
			</>
		)}
	</Panel>
);

/* ──────────────────────────── Halaman ──────────────────────────── */

const SuperadminDashboard = () => {
	const { user } = useAuth();
	const navigate = useNavigate();
	// per kunci SUMBER: undefined = masih memuat, null = gagal
	const [data, setData] = useState({});
	const [memuat, setMemuat] = useState(false);
	const [disentuh, setDisentuh] = useState(null);
	// undefined = monitor tertutup, null = terbuka untuk semua user, objek = fokus ke satu user
	const [monitor, setMonitor] = useState(undefined);
	const tutupMonitor = useCallback(() => setMonitor(undefined), []);
	const peta = useRef(null);
	const { online, jejak } = usePantauan((kecamatan) => peta.current?.getar(kecamatan));

	const muat = useCallback(async (kunciDimuat = Object.keys(SUMBER)) => {
		setMemuat(true);
		// tiap panel tampil begitu datanya tiba; metrik server bisa butuh beberapa detik
		await Promise.all(
			kunciDimuat.map(async (kunci) => {
				const hasil = await ambil(...SUMBER[kunci]);
				setData((d) => ({ ...d, [kunci]: hasil ?? d[kunci] ?? null }));
			}),
		);
		setMemuat(false);
		peta.current?.segarkan();
	}, []);

	useEffect(() => {
		muat();
		const t = setInterval(() => terlihat() && muat(SUMBER_HIDUP), 60000);
		return () => clearInterval(t);
	}, [muat]);

	const { general, users, berita, absensi, server, aktivitas, statAktivitas } = data;
	const kelompok = useMemo(() => kelompokkanOnline(online || []), [online]);
	const masalah = server ? (server.alerts?.length || 0) + (server.database?.connected === false ? 1 : 0) : null;
	const nama = (user?.name || user?.nama || "Superadmin").split(" ")[0];

	return (
		<MotionConfig reducedMotion="user">
			<div className="sd">
				<section className="sd-panggung">
					<motion.div
						className="sd-salam"
						initial="awal"
						animate="tampil"
						variants={{ tampil: { transition: { staggerChildren: 0.09, delayChildren: 0.1 } } }}
					>
						<Naik className="sd-waktu">
							<p>{sapaan()}, {nama}</p>
							<Jam />
						</Naik>
						<Naik>
							<h1>
								<Gulir nilai={online === undefined ? 0 : online?.length} tunda={0.4} />
								<span>orang sedang online</span>
							</h1>
						</Naik>
						<Naik className="sd-orang">
							<button type="button" className="sd-monitor" onClick={() => setMonitor(null)}>Pantau langsung</button>
							<ul>
								{(online || []).slice(0, 5).map((u) => (
									<li key={u.id}>
										<motion.button
											type="button"
											whileHover={{ y: -8, scale: 1.18 }}
											whileTap={{ scale: 0.94 }}
											transition={{ type: "spring", stiffness: 480, damping: 18 }}
											onClick={() => setMonitor(u)}
											title={u.name}
											aria-label={`Pantau ${u.name}`}
										>
											<Wajah user={u} />
										</motion.button>
									</li>
								))}
							</ul>
						</Naik>
						<Naik className="sd-arus">
							<ul>
								<AnimatePresence initial={false} mode="popLayout">
									{(jejak || []).map((a) => (
										<motion.li
											key={a.id}
											layout
											initial={{ opacity: 0, x: -40, scale: 0.92 }}
											animate={{ opacity: 1, x: 0, scale: 1 }}
											exit={{ opacity: 0, scale: 0.9 }}
											transition={{ type: "spring", stiffness: 320, damping: 28 }}
										>
											<p><b>{a.nama}</b> {a.jenis === "halaman" ? `membuka ${labelHalaman(a.path)}` : `${a.teks.charAt(0).toLowerCase()}${a.teks.slice(1)}`}</p>
											<time>{timeAgo(a.waktu)}</time>
										</motion.li>
									))}
								</AnimatePresence>
							</ul>
							{jejak?.length === 0 && <Hampa pesan="Belum ada yang beraktivitas." data={jejak} />}
						</Naik>
						<Naik className="sd-status">
							<Link to="/superadmin/server" data-nada={masalah === null ? undefined : masalah ? "kritis" : "normal"}>
								{masalah === null ? "Status server belum terbaca" : masalah ? `${masalah} peringatan server` : "Semua sistem normal"}
							</Link>
							<button type="button" onClick={() => muat()} disabled={memuat}>
								<RefreshCw className={memuat ? "animate-spin" : ""} />
								Segarkan
							</button>
						</Naik>
					</motion.div>
					<PetaHidup ref={peta} kelompok={kelompok} onPilih={setMonitor} />
				</section>

				<motion.nav
					className="sd-total"
					aria-label="Jumlah data"
					initial={{ opacity: 0, y: 40 }}
					animate={{ opacity: 1, y: 0 }}
					transition={{ ...PEGAS, delay: 0.5 }}
					onMouseLeave={() => setDisentuh(null)}
				>
					{TOTAL.map((t, i) => (
						<button key={t.k} type="button" onClick={() => navigate(t.ke)} onMouseEnter={() => setDisentuh(t.k)} onFocus={() => setDisentuh(t.k)} onBlur={() => setDisentuh(null)}>
							{disentuh === t.k && <motion.span layoutId="sd-ubin" className="sd-ubin" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
							<strong>{general === undefined ? <i className="sd-tunggu" /> : <Gulir nilai={general?.[t.k]} tunda={0.5 + i * 0.07} />}</strong>
							<span>{t.l}</span>
						</button>
					))}
				</motion.nav>

				<div className="sd-kisi">
					<PanelServer server={server} />
					<PanelPresensi absensi={absensi} />
					<PanelJejak aktivitas={aktivitas} stat={statAktivitas} />
					<PanelAkun users={users} />
					<PanelBerita berita={berita} />
				</div>
			</div>
			{monitor !== undefined && <MonitorUserOnline awal={monitor} onTutup={tutupMonitor} />}
		</MotionConfig>
	);
};

function Naik({ className, children }) {
	return (
		<motion.div className={className} variants={{ awal: { opacity: 0, y: 26 }, tampil: { opacity: 1, y: 0, transition: PEGAS } }}>
			{children}
		</motion.div>
	);
}

export default SuperadminDashboard;
