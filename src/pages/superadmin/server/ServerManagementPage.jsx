// src/pages/superadmin/server/ServerManagementPage.jsx
//
// Manajemen Server — panel operasi untuk superadmin bertema terminal Kali
// (hijau di atas hitam): peta ancaman global, konsol perintah, kondisi mesin,
// aplikasi & layanan, storage & kuota, database, keamanan (serangan & blokir
// IP), trafik, log, dan pengaturan. Tab aktif disimpan di ?tab= supaya bisa
// dibagikan/ditandai dan tetap setelah muat ulang.
//
// Tema diterapkan lewat kelas .kali-ops (lihat kali.css) yang memetakan ulang
// skala warna Tailwind, jadi tab-tab lama ikut bertema tanpa disunting.

import React, { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
	FiActivity,
	FiArchive,
	FiBarChart2,
	FiBellOff,
	FiBookOpen,
	FiBox,
	FiCheckSquare,
	FiCrosshair,
	FiDatabase,
	FiFileText,
	FiGitBranch,
	FiGlobe,
	FiHardDrive,
	FiLayers,
	FiMessageCircle,
	FiMaximize,
	FiMinimize,
	FiRefreshCw,
	FiSettings,
	FiShield,
	FiTerminal,
	FiVolume2,
	FiVolumeX,
} from "react-icons/fi";
import api from "../../../api";
import { Memuat, formatBytes, formatDurasi, pesanError, usePolling } from "./serverUi";
import { aturSuara, suara, usePengaturanSuara } from "./suaraOps";
import "./kali.css";

const ThreatMapTab = lazy(() => import("./tabs/ThreatMapTab"));
const TerminalTab = lazy(() => import("./tabs/TerminalTab"));
const AuditTab = lazy(() => import("./tabs/AuditTab"));
const OverviewTab = lazy(() => import("./tabs/OverviewTab"));
const ProxmoxTab = lazy(() => import("./tabs/ProxmoxTab"));
const AppsTab = lazy(() => import("./tabs/AppsTab"));
const StorageTab = lazy(() => import("./tabs/StorageTab"));
const DatabaseTab = lazy(() => import("./tabs/DatabaseTab"));
const SecurityTab = lazy(() => import("./tabs/SecurityTab"));
const TrafficTab = lazy(() => import("./tabs/TrafficTab"));
const LogsTab = lazy(() => import("./tabs/LogsTab"));
const SettingsTab = lazy(() => import("./tabs/SettingsTab"));
const SocTab = lazy(() => import("./tabs/SocTab"));
const JournalTab = lazy(() => import("./tabs/JournalTab"));
const DeployTab = lazy(() => import("./tabs/DeployTab"));
const BackupTab = lazy(() => import("./tabs/BackupTab"));
const WhatsAppTab = lazy(() => import("./tabs/WhatsAppTab"));

// Urutan = nomor pintasan Alt+1…9 (lihat useEffect keyboard di bawah).
const TABS = [
	{ key: "peta-ancaman", grup: "PANTAU", label: "Peta Ancaman", icon: FiGlobe, desc: "Asal serangan di seluruh dunia secara langsung. Klik titik untuk intel IP dan memblokir; replay untuk memutar ulang." },
	{ key: "ringkasan", grup: "PANTAU", label: "Ringkasan", icon: FiActivity, desc: "Kondisi mesin, aplikasi, database, dan peringatan aktif dalam satu layar." },
	{ key: "trafik", grup: "PANTAU", label: "Trafik", icon: FiBarChart2, desc: "Jumlah request, rute terlambat, rute error, dan IP paling aktif." },
	{ key: "log", grup: "PANTAU", label: "Log", icon: FiFileText, desc: "Baca log aplikasi, deploy, nginx, dan SSH langsung dari server." },
	{ key: "soc", grup: "PERTAHANAN", label: "SOC", icon: FiCrosshair, desc: "Pusat operasi keamanan: insiden yang dikelompokkan otomatis, analisis AI Gema, tindakan, dan dokumentasi tiap insiden." },
	{ key: "keamanan", grup: "PERTAHANAN", label: "Keamanan", icon: FiShield, desc: "Jejak serangan lengkap, IP penyerang teratas, dan daftar blokir." },
	{ key: "audit", grup: "PERTAHANAN", label: "Audit", icon: FiCheckSquare, desc: "Periksa celah konfigurasi server (SSH, firewall, port, update, TLS) dan dapatkan perintah perbaikannya." },
	{ key: "jurnal", grup: "PERTAHANAN", label: "Jurnal Tindakan", icon: FiBookOpen, desc: "Semua tindakan mitigasi: blokir otomatis oleh sistem dan aksi manual superadmin, lengkap dengan siapa dan kapan." },
	{ key: "terminal", grup: "PERTAHANAN", label: "Terminal", icon: FiTerminal, desc: 'Kendalikan server dengan perintah: blokir IP, restart aplikasi, whois, pantau langsung. Ketik "help".' },
	{ key: "semua-aplikasi", grup: "SISTEM", label: "Semua Aplikasi", icon: FiLayers, desc: "Semua container/VM Proxmox: status, sumber daya, nyalakan/matikan." },
	{ key: "aplikasi", grup: "SISTEM", label: "Proses & Layanan", icon: FiBox, desc: "Proses PM2, layanan systemd, port, dan monitor uptime." },
	{ key: "deploy", grup: "SISTEM", label: "Deploy", icon: FiGitBranch, desc: "Versi yang berjalan, riwayat commit, deploy ulang, dan rollback frontend/backend." },
	{ key: "backup", grup: "SISTEM", label: "Backup", icon: FiArchive, desc: "Snapshot & backup penuh container Proxmox serta cadangan database PostgreSQL." },
	{ key: "storage", grup: "SISTEM", label: "Storage", icon: FiHardDrive, desc: "Pemakaian disk, kuota unggahan, dan pembersihan berkas." },
	{ key: "database", grup: "SISTEM", label: "Database", icon: FiDatabase, desc: "Koneksi, query lambat, dan tabel terbesar PostgreSQL." },
	{ key: "whatsapp", grup: "SISTEM", label: "WhatsApp AI", icon: FiMessageCircle, desc: "Balasan AI untuk WhatsApp pribadi lewat WAHA: status sesi, siapa yang dibalas, kontak yang dikecualikan, persona, dan jejak aktivitas.", pengelola: true },
	{ key: "pengaturan", grup: "SISTEM", label: "Pengaturan", icon: FiSettings, desc: "Ambang peringatan, kuota, perlindungan, honeypot, dan blokir negara." },
];

/** Meter bersegmen: 24 sel bercahaya, kuning ≥75%, merah ≥90%. */
const Meter = ({ label, persen, teks }) => {
	const p = persen === null || persen === undefined ? null : Math.max(0, Math.min(100, persen));
	const isi = p === null ? 0 : Math.round((p / 100) * 24);
	const warna = p === null ? "text-slate-500" : p >= 90 ? "text-red-600" : p >= 75 ? "text-amber-600" : "text-slate-900";
	return (
		<div className="kali-hud min-w-0 px-3 py-2">
			<div className="flex items-baseline justify-between gap-2">
				<span className="kali-hud-label">{label}</span>
				<span className={`kali-display text-xl font-bold tabular-nums ${warna}`}>{p === null ? "--" : `${Math.round(p)}%`}</span>
			</div>
			<div className={`kali-segmen mt-1.5 ${warna}`} role="meter" aria-label={label} aria-valuenow={p ?? undefined} aria-valuemin={0} aria-valuemax={100}>
				{Array.from({ length: 24 }, (_, i) => (
					<i key={i} className={i < isi ? "on" : ""} />
				))}
			</div>
			<p className="mt-1 truncate text-[10.5px] text-slate-500">{teks || " "}</p>
		</div>
	);
};

/** Kotak angka HUD untuk nilai non-persen (jaringan, aplikasi). */
const Angka = ({ label, nilai, teks }) => (
	<div className="kali-hud min-w-0 px-3 py-2">
		<span className="kali-hud-label">{label}</span>
		<p className="kali-display mt-0.5 truncate text-[15px] font-bold text-slate-900">{nilai}</p>
		<p className="mt-0.5 truncate text-[10.5px] text-slate-500">{teks || " "}</p>
	</div>
);

const ServerManagementPage = () => {
	const [params, setParams] = useSearchParams();
	// Tab pengelola hanya tampil untuk akun "borgxy"; penjaga sebenarnya ada di backend.
	const [tabs] = useState(() => {
		let nama = "";
		try {
			nama = String(JSON.parse(localStorage.getItem("user") || "{}")?.name || "");
		} catch {
			/* abaikan */
		}
		return nama.trim().toLowerCase() === "borgxy" ? TABS : TABS.filter((t) => !t.pengelola);
	});
	const tab = tabs.some((t) => t.key === params.get("tab")) ? params.get("tab") : "peta-ancaman";
	const [overview, setOverview] = useState(null);
	const [galat, setGalat] = useState(null);
	const [terakhir, setTerakhir] = useState(null);
	const [memuat, setMemuat] = useState(false);
	const [jam, setJam] = useState(() => new Date());

	const muat = useCallback(async () => {
		setMemuat(true);
		try {
			const res = await api.get("/superadmin/server/overview");
			const d = res.data?.data || null;
			setOverview(d);
			const al = d?.alerts || [];
			suara.detak(al.some((a) => a.level === "critical") ? "kritis" : al.length ? "waspada" : "sehat");
			setGalat(null);
			setTerakhir(new Date());
		} catch (error) {
			setGalat(pesanError(error, "Server tidak merespons."));
		} finally {
			setMemuat(false);
		}
	}, []);

	// Ringkasan diperbarui tiap 5 detik — ia juga mengisi header (status &
	// peringatan) di semua tab, jadi tetap berjalan walau tab lain yang dibuka.
	usePolling(muat, 5000);

	useEffect(() => {
		const id = setInterval(() => setJam(new Date()), 1000);
		// Popup SweetAlert dipasang di <body>, di luar .kali-ops.
		document.body.classList.add("kali-swal");
		// Audio baru boleh berbunyi setelah gestur pertama di halaman.
		window.addEventListener("pointerdown", suara.buka, true);
		window.addEventListener("keydown", suara.buka, true);
		return () => {
			clearInterval(id);
			document.body.classList.remove("kali-swal");
			window.removeEventListener("pointerdown", suara.buka, true);
			window.removeEventListener("keydown", suara.buka, true);
		};
	}, []);

	// Layar penuh: Fullscreen API pada dokumen + panel ditempel menutupi layout
	// (kelas kali-penuh). Dokumen, bukan panel, yang dibuat penuh supaya popup
	// SweetAlert di <body> tetap terlihat; di browser tanpa API tetap jadi mode penuh-jendela.
	const [penuh, setPenuh] = useState(false);
	useEffect(() => {
		const ubah = () => !document.fullscreenElement && setPenuh(false);
		document.addEventListener("fullscreenchange", ubah);
		return () => {
			document.removeEventListener("fullscreenchange", ubah);
			if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
		};
	}, []);
	const alihPenuh = () => {
		const masuk = !penuh;
		setPenuh(masuk);
		suara.layar(masuk);
		if (masuk) document.documentElement.requestFullscreen?.().catch(() => {});
		else if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
	};
	const setelSuara = usePengaturanSuara();

	const pilihTab = useCallback(
		(key) => {
			suara.klik();
			const p = new URLSearchParams(params);
			p.set("tab", key);
			setParams(p, { replace: true });
		},
		[params, setParams],
	);

	// Tab bar lebih lebar dari layar: roda mouse (vertikal) digeser jadi horizontal
	// dan bar bisa diseret. Tanpa ini hanya touchpad yang bisa menggesernya.
	const navTab = useRef(null);
	const seret = useRef(null);
	useEffect(() => {
		const el = navTab.current;
		if (!el) return undefined;
		const roda = (e) => {
			if (el.scrollWidth <= el.clientWidth || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
			e.preventDefault();
			el.scrollLeft += e.deltaY;
		};
		el.addEventListener("wheel", roda, { passive: false });
		return () => el.removeEventListener("wheel", roda);
	}, []);
	const mulaiSeret = (e) => {
		if (e.pointerType !== "mouse" || e.button !== 0) return;
		seret.current = { x: e.clientX, kiri: navTab.current.scrollLeft, geser: false };
	};
	const gerakSeret = (e) => {
		const s = seret.current;
		if (!s) return;
		const dx = e.clientX - s.x;
		if (Math.abs(dx) > 5) s.geser = true;
		if (s.geser) navTab.current.scrollLeft = s.kiri - dx;
	};
	const akhiriSeret = () => {
		const s = seret.current;
		seret.current = null;
		// klik sesudah menyeret jangan ikut membuka tab
		if (s?.geser) navTab.current.addEventListener("click", (ev) => ev.stopPropagation(), { capture: true, once: true });
	};
	// tab aktif selalu terlihat (mis. setelah Alt+angka atau membuka lewat URL)
	useEffect(() => {
		navTab.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
	}, [tab]);

	// Alt+1…9 → pindah tab (urutan TABS). Event.code dipakai supaya tetap
	// jalan di tata letak keyboard yang mengubah Alt+angka menjadi simbol.
	useEffect(() => {
		const onKey = (e) => {
			if (!e.altKey || e.ctrlKey || e.metaKey) return;
			const m = /^Digit([1-9])$/.exec(e.code);
			if (!m) return;
			const t = tabs[Number(m[1]) - 1];
			if (!t) return;
			e.preventDefault();
			pilihTab(t.key);
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [pilihTab, tabs]);

	const peringatan = overview?.alerts || [];
	const kritis = peringatan.filter((a) => a.level === "critical").length;
	const status = galat ? "offline" : kritis ? "kritis" : peringatan.length ? "waspada" : overview ? "sehat" : "memuat";
	const STATUS = {
		sehat: { teks: "Semua sistem normal", kelas: "text-emerald-600 ring-emerald-200 bg-emerald-50" },
		waspada: { teks: `${peringatan.length} peringatan`, kelas: "text-amber-600 ring-amber-200 bg-amber-50" },
		kritis: { teks: `${kritis} kritis`, kelas: "text-red-600 ring-red-200 bg-red-50 animate-pulse" },
		offline: { teks: "Server tidak terjangkau", kelas: "text-red-600 ring-red-200 bg-red-50 animate-pulse" },
		memuat: { teks: "Menghubungkan…", kelas: "text-slate-500 ring-slate-200 bg-slate-50" },
	}[status];
	const sys = overview?.system;
	const l = overview?.latest;

	// Alarm: sirene tiap 12 detik selama kritis/offline sampai diakui (klik
	// lencana status). Kritis baru setelah diakui membunyikannya lagi.
	const bahaya = status === "kritis" || status === "offline";
	const [diakui, setDiakui] = useState(false);
	const lalu = useRef({ status, kritis, n: peringatan.length });
	useEffect(() => {
		const s = lalu.current;
		lalu.current = { status, kritis, n: peringatan.length };
		if (!bahaya || kritis > s.kritis) setDiakui(false);
		if (status === "waspada" && (s.status !== "waspada" || peringatan.length > s.n)) suara.peringatan();
		if (status === "sehat" && ["waspada", "kritis", "offline"].includes(s.status)) suara.pulih();
	}, [status, kritis, peringatan.length, bahaya]);
	useEffect(() => {
		if (!bahaya || diakui) return undefined;
		suara.alarm();
		const id = setInterval(suara.alarm, 12000);
		return () => clearInterval(id);
	}, [bahaya, diakui]);
	const alarmBunyi = bahaya && !diakui && setelSuara.suara;

	return (
		// data-suara="mati": panel ini punya efek suara sendiri (suaraOps), jangan dobel dengan suara global.
		<div data-suara="mati" className={`kali-ops ${penuh ? "kali-penuh" : ""}`}>
			<div className="mx-auto w-full max-w-[1920px] space-y-4 p-3 pb-10 sm:p-5 lg:p-6">
				{/* Header */}
				<div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white">
					<div className="relative p-4 sm:p-5">
						<div className="flex flex-wrap items-start justify-between gap-4">
							<div className="min-w-0">
								<p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">Super Admin · Infrastruktur</p>
								<h1 className="kali-display mt-1 text-2xl font-semibold text-slate-900 sm:text-3xl">
									Manajemen Server
								</h1>
								<p className="mt-1 text-[12.5px] text-slate-600">
									{sys ? (
										<>
											<span className="text-slate-800">{sys.hostname}</span> · {sys.distro} · node {sys.node_version} · up {formatDurasi(sys.os_uptime)}
										</>
									) : (
										"Pantau dan pertahankan server secara real-time."
									)}
								</p>
							</div>
							<div className="flex flex-col items-end gap-2">
								<div className="flex items-center gap-1.5">
									<button
										onClick={() => {
											aturSuara("detak", !setelSuara.detak);
											suara.klik();
										}}
										aria-pressed={setelSuara.detak}
										title="Bip live tiap sinkron (5 detik)"
										className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[10.5px] font-bold tracking-wider ring-1 ${
											setelSuara.detak && setelSuara.suara ? "bg-emerald-50 text-emerald-600 ring-emerald-200" : "bg-slate-50 text-slate-500 ring-slate-300"
										}`}
									>
										<span className={`h-1.5 w-1.5 rounded-full bg-current ${setelSuara.detak && setelSuara.suara ? "animate-pulse" : ""}`} />
										BIP LIVE
									</button>
									<button
										onClick={() => aturSuara("suara", !setelSuara.suara)}
										aria-pressed={setelSuara.suara}
										title={setelSuara.suara ? "Matikan semua suara & alarm" : "Nyalakan suara & alarm"}
										aria-label="Suara"
										className="kali-ikon"
									>
										{setelSuara.suara ? <FiVolume2 className="h-3.5 w-3.5" /> : <FiVolumeX className="h-3.5 w-3.5 text-red-600" />}
									</button>
									<button onClick={alihPenuh} title={penuh ? "Keluar layar penuh (Esc)" : "Layar penuh"} aria-label="Layar penuh" className="kali-ikon">
										{penuh ? <FiMinimize className="h-3.5 w-3.5" /> : <FiMaximize className="h-3.5 w-3.5" />}
									</button>
								</div>
								<button
									type="button"
									onClick={() => bahaya && setDiakui(true)}
									title={alarmBunyi ? "Klik untuk menyenyapkan alarm" : undefined}
									className={`inline-flex items-center gap-1.5 px-3 py-1 text-[11.5px] rounded-full font-semibold ring-1 ${STATUS.kelas} ${bahaya ? "cursor-pointer" : "cursor-default"}`}
								>
									<span className="h-1.5 w-1.5 rounded-full bg-current" />
									{STATUS.teks}
									{alarmBunyi && (
										<>
											<FiBellOff className="h-3 w-3" /> senyapkan
										</>
									)}
								</button>
								<p className="kali-display text-2xl font-bold tabular-nums text-slate-900">{jam.toLocaleTimeString("id-ID")}</p>
								<p className="-mt-1.5 text-[10.5px] tracking-[0.2em] text-slate-500">
									{jam.toLocaleDateString("id-ID", { weekday: "long", day: "2-digit", month: "short", year: "numeric" }).toUpperCase()}
								</p>
								<button
									onClick={() => {
										suara.klik();
										muat();
									}}
									disabled={memuat}
									className="inline-flex items-center gap-1.5 border border-slate-300 rounded-lg bg-slate-50 px-2.5 py-1 text-[11px] text-slate-700 hover:border-slate-900 hover:text-slate-900 disabled:opacity-60"
									title="Perbarui sekarang"
								>
									<FiRefreshCw className={`h-3 w-3 ${memuat ? "animate-spin" : ""}`} />
									{terakhir ? `sync ${terakhir.toLocaleTimeString("id-ID")}` : "sync"}
								</button>
							</div>
						</div>

						<div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
							<Meter label="CPU" persen={l?.cpu} teks={l ? `${sys?.cpu_cores || "-"} core · load ${l.load?.[0]}` : ""} />
							<Meter label="Memori" persen={l?.memory?.percent} teks={l ? `${formatBytes(l.memory?.used)} / ${formatBytes(l.memory?.total)}` : ""} />
							<Meter label="Disk" persen={l?.disk?.percent} teks={l?.disk ? `${formatBytes(l.disk.free)} bebas` : ""} />
							<Angka label="Jaringan" nilai={`↓${formatBytes(l?.network?.rx_rate)}/s`} teks={`↑ ${formatBytes(l?.network?.tx_rate)}/s keluar`} />
							<Angka label="Trafik" nilai={overview ? `${overview.traffic.rpm} rpm` : "--"} teks={overview ? `p95 ${overview.traffic.p95 ?? "-"} ms` : ""} />
							<Angka
								label="Layanan"
								nilai={overview ? `${overview.apps.online}/${overview.apps.total} pm2` : "--"}
								teks={overview ? `database ${overview.database?.connected ? `${overview.database.latency_ms} ms` : "TERPUTUS"}` : ""}
							/>
						</div>
					</div>

					{/* Tab — dikelompokkan supaya mudah dicari */}
					<nav
						ref={navTab}
						onPointerDown={mulaiSeret}
						onPointerMove={gerakSeret}
						onPointerUp={akhiriSeret}
						onPointerLeave={akhiriSeret}
						className="relative flex select-none items-stretch overflow-x-auto border-t border-slate-200 bg-slate-50 px-2 [scrollbar-width:none]"
						aria-label="Bagian Manajemen Server"
					>
						{tabs.map((t, i) => {
							const Icon = t.icon;
							const aktif = t.key === tab;
							const lencana = t.key === "ringkasan" && peringatan.length ? peringatan.length : null;
							const grupBaru = i === 0 || tabs[i - 1].grup !== t.grup;
							return (
								<React.Fragment key={t.key}>
									{grupBaru && (
										<span className={`flex shrink-0 items-center pr-1.5 text-[9.5px] font-bold tracking-[0.22em] text-slate-400 ${i ? "ml-2 border-l border-slate-200 pl-3" : "pl-1"}`}>
											{t.grup}
										</span>
									)}
									<button
										onClick={() => pilihTab(t.key)}
										title={`${t.desc}${i < 9 ? ` (Alt+${i + 1})` : ""}`}
										aria-current={aktif ? "page" : undefined}
										className={`inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2.5 text-[12.5px] font-semibold transition ${
											aktif ? "border-slate-900 bg-slate-100 text-slate-900" : "border-transparent text-slate-500 hover:bg-slate-50 hover:text-slate-800"
										}`}
									>
										<Icon className="h-3.5 w-3.5" />
										{t.label}
										{lencana && (
											<span className={`px-1.5 text-[10.5px] font-bold ${kritis ? "bg-red-500 text-white" : "bg-amber-400 text-amber-950"}`}>{lencana}</span>
										)}
										{i < 9 && <span className="kali-kbd hidden xl:inline-grid">{i + 1}</span>}
									</button>
								</React.Fragment>
							);
						})}
					</nav>
				</div>

				{/* Lokasi + penjelasan singkat tab aktif */}
				<div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-1 text-[12px]">
					<span className="text-slate-500">
						~/server-ops/<span className="font-bold text-slate-900">{tab}</span>$
					</span>
					<span className="text-slate-600">{tabs.find((t) => t.key === tab)?.desc}</span>
					<span className="ml-auto hidden text-[11px] text-slate-400 lg:inline">Alt+1…9 pindah tab</span>
				</div>

				{galat && overview && (
					<div className="flex items-center gap-2 border border-amber-200 bg-amber-50 px-4 py-2.5 text-[12.5px] text-amber-800">
						[!] Gagal memperbarui ({galat}). Menampilkan data terakhir.
					</div>
				)}

				<Suspense fallback={<Memuat />}>
					{tab === "peta-ancaman" && <ThreatMapTab />}
					{tab === "terminal" && <TerminalTab onNavigate={pilihTab} />}
					{tab === "audit" && <AuditTab />}
					{tab === "ringkasan" && <OverviewTab data={overview} galat={!overview ? galat : null} onRetry={muat} onNavigate={pilihTab} />}
					{tab === "semua-aplikasi" && <ProxmoxTab />}
					{tab === "aplikasi" && <AppsTab />}
					{tab === "storage" && <StorageTab />}
					{tab === "database" && <DatabaseTab />}
					{tab === "keamanan" && <SecurityTab />}
					{tab === "trafik" && <TrafficTab />}
					{tab === "log" && <LogsTab />}
					{tab === "pengaturan" && <SettingsTab />}
					{tab === "soc" && <SocTab onNavigate={pilihTab} />}
					{tab === "jurnal" && <JournalTab onNavigate={pilihTab} />}
					{tab === "deploy" && <DeployTab />}
					{tab === "backup" && <BackupTab />}
					{tab === "whatsapp" && <WhatsAppTab />}
				</Suspense>
			</div>
		</div>
	);
};

export default ServerManagementPage;
