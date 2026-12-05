// Tab Peta Ancaman — globe sinematik berisi IP penyerang (dari jejak keamanan)
// dan pengunjung (dari statistik trafik), diapit daftar top targets (kiri) dan
// terminal tail -f kejadian langsung (kanan). Klik titik/baris untuk intel IP
// dan aksi: blokir/buka blokir, salin perintah firewall. Panel negara di bawah
// bisa memblokir semua IP satu negara sekaligus atau memasang blokir negara
// (geo-block) untuk request anonim.

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Swal from "sweetalert2";
import {
	FiCamera,
	FiCopy,
	FiCpu,
	FiDownload,
	FiSearch,
	FiCrosshair,
	FiGlobe,
	FiLock,
	FiMonitor,
	FiPlay,
	FiRefreshCw,
	FiSlash,
	FiTerminal,
	FiUnlock,
	FiZap,
	FiX,
} from "react-icons/fi";
import api from "../../../../api";
import HackerGlobe from "../HackerGlobe";
import { Card, Galat, Memuat, PilihRentang, formatAngka, pesanError, sejak, usePolling } from "../serverUi";
import { suara } from "../suaraOps";
import { LogSimulasi, OverlaySimulasi, useSimulasi } from "./SimulasiSerangan";
import { PERIODE, galatRentang, judulRentang, keTanggal, keWaktu, rentangPeriode } from "../rentangReplay";

const RENTANG = [
	{ value: "1h", label: "1j" },
	{ value: "24h", label: "24j" },
	{ value: "7d", label: "7h" },
	{ value: "30d", label: "30h" },
];

const TINGKAT = {
	aman: { teks: "AMAN", kelas: "text-emerald-600" },
	waspada: { teks: "WASPADA", kelas: "text-amber-600" },
	tinggi: { teks: "TINGGI", kelas: "text-orange-600" },
	kritis: { teks: "KRITIS", kelas: "text-red-600 animate-pulse" },
};

const SEV_TEKS = { critical: "text-red-600", high: "text-orange-600", medium: "text-amber-600", low: "text-slate-500" };

const API = "/superadmin/server/security";

const salin = async (teks) => {
	try {
		await navigator.clipboard.writeText(teks);
		Swal.fire({ toast: true, position: "bottom-end", icon: "success", title: "Disalin", timer: 1400, showConfirmButton: false });
	} catch {
		Swal.fire({ icon: "info", title: "Salin manual", html: `<pre style="text-align:left;white-space:pre-wrap">${teks}</pre>` });
	}
};

const gagal = (e) => Swal.fire({ icon: "error", title: "Gagal", text: pesanError(e) });

/** Konfirmasi lalu blokir satu IP. true bila berhasil diblokir. */
const konfirmasiBlokir = async (item, menit, label) => {
	const subnet = String(item.ip).includes("/");
	const ok = await Swal.fire({
		icon: "warning",
		title: subnet ? `Blokir subnet ${item.ip}?` : `Blokir ${item.ip}?`,
		html: subnet
			? `<p style="font-size:14px">Request anonim dari seluruh subnet ini ditolak ${label}.</p>`
			: item.private
			? `<p style="font-size:14px"><b style="color:#f87171">IP internal/proxy.</b> Memblokirnya bisa memutus akses SEMUA pengguna.</p>`
			: `<p style="font-size:14px">Request anonim dari IP ini ditolak ${label}.</p>`,
		showCancelButton: true,
		confirmButtonText: `Blokir ${label}`,
		cancelButtonText: "Batal",
		confirmButtonColor: "#dc2626",
	});
	if (!ok.isConfirmed) return false;
	try {
		await api.post(`${API}/blocklist`, { ip: item.ip, minutes: menit, reason: `Diblokir dari Peta Ancaman (${label})` });
		return true;
	} catch (e) {
		gagal(e);
		return false;
	}
};

const PALET_JENIS = [[244, 63, 94], [168, 85, 247], [59, 130, 246], [20, 184, 166], [234, 179, 8], [249, 115, 22]];
const WARNA_LAIN = [148, 163, 184];

/* ───────────────────────── Analisis Gema per IP ───────────────────────── */

const LENCANA_RISIKO = {
	rendah: "bg-emerald-100 text-emerald-700",
	sedang: "bg-amber-100 text-amber-700",
	tinggi: "bg-orange-100 text-orange-700",
	kritis: "bg-red-100 text-red-700",
};

// Markdown sederhana: "## judul", "- butir", selebihnya paragraf.
const TeksAnalisis = ({ teks }) => {
	let bagianRisiko = false;
	let lencanaSudah = false;
	return (
		<div className="space-y-1 text-[12.5px] text-slate-800">
			{teks.split("\n").map((raw, i) => {
				const baris = raw.trim();
				if (!baris) return null;
				if (baris.startsWith("## ")) {
					bagianRisiko = /penilaian risiko/i.test(baris);
					return <p key={i} className="pt-1 text-[12px] font-bold text-slate-900">{baris.slice(3)}</p>;
				}
				if (/^[-*] /.test(baris)) return <p key={i} className="pl-3 -indent-3">• {baris.slice(2)}</p>;
				if (bagianRisiko && !lencanaSudah) {
					const m = /(rendah|sedang|tinggi|kritis)/i.exec(baris);
					if (m) {
						lencanaSudah = true;
						return (
							<p key={i}>
								<span className={`mr-1.5 rounded px-1.5 py-0.5 text-[11px] font-bold uppercase ${LENCANA_RISIKO[m[1].toLowerCase()]}`}>{m[1]}</span>
								{baris.replace(m[0], "").replace(/^[\s:–—-]+/, "")}
							</p>
						);
					}
				}
				return <p key={i}>{baris}</p>;
			})}
		</div>
	);
};

const GemaAnalisis = ({ ip }) => {
	const [hasil, setHasil] = useState(null);
	const [sibuk, setSibuk] = useState(false);
	const [galat, setGalat] = useState(null);

	const analisis = async (segar) => {
		setSibuk(true);
		setGalat(null);
		try {
			const res = await api.post(`${API}/analisis/${encodeURIComponent(ip)}`, { segar }, { timeout: 180000 });
			setHasil(res.data?.data || null);
		} catch (e) {
			setGalat(pesanError(e));
		} finally {
			setSibuk(false);
		}
	};

	const f = hasil?.fakta;

	return (
		<div className="space-y-2 border-t border-slate-100 pt-3">
			<p className="text-[11px] uppercase tracking-wider text-slate-500">analisis gema</p>
			{sibuk ? (
				<p className="flex items-center gap-2 text-slate-600">
					<FiRefreshCw className="h-3.5 w-3.5 animate-spin" /> Gema menganalisis pola IP ini… (bisa 30–90 detik)
				</p>
			) : (
				!hasil && (
					<button onClick={() => analisis(false)} className="inline-flex items-center gap-1 rounded bg-blue-600 px-2.5 py-1.5 text-xs font-bold text-white">
						<FiCpu className="h-3.5 w-3.5" /> Analisis dengan Gema
					</button>
				)
			)}
			{galat && <p className="text-red-600">{galat}</p>}
			{hasil && !sibuk && (
				<div className="space-y-2">
					{hasil.ai && hasil.analisis ? (
						<TeksAnalisis teks={hasil.analisis} />
					) : (
						<div className="space-y-1">
							{hasil.pesan && <p className="text-amber-700">{hasil.pesan}</p>}
							{f && (
								<p className="text-slate-700">
									{formatAngka(f.total ?? f.total_kejadian)} kejadian
									{f.first_seen ? ` · pertama ${new Date(f.first_seen).toLocaleString("id-ID")}` : ""}
									{f.last_seen ? ` · terakhir ${new Date(f.last_seen).toLocaleString("id-ID")}` : ""}
									{f.geo?.isp ? ` · ${f.geo.isp}` : ""}
									{f.geo?.asn ? ` · ${f.geo.asn}` : ""}
								</p>
							)}
						</div>
					)}
					{f && (
						<details className="text-[11px] text-slate-500">
							<summary className="cursor-pointer">lihat fakta</summary>
							<pre className="mt-1 max-h-48 overflow-auto whitespace-pre-wrap bg-slate-950 p-2 text-slate-200">{f.teks || JSON.stringify(f, null, 1)}</pre>
						</details>
					)}
					<p className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
						<span>
							Fakta dihitung sistem; analisis ditulis AI lokal{hasil.model ? ` (${hasil.model})` : ""} dan bisa keliru.
							{hasil.dibuat ? ` Dibuat ${new Date(hasil.dibuat).toLocaleString("id-ID")}.` : ""}
						</span>
						<button onClick={() => analisis(true)} className="rounded px-1.5 py-0.5 text-blue-600 ring-1 ring-blue-200 hover:bg-blue-50">
							ulang
						</button>
					</p>
				</div>
			)}
		</div>
	);
};

/* ───────────────────────── Rantai serangan per IP ───────────────────────── */

const TAHAP = {
	pengintaian: { label: "Pengintaian", kelas: "bg-sky-100 text-sky-700 ring-1 ring-sky-300", titik: "bg-sky-500", warna: "#38bdf8" },
	kredensial: { label: "Kredensial", kelas: "bg-amber-100 text-amber-700 ring-1 ring-amber-300", titik: "bg-amber-500", warna: "#fbbf24" },
	eksploitasi: { label: "Eksploitasi", kelas: "bg-red-100 text-red-700 ring-1 ring-red-300", titik: "bg-red-500", warna: "#f87171" },
	ditolak: { label: "Ditolak", kelas: "bg-emerald-100 text-emerald-700 ring-1 ring-emerald-300", titik: "bg-emerald-500", warna: "#34d399" },
	lain: { label: "Lainnya", kelas: "bg-slate-100 text-slate-700 ring-1 ring-slate-300", titik: "bg-slate-400", warna: "#94a3b8" },
};

const RantaiSerangan = ({ ip, onPutar }) => {
	const [d, setD] = useState(null);
	const [galat, setGalat] = useState(null);

	useEffect(() => {
		let batal = false;
		setD(null);
		setGalat(null);
		api
			.get(`${API}/rantai/${encodeURIComponent(ip)}`)
			.then((r) => !batal && setD(r.data?.data || r.data || null))
			.catch((e) => !batal && setGalat(pesanError(e)));
		return () => {
			batal = true;
		};
	}, [ip]);

	const langkah = d?.langkah || [];
	return (
		<div>
			<p className="mb-1 text-[11px] uppercase tracking-wider text-slate-500">rantai serangan · 30 hari</p>
			{galat ? (
				<p className="text-[11.5px] text-red-600">{galat}</p>
			) : !d ? (
				<p className="text-[11.5px] text-slate-500">memuat…</p>
			) : langkah.length === 0 ? (
				<p className="text-[11.5px] text-slate-500">Belum ada langkah tercatat.</p>
			) : (
				<div className="space-y-2">
					<div className="flex flex-wrap gap-1">
						{Object.keys(TAHAP)
							.filter((k) => d.ringkasan?.[k] > 0)
							.map((k) => (
								<span key={k} className={`rounded px-1.5 py-0.5 text-[10.5px] font-bold ${TAHAP[k].kelas}`}>
									{TAHAP[k].label} {d.ringkasan[k]}
								</span>
							))}
					</div>
					<ol className="max-h-[280px] space-y-2 overflow-auto border-l border-slate-200 pl-3">
						{langkah.map((l, i) => (
							<li key={i} className="relative text-[11.5px]">
								<span className={`absolute -left-[17px] top-1 h-2 w-2 rounded-full ${(TAHAP[l.tahap] || TAHAP.lain).titik}`} />
								<p className="text-slate-800">
									<b>{l.label}</b> <span className="text-slate-500">×{l.n}</span>
									{(l.severity === "critical" || l.severity === "high") && (
										<span className={`ml-1 rounded px-1 text-[9.5px] font-bold uppercase ${l.severity === "critical" ? "bg-red-100 text-red-700" : "bg-orange-100 text-orange-700"}`}>{l.severity}</span>
									)}
								</p>
								<p className="text-[10.5px] text-slate-500">
									{fmtWaktu.format(new Date(l.mulai))}
									{l.akhir && l.akhir !== l.mulai ? ` – ${fmtWaktu.format(new Date(l.akhir))}` : ""}
								</p>
								{(l.contoh_path || []).map((p) => (
									<p key={p} className="truncate font-mono text-[10.5px] text-slate-500" title={p}>
										{p}
									</p>
								))}
							</li>
						))}
					</ol>
					{d.dipotong && <p className="text-[10.5px] text-slate-500">menampilkan 60 langkah terakhir</p>}
					<button
						type="button"
						disabled={!d.geo}
						onClick={() => onPutar?.(d)}
						className="inline-flex items-center gap-1 rounded bg-cyan-600 px-2.5 py-1.5 text-xs font-bold text-white disabled:opacity-40"
					>
						▶ putar di peta
					</button>
				</div>
			)}
		</div>
	);
};

/* ───────────────────────── Di dalam DPMD ───────────────────────── */

const DalamDpmd = ({ sasaran, onTutup }) => {
	useEffect(() => {
		const h = (e) => e.key === "Escape" && onTutup();
		window.addEventListener("keydown", h);
		return () => window.removeEventListener("keydown", h);
	}, [onTutup]);

	const total = (sasaran || []).reduce((t, x) => t + (x.n || 0), 0);
	const warna = (x) => (!x.n ? "#334155" : x.serius / x.n > 0.3 ? "#ef4444" : x.serius > 0 ? "#f97316" : "#22d3ee");
	const lebarMasuk = 6 + 34 * Math.min(1, total / Math.max(1, total));

	return (
		<div className="absolute inset-0 z-40 flex flex-col bg-[#05070d]/90 p-4 text-slate-100 backdrop-blur-sm">
			<div className="flex items-start justify-between gap-3">
				<div>
					<p className="kali-display font-black tracking-widest text-cyan-300">DI DALAM DPMD</p>
					<p className="text-[11px] text-slate-400">ke mana serangan rentang ini menuju</p>
				</div>
				<button type="button" onClick={onTutup} className="rounded px-2 py-1 text-[11px] text-slate-300 ring-1 ring-slate-600 hover:bg-white/10">
					✕ tutup (Esc)
				</button>
			</div>
			{!sasaran ? (
				<p className="m-auto text-sm text-slate-400">Data sasaran belum tersedia (backend lama)</p>
			) : (
				<svg viewBox="0 0 800 420" className="min-h-0 flex-1" role="img" aria-label="Aliran serangan ke layanan DPMD">
					<style>{`@keyframes alirDpmd { to { stroke-dashoffset: -36; } } .alir { animation: alirDpmd 1.1s linear infinite; } @media (prefers-reduced-motion: reduce) { .alir { animation: none; } }`}</style>
					<rect x="40" y="60" width="30" height="300" rx="3" fill="#0b1220" stroke="#38bdf8" />
					<text x="55" y="385" textAnchor="middle" fontSize="12" fill="#38bdf8">INTERNET</text>
					<path d="M70 210 L330 210" stroke="#22d3ee" strokeOpacity="0.15" strokeWidth={lebarMasuk} fill="none" />
					<path className="alir" d="M70 210 L330 210" stroke="#22d3ee" strokeWidth={lebarMasuk} strokeDasharray="8 10" fill="none" />
					<rect x="330" y="140" width="24" height="140" rx="3" fill="#0b1220" stroke="#a78bfa" />
					<text x="342" y="300" textAnchor="middle" fontSize="12" fill="#a78bfa">GERBANG</text>
					<text x="342" y="314" textAnchor="middle" fontSize="9" fill="#64748b">proxy / nginx</text>
					{sasaran.map((x, i) => {
						const y = 70 + i * 70;
						const sw = x.n > 0 ? 1.5 + (30 * x.n) / Math.max(1, total) : 0.6;
						const dpath = `M354 210 C 490 210, 490 ${y}, 620 ${y}`;
						return (
							<g key={x.kunci}>
								<path d={dpath} stroke={warna(x)} strokeOpacity="0.15" strokeWidth={sw} fill="none" />
								<path className={x.n > 0 ? "alir" : undefined} d={dpath} stroke={warna(x)} strokeWidth={sw} strokeDasharray={x.n > 0 ? "8 10" : undefined} fill="none" />
								<rect x="620" y={y - 22} width="20" height="44" rx="3" fill="#0b1220" stroke={warna(x)} />
								<text x="650" y={y - 6} fontSize="13" fontWeight="bold" fill="#e2e8f0">{x.label}</text>
								<text x="650" y={y + 9} fontSize="11" fill="#94a3b8">{formatAngka(x.n)} kejadian</text>
								{x.serius > 0 && <text x="650" y={y + 22} fontSize="11" fill="#f87171">{formatAngka(x.serius)} serius</text>}
							</g>
						);
					})}
				</svg>
			)}
		</div>
	);
};

/* ───────────────────────── Intel satu IP ───────────────────────── */

const IntelIp = ({ item, onClose, onChanged, onPutarRantai, onCatat }) => {
	const [intel, setIntel] = useState(null);
	const [kejadian, setKejadian] = useState([]);
	const [memuat, setMemuat] = useState(true);

	const muat = useCallback(async () => {
		setMemuat(true);
		try {
			const [a, b] = await Promise.all([
				api.get(`${API}/geo/${encodeURIComponent(item.ip)}`),
				api.get(`${API}/events`, { params: { ip: item.ip, limit: 12, range: "30d" } }),
			]);
			setIntel(a.data?.data || null);
			setKejadian(b.data?.data || []);
		} catch (e) {
			setIntel({ error: pesanError(e) });
		} finally {
			setMemuat(false);
		}
	}, [item.ip]);

	useEffect(() => {
		muat();
	}, [muat]);

	const blokir = async (menit, label) => {
		if (await konfirmasiBlokir(item, menit, label)) {
			await muat();
			onChanged();
		}
	};

	const m24 = !item.private && item.ip.match(/^(d{1,3}).(d{1,3}).(d{1,3}).d{1,3}$/);
	const blokirSubnet = async () => {
		if (await konfirmasiBlokir({ ip: `${m24[1]}.${m24[2]}.${m24[3]}.0/24` }, 1440, "24 jam")) {
			await muat();
			onChanged();
		}
	};

	const buka = async () => {
		try {
			await api.delete(`${API}/blocklist/${encodeURIComponent(item.ip)}`);
			await muat();
			onChanged();
		} catch (e) {
			gagal(e);
		}
	};

	const g = intel?.geo || item.geo;
	const diblokir = intel ? !!intel.blocked : item.blocked;

	return (
		<Card
			title={`> intel ${item.ip}`}
			subtitle={item.jenis === "visitor" ? "Pengunjung (statistik trafik)" : "Sumber serangan"}
			icon={FiCrosshair}
			actions={
				<button onClick={onClose} className="kali-ikon" title="Tutup">
					<FiX className="h-3.5 w-3.5" />
				</button>
			}
		>
			{memuat && !intel ? (
				<Memuat teks="whois…" />
			) : intel?.error ? (
				<Galat pesan={intel.error} onRetry={muat} />
			) : (
				<div className="space-y-3 text-[12.5px]">
					<dl className="grid grid-cols-[92px_1fr] gap-x-2 gap-y-1">
						<dt className="text-slate-500">lokasi</dt>
						<dd className="text-slate-800">{[g?.city, g?.region, g?.country].filter(Boolean).join(", ") || "tidak diketahui"}</dd>
						<dt className="text-slate-500">negara</dt>
						<dd className="text-slate-800">{g?.cc || "-"}</dd>
						<dt className="text-slate-500">isp</dt>
						<dd className="break-words text-slate-800">{g?.isp || "-"}</dd>
						<dt className="text-slate-500">asn</dt>
						<dd className="break-words text-slate-800">{g?.asn || "-"}</dd>
						<dt className="text-slate-500">koordinat</dt>
						<dd className="text-slate-800">{g?.lat != null ? `${g.lat.toFixed(2)}, ${g.lon.toFixed(2)}` : "-"}</dd>
						<dt className="text-slate-500">jenis</dt>
						<dd className="flex flex-wrap gap-1">
							{g?.hosting && <span className="rounded bg-amber-100 px-1.5 text-amber-700">hosting/VPS</span>}
							{g?.proxy && <span className="rounded bg-red-100 px-1.5 text-red-700">proxy/VPN/Tor</span>}
							{intel?.private && <span className="rounded bg-blue-100 px-1.5 text-blue-700">internal</span>}
							{intel?.whitelisted && <span className="rounded bg-emerald-100 px-1.5 text-emerald-700">whitelist</span>}
							{!g?.hosting && !g?.proxy && !intel?.private && <span className="text-slate-500">residensial/umum</span>}
						</dd>
						<dt className="text-slate-500">skor</dt>
						<dd className="text-slate-800">{intel?.score ?? item.score ?? 0}</dd>
						<dt className="text-slate-500">30 hari</dt>
						<dd className="text-slate-800">
							{formatAngka(intel?.events_30d)} kejadian{intel?.last_seen ? ` · terakhir ${sejak(intel.last_seen)} lalu` : ""}
						</dd>
						<dt className="text-slate-500">status</dt>
						<dd className={diblokir ? "font-bold text-red-600" : "text-emerald-600"}>
							{diblokir ? `DIBLOKIR${intel?.blocked?.expires_at ? ` s/d ${new Date(intel.blocked.expires_at).toLocaleString("id-ID")}` : " permanen"}` : "terbuka"}
						</dd>
					</dl>
					{intel?.blocked?.reason && <p className="border-l-2 border-red-200 pl-2 text-[11.5px] text-slate-500">{intel.blocked.reason}</p>}

					<div className="flex flex-wrap gap-1.5">
						{diblokir ? (
							<button onClick={buka} className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1.5 text-xs font-bold text-white">
								<FiUnlock className="h-3.5 w-3.5" /> buka blokir
							</button>
						) : (
							<>
								<button onClick={() => blokir(60, "1 jam")} className="inline-flex items-center gap-1 rounded bg-red-100 px-2.5 py-1.5 text-xs font-bold text-red-700 ring-1 ring-red-200">
									<FiLock className="h-3.5 w-3.5" /> 1 jam
								</button>
								<button onClick={() => blokir(1440, "24 jam")} className="inline-flex items-center gap-1 rounded bg-red-100 px-2.5 py-1.5 text-xs font-bold text-red-700 ring-1 ring-red-200">
									<FiLock className="h-3.5 w-3.5" /> 24 jam
								</button>
								<button onClick={() => blokir(null, "permanen")} className="inline-flex items-center gap-1 rounded bg-red-600 px-2.5 py-1.5 text-xs font-bold text-white">
									<FiSlash className="h-3.5 w-3.5" /> permanen
								</button>
								{m24 && (
									<button onClick={blokirSubnet} className="inline-flex items-center gap-1 rounded bg-red-100 px-2.5 py-1.5 text-xs font-bold text-red-700 ring-1 ring-red-200">
										<FiLock className="h-3.5 w-3.5" /> subnet /24
									</button>
								)}
							</>
						)}
					</div>

					<div className="space-y-1">
						<p className="text-[11px] uppercase tracking-wider text-slate-500">blokir di level sistem (salin ke server):</p>
						{[`ufw deny from ${item.ip}`, `deny ${item.ip};  # nginx`, `fail2ban-client set sshd banip ${item.ip}`].map((c) => (
							<button
								key={c}
								onClick={() => salin(c.replace(/\s+# nginx$/, ""))}
								className="flex w-full items-center justify-between gap-2 rounded bg-slate-950 px-2 py-1 text-left text-[11.5px] text-slate-200 hover:ring-1 hover:ring-slate-400"
							>
								<span className="truncate">$ {c}</span>
								<FiCopy className="h-3 w-3 shrink-0" />
							</button>
						))}
					</div>

					{kejadian.length > 0 && (
						<div>
							<p className="mb-1 text-[11px] uppercase tracking-wider text-slate-500">kejadian terakhir</p>
							<ul className="max-h-48 space-y-0.5 overflow-auto bg-slate-950 p-2 text-[11px]">
								{kejadian.map((e) => (
									<li key={e.id} className="truncate text-slate-200" title={`${e.path || ""} ${e.detail || ""}`}>
										<span className="text-slate-500">{new Date(e.created_at).toLocaleTimeString("id-ID")}</span>{" "}
										<span className={SEV_TEKS[e.severity]}>{e.label}</span> <span className="text-slate-400">{e.path || e.detail}</span>
									</li>
								))}
							</ul>
						</div>
					)}

					{item.geo && (
						<button type="button" onClick={() => onCatat?.(item)} className="rounded px-2 py-1 text-[11.5px] text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50">
							📌 catatan untuk IP ini
						</button>
					)}

					<RantaiSerangan ip={item.ip} onPutar={onPutarRantai} />

					<GemaAnalisis ip={item.ip} />
				</div>
			)}
		</Card>
	);
};

/* ───────────────────────── Panel negara ───────────────────────── */

// Negara dianggap anomali bila lonjakannya jauh di atas periode lalu.
const lonjakanNegara = (t) => t.n >= 10 && t.n > (t.n_lalu || 0) * 3 + 5;

const PanelNegara = ({ data, tren, onChanged }) => {
	const [geoBlok, setGeoBlok] = useState(data.blocked_countries || []);
	useEffect(() => setGeoBlok(data.blocked_countries || []), [data.blocked_countries]);
	const maks = Math.max(1, ...data.countries.map((c) => c.events));

	const simpanGeo = async (daftar) => {
		try {
			await api.put("/superadmin/server/config", { security: { blocked_countries: daftar } });
			setGeoBlok(daftar);
			onChanged();
		} catch (e) {
			gagal(e);
		}
	};

	const aturGeo = async (c) => {
		const sudah = geoBlok.includes(c.cc);
		if (sudah) return simpanGeo(geoBlok.filter((x) => x !== c.cc));
		const ok = await Swal.fire({
			icon: "warning",
			title: `Geo-block ${c.country} (${c.cc})?`,
			html: `<p style="font-size:14px;text-align:left">Semua request <b>anonim</b> ke API dari ${c.country} ditolak 403. Pengguna yang sudah login tetap bisa masuk.<br><br>IP baru dikenali setelah lokasinya diketahui (beberapa detik setelah request pertama).</p>`,
			showCancelButton: true,
			confirmButtonText: "Blokir negara",
			cancelButtonText: "Batal",
			confirmButtonColor: "#dc2626",
		});
		if (ok.isConfirmed) simpanGeo([...geoBlok, c.cc]);
		return undefined;
	};

	const blokirSemua = async (c) => {
		const ips = data.attackers.filter((a) => (a.geo?.cc || (a.private ? "LAN" : "??")) === c.cc && !a.blocked && !a.private).map((a) => a.ip);
		if (!ips.length) return Swal.fire({ icon: "info", title: "Tidak ada IP yang bisa diblokir", text: "Semua IP dari negara ini sudah diblokir atau berupa IP internal." });
		const ok = await Swal.fire({
			icon: "warning",
			title: `Blokir ${ips.length} IP dari ${c.country}?`,
			text: "Semua IP penyerang dari negara ini diblokir 24 jam.",
			showCancelButton: true,
			confirmButtonText: `Blokir ${ips.length} IP`,
			cancelButtonText: "Batal",
			confirmButtonColor: "#dc2626",
		});
		if (!ok.isConfirmed) return undefined;
		try {
			const res = await api.post(`${API}/blocklist/bulk`, { ips, minutes: 1440, reason: `Blokir massal negara ${c.cc} dari Peta Ancaman` });
			Swal.fire({ icon: "success", title: res.data?.message || "Selesai", timer: 1800, showConfirmButton: false });
			onChanged();
		} catch (e) {
			gagal(e);
		}
		return undefined;
	};

	return (
		<Card title="> negara asal" subtitle="Diurutkan menurut serangan serius" icon={FiGlobe} bodyClass="p-0">
			{geoBlok.length > 0 && (
				<div className="flex flex-wrap items-center gap-1.5 border-b border-slate-100 px-4 py-2 text-[11.5px]">
					<span className="text-slate-500">geo-block aktif:</span>
					{geoBlok.map((cc) => (
						<button key={cc} onClick={() => simpanGeo(geoBlok.filter((x) => x !== cc))} className="inline-flex items-center gap-1 rounded bg-red-100 px-1.5 font-bold text-red-700 ring-1 ring-red-200" title="Cabut geo-block">
							{cc} <FiX className="h-3 w-3" />
						</button>
					))}
				</div>
			)}
			<ul className="max-h-[420px] divide-y divide-slate-100 overflow-auto">
				{data.countries.length === 0 && <li className="px-4 py-6 text-center text-xs text-slate-500">Tidak ada kejadian pada rentang ini.</li>}
				{data.countries.map((c) => {
					const geoAktif = geoBlok.includes(c.cc);
					const bisaGeo = /^[A-Z]{2}$/.test(c.cc) && c.cc !== "ID";
					return (
						<li key={c.cc} className="group px-4 py-2">
							<div className="flex items-center justify-between gap-2 text-[12.5px]">
								<span className="min-w-0 truncate">
									<b className="text-slate-900">{c.cc}</b> <span className="text-slate-700">{c.country}</span>
								</span>
								<span className="shrink-0 text-slate-500">
									{formatAngka(c.events)}
									<LencanaTren kini={c.events} lalu={tren?.find((x) => x.cc === c.cc)?.n_lalu} />
										{tren?.some((x) => x.cc === c.cc && lonjakanNegara(x)) && <span className="ml-0.5 text-[10px] font-bold text-red-600" title="Lonjakan jauh di atas periode lalu">⚠</span>} ·{c.ips} IP{c.serius ? <span className="text-red-600"> · {c.serius}!</span> : null}
								</span>
							</div>
							<div className="mt-1 h-1.5 w-full bg-slate-100">
								<div className={`h-full ${c.serius ? "bg-red-500" : "bg-emerald-500"}`} style={{ width: `${(c.events / maks) * 100}%` }} />
							</div>
							<div className="mt-1.5 flex flex-wrap gap-1.5 text-[11px]">
								<button onClick={() => blokirSemua(c)} className="rounded px-1.5 py-0.5 text-red-600 ring-1 ring-red-200 hover:bg-red-50">
									blokir {c.ips - c.blocked_ips} IP
								</button>
								{bisaGeo && (
									<button onClick={() => aturGeo(c)} className={`rounded px-1.5 py-0.5 ring-1 ${geoAktif ? "bg-red-600 text-white ring-red-600" : "text-amber-600 ring-amber-200 hover:bg-amber-50"}`}>
										{geoAktif ? "geo-block AKTIF" : "geo-block"}
									</button>
								)}
								{c.blocked_ips > 0 && <span className="py-0.5 text-slate-500">{c.blocked_ips} sudah diblokir</span>}
							</div>
						</li>
					);
				})}
			</ul>
		</Card>
	);
};

/* ───────────────────────── Kampanye (subnet / ASN) ───────────────────────── */

const PanelKampanye = ({ kampanye, onPilihIp, onSorot, onChanged, onCatat }) => {
	const blokirSubnet = async (k) => {
		if (await konfirmasiBlokir({ ip: k.kunci }, 1440, "24 jam")) onChanged();
	};

	const bukaSubnet = async (k) => {
		try {
			await api.delete(`${API}/blocklist`, { params: { ip: k.kunci } });
			onChanged();
		} catch (e) {
			gagal(e);
		}
	};

	const blokirAsn = async (k) => {
		const ok = await Swal.fire({
			icon: "warning",
			title: `Blokir ${k.ip_belum_diblokir} IP dari ${k.kunci}?`,
			text: "ASN bisa berisi pengguna sah (mis. operator seluler). Pastikan IP-IP ini memang penyerang.",
			showCancelButton: true,
			confirmButtonText: `Blokir ${k.ip_belum_diblokir} IP`,
			cancelButtonText: "Batal",
			confirmButtonColor: "#dc2626",
		});
		if (!ok.isConfirmed) return;
		try {
			const res = await api.post(`${API}/blocklist/bulk`, { ips: k.ips, minutes: 1440, reason: `Blokir kampanye ${k.kunci} dari Peta Ancaman` });
			Swal.fire({ icon: "success", title: res.data?.message || "Selesai", timer: 1800, showConfirmButton: false });
			onChanged();
		} catch (e) {
			gagal(e);
		}
	};

	return (
		<Card title="> kampanye terdeteksi" subtitle="IP satu subnet /24 atau satu jaringan (ASN) yang menyerang bersamaan" icon={FiCrosshair} bodyClass="p-0">
			<ul className="divide-y divide-slate-100">
				{kampanye.map((k) => (
					<li key={k.kunci} onMouseEnter={() => onSorot?.(k.kunci)} onMouseLeave={() => onSorot?.(null)} className="space-y-1.5 px-4 py-2.5 text-[12.5px]">
						<div className="flex flex-wrap items-center gap-2">
							<span className={`rounded px-1.5 text-[10px] font-bold ${k.jenis === "subnet" ? "bg-violet-100 text-violet-700" : "bg-blue-100 text-blue-700"}`}>{k.jenis === "subnet" ? "SUBNET" : "ASN"}</span>
							<b className="font-mono text-slate-900">{k.kunci}</b>
							<span className="min-w-0 max-w-[260px] truncate text-slate-600" title={k.label}>{k.label}</span>
							<span className="ml-auto flex flex-wrap items-center gap-1.5">
								<button onClick={() => onCatat?.(k)} className="rounded px-1.5 py-0.5 text-[11px] text-slate-600 ring-1 ring-slate-300 hover:bg-slate-50">
									catat
								</button>
								{k.jenis === "subnet" && k.diblokir && (
									<>
										<span className="rounded bg-red-100 px-1.5 text-[11px] font-bold text-red-700">subnet diblokir</span>
										<button onClick={() => bukaSubnet(k)} className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-50">
											<FiUnlock className="h-3 w-3" /> Buka
										</button>
									</>
								)}
								{k.jenis === "subnet" && !k.diblokir && (
									<button onClick={() => blokirSubnet(k)} className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-red-600 ring-1 ring-red-200 hover:bg-red-50">
										<FiLock className="h-3 w-3" /> Blokir subnet 24 jam
									</button>
								)}
								{k.jenis === "asn" && (
									<button
										onClick={() => blokirAsn(k)}
										disabled={!k.ip_belum_diblokir}
										className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-red-600 ring-1 ring-red-200 hover:bg-red-50 disabled:opacity-40"
									>
										<FiLock className="h-3 w-3" /> Blokir {k.ip_belum_diblokir} IP
									</button>
								)}
							</span>
						</div>
						<p className="text-[11.5px] text-slate-500">
							{k.jumlah_ip} IP · {formatAngka(k.n)} kejadian · <span className={k.serius ? "text-red-600" : ""}>{k.serius} serius</span>
							{k.negara?.length > 0 && <> · {k.negara.join(" ")}</>}
						</p>
						<div className="flex flex-wrap gap-1">
							{k.ips.slice(0, 8).map((ip) => (
								<button key={ip} onClick={() => onPilihIp(ip)} className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-700 hover:bg-slate-200">
									{ip}
								</button>
							))}
							{k.ips.length > 8 && <span className="py-0.5 text-[11px] text-slate-500">+{k.ips.length - 8} lainnya</span>}
						</div>
					</li>
				))}
			</ul>
		</Card>
	);
};

/* ───────────────────────── Heatmap sasaran per jam ───────────────────────── */

const HeatmapSasaran = ({ rentang }) => {
	const [hm, setHm] = useState(null);
	const [galat, setGalat] = useState(null);
	const [memuat, setMemuat] = useState(true);
	const range = rentang === "1h" ? "24h" : rentang;

	const muat = useCallback(async () => {
		setMemuat(true);
		try {
			const res = await api.get(`${API}/heatmap`, { params: { range } });
			setHm(res.data?.data || null);
			setGalat(null);
		} catch (e) {
			setGalat(pesanError(e));
		} finally {
			setMemuat(false);
		}
	}, [range]);

	useEffect(() => {
		muat();
	}, [muat]);

	const baris = hm?.baris || [];
	const maks = Math.max(1, ...baris.flatMap((b) => b.per_jam || []));
	const jam = Array.from({ length: 24 }, (_, i) => i);

	return (
		<Card
			title="> sasaran serangan per jam (WIB)"
			subtitle={`Rentang ${range}`}
			icon={FiTerminal}
			actions={
				<button onClick={muat} className="kali-ikon" title="Muat ulang">
					<FiRefreshCw className={`h-3.5 w-3.5 ${memuat ? "animate-spin" : ""}`} />
				</button>
			}
		>
			{galat ? (
				<Galat pesan={galat} onRetry={muat} />
			) : !hm && memuat ? (
				<Memuat teks="memuat heatmap…" />
			) : baris.length === 0 ? (
				<p className="py-4 text-center text-xs text-slate-500">Belum ada kejadian berjalur pada rentang ini.</p>
			) : (
				<div className="overflow-x-auto">
					<div className="min-w-[760px] space-y-0.5">
						<div className="grid grid-cols-[220px_repeat(24,minmax(0,1fr))_48px] items-end gap-0.5 text-[10px] text-slate-500">
							<span />
							{jam.map((j) => (
								<span key={j} className="text-center">{j % 3 === 0 ? String(j).padStart(2, "0") : ""}</span>
							))}
							<span className="text-right">total</span>
						</div>
						{baris.map((b) => (
							<div key={b.path} className="grid grid-cols-[220px_repeat(24,minmax(0,1fr))_48px] items-center gap-0.5">
								<span className="truncate font-mono text-[11px] text-slate-700" title={b.path}>{b.path}</span>
								{jam.map((j) => {
									const n = b.per_jam?.[j] || 0;
									const a = n ? 0.12 + (0.88 * Math.log(1 + n)) / Math.log(1 + maks) : 0.03;
									return <i key={j} className="h-4 rounded-[2px]" style={{ background: `rgba(239,68,68,${a})` }} title={`${b.path} · ${String(j).padStart(2, "0")}:00 WIB · ${n} kejadian`} />;
								})}
								<span className="text-right text-[11px] text-slate-600">{formatAngka(b.total)}</span>
							</div>
						))}
					</div>
				</div>
			)}
		</Card>
	);
};

/* ───────────────────────── Laporan PDF + arsip mingguan ───────────────────────── */

// Tanggal lokal YYYY-MM-DD, mundur `hari` dari hari ini.
const tglLokal = (hari) => {
	const d = new Date();
	d.setDate(d.getDate() - hari);
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

// Respons blob yang galat berisi JSON; baca pesannya bila bisa.
const pesanBlob = async (e) => {
	try {
		const b = e?.response?.data;
		if (b instanceof Blob) return JSON.parse(await b.text()).message || pesanError(e);
	} catch {
		/* jatuh ke pesan umum */
	}
	return pesanError(e);
};

const unduhBlob = (res, cadangan) => {
	const nama = /filename="?([^";]+)"?/i.exec(res.headers?.["content-disposition"] || "")?.[1] || cadangan;
	const url = URL.createObjectURL(res.data);
	const a = document.createElement("a");
	a.href = url;
	a.download = nama;
	document.body.appendChild(a);
	a.click();
	a.remove();
	URL.revokeObjectURL(url);
};

const PanelLaporan = () => {
	const [dari, setDari] = useState(() => tglLokal(7));
	const [sampai, setSampai] = useState(() => tglLokal(1));
	const [sibuk, setSibuk] = useState(false);
	const [arsip, setArsip] = useState([]);

	useEffect(() => {
		api
			.get(`${API}/laporan/arsip`)
			.then((r) => setArsip(r.data?.data || []))
			.catch(() => setArsip([]));
	}, []);

	const unduh = async () => {
		setSibuk(true);
		try {
			const res = await api.get(`${API}/laporan`, { params: { dari, sampai }, responseType: "blob", timeout: 120000 });
			unduhBlob(res, `laporan-keamanan-${dari}_${sampai}.pdf`);
		} catch (e) {
			Swal.fire({ icon: "error", title: "Gagal", text: await pesanBlob(e) });
		} finally {
			setSibuk(false);
		}
	};

	const unduhArsip = async (nama) => {
		try {
			const res = await api.get(`${API}/laporan/arsip/${encodeURIComponent(nama)}`, { responseType: "blob", timeout: 120000 });
			unduhBlob(res, nama);
		} catch (e) {
			Swal.fire({ icon: "error", title: "Gagal", text: await pesanBlob(e) });
		}
	};

	return (
		<Card title="> laporan keamanan" subtitle="Ringkasan serangan dalam bentuk PDF" icon={FiDownload}>
			<div className="space-y-4 text-[12.5px]">
				<div className="flex flex-wrap items-end gap-2">
					<label className="text-slate-500">
						dari
						<input type="date" value={dari} max={sampai} onChange={(e) => setDari(e.target.value)} className="mt-0.5 block rounded border border-slate-300 bg-white px-2 py-1 text-slate-800" />
					</label>
					<label className="text-slate-500">
						sampai
						<input type="date" value={sampai} min={dari} onChange={(e) => setSampai(e.target.value)} className="mt-0.5 block rounded border border-slate-300 bg-white px-2 py-1 text-slate-800" />
					</label>
					<button onClick={unduh} disabled={sibuk || !dari || !sampai} className="inline-flex items-center gap-1 rounded bg-blue-600 px-2.5 py-1.5 text-xs font-bold text-white disabled:opacity-50">
						{sibuk ? <FiRefreshCw className="h-3.5 w-3.5 animate-spin" /> : <FiDownload className="h-3.5 w-3.5" />} Unduh PDF
					</button>
				</div>
				<div>
					<p className="mb-1 text-[11px] uppercase tracking-wider text-slate-500">arsip mingguan</p>
					{arsip.length === 0 ? (
						<p className="text-xs text-slate-500">Belum ada arsip. Laporan mingguan dibuat otomatis tiap Senin 07.00 WIB (bisa dimatikan di Pengaturan).</p>
					) : (
						<ul className="divide-y divide-slate-100">
							{arsip.map((a) => (
								<li key={a.nama} className="flex items-center justify-between gap-2 py-1.5">
									<span className="min-w-0 truncate font-mono text-[11.5px] text-slate-700" title={a.nama}>{a.nama}</span>
									<span className="shrink-0 text-[11px] text-slate-500">
										{Math.max(1, Math.round(a.ukuran / 1024))} KB · {a.dibuat ? new Date(a.dibuat).toLocaleDateString("id-ID") : "-"}
									</span>
									<button onClick={() => unduhArsip(a.nama)} className="kali-ikon shrink-0" title="Unduh">
										<FiDownload className="h-3.5 w-3.5" />
									</button>
								</li>
							))}
						</ul>
					)}
				</div>
			</div>
		</Card>
	);
};

/* ───────────────────────── Umpan langsung ───────────────────────── */

const UmpanLangsung = ({ onPilihIp, onBaru, onBaris }) => {
	const [baris, setBaris] = useState([]);
	const [jeda, setJeda] = useState(false);
	const idTerakhir = useRef(0);
	const barisBaru = useRef(new Set());
	const onBaruRef = useRef(onBaru);
	onBaruRef.current = onBaru;
	const onBarisRef = useRef(onBaris);
	onBarisRef.current = onBaris;

	useEffect(() => {
		onBarisRef.current?.(baris);
	}, [baris]);

	const muat = useCallback(async () => {
		if (jeda) return;
		try {
			const pertama = !idTerakhir.current;
			const res = await api.get(`${API}/events`, {
				params: { limit: 40, range: "24h", geo: "1", ...(pertama ? {} : { since_id: idTerakhir.current }) },
			});
			// Dua polling bisa bertumpuk (muat awal + interval); buang yang sudah
			// pernah diterima supaya kejadian tidak muncul/ditembakkan dua kali.
			const data = (res.data?.data || []).filter((e) => e.id > idTerakhir.current);
			if (!data.length) return;
			idTerakhir.current = Math.max(idTerakhir.current, ...data.map((e) => e.id));
			barisBaru.current = new Set(data.map((e) => e.id));
			setBaris((lama) => [...data, ...lama].slice(0, 120));
			// Muatan pertama = riwayat, bukan serangan baru — tidak ditembakkan.
			if (!pertama) onBaruRef.current?.([...data].reverse());
		} catch {
			/* umpan diam saja bila gagal; header halaman sudah menandai offline */
		}
	}, [jeda]);

	usePolling(muat, 3000, [jeda]);

	// Seperti tail -f: baris baru di bawah, layar ikut turun selama pengguna
	// tidak sedang menggulir ke atas membaca baris lama.
	const layar = useRef(null);
	const ikut = useRef(true);
	useEffect(() => {
		if (ikut.current && layar.current) layar.current.scrollTop = layar.current.scrollHeight;
	}, [baris]);

	return (
		<div className="kali-neon-kotak kali-kaca-bening flex h-full min-h-0 flex-col overflow-hidden" style={{ fontFamily: "var(--k-mono)" }}>
			<div className="flex items-center gap-2 border-b border-white/5 px-3 py-2">
				<span className="flex shrink-0 gap-1" aria-hidden="true">
					<i className="h-2 w-2 rounded-full bg-red-500/80" />
					<i className="h-2 w-2 rounded-full bg-amber-400/80" />
					<i className="h-2 w-2 rounded-full bg-emerald-500/80" />
				</span>
				<FiTerminal className="h-3 w-3 shrink-0 text-slate-500" />
				<span className="min-w-0 flex-1 truncate text-[10.5px] text-slate-500">root@dpmd-soc:/var/log/dpmd</span>
				<button
					onClick={() => setJeda((j) => !j)}
					className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ring-1 ${jeda ? "bg-amber-100 text-amber-700 ring-amber-200" : "text-emerald-600 ring-emerald-200"}`}
					title="Jeda/lanjutkan umpan langsung (tiap 3 detik)"
				>
					{jeda ? "❚❚ dijeda" : "● live"}
				</button>
			</div>
			<div
				ref={layar}
				onScroll={(e) => {
					const el = e.currentTarget;
					ikut.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
				}}
				className="min-h-0 flex-1 overflow-auto px-3 py-2 text-[11px] leading-[1.5]"
			>
				<p className="mb-1 text-slate-800">
					<span className="text-emerald-600">$</span> tail -f /var/log/dpmd/security
				</p>
				{!baris.length && <p className="text-slate-500">menunggu kejadian…</p>}
				{[...baris].reverse().map((e) => (
					<div key={e.id} className={`py-0.5 ${barisBaru.current.has(e.id) ? "kali-baru" : ""}`}>
						<p className="flex items-center gap-1.5 whitespace-nowrap">
							<span className="text-slate-500">{new Date(e.created_at).toLocaleTimeString("id-ID")}</span>
							<span className={`font-bold ${SEV_TEKS[e.severity]}`}>[{SEV_SINGKAT[e.severity] || "INFO"}]</span>
							<button onClick={() => onPilihIp(e.ip_address)} className="min-w-0 truncate text-blue-600 hover:underline">
								{e.ip_address}
							</button>
							<span className="shrink-0 text-slate-400">{e.geo?.cc || "··"}</span>
							{e.blocked && <span className="ml-auto shrink-0 text-red-600">DITOLAK</span>}
						</p>
						<p className="truncate pl-[1.2em] text-slate-700" title={`${e.label} ${e.method || ""} ${e.path || e.detail || ""}`}>
							<span className="text-slate-400">└</span> {e.label}{" "}
							<span className="text-slate-500">
								{e.method ? `${e.method} ` : ""}
								{e.path || e.detail}
							</span>
						</p>
					</div>
				))}
				{!jeda && <span className="inline-block h-3 w-1.5 animate-pulse bg-emerald-500 align-middle" aria-hidden="true" />}
			</div>
		</div>
	);
};

/* ───────────────────────── Top targets ───────────────────────── */

const SEV_SINGKAT = { critical: "CRIT", high: "HIGH", medium: "MED", low: "LOW" };
const BAR_SEV = { critical: "bg-red-500 shadow-[0_0_8px_rgba(239,68,68,.8)]", high: "bg-orange-500", medium: "bg-amber-400", low: "bg-slate-400" };

/** Panel kiri peta: IP paling berbahaya pada rentang ini. Klik untuk intel & blokir. */
const PanelTarget = ({ attackers, pilihIp, onPilih }) => {
	const daftar = attackers.slice(0, 25);
	const maks = Math.max(1, ...daftar.map((a) => a.n));
	return (
		<div className="kali-neon-kotak kali-kaca-bening flex h-full min-h-0 flex-col overflow-hidden">
			<div className="flex items-center justify-between gap-2 border-b border-white/5 px-3 py-2">
				<p className="kali-hud-label flex items-center gap-1.5">
					<FiCrosshair className="h-3 w-3 text-red-600" /> Top targets
				</p>
				<span className="text-[10px] text-slate-500">{formatAngka(attackers.length)} IP</span>
			</div>
			<ol className="min-h-0 flex-1 overflow-auto py-1">
				{!daftar.length && <li className="px-3 py-6 text-center text-[11px] text-slate-500">Tidak ada penyerang. Sistem bersih.</li>}
				{daftar.map((a, i) => {
					const ditolak = a.blocked || a.negara_diblokir;
					return (
						<li key={a.ip}>
							<button
								onClick={() => onPilih(a)}
								title="Intel & blokir"
								className={`block w-full px-3 py-1.5 text-left hover:bg-slate-50 ${pilihIp === a.ip ? "bg-slate-50 ring-1 ring-inset ring-cyan-500/40" : ""}`}
							>
								<span className="flex items-center gap-2 text-[11.5px]">
									<span className="w-5 shrink-0 tabular-nums text-slate-400">{String(i + 1).padStart(2, "0")}</span>
									<span
										className={`min-w-0 flex-1 truncate ${ditolak ? "text-slate-500 line-through" : "text-slate-900"}`}
										style={{ fontFamily: "var(--k-mono)" }}
									>
										{a.ip}
									</span>
									<span className="shrink-0 text-[10.5px] text-slate-500">{a.geo?.cc || (a.private ? "LAN" : "··")}</span>
									<span className={`w-10 shrink-0 text-right font-bold tabular-nums ${ditolak ? "text-slate-500" : SEV_TEKS[a.severity] || "text-slate-700"}`}>
										{formatAngka(a.n)}
									</span>
								</span>
								<span className="block truncate pl-7 text-[10px] text-slate-500">
									{a.blocked ? "diblokir · " : a.negara_diblokir ? "negara diblokir · " : ""}
									{a.types.join(", ")}
								</span>
								<span className="ml-7 mt-1 block h-[2px] bg-slate-100">
									<span className={`block h-full ${ditolak ? "bg-slate-400" : BAR_SEV[a.severity] || "bg-amber-400"}`} style={{ width: `${(a.n / maks) * 100}%` }} />
								</span>
							</button>
						</li>
					);
				})}
			</ol>
		</div>
	);
};

/* ───────────────────────── Replay forensik ───────────────────────── */

// Durasi putar: seluruh rentang (sehari sampai setahun) dimampatkan ke sini.
const LAJU = [
	{ v: 10, l: "10 dtk" },
	{ v: 15, l: "15 dtk" },
	{ v: 30, l: "30 dtk" },
	{ v: 60, l: "1 mnt" },
];

const namaNegara = (() => {
	try {
		const dn = new Intl.DisplayNames(["id"], { type: "region" });
		return (cc) => (/^[A-Z]{2}$/i.test(cc || "") ? dn.of(String(cc).toUpperCase()) : "Tidak diketahui");
	} catch {
		return (cc) => cc || "Tidak diketahui";
	}
})();

const waktuPenuh = (t) => {
	const d = new Date(t);
	return `${d.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" })} ${d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}`;
};

/**
 * Replay: memutar ulang kejadian ber-lokasi dalam satu rentang waktu sebagai
 * time-lapse untuk presentasi forensik. Seluruh rentang dimampatkan menjadi
 * `durasi` detik; tiap kejadian ditembakkan ke peta saat kursor waktu
 * melewatinya dan meninggalkan busur jejak, sehingga di akhir replay peta
 * memperlihatkan rekap seluruh serangan.
 */
const useReplay = (globe, onTembak) => {
	const [data, setData] = useState(null);
	const [pos, setPos] = useState(0);
	const [main, setMain] = useState(false);
	const [durasi, setDurasi] = useState(15);
	const [memuat, setMemuat] = useState(false);
	const posRef = useRef(0);
	const idxRef = useRef(0);
	const onTembakRef = useRef(onTembak);
	onTembakRef.current = onTembak;

	/** Muat rentang lalu langsung putar. Mengembalikan true bila replay dimulai. */
	const mulai = async ({ awal, akhir, judul }) => {
		setMemuat(true);
		try {
			const res = await api.get(`${API}/timeline`, { params: { dari: awal.toISOString(), sampai: akhir.toISOString() } });
			const d = res.data?.data;
			if (!d?.rekap?.n) {
				Swal.fire({ icon: "info", title: "Tidak ada serangan", text: `Tidak ada kejadian keamanan pada ${judul}.` });
				return false;
			}
			const a = Date.parse(d.dari);
			const isi = { ...d, judul, awal: a, akhir: Math.max(Date.parse(d.sampai), a + 60000) };
			globe.current?.aturJejak([]);
			posRef.current = a;
			idxRef.current = 0;
			setData(isi);
			setPos(a);
			setMain(true);
			return true;
		} catch (e) {
			gagal(e);
			return false;
		} finally {
			setMemuat(false);
		}
	};

	const geser = (t) => {
		if (!data) return;
		posRef.current = t;
		// Lompat tanpa menembakkan kejadian yang dilewati; jejaknya disusun ulang.
		idxRef.current = data.events.findIndex((e) => e.t > t);
		if (idxRef.current < 0) idxRef.current = data.events.length;
		globe.current?.aturJejak(data.events.slice(0, idxRef.current));
		setPos(t);
	};

	const keluar = () => {
		setMain(false);
		setData(null);
		globe.current?.aturJejak([]);
	};

	useEffect(() => {
		if (!main || !data) return undefined;
		let raf = 0;
		let lalu = performance.now();
		let render = 0;
		const laju = (data.akhir - data.awal) / durasi; // ms data per detik nyata
		const langkah = (kini) => {
			const dt = Math.min(0.1, (kini - lalu) / 1000);
			lalu = kini;
			posRef.current += dt * laju;
			let tembak = 0;
			while (idxRef.current < data.events.length && data.events[idxRef.current].t <= posRef.current) {
				const e = data.events[idxRef.current];
				// Semua kejadian masuk jejak; animasi tembakan maks 20 per frame
				// supaya lonjakan serangan tetap terbaca.
				globe.current?.jejak(e);
				if (tembak < 20) {
					globe.current?.strike({ lat: e.lat, lon: e.lon, sev: e.sev });
					onTembakRef.current?.(e);
				}
				tembak += 1;
				idxRef.current += 1;
			}
			if (posRef.current >= data.akhir) {
				posRef.current = data.akhir;
				setPos(data.akhir);
				setMain(false);
				return;
			}
			if (kini - render > 100) {
				render = kini;
				setPos(posRef.current);
			}
			raf = requestAnimationFrame(langkah);
		};
		raf = requestAnimationFrame(langkah);
		return () => cancelAnimationFrame(raf);
	}, [main, data, durasi, globe]);

	const terjadi = data ? data.events.filter((e) => e.t <= pos).length : 0;
	return { data, pos, main, setMain, durasi, setDurasi, memuat, mulai, geser, keluar, terjadi, ulang: () => geser(data?.awal || 0) };
};

const ChipPilih = ({ aktif, onClick, children }) => (
	<button type="button" onClick={onClick} aria-pressed={aktif} className={`px-1.5 py-0.5 ${aktif ? "bg-slate-900 text-white" : "text-slate-600 hover:text-slate-900"}`}>
		{children}
	</button>
);

/** Pemilih rentang replay: per hari/minggu/bulan/tahun atau dari–sampai. */
const PanelReplay = ({ r, onTutup }) => {
	const [periode, setPeriode] = useState("hari");
	const [acuan, setAcuan] = useState(() => keTanggal(new Date()));
	const [dari, setDari] = useState(() => keWaktu(new Date(Date.now() - 24 * 3600 * 1000)));
	const [sampai, setSampai] = useState(() => keWaktu(new Date()));
	const [info, setInfo] = useState(null);

	// Batas data yang masih tersimpan (retensi), supaya rentang lama tidak
	// tampak "aman" padahal datanya sudah terhapus.
	useEffect(() => {
		let batal = false;
		api
			.get(`${API}/timeline`, { params: { range: "1h" } })
			.then((res) => !batal && setInfo(res.data?.data || null))
			.catch(() => {});
		return () => {
			batal = true;
		};
	}, []);

	const rentang = periode === "kustom" ? { awal: new Date(dari), akhir: new Date(sampai) } : rentangPeriode(periode, acuan);
	const salah = galatRentang(rentang);
	const sejak = info?.tersedia_sejak ? new Date(info.tersedia_sejak) : null;
	const sebelumData = !salah && sejak && rentang.awal < sejak;
	const kolom = "w-full border border-slate-300 bg-white px-2 py-1 text-[12px] text-slate-900";

	const putar = async () => {
		if (salah) return;
		const ok = await r.mulai({ ...rentang, judul: judulRentang(periode, rentang.awal, rentang.akhir) });
		if (ok) onTutup();
	};

	return (
		<div className="relative z-[6] flex justify-center px-3 pt-3">
			<div className="w-full max-w-3xl rounded-lg border border-red-200 bg-black/50 px-3 py-2.5 text-[11.5px]">
				<div className="flex items-center justify-between gap-3">
					<span className="font-bold tracking-widest text-red-600">● REPLAY FORENSIK</span>
					<button onClick={onTutup} className="kali-ikon" title="Tutup">
						<FiX className="h-3.5 w-3.5" />
					</button>
				</div>

				<div className="mt-2 flex flex-wrap items-center gap-1.5">
					<span className="text-slate-500">rentang:</span>
					{PERIODE.map((p) => (
						<ChipPilih key={p.v} aktif={periode === p.v} onClick={() => setPeriode(p.v)}>
							{p.l}
						</ChipPilih>
					))}
				</div>

				{periode === "kustom" ? (
					<div className="mt-2 grid grid-cols-2 gap-2">
						<label className="block">
							<span className="text-slate-500">dari</span>
							<input type="datetime-local" value={dari} max={sampai} onChange={(e) => setDari(e.target.value)} className={kolom} />
						</label>
						<label className="block">
							<span className="text-slate-500">sampai</span>
							<input type="datetime-local" value={sampai} min={dari} onChange={(e) => setSampai(e.target.value)} className={kolom} />
						</label>
					</div>
				) : (
					<label className="mt-2 block">
						<span className="text-slate-500">{periode === "hari" ? "tanggal" : `tanggal mana pun di ${PERIODE.find((p) => p.v === periode).l.toLowerCase()} itu`}</span>
						<input type="date" value={acuan} max={keTanggal(new Date())} onChange={(e) => e.target.value && setAcuan(e.target.value)} className={kolom} />
					</label>
				)}

				<p className={`mt-2 font-semibold ${salah ? "text-red-600" : "text-slate-900"}`}>
					{salah || judulRentang(periode, rentang.awal, rentang.akhir)}
				</p>
				{!salah && periode !== "kustom" && (
					<p className="text-slate-500">
						{waktuPenuh(rentang.awal)} → {rentang.akhir > new Date() ? "sekarang" : waktuPenuh(rentang.akhir)}
					</p>
				)}
				{sejak && (
					<p className={`mt-1 ${sebelumData ? "text-amber-600" : "text-slate-500"}`}>
						Data tersimpan sejak {waktuPenuh(sejak)} (retensi {info.retensi_hari} hari).
						{sebelumData && " Bagian rentang sebelum itu sudah terhapus. Naikkan retensi di Pengaturan → Keamanan untuk menyimpan lebih lama."}
					</p>
				)}

				<div className="mt-2 flex flex-wrap items-center gap-1.5">
					<span className="text-slate-500">durasi putar:</span>
					{LAJU.map((l) => (
						<ChipPilih key={l.v} aktif={r.durasi === l.v} onClick={() => r.setDurasi(l.v)}>
							{l.l}
						</ChipPilih>
					))}
					<button
						onClick={putar}
						disabled={!!salah || r.memuat}
						className="ml-auto inline-flex items-center gap-1 rounded-md bg-red-600 px-3 py-1 text-[11px] font-bold text-white ring-1 ring-red-500 disabled:opacity-40"
					>
						<FiPlay className="h-3 w-3" /> {r.memuat ? "memuat…" : "PUTAR"}
					</button>
				</div>
			</div>
		</div>
	);
};

/** Rekap seluruh kejadian pada rentang replay; angkanya dari server, bukan dari sampel animasi. */
const RekapReplay = ({ d }) => {
	const k = d.rekap;
	const angka = [
		{ l: "Kejadian", v: k.n, w: "text-slate-900" },
		{ l: "IP sumber", v: k.ip, w: "text-cyan-600" },
		{ l: "Kritis + tinggi", v: k.critical + k.high, w: k.critical + k.high ? "text-red-600" : "text-slate-900" },
	];
	return (
		<div className="mt-2 border-t border-slate-200 pt-2 text-[11.5px]">
			<p className="kali-hud-label mb-1.5">Rekap forensik</p>
			<div className="grid grid-cols-3 gap-2">
				{angka.map((a) => (
					<div key={a.l} className="kali-kpi px-2 py-1.5">
						<p className="kali-hud-label">{a.l}</p>
						<p className={`kali-display text-lg font-bold tabular-nums ${a.w}`}>{formatAngka(a.v)}</p>
					</div>
				))}
			</div>
			<p className="mt-1.5 text-slate-500">
				<b className="text-red-600">{formatAngka(k.critical)}</b> kritis · <b className="text-orange-600">{formatAngka(k.high)}</b> tinggi ·{" "}
				<b className="text-amber-600">{formatAngka(k.medium)}</b> sedang · {formatAngka(k.low)} rendah
			</p>
			<div className="mt-1.5 grid grid-cols-2 gap-3">
				<div>
					<p className="mb-0.5 text-slate-500">Negara asal teratas</p>
					{k.negara.slice(0, 5).map((n) => (
						<p key={n.cc} className="flex justify-between gap-2">
							<span className="truncate text-slate-800">
								<b>{n.cc}</b> {namaNegara(n.cc)}
							</span>
							<span className="shrink-0 tabular-nums text-slate-500">
								{formatAngka(n.n)} · {n.ip} IP
							</span>
						</p>
					))}
				</div>
				<div>
					<p className="mb-0.5 text-slate-500">Jenis serangan teratas</p>
					{k.jenis.slice(0, 5).map((j) => (
						<p key={j.type} className="flex justify-between gap-2">
							<span className="truncate text-slate-800">{j.label}</span>
							<span className="shrink-0 tabular-nums text-slate-500">{formatAngka(j.n)}</span>
						</p>
					))}
				</div>
			</div>
			{(k.berlokasi < k.n || d.sampel) && (
				<p className="mt-1.5 text-[10.5px] leading-snug text-slate-500">
					{k.berlokasi < k.n && `${formatAngka(k.n - k.berlokasi)} kejadian dari IP yang lokasinya belum diketahui tidak tampil di peta. `}
					{d.sampel &&
						`Animasi memakai ${formatAngka(d.sampel.diambil)} dari ${formatAngka(d.sampel.total)} kejadian ber-lokasi (semua yang kritis ikut); angka rekap tetap dari seluruh data.`}
				</p>
			)}
		</div>
	);
};

const OverlayReplay = ({ r }) => {
	const d = r.data;
	const persen = ((r.pos - d.awal) / (d.akhir - d.awal)) * 100;
	const selesai = r.pos >= d.akhir && !r.main;
	return (
		// Di bawah peta (bukan menimpanya) supaya busur replay tidak tertutup dan peta tidak terdorong turun.
		<div className="relative z-[6] flex justify-center px-3 pt-3">
			<div className="w-full max-w-3xl rounded-lg border border-red-200 bg-black/50 px-3 py-2">
				<div className="flex items-center justify-between gap-3 text-[11.5px]">
					<span className="min-w-0 truncate font-bold tracking-widest text-red-600" title={d.judul}>
						● REPLAY <span className="font-normal tracking-normal text-slate-600">{d.judul}</span>
					</span>
					<span className="shrink-0 text-base font-bold tabular-nums text-slate-900">{waktuPenuh(r.pos)}</span>
					<span className="shrink-0 text-slate-500">
						{formatAngka(r.terjadi)}/{formatAngka(d.events.length)}
					</span>
				</div>
				<input
					type="range"
					min={d.awal}
					max={d.akhir}
					value={r.pos}
					onChange={(e) => r.geser(Number(e.target.value))}
					className="mt-1.5 w-full accent-[#ef4444]"
					aria-label="Posisi waktu replay"
				/>
				<div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
					<button onClick={() => (r.pos >= d.akhir ? (r.ulang(), r.setMain(true)) : r.setMain(!r.main))} className="border border-slate-300 px-2 py-0.5 text-slate-800 hover:border-slate-900">
						{r.main ? "❚❚ jeda" : r.pos >= d.akhir ? "↺ ulang" : "▶ putar"}
					</button>
					<span className="ml-1 text-slate-500">durasi:</span>
					{LAJU.map((l) => (
						<ChipPilih key={l.v} aktif={r.durasi === l.v} onClick={() => r.setDurasi(l.v)}>
							{l.l}
						</ChipPilih>
					))}
					<span className="ml-auto text-slate-500">{Math.round(persen)}%</span>
					<button onClick={r.keluar} className="border border-red-200 px-2 py-0.5 text-red-600 hover:bg-red-50">
						✕ keluar
					</button>
				</div>
				{selesai && <RekapReplay d={d} />}
			</div>
		</div>
	);
};

/* ───────────────────────── Tab ───────────────────────── */

/** Grafik mini laju serangan: 30 batang × 10 dtk (5 menit). Menyala merah saat lonjakan. */
const GrafikLaju = ({ live }) => {
	const kini = Date.now();
	const bin = Array(30).fill(0);
	for (const t of live) {
		const i = 29 - Math.floor((kini - t) / 10000);
		if (i >= 0 && i < 30) bin[i] += 1;
	}
	const maks = Math.max(1, ...bin);
	const rata = bin.slice(0, 29).reduce((s, v) => s + v, 0) / 29;
	const lonjak = bin[29] >= Math.max(4, rata * 3);
	const titik = bin.map((v, i) => `${i * 4},${(21 - (v / maks) * 19).toFixed(1)}`).join(" ");
	const warna = lonjak ? "#f87171" : "#22d3ee";
	return (
		<span
			className={`mt-1 inline-flex items-center gap-1.5 rounded px-1 ${lonjak ? "animate-pulse ring-1 ring-red-500 shadow-[0_0_12px_rgba(239,68,68,.6)]" : ""}`}
			title="Laju serangan 5 menit terakhir (per 10 detik)"
		>
			<svg width="120" height="22" viewBox="0 0 120 22" className="block">
				<polygon points={`0,22 ${titik} 116,22`} fill={warna} fillOpacity="0.18" />
				<polyline points={titik} fill="none" stroke={warna} strokeWidth="1.5" strokeLinejoin="round" />
			</svg>
			{lonjak ? <b className="text-[9.5px] text-red-600">LONJAKAN</b> : <span className="text-[9.5px] text-slate-500">{(live.length / 5).toFixed(1)}/mnt</span>}
		</span>
	);
};

/** Tombol opsi kecil di bar atas globe (busur, pengunjung, putar, alarm). */
const ChipOpsi = ({ aktif, onClick, children, judul }) => (
	<button
		type="button"
		onClick={onClick}
		title={judul}
		aria-pressed={aktif}
		className={`px-2 py-1 text-[10.5px] font-bold uppercase tracking-wider ring-1 transition ${
			aktif ? "bg-emerald-100 text-emerald-700 ring-emerald-500" : "bg-black/60 text-slate-500 ring-slate-300 hover:text-slate-800"
		}`}
	>
		{children}
	</button>
);

// Selisih terhadap periode lalu: teks + kelas warna (naik = buruk = merah).
const selisih = (kini, lalu) => {
	if (!lalu) return kini > 0 ? { teks: "baru · periode lalu 0", kelas: "text-red-600" } : { teks: "= sama dengan periode lalu", kelas: "text-slate-500" };
	const pct = Math.round(((kini - lalu) / lalu) * 100);
	if (pct > 0) return { teks: `▲ ${pct}% vs periode lalu`, kelas: "text-red-600" };
	if (pct < 0) return { teks: `▼ ${-pct}% vs periode lalu`, kelas: "text-emerald-600" };
	return { teks: "= sama dengan periode lalu", kelas: "text-slate-500" };
};

// Lencana ringkas tren per negara; null bila tidak ada data pembanding.
const LencanaTren = ({ kini, lalu }) => {
	if (lalu == null) return null;
	if (!lalu) return kini > 0 ? <span className="ml-1 text-[10px] font-bold text-red-600">baru</span> : null;
	const pct = Math.round(((kini - lalu) / lalu) * 100);
	if (!pct) return null;
	return <span className={`ml-1 text-[10px] font-bold ${pct > 0 ? "text-red-600" : "text-emerald-600"}`}>{pct > 0 ? `▲${pct}%` : `▼${-pct}%`}</span>;
};

const WARNA_TITIK = { critical: "bg-red-500", high: "bg-orange-500" };

// Kotak cari: IP / negara / kota / ISP; memilih hasil menerbangkan peta ke sana.
const CariPeta = ({ attackers, countries, onPilihIp, onPilihNegara }) => {
	const [q, setQ] = useState("");
	const [sor, setSor] = useState(0);
	const ref = useRef(null);

	useEffect(() => {
		const h = (e) => {
			const t = e.target;
			if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
			if (t?.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t?.tagName || "")) return;
			e.preventDefault();
			ref.current?.focus();
		};
		window.addEventListener("keydown", h);
		return () => window.removeEventListener("keydown", h);
	}, []);

	const hasil = useMemo(() => {
		const kata = q.trim().toLowerCase();
		if (kata.length < 2) return [];
		const Q = kata.toUpperCase();
		const neg = (countries || [])
			.filter((c) => /^[A-Z]{2}$/.test(c.cc) && (c.cc === Q || namaNegara(c.cc).toLowerCase().includes(kata) || (c.country || "").toLowerCase().includes(kata)))
			.slice(0, 3)
			.map((c) => ({ tipe: "negara", c }));
		const peny = (attackers || [])
			.filter((a) => {
				const g = a.geo || {};
				return [a.ip, g.city, g.country, g.isp, g.asn].some((v) => String(v ?? "").toLowerCase().includes(kata));
			})
			.sort((x, y) => y.n - x.n)
			.slice(0, 8 - neg.length)
			.map((a) => ({ tipe: "ip", a }));
		return [...neg, ...peny];
	}, [q, attackers, countries]);

	const pilih = (h) => {
		if (!h) return;
		if (h.tipe === "negara") onPilihNegara(h.c.cc);
		else onPilihIp(h.a);
		setQ("");
		ref.current?.blur();
	};

	const onKey = (e) => {
		if (e.key === "ArrowDown") {
			e.preventDefault();
			setSor((i) => Math.min(i + 1, hasil.length - 1));
		} else if (e.key === "ArrowUp") {
			e.preventDefault();
			setSor((i) => Math.max(i - 1, 0));
		} else if (e.key === "Enter") pilih(hasil[sor] || hasil[0]);
		else if (e.key === "Escape") {
			setQ("");
			ref.current?.blur();
		}
	};

	return (
		<div className="absolute left-1/2 top-3 z-30 w-[min(320px,60%)] -translate-x-1/2">
			<div className="relative">
				<FiSearch className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
				<input
					ref={ref}
					value={q}
					onChange={(e) => {
						setQ(e.target.value);
						setSor(0);
					}}
					onKeyDown={onKey}
					aria-label="Cari di peta"
					placeholder="cari IP, negara, kota, ISP… ( / )"
					className="w-full rounded-md border border-cyan-500/30 bg-[#0b1220]/85 py-1.5 pl-8 pr-2 text-[12px] text-slate-100 placeholder:text-slate-500 outline-none backdrop-blur focus:border-cyan-400"
				/>
			</div>
			{q.trim().length >= 2 && (
				<ul className="mt-1 overflow-hidden rounded-md border border-[#334062] bg-[#0c111d]/95 text-[11.5px] text-[#dde2ec]">
					{!hasil.length && <li className="px-3 py-2 text-slate-500">tidak ada yang cocok</li>}
					{hasil.map((h, i) => (
						<li key={h.tipe === "negara" ? `n-${h.c.cc}` : h.a.ip}>
							<button
								type="button"
								onMouseDown={(e) => e.preventDefault()}
								onClick={() => pilih(h)}
								className={`flex w-full items-center gap-2 px-3 py-1.5 text-left ${i === sor ? "bg-cyan-500/15" : ""}`}
							>
								{h.tipe === "negara" ? (
									<>
										<span className="text-[9px] font-bold tracking-wider text-cyan-400">NEGARA</span>
										<span className="min-w-0 flex-1 truncate">
											{namaNegara(h.c.cc)} <span className="text-slate-500">{h.c.cc}</span>
										</span>
										<span className="shrink-0 text-slate-500">{formatAngka(h.c.events)} kejadian</span>
									</>
								) : (
									<>
										<span className={`h-2 w-2 shrink-0 rounded-full ${WARNA_TITIK[h.a.severity] || "bg-amber-400"}`} />
										<span className="font-mono">{h.a.ip}</span>
										<span className="min-w-0 flex-1 truncate text-slate-500">{[h.a.geo?.cc, h.a.geo?.city].filter(Boolean).join(" · ")}</span>
										<span className="shrink-0 text-slate-500">{formatAngka(h.a.n)} kejadian</span>
									</>
								)}
							</button>
						</li>
					))}
				</ul>
			)}
		</div>
	);
};

const fmtWaktu = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false });

// Sikat waktu: seret di histogram untuk memilih jendela waktu; klik = reset.
const SikatWaktu = ({ histogram, jendela, onPilih }) => {
	const [sel, setSel] = useState(null);
	const awal = useRef(null);
	const moved = useRef(false);
	const n = histogram?.n;
	if (!n?.length) return null;
	const N = n.length;
	const ms = histogram.ember_detik * 1000;
	const t0 = Date.parse(histogram.sampai) - N * ms;
	const normal = histogram.normal || null;
	const anomali = histogram.anomali || [];
	const maks = Math.max(1, ...n, ...(normal || []));
	const serius = histogram.serius || [];

	const indeks = (e) => {
		const r = e.currentTarget.getBoundingClientRect();
		return Math.max(0, Math.min(N - 1, Math.floor(((e.clientX - r.left) / Math.max(1, r.width)) * N)));
	};
	// Seleksi tampak: sedang diseret, atau diturunkan dari jendela aktif.
	let tampak = sel;
	if (!tampak && jendela?.dari && jendela?.sampai) {
		const a = Math.max(0, Math.round((Date.parse(jendela.dari) - t0) / ms));
		const b = Math.min(N - 1, Math.round((Date.parse(jendela.sampai) - t0) / ms) - 1);
		if (b >= a) tampak = { a, b };
	}
	const jumlah = tampak ? n.slice(tampak.a, tampak.b + 1).reduce((t, v) => t + v, 0) : 0;
	const fmt = (t) => fmtWaktu.format(new Date(t));

	return (
		<div className="kali-kpi px-3 py-2">
			<svg
				viewBox={`0 0 ${N} 40`}
				preserveAspectRatio="none"
				className="block h-10 w-full cursor-crosshair touch-none select-none"
				onPointerDown={(e) => {
					e.currentTarget.setPointerCapture(e.pointerId);
					awal.current = indeks(e);
					moved.current = false;
					setSel({ a: awal.current, b: awal.current });
				}}
				onPointerMove={(e) => {
					if (awal.current == null) return;
					const i = indeks(e);
					if (i !== awal.current) moved.current = true;
					setSel({ a: Math.min(awal.current, i), b: Math.max(awal.current, i) });
				}}
				onPointerUp={(e) => {
					if (awal.current == null) return;
					const i = indeks(e);
					const a = Math.min(awal.current, i);
					const b = Math.max(awal.current, i);
					awal.current = null;
					setSel(null);
					if (moved.current && b - a >= 1) onPilih({ dari: new Date(t0 + a * ms).toISOString(), sampai: new Date(t0 + (b + 1) * ms).toISOString() });
					else onPilih(null);
				}}
			>
				{n.map((v, j) => {
					const h = (v / maks) * 38;
					const hs = Math.min(h, ((serius[j] || 0) / maks) * 38);
					return (
						<g key={j}>
							<rect x={j + 0.1} y={40 - h} width={0.8} height={h} fill="rgba(100,116,139,.45)" />
							{hs > 0 && <rect x={j + 0.1} y={40 - hs} width={0.8} height={hs} fill="rgba(239,68,68,.8)" />}
						</g>
					);
				})}
				{normal && (
					<polyline points={normal.map((v, j) => `${j + 0.5},${40 - (v / maks) * 38}`).join(" ")} stroke="rgba(250,204,21,.9)" strokeWidth={1} vectorEffect="non-scaling-stroke" strokeDasharray="3 2" fill="none" />
				)}
				{anomali.map((j) => (
					<polygon key={`a${j}`} points={`${j + 0.1},0 ${j + 0.9},0 ${j + 0.5},5`} fill="rgba(239,68,68,.95)">
						<title>{`Lonjakan: ${n[j]} vs normal ${normal?.[j]}`}</title>
					</polygon>
				))}
				{tampak && <rect x={tampak.a} y={0} width={tampak.b - tampak.a + 1} height={40} fill="rgba(34,211,238,.15)" stroke="rgba(34,211,238,.8)" strokeWidth={1} vectorEffect="non-scaling-stroke" />}
			</svg>
			<div className="flex justify-between text-[9.5px] text-slate-500">
				<span>{fmt(t0)}</span>
				<span>{fmt(t0 + N * ms)}</span>
			</div>
			{normal && (
				<p className="mt-0.5 text-[10px]">
					<span className="text-amber-600">— normal (rata-rata periode sebelumnya)</span>
					{anomali.length > 0 && <span className="ml-2 text-red-600">⚠ {anomali.length} lonjakan di atas normal</span>}
				</p>
			)}
			<p className="mt-0.5 text-[10.5px] text-slate-500">
				{jendela?.dari && jendela?.sampai ? (
					<>
						{fmt(Date.parse(jendela.dari))} – {fmt(Date.parse(jendela.sampai))} WIB · {formatAngka(jumlah)} kejadian{" "}
						<button type="button" onClick={() => onPilih(null)} className="text-cyan-700 underline">
							reset
						</button>
					</>
				) : (
					"Sikat waktu — seret di grafik untuk memilih jendela waktu"
				)}
			</p>
		</div>
	);
};

const ThreatMapTab = () => {
	const [rentang, setRentang] = useState("24h");
	const [data, setData] = useState(null);
	const [ringkas, setRingkas] = useState(null);
	const [galat, setGalat] = useState(null);
	const [pilih, setPilih] = useState(null);
	const [jendela, setJendela] = useState(null); // { dari, sampai } dari sikat waktu
	const [sorotKampanye, setSorotKampanye] = useState(null);
	const [panelReplay, setPanelReplay] = useState(false);
	const [opsi, setOpsi] = useState({ arcs: true, visitors: true, rotate: true, alarm: true, warnaJenis: false, padat: true, banding: false, tren: true, konstelasi: true, tiang: true, malam: true, jejak: false });
	const [dalam, setDalam] = useState(false); // tampilan "di dalam DPMD"
	const [catatan, setCatatan] = useState([]);
	const [kapsi, setKapsi] = useState(null); // langkah rantai yang sedang diputar
	const timerRantai = useRef([]);
	const [sembunyiJenis, setSembunyiJenis] = useState(() => new Set());
	const [tv, setTv] = useState(false);
	const panggungRef = useRef(null);
	const intelRef = useRef(null);
	const tvRef = useRef(tv);
	tvRef.current = tv;
	const tvSebelumnya = useRef(false);
	const turRef = useRef({ i: 0 });
	const daftarTurRef = useRef([]);
	const [live, setLive] = useState([]); // waktu tiba kejadian langsung (5 menit terakhir)
	const [terbaru, setTerbaru] = useState([]); // baris umpan langsung untuk HUD & ticker
	const globe = useRef(null);
	const opsiRef = useRef(opsi);
	opsiRef.current = opsi;

	const replay = useReplay(globe, (e) => {
		if (opsiRef.current.alarm) suara.serangan(e.sev);
	});
	const replayAktif = !!replay.data;
	// Replay untuk presentasi: globe diam, sedikit miring ke barat laut server,
	// supaya busur dari Asia dan Eropa terlihat melengkung dan berkumpul ke sana.
	useEffect(() => {
		if (replayAktif && data?.server) globe.current?.focus(data.server.lat + 20, data.server.lon - 30);
	}, [replayAktif, data?.server]);
	const sim = useSimulasi(globe, opsiRef);
	// Simulasi: globe diam menghadap DPMD supaya semua serangan terlihat menghunjam ke sana.
	useEffect(() => {
		if (sim.terlihat && data?.server) globe.current?.focus(data.server.lat, data.server.lon);
	}, [sim.terlihat, data?.server]);
	// Peta menyesuaikan layar (juga saat layar penuh): sisa tinggi setelah bar atas, pita KPI & ticker.
	const ukurGlobe = (modeTv) =>
		typeof window === "undefined"
			? 600
			: window.innerWidth < 640
				? 380
				: Math.round(modeTv ? Math.max(480, window.innerHeight - 250) : Math.min(760, Math.max(480, window.innerHeight - 340)));
	const [tinggiGlobe, setTinggiGlobe] = useState(() => ukurGlobe(false));
	useEffect(() => {
		const ukur = () => setTinggiGlobe(ukurGlobe(tvRef.current));
		window.addEventListener("resize", ukur);
		return () => window.removeEventListener("resize", ukur);
	}, []);
	useEffect(() => {
		setTinggiGlobe(ukurGlobe(tv));
	}, [tv]);

	// Mode TV: panggung layar penuh; keluar lewat Esc ikut mematikan mode.
	const alihTv = () => {
		if (tv) {
			if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
			setTv(false);
			suara.layar(false);
		} else {
			panggungRef.current?.requestFullscreen?.().catch(() => {});
			setTv(true);
			suara.layar(true);
		}
	};
	useEffect(() => {
		const ubah = () => {
			if (!document.fullscreenElement) setTv(false);
		};
		document.addEventListener("fullscreenchange", ubah);
		return () => document.removeEventListener("fullscreenchange", ubah);
	}, []);
	// Keluar dari mode TV: lepas pilihan tur (bukan saat mount).
	useEffect(() => {
		if (tvSebelumnya.current && !tv) setPilih(null);
		tvSebelumnya.current = tv;
	}, [tv]);
	if (data) {
		daftarTurRef.current = [...data.attackers]
			.filter((a) => a.geo && a.geo.lat !== null && !a.blocked && !a.negara_diblokir)
			.sort((x, y) => y.n - x.n)
			.slice(0, 6);
	}
	// Tur otomatis: bergilir ke penyerang teratas, diselingi tampilan globe.
	useEffect(() => {
		if (!tv || replayAktif || sim.terlihat) return;
		const langkah = () => {
			const daftar = daftarTurRef.current;
			if (!daftar.length) return;
			const i = turRef.current.i;
			if (i === 0) setPilih(null);
			else setPilih({ ...daftar[i - 1], jenis: "attacker" });
		};
		turRef.current.i = 1;
		langkah();
		const id = setInterval(() => {
			turRef.current.i = (turRef.current.i + 1) % (daftarTurRef.current.length + 1);
			langkah();
		}, 8000);
		return () => clearInterval(id);
	}, [tv, replayAktif, sim.terlihat]);

	// Kejadian baru dari umpan → tembakkan ke peta (berjeda supaya terbaca).
	const tembakLangsung = useCallback(
		(daftar) => {
			const kini = Date.now();
			setLive((l) => [...l.filter((t) => kini - t < 300000), ...daftar.map(() => kini)]);
			if (replayAktif || sim.aktif) return;
			daftar.slice(-25).forEach((e, i) => {
				setTimeout(() => {
					globe.current?.strike({ lat: e.geo?.lat, lon: e.geo?.lon, sev: e.severity });
					if (opsiRef.current.alarm) suara.serangan(e.severity);
				}, i * 220);
			});
		},
		[replayAktif, sim.aktif],
	);

	useEffect(() => {
		const id = setInterval(() => setLive((l) => l.filter((t) => Date.now() - t < 300000)), 5000);
		return () => clearInterval(id);
	}, []);

	const muat = useCallback(async () => {
		try {
			const [a, b, c] = await Promise.all([
				api.get(`${API}/geo`, { params: { range: rentang, ...(jendela || {}) } }),
				api.get(`${API}/summary`, { params: { range: "1h" } }),
				api.get(`${API}/catatan`).catch(() => null),
			]);
			setData(a.data?.data || null);
			setRingkas(b.data?.data || null);
			setCatatan(c?.data?.data || []);
			setGalat(null);
		} catch (e) {
			setGalat(pesanError(e));
		}
	}, [rentang, jendela]);

	// Lokasi IP baru diketahui beberapa detik setelah antre — muat ulang cepat
	// selama masih ada IP tanpa lokasi.
	usePolling(muat, data?.unresolved || data?.geo?.queued ? 8000 : 20000, [rentang, jendela, data?.unresolved ? 1 : 0]);

	const pilihIp = useCallback(
		(ip) => {
			const a = data?.attackers.find((x) => x.ip === ip);
			const v = data?.visitors.find((x) => x.ip === ip);
			setPilih(a ? { ...a, jenis: "attacker" } : v ? { ...v, jenis: "visitor" } : { ip, jenis: "attacker", types: [], n: 0 });
		},
		[data],
	);

	const statistik = useMemo(() => {
		if (!data) return null;
		return {
			penyerang: data.attackers.length,
			terlokasi: data.attackers.filter((a) => a.geo).length,
			negara: data.countries.filter((c) => /^[A-Z]{2}$/.test(c.cc)).length,
			diblokir:data.attackers.filter((a) => a.blocked || a.negara_diblokir).length,
			kejadian: data.attackers.reduce((t, a) => t + a.n, 0),
			serius: data.attackers.reduce((t, a) => t + a.critical + a.high, 0),
		};
	}, [data]);

	// Jenis utama tiap penyerang = label pertama; 6 teratas berwarna, sisanya "Lainnya".
	const kelompokJenis = useMemo(() => {
		const jumlah = new Map();
		for (const a of data?.attackers || []) {
			const j = a.types?.[0] || "Lainnya";
			jumlah.set(j, (jumlah.get(j) || 0) + a.n);
		}
		const urut = [...jumlah].sort((x, y) => y[1] - x[1]);
		const peta = new Map(urut.slice(0, PALET_JENIS.length).map(([nama], i) => [nama, i]));
		const daftar = urut.slice(0, PALET_JENIS.length).map(([nama, n], i) => ({ nama, n, warna: PALET_JENIS[i] }));
		const sisa = urut.slice(PALET_JENIS.length).reduce((s, [, n]) => s + n, 0);
		if (sisa > 0) daftar.push({ nama: "Lainnya", n: sisa, warna: WARNA_LAIN });
		return { daftar, kelompok: (a) => (peta.has(a.types?.[0] || "Lainnya") ? a.types?.[0] || "Lainnya" : "Lainnya") };
	}, [data]);

	const penyerangGlobe = useMemo(() => {
		if (!data) return [];
		const warnaDari = new Map(kelompokJenis.daftar.map((d) => [d.nama, d.warna]));
		return data.attackers
			.filter((a) => !sembunyiJenis.has(kelompokJenis.kelompok(a)))
			.map((a) => (opsi.warnaJenis ? { ...a, warnaKustom: warnaDari.get(kelompokJenis.kelompok(a)) } : a));
	}, [data, kelompokJenis, sembunyiJenis, opsi.warnaJenis]);

	// Negara dengan lonjakan jauh di atas periode lalu (ditandai di peta datar).
	const negaraAnomali = useMemo(() => (data?.pembanding?.negara || []).filter(lonjakanNegara).map((x) => x.cc), [data]);

	const batalRantai = useCallback(() => {
		timerRantai.current.forEach(clearTimeout);
		timerRantai.current = [];
	}, []);
	useEffect(() => batalRantai, [batalRantai]);

	if (galat && !data) return <Galat pesan={galat} onRetry={muat} />;
	if (!data) return <Memuat teks="Memetakan sumber serangan…" />;

	const toast = (icon, title) => Swal.fire({ toast: true, position: "top", icon, title, timer: 2200, showConfirmButton: false });

	// Putar rantai serangan satu IP di peta: tiap langkah ditembakkan berjeda.
	const putarRantai = (d) => {
		batalRantai();
		if (!d?.geo) return toast("info", "Lokasi IP belum diketahui");
		const { lat, lon } = d.geo;
		globe.current?.focus(lat, lon);
		const jadwal = (fn, ms) => timerRantai.current.push(setTimeout(fn, ms));
		const total = d.langkah.length;
		d.langkah.forEach((l, i) => {
			const mulai = 600 + i * 800;
			jadwal(() => {
				for (let k = 0; k < Math.min(3, l.n); k++) jadwal(() => globe.current?.strike({ lat, lon, sev: l.severity }), k * 160);
				if (opsiRef.current.alarm) suara.serangan(l.severity);
				setKapsi({ i, total, l });
			}, mulai);
		});
		jadwal(() => setKapsi(null), 600 + total * 800 + 2500);
		return undefined;
	};

	// Catatan bersama di peta.
	const tambahCatatan = async ({ lat, lon, ip, kampanye }) => {
		const { value, isConfirmed } = await Swal.fire({
			title: "Catatan di peta",
			input: "textarea",
			inputPlaceholder: "mis. sudah dilaporkan ke ISP 2 Des",
			inputAttributes: { maxlength: 500 },
			inputValidator: (v) => (!v?.trim() ? "Catatan tidak boleh kosong" : undefined),
			showCancelButton: true,
			confirmButtonText: "Simpan",
			cancelButtonText: "Batal",
		});
		if (!isConfirmed) return;
		try {
			await api.post(`${API}/catatan`, { lat, lon, teks: value.trim(), ...(ip ? { ip } : {}), ...(kampanye ? { kampanye } : {}) });
			await muat();
			toast("success", "Catatan disimpan");
		} catch (e) {
			gagal(e);
		}
	};

	const bukaCatatan = async (c) => {
		// Susun lewat elemen DOM + textContent supaya teks catatan tidak ditafsirkan sebagai HTML.
		const el = document.createElement("div");
		el.style.textAlign = "left";
		const baris = (teks, gaya) => {
			const p = document.createElement("p");
			p.textContent = teks;
			p.style.cssText = gaya || "font-size:12px;color:#64748b;margin-top:6px";
			el.appendChild(p);
		};
		baris(c.teks, "white-space:pre-wrap;font-size:14px;color:#0f172a");
		baris(`oleh ${c.dibuat_oleh ?? "-"} · ${c.created_at ? fmtWaktu.format(new Date(c.created_at)) : "-"} WIB`);
		if (c.ip_address) baris(`IP ${c.ip_address}`);
		if (c.kampanye) baris(`Kampanye ${c.kampanye}`);
		const r = await Swal.fire({ title: "Catatan", html: el, showDenyButton: true, denyButtonText: "Hapus", denyButtonColor: "#dc2626", confirmButtonText: "Tutup" });
		if (!r.isDenied) return;
		const ok = await Swal.fire({ icon: "warning", title: "Hapus catatan ini?", showCancelButton: true, confirmButtonText: "Hapus", cancelButtonText: "Batal", confirmButtonColor: "#dc2626" });
		if (!ok.isConfirmed) return;
		try {
			await api.delete(`${API}/catatan/${c.id}`);
			await muat();
			toast("success", "Catatan dihapus");
		} catch (e) {
			gagal(e);
		}
	};

	const catatKampanye = (k) => {
		const a = data.attackers.find((x) => k.ips.includes(x.ip) && x.geo?.lat != null);
		if (!a) return toast("info", "Lokasi kampanye belum diketahui");
		return tambahCatatan({ lat: a.geo.lat, lon: a.geo.lon, kampanye: k.kunci });
	};

	// Simpan peta sebagai PNG.
	const simpanGambar = async () => {
		const blob = await globe.current
			?.fotoPng({
			judul: "GLOBAL THREAT MAP · DPMD KAB. BOGOR",
			subjudul: `Rentang ${RENTANG.find((r) => r.value === rentang)?.label}${jendela ? " · jendela dipilih" : ""}${replayAktif ? " · replay" : ""}`,
			baris: [`${statistik.penyerang} penyerang · ${statistik.negara} negara · ${formatAngka(statistik.kejadian)} kejadian · ${formatAngka(statistik.serius)} serius`],
			legendaTambahan: opsi.banding ? [{ teks: "periode lalu", warna: [167, 139, 250] }] : [],
			})
			.catch(() => null);
		if (!blob) return toast("error", "Gambar peta gagal dibuat");
		const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(new Date()).map((x) => [x.type, x.value]));
		const url = URL.createObjectURL(blob);
		const a = document.createElement("a");
		a.href = url;
		a.download = `peta-ancaman-${p.year}${p.month}${p.day}-${p.hour}${p.minute}.png`;
		document.body.appendChild(a);
		a.click();
		a.remove();
		URL.revokeObjectURL(url);
		return undefined;
	};

	const t = TINGKAT[ringkas?.threat_level] || TINGKAT.aman;
	const isiTicker = terbaru.slice(0, 14);

	// Sebaran keparahan seluruh kejadian pada rentang ini (kritis · tinggi · sisanya).
	const sevKritis = data.attackers.reduce((s, a) => s + (a.critical || 0), 0);
	const sevTinggi = data.attackers.reduce((s, a) => s + (a.high || 0), 0);
	const sevLain = Math.max(0, statistik.kejadian - sevKritis - sevTinggi);
	const nyala = { aman: 5, waspada: 11, tinggi: 17, kritis: 24 }[ringkas?.threat_level] ?? 5;

	// Bar atas: tingkat ancaman · judul · kontrol. Bukan overlay, jadi tidak menutupi peta.
	const barAtas = (
		<div className="relative z-[6] flex flex-wrap items-center justify-between gap-3 border-b border-white/5 px-3 py-3 sm:px-4">
			<div className="flex items-center gap-4">
				<div className="kali-neon-kotak min-w-[180px] px-3.5 py-2.5">
					<p className="kali-hud-label">Threat level</p>
					<p className={`kali-display kali-pijar text-[26px] font-black leading-tight ${t.kelas}`}>{t.teks}</p>
					<div className={`kali-segmen mt-1.5 ${t.kelas}`}>
						{Array.from({ length: 24 }, (_, i) => (
							<i key={i} className={i < nyala ? "on" : ""} />
						))}
					</div>
				</div>
				<div className="hidden text-[11px] leading-relaxed text-slate-500 sm:block">
					<p>
						<b className="kali-display text-base text-slate-900">{formatAngka(ringkas?.last_hour ?? 0)}</b> kejadian / jam
					</p>
					<p className={live.length ? "font-semibold text-red-600" : ""}>
						<span className="mr-1.5 inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-red-500 align-middle" />
						{live.length} live · 5 menit
					</p>
					<GrafikLaju live={live} />
				</div>
			</div>

			<div className="hidden flex-col items-center text-center @min-[900px]:flex">
				<p className="kali-display kali-judul-peta text-[15px] font-black tracking-[0.55em]">GLOBAL THREAT MAP</p>
				<p className="mt-1 flex items-center gap-1.5 text-[10.5px] tracking-[0.25em] text-slate-500">
					<span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-500" />
					{replayAktif ? "MODE REPLAY" : sim.terlihat ? "MODE SIMULASI" : "LIVE · DPMD KAB. BOGOR"}
				</p>
			</div>

			<div className="flex flex-col items-end gap-2">
				<div className="flex flex-wrap items-center justify-end gap-1.5">
					<PilihRentang
						value={rentang}
						onChange={(v) => {
							setJendela(null);
							setRentang(v);
						}}
						opsi={RENTANG}
					/>
					<button
						onClick={sim.mulai}
						disabled={sim.terlihat || replayAktif || panelReplay}
						className="inline-flex items-center gap-1 rounded-md bg-red-600 px-2.5 py-1 text-[11px] font-bold text-white shadow-[0_0_14px_rgba(239,68,68,.45)] ring-1 ring-red-500 disabled:opacity-40"
						title="Simulasi serangan palsu untuk demo — tidak mengirim apa pun ke server"
					>
						<FiZap className="h-3 w-3" /> SIMULASI
					</button>
					<button
						onClick={() => setPanelReplay(true)}
						disabled={replayAktif || sim.terlihat || panelReplay}
						className="inline-flex items-center gap-1 rounded-md bg-red-100 px-2.5 py-1 text-[11px] font-bold text-red-700 ring-1 ring-red-500 disabled:opacity-40"
						title="Putar ulang rekap serangan per hari, minggu, bulan, tahun, atau dari–sampai sebagai time-lapse 10–15 detik"
					>
						<FiPlay className="h-3 w-3" /> REPLAY
					</button>
					<button
						onClick={alihTv}
						disabled={replayAktif || sim.terlihat}
						className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-bold ring-1 disabled:opacity-40 ${tv ? "bg-cyan-500 text-black ring-cyan-400" : "bg-cyan-50 text-cyan-700 ring-cyan-500"}`}
						title="Mode TV: layar penuh + tur otomatis ke penyerang teratas (Esc keluar)"
					>
						<FiMonitor className="h-3 w-3" /> TV
					</button>
					<button onClick={simpanGambar} className="kali-ikon" title="Simpan gambar peta (PNG)">
						<FiCamera className="h-3.5 w-3.5" />
					</button>
					<button onClick={muat} className="kali-ikon" title="Muat ulang data peta">
						<FiRefreshCw className="h-3.5 w-3.5" />
					</button>
				</div>
				<div className="hidden flex-wrap justify-end gap-1 sm:flex">
					<ChipOpsi aktif={opsi.arcs} onClick={() => setOpsi((o) => ({ ...o, arcs: !o.arcs }))} judul="Tampilkan busur dari penyerang ke server">
						busur
					</ChipOpsi>
					<ChipOpsi aktif={opsi.visitors} onClick={() => setOpsi((o) => ({ ...o, visitors: !o.visitors }))} judul="Tampilkan IP pengunjung (hijau)">
						pengunjung
					</ChipOpsi>
					<ChipOpsi aktif={opsi.rotate} onClick={() => setOpsi((o) => ({ ...o, rotate: !o.rotate }))} judul="Putar globe otomatis">
						putar
					</ChipOpsi>
					<ChipOpsi aktif={opsi.warnaJenis} onClick={() => setOpsi((o) => ({ ...o, warnaJenis: !o.warnaJenis }))} judul="Warnai titik & busur menurut jenis serangan, bukan keparahan">
						warna jenis
					</ChipOpsi>
					<ChipOpsi aktif={opsi.padat} onClick={() => setOpsi((o) => ({ ...o, padat: !o.padat }))} judul="Warnai negara menurut jumlah serangan di peta datar">
						kepadatan
					</ChipOpsi>
					<ChipOpsi aktif={opsi.tren} onClick={() => setOpsi((o) => ({ ...o, tren: !o.tren }))} judul="Label tren per negara di peta datar: naik/turun dibanding periode sebelumnya">
						tren negara
					</ChipOpsi>
					<ChipOpsi aktif={opsi.konstelasi} onClick={() => setOpsi((o) => ({ ...o, konstelasi: !o.konstelasi }))} judul="Garis penghubung IP dalam satu kampanye (subnet /24 atau ASN yang sama)">
						konstelasi
					</ChipOpsi>
					<ChipOpsi aktif={opsi.banding} onClick={() => setOpsi((o) => ({ ...o, banding: !o.banding }))} judul="Bandingkan dengan periode sebelumnya: titik hantu ungu dan selisih KPI">
						bandingkan
					</ChipOpsi>
					<ChipOpsi aktif={opsi.tiang} onClick={() => setOpsi((o) => ({ ...o, tiang: !o.tiang }))} judul="Tiang cahaya di lokasi serangan, tingginya sesuai jumlah serangan">
						tiang 3D
					</ChipOpsi>
					<ChipOpsi aktif={opsi.malam} onClick={() => setOpsi((o) => ({ ...o, malam: !o.malam }))} judul="Bayangan malam & garis senja: serangan dari wilayah yang sedang malam sering tanda bot">
						siang–malam
					</ChipOpsi>
					<ChipOpsi aktif={opsi.jejak} onClick={() => setOpsi((o) => ({ ...o, jejak: !o.jejak }))} judul="Urutan IP dalam satu kampanye menurut waktu pertama muncul">
						jejak pindah
					</ChipOpsi>
					<ChipOpsi
						aktif={opsi.alarm}
						onClick={() => {
							// AudioContext hanya boleh dibuat dari gestur pengguna.
							if (!opsi.alarm) suara.buka();
							setOpsi((o) => ({ ...o, alarm: !o.alarm }));
						}}
						judul="Bunyi tiap serangan masuk: bip tiga kali kritis, dua kali tinggi, tik halus lainnya"
					>
						{opsi.alarm ? "alarm on" : "alarm off"}
					</ChipOpsi>
				</div>
			</div>
		</div>
	);

	const sementara = (data.blocked_countries_sementara || []).map((x) => x.cc).filter((cc) => !data.blocked_countries.includes(cc));
	const geoGabung = [...data.blocked_countries, ...sementara.map((cc) => `${cc}*`)];
	const pb = opsi.banding ? data.pembanding : null;
	const sel = (x) => (pb?.ringkasan ? selisih(statistik[x], pb.ringkasan[x]) : null);
	const kpi = [
		{ k: "Penyerang", v: formatAngka(statistik.penyerang), h: `${statistik.terlokasi} terlokasi`, warna: "text-slate-900", ...sel("penyerang") && { h: sel("penyerang").teks, hKelas: sel("penyerang").kelas } },
		{ k: "Negara", v: formatAngka(statistik.negara), h: "asal serangan", warna: "text-cyan-600", ...sel("negara") && { h: sel("negara").teks, hKelas: sel("negara").kelas } },
		{ k: "Kejadian", v: formatAngka(statistik.kejadian), h: jendela ? "jendela dipilih" : `rentang ${RENTANG.find((r) => r.value === rentang)?.label}`, warna: "text-slate-900", ...sel("kejadian") && { h: sel("kejadian").teks, hKelas: sel("kejadian").kelas } },
		{ k: "Serius", v: formatAngka(statistik.serius), h: "kritis + tinggi", warna: statistik.serius > 0 ? "text-red-600" : "text-slate-900", ...sel("serius") && { h: sel("serius").teks, hKelas: sel("serius").kelas } },
		{ k: "Diblokir", v: formatAngka(ringkas?.blocked_count ?? statistik.diblokir), h: "IP aktif", warna: "text-emerald-600" },
		{ k: "Geo-block", v: geoGabung.length ? geoGabung.join(" ") : "—", h: sementara.length ? "negara ditolak · * sementara (aturan)" : "negara ditolak", warna: "text-amber-600" },
	];

	// Pita bawah: KPI, sebaran keparahan, legenda. Di bawah peta, bukan di atasnya.
	const pitaBawah = (
		<div className="relative z-[6] space-y-3 border-t border-white/5 px-3 py-3 sm:px-4">
			{!replayAktif && <SikatWaktu histogram={data.histogram} jendela={jendela} onPilih={setJendela} />}
			<div className="grid grid-cols-2 gap-2 @min-[640px]:grid-cols-3 @min-[1100px]:grid-cols-6">
				{kpi.map((s) => (
					<div key={s.k} className="kali-kpi min-w-0 px-3.5 py-2.5">
						<p className="kali-hud-label">{s.k}</p>
						<p className={`kali-display kali-pijar mt-0.5 truncate text-2xl font-bold ${s.warna}`}>{s.v}</p>
						<p className={`truncate text-[10.5px] ${s.hKelas || "text-slate-500"}`}>{s.h}</p>
					</div>
				))}
			</div>
			<div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
				<span className="kali-hud-label shrink-0">Keparahan</span>
				<div className="flex h-1.5 min-w-[120px] flex-1 overflow-hidden rounded-full bg-slate-200">
					{[
						[sevKritis, "bg-red-500 shadow-[0_0_10px_rgba(239,68,68,.9)]"],
						[sevTinggi, "bg-orange-500"],
						[sevLain, "bg-amber-400"],
					].map(([n, kelas], i) => n > 0 && <span key={i} className={kelas} style={{ width: `${(n / Math.max(1, statistik.kejadian)) * 100}%` }} />)}
				</div>
				<span className="shrink-0 text-[10.5px] text-slate-500">
					<b className="text-red-600">{formatAngka(sevKritis)}</b> kritis · <b className="text-orange-600">{formatAngka(sevTinggi)}</b> tinggi · {formatAngka(sevLain)} lainnya
				</span>
			</div>
			{data.blocked_countries.length > 0 && (
				<p className="text-[10.5px] leading-snug text-slate-500">
					Titik di peta = percobaan, bukan penyusup yang berhasil masuk. Blokir negara berlaku di API; halaman statis yang dilayani nginx tetap bisa dijangkau, dan permintaan pertama dari IP yang lokasinya belum diketahui bisa lolos sampai lokasinya dicari.
				</p>
			)}
			{kelompokJenis.daftar.length > 0 && (
				<div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
					<span className="kali-hud-label shrink-0">Jenis</span>
					{kelompokJenis.daftar.map(({ nama, n, warna }) => (
						<button
							key={nama}
							type="button"
							onClick={() =>
								setSembunyiJenis((s) => {
									const baru = new Set(s);
									if (baru.has(nama)) baru.delete(nama);
									else baru.add(nama);
									return baru;
								})
							}
							title="Klik untuk sembunyikan/tampilkan jenis ini di peta"
							className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10.5px] ring-1 ring-slate-300 text-slate-600 ${sembunyiJenis.has(nama) ? "opacity-40 line-through" : ""}`}
						>
							<span className="inline-block h-2 w-2 rounded-full" style={{ background: `rgb(${warna.join(",")})` }} />
							{nama} <b>{formatAngka(n)}</b>
						</button>
					))}
					{sembunyiJenis.size > 0 && (
						<button type="button" onClick={() => setSembunyiJenis(new Set())} className="text-[10.5px] text-cyan-700 underline">
							tampilkan semua
						</button>
					)}
				</div>
			)}
			<div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-slate-500">
				<p>
					<span className="text-red-600">●</span> kritis <span className="ml-2 text-orange-600">●</span> tinggi <span className="ml-2 text-amber-600">●</span> sedang{" "}
					<span className="ml-2 text-slate-400">✕</span> diblokir <span className="ml-2 text-emerald-600">●</span> pengunjung <span className="ml-2 text-blue-600">■</span> server{opsi.banding && <><span className="ml-2 text-violet-500">◌</span> periode lalu</>}
				</p>
				<p className="hidden sm:block">seret = putar · klik titik = intel &amp; blokir</p>
			</div>
		</div>
	);

	return (
		<div className="space-y-4">
			{!data.geo?.enabled ? (
				<p className="border border-amber-200 bg-amber-50 px-3 py-2 text-[12px] text-amber-800">
					Pencarian lokasi IP dimatikan (Pengaturan → Keamanan → Lokasi IP). Globe hanya menampilkan server.
				</p>
			) : data.geo?.last_error ? (
				<p className="border border-amber-200 bg-amber-50 px-3 py-2 text-[12px] text-amber-800">
					Layanan lokasi IP (ip-api.com) sedang tidak terjangkau: {data.geo.last_error.message}. Data yang sudah tersimpan tetap ditampilkan.
				</p>
			) : data.unresolved > 0 ? (
				<p className="text-[11.5px] text-slate-500">
					<FiRefreshCw className="mr-1 inline h-3 w-3 animate-spin" />
					{data.unresolved} IP sedang dicari lokasinya ({data.geo.queued} di antrean)…
				</p>
			) : null}

			{/* Panggung: bar atas · [top targets | globe | tail -f] · pita KPI — tidak saling menimpa */}
			<section ref={panggungRef} className={`kali-peta @container relative overflow-hidden rounded-2xl ${sim.guncang ? "kali-sim-guncang" : ""}`}>
				{barAtas}
				{panelReplay && !replayAktif && <PanelReplay r={replay} onTutup={() => setPanelReplay(false)} />}
				<div className="relative z-[6] grid gap-3 px-3 pt-3 @min-[700px]:grid-cols-2 @min-[1200px]:grid-cols-[250px_minmax(0,1fr)_330px]">
					{/* Panel samping setinggi peta di layar lebar; di layar sempit turun ke bawah peta. */}
					<div className="relative h-[340px] @min-[1200px]:h-auto">
						<div className="absolute inset-0">
							<PanelTarget attackers={data.attackers} pilihIp={pilih?.ip} onPilih={(a) => setPilih({ ...a, jenis: "attacker" })} />
						</div>
					</div>
					<div className="order-first min-w-0 overflow-hidden rounded-xl border border-white/5 @min-[700px]:col-span-2 @min-[1200px]:order-none @min-[1200px]:col-span-1">
						<HackerGlobe
							ref={globe}
							showStatic={!replayAktif && !sim.terlihat}
							overlay={
								<>
									{sim.terlihat && <OverlaySimulasi sim={sim} />}
									{kapsi && (
										<div className="absolute bottom-14 left-3 z-30 max-w-[70%] rounded-md border border-cyan-500/30 bg-[#0b1220]/90 px-3 py-2 text-[11.5px] text-slate-100">
											<p className="font-bold tracking-wider" style={{ color: (TAHAP[kapsi.l.tahap] || TAHAP.lain).warna }}>
												LANGKAH {kapsi.i + 1}/{kapsi.total} · {(TAHAP[kapsi.l.tahap] || TAHAP.lain).label.toUpperCase()}
											</p>
											<p>
												{kapsi.l.label} ×{kapsi.l.n}
											</p>
											<p className="text-slate-400">{fmtWaktu.format(new Date(kapsi.l.mulai))} WIB</p>
										</div>
									)}
									{dalam && <DalamDpmd sasaran={data.sasaran} onTutup={() => setDalam(false)} />}
									{!replayAktif && !sim.terlihat && (
										<CariPeta
											attackers={data.attackers}
											countries={data.countries}
											onPilihIp={(a) => setPilih({ ...a, jenis: "attacker" })}
											onPilihNegara={(cc) => {
												setPilih(null);
												if (!globe.current?.lihatNegara(cc)) Swal.fire({ toast: true, position: "top", icon: "info", title: "Peta negara belum termuat, coba lagi sebentar", timer: 1800, showConfirmButton: false });
											}}
										/>
									)}
								</>
							}
							attackers={penyerangGlobe}
							visitors={data.visitors}
							server={data.server}
							selectedIp={pilih?.ip}
							// Klik penyerang: globe membuka jadi peta datar yang membingkai busurnya.
							datarIp={pilih?.jenis === "attacker" ? pilih.ip : null}
							onKeluarDatar={() => setPilih(null)}
							bisaDatar
							tiang3d={opsi.tiang}
							siangMalam={opsi.malam}
							jejakPindah={opsi.jejak}
							negaraAnomali={opsi.tren ? negaraAnomali : null}
							catatan={catatan}
							onCatatan={bukaCatatan}
							onTambahCatatan={tambahCatatan}
							onServer={() => setDalam(true)}
							onSelect={(d, jenis) => setPilih({ ...d, jenis })}
							showArcs={opsi.arcs}
							showVisitors={opsi.visitors}
							autoRotate={opsi.rotate && !replayAktif && !sim.terlihat}
							kepadatan={opsi.padat}
							kampanye={data.kampanye || []}
							kampanyeSorot={sorotKampanye}
							tampilKonstelasi={opsi.konstelasi}
							trenNegara={opsi.tren ? data.pembanding?.negara || null : null}
							cincinSasaran={kelompokJenis.daftar}
							pembanding={opsi.banding ? data.pembanding?.titik || null : null}
							onAksi={
								tv
									? null
									: async (jenis, a) => {
											if (jenis === "intel") intelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
											else if (await konfirmasiBlokir(a, 1440, "24 jam")) muat();
										}
							}
							height={tinggiGlobe}
							skala={tinggiGlobe < 500 ? 0.36 : 0.38}
						/>
					</div>
					<div className="relative h-[340px] @min-[1200px]:h-auto">
						<div className="absolute inset-0">
							{/* Umpan asli tetap terpasang (polling jalan terus) tetapi disembunyikan selama simulasi. */}
							<div className={sim.terlihat ? "hidden" : "h-full"}>
								<UmpanLangsung onPilihIp={pilihIp} onBaru={tembakLangsung} onBaris={setTerbaru} />
							</div>
							{sim.terlihat && <LogSimulasi sim={sim} />}
						</div>
					</div>
				</div>
				{replayAktif && <OverlayReplay r={replay} />}
				{pitaBawah}
				{/* Ticker serangan terbaru */}
				<div className="relative overflow-hidden border-t border-white/5 bg-black/40 py-1.5 text-[11px]">
					<div className="kali-ticker whitespace-nowrap">
						{(isiTicker.length ? [...isiTicker, ...isiTicker] : [null, null]).map((e, i) =>
							e ? (
								<span key={`${e.id}-${i}`} className="text-slate-600">
									<span className={SEV_TEKS[e.severity]}>■ {e.severity.toUpperCase()}</span> {e.ip_address} [{e.geo?.cc || "··"}] {e.label}
									{e.blocked ? <span className="text-red-600"> · DITOLAK</span> : null}
								</span>
							) : (
								<span key={i} className="text-slate-500">
									■ SISTEM MEMANTAU — BELUM ADA SERANGAN BARU · DETEKSI · WAF · HONEYPOT · AUTO-BLOCK AKTIF
								</span>
							),
						)}
					</div>
				</div>
			</section>

			<div ref={intelRef} className="space-y-4">
				<div className={pilih ? "grid gap-4 xl:grid-cols-2 [&>*]:min-w-0" : ""}>
					{pilih && !tv && <IntelIp key={pilih.ip} item={pilih} onClose={() => setPilih(null)} onChanged={muat} onPutarRantai={putarRantai} onCatat={(a) => tambahCatatan({ lat: a.geo.lat, lon: a.geo.lon, ip: a.ip })} />}
					<PanelNegara data={data} tren={data.pembanding?.negara} onChanged={muat} />
				</div>
				{data.kampanye?.length > 0 && <PanelKampanye kampanye={data.kampanye} onPilihIp={pilihIp} onSorot={setSorotKampanye} onChanged={muat} onCatat={catatKampanye} />}
				<HeatmapSasaran rentang={rentang} />
				<PanelLaporan />
			</div>
		</div>
	);
};

export default ThreatMapTab;
