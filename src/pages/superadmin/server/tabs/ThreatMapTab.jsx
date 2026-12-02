// Tab Peta Ancaman — globe berputar berisi IP penyerang (dari jejak keamanan)
// dan pengunjung (dari statistik trafik), lengkap dengan lokasinya. Klik titik
// untuk intel IP dan aksi: blokir/buka blokir, salin perintah firewall.
// Panel negara bisa memblokir semua IP satu negara sekaligus atau memasang
// blokir negara (geo-block) untuk request anonim. Di bawahnya umpan kejadian
// langsung bergaya terminal.

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Swal from "sweetalert2";
import {
	FiCopy,
	FiCrosshair,
	FiGlobe,
	FiLock,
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
import { Card, Galat, Memuat, PilihRentang, SeverityBadge, formatAngka, pesanError, sejak, usePolling } from "../serverUi";
import { suara } from "../suaraOps";
import { OverlaySimulasi, useSimulasi } from "./SimulasiSerangan";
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

/* ───────────────────────── Intel satu IP ───────────────────────── */

const IntelIp = ({ item, onClose, onChanged }) => {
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
		const ok = await Swal.fire({
			icon: "warning",
			title: `Blokir ${item.ip}?`,
			html: item.private
				? `<p style="font-size:14px"><b style="color:#f87171">IP internal/proxy.</b> Memblokirnya bisa memutus akses SEMUA pengguna.</p>`
				: `<p style="font-size:14px">Request anonim dari IP ini ditolak ${label}.</p>`,
			showCancelButton: true,
			confirmButtonText: `Blokir ${label}`,
			cancelButtonText: "Batal",
			confirmButtonColor: "#dc2626",
		});
		if (!ok.isConfirmed) return;
		try {
			await api.post(`${API}/blocklist`, { ip: item.ip, minutes: menit, reason: `Diblokir dari Peta Ancaman (${label})` });
			await muat();
			onChanged();
		} catch (e) {
			gagal(e);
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
				</div>
			)}
		</Card>
	);
};

/* ───────────────────────── Panel negara ───────────────────────── */

const PanelNegara = ({ data, onChanged }) => {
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
									{formatAngka(c.events)} · {c.ips} IP{c.serius ? <span className="text-red-600"> · {c.serius}!</span> : null}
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

	return (
		<Card
			title="> tail -f /var/log/dpmd/security"
			subtitle="Kejadian keamanan masuk secara langsung (tiap 3 detik) dan ditembakkan ke globe"
			icon={FiTerminal}
			bodyClass="p-0"
			actions={
				<button onClick={() => setJeda((j) => !j)} className={`rounded px-2 py-1 text-[11px] font-bold ring-1 ${jeda ? "bg-amber-100 text-amber-700 ring-amber-200" : "text-emerald-600 ring-emerald-200"}`}>
					{jeda ? "❚❚ dijeda" : "● live"}
				</button>
			}
		>
			<div className="h-[300px] overflow-auto bg-slate-950 px-3 py-2 text-[11.5px] leading-[1.65]">
				{!baris.length && <p className="text-slate-500">menunggu kejadian</p>}
				{baris.map((e) => (
					<div key={e.id} className={`flex gap-2 whitespace-nowrap ${barisBaru.current.has(e.id) ? "kali-baru" : ""}`}>
						<span className="text-slate-500">{new Date(e.created_at).toLocaleTimeString("id-ID")}</span>
						<span className={`w-[70px] shrink-0 font-bold uppercase ${SEV_TEKS[e.severity]}`}>[{e.severity}]</span>
						<button onClick={() => onPilihIp(e.ip_address)} className="w-[128px] shrink-0 text-left text-blue-600 hover:underline">
							{e.ip_address}
						</button>
						<span className="w-[28px] shrink-0 text-slate-400">{e.geo?.cc || "··"}</span>
						<span className="text-slate-200">{e.label}</span>
						<span className="truncate text-slate-500">
							{e.method ? `${e.method} ` : ""}
							{e.path || e.detail}
						</span>
						{e.blocked && <span className="shrink-0 text-red-600">DITOLAK</span>}
					</div>
				))}
			</div>
		</Card>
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
 * `durasi` detik; tiap kejadian ditembakkan ke globe saat kursor waktu
 * melewatinya dan meninggalkan busur jejak, sehingga di akhir replay globe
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
		<div className="pointer-events-none absolute inset-x-0 top-[132px] z-10 flex justify-center p-3">
			<div className="pointer-events-auto w-full max-w-xl border border-red-200 bg-black/85 px-3 py-2.5 text-[11.5px]">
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
					{k.berlokasi < k.n && `${formatAngka(k.n - k.berlokasi)} kejadian dari IP yang lokasinya belum diketahui tidak tampil di globe. `}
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
		<>
		<div className="pointer-events-none absolute inset-x-0 top-[132px] z-10 flex justify-center p-3">
			<div className="pointer-events-auto w-full max-w-xl border border-red-200 bg-black/85 px-3 py-2">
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
				{selesai && (
					<div className="@min-[1200px]:hidden">
						<RekapReplay d={d} />
					</div>
				)}
			</div>
		</div>
		{/* Layar lebar: rekap di sisi kanan supaya tidak menutupi busur yang berkumpul di globe. */}
		{selesai && (
			<div className="pointer-events-auto absolute right-4 top-1/2 z-10 hidden w-[360px] -translate-y-1/2 border border-red-200 bg-black/85 px-3 pb-2.5 @min-[1200px]:block">
				<RekapReplay d={d} />
			</div>
		)}
		</>
	);
};

/* ───────────────────────── Tab ───────────────────────── */

/** Tombol opsi kecil di HUD globe (busur, pengunjung, putar, alarm). */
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

const ThreatMapTab = () => {
	const [rentang, setRentang] = useState("24h");
	const [data, setData] = useState(null);
	const [ringkas, setRingkas] = useState(null);
	const [galat, setGalat] = useState(null);
	const [pilih, setPilih] = useState(null);
	const [panelReplay, setPanelReplay] = useState(false);
	const [opsi, setOpsi] = useState({ arcs: true, visitors: true, rotate: true, alarm: true });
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
	// Globe menyesuaikan layar (juga saat layar penuh): sisa tinggi setelah bar atas, pita KPI & ticker.
	const ukurGlobe = () => (typeof window === "undefined" ? 640 : window.innerWidth < 640 ? 420 : Math.round(Math.min(860, Math.max(520, window.innerHeight - 340))));
	const [tinggiGlobe, setTinggiGlobe] = useState(ukurGlobe);
	useEffect(() => {
		const ukur = () => setTinggiGlobe(ukurGlobe());
		window.addEventListener("resize", ukur);
		return () => window.removeEventListener("resize", ukur);
	}, []);

	// Kejadian baru dari umpan → tembakkan ke globe (berjeda supaya terbaca).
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
		const id = setInterval(() => setLive((l) => l.filter((t) => Date.now() - t < 300000)), 15000);
		return () => clearInterval(id);
	}, []);

	const muat = useCallback(async () => {
		try {
			const [a, b] = await Promise.all([api.get(`${API}/geo`, { params: { range: rentang } }), api.get(`${API}/summary`, { params: { range: "1h" } })]);
			setData(a.data?.data || null);
			setRingkas(b.data?.data || null);
			setGalat(null);
		} catch (e) {
			setGalat(pesanError(e));
		}
	}, [rentang]);

	// Lokasi IP baru diketahui beberapa detik setelah antre — muat ulang cepat
	// selama masih ada IP tanpa lokasi.
	usePolling(muat, data?.unresolved || data?.geo?.queued ? 8000 : 20000, [rentang, data?.unresolved ? 1 : 0]);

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

	if (galat && !data) return <Galat pesan={galat} onRetry={muat} />;
	if (!data) return <Memuat teks="Memetakan sumber serangan…" />;

	const t = TINGKAT[ringkas?.threat_level] || TINGKAT.aman;
	const negaraTeratas = data.countries.filter((c) => /^[A-Z]{2}$/.test(c.cc)).slice(0, 6);
	const maksNegara = Math.max(1, ...negaraTeratas.map((c) => c.events));
	const masuk = terbaru.slice(0, 7);
	const isiTicker = terbaru.slice(0, 14);

	// Arahkan globe ke negara: pakai lokasi IP penyerang pertama dari negara itu.
	const fokusNegara = (cc) => {
		const a = data.attackers.find((x) => x.geo?.cc === cc);
		if (a) globe.current?.focus(a.geo.lat, a.geo.lon);
	};

	// Sebaran keparahan seluruh kejadian pada rentang ini (kritis · tinggi · sisanya).
	const sevKritis = data.attackers.reduce((s, a) => s + (a.critical || 0), 0);
	const sevTinggi = data.attackers.reduce((s, a) => s + (a.high || 0), 0);
	const sevLain = Math.max(0, statistik.kejadian - sevKritis - sevTinggi);
	const nyala = { aman: 5, waspada: 11, tinggi: 17, kritis: 24 }[ringkas?.threat_level] ?? 5;

	// Bar atas: tingkat ancaman · judul · kontrol. Bukan overlay, jadi tidak menutupi globe.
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
					<PilihRentang value={rentang} onChange={setRentang} opsi={RENTANG} />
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

	// Panel kiri-kanan di atas globe, hanya bila wadahnya cukup lebar supaya tidak menutupi bola.
	const panelSamping = (
		<div className="pointer-events-none absolute inset-0 z-[5] hidden items-center justify-between p-4 @min-[1200px]:flex">
			<div className="kali-neon-kotak pointer-events-auto w-[220px] px-3 py-2.5">
				<p className="kali-hud-label mb-1">Top origin</p>
				<p className="mb-2 text-[10px] leading-snug text-slate-500">Jumlah percobaan pada rentang ini, termasuk yang sudah ditolak.</p>
				{!negaraTeratas.length && <p className="text-[11px] text-slate-500">Belum ada data negara.</p>}
				{negaraTeratas.map((c) => (
					<button key={c.cc} onClick={() => fokusNegara(c.cc)} className="group mb-1.5 block w-full text-left" title={`Arahkan globe ke ${c.country}`}>
						<span className="flex items-center justify-between text-[11.5px]">
							<span className="truncate text-slate-700 group-hover:text-slate-900">
								<b className="text-slate-900">{c.cc}</b> {c.country}
								{c.diblokir && <span className="ml-1 rounded bg-slate-200 px-1 text-[9.5px] font-bold text-slate-600">DIBLOKIR</span>}
							</span>
							<span className={c.serius && !c.diblokir ? "text-red-600" : "text-slate-500"}>{formatAngka(c.events)}</span>
						</span>
						<span className="mt-0.5 block h-1 overflow-hidden rounded-full bg-slate-100">
							<span
								className={`block h-full rounded-full ${c.diblokir ? "bg-slate-400" : c.serius ? "bg-red-500 shadow-[0_0_8px_rgba(239,68,68,.8)]" : "bg-emerald-500"}`}
								style={{ width: `${(c.events / maksNegara) * 100}%` }}
							/>
						</span>
					</button>
				))}
			</div>

			<div className="kali-neon-kotak pointer-events-auto w-[270px] px-3 py-2.5">
				<p className="kali-hud-label mb-2 flex items-center justify-between">
					<span>Incoming</span>
					<span className="flex items-center gap-1 normal-case tracking-normal text-red-600">
						<span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-500" /> live
					</span>
				</p>
				{!masuk.length && <p className="text-[11px] text-slate-500">menunggu serangan</p>}
				{masuk.map((e) => (
					<button key={e.id} onClick={() => pilihIp(e.ip_address)} className="mb-1 block w-full truncate rounded text-left text-[11px] leading-snug hover:bg-slate-50">
						<span className={`font-bold ${SEV_TEKS[e.severity]}`}>▲</span> <span className="text-slate-500">{new Date(e.created_at).toLocaleTimeString("id-ID")}</span>{" "}
						<span className="text-blue-600">{e.ip_address}</span> <span className="text-slate-400">{e.geo?.cc || "··"}</span>
						<span className="block truncate pl-3 text-slate-700">{e.label}</span>
					</button>
				))}
			</div>
		</div>
	);

	const kpi = [
		{ k: "Penyerang", v: formatAngka(statistik.penyerang), h: `${statistik.terlokasi} terlokasi`, warna: "text-slate-900" },
		{ k: "Negara", v: formatAngka(statistik.negara), h: "asal serangan", warna: "text-cyan-600" },
		{ k: "Kejadian", v: formatAngka(statistik.kejadian), h: `rentang ${RENTANG.find((r) => r.value === rentang)?.label}`, warna: "text-slate-900" },
		{ k: "Serius", v: formatAngka(statistik.serius), h: "kritis + tinggi", warna: statistik.serius > 0 ? "text-red-600" : "text-slate-900" },
		{ k: "Diblokir", v: formatAngka(ringkas?.blocked_count ?? statistik.diblokir), h: "IP aktif", warna: "text-emerald-600" },
		{ k: "Geo-block", v: data.blocked_countries.length ? data.blocked_countries.join(" ") : "—", h: "negara ditolak", warna: "text-amber-600" },
	];

	// Pita bawah: KPI, sebaran keparahan, legenda. Di bawah globe, bukan di atasnya.
	const pitaBawah = (
		<div className="relative z-[6] space-y-3 border-t border-white/5 px-3 py-3 sm:px-4">
			<div className="grid grid-cols-2 gap-2 @min-[640px]:grid-cols-3 @min-[1100px]:grid-cols-6">
				{kpi.map((s) => (
					<div key={s.k} className="kali-kpi min-w-0 px-3.5 py-2.5">
						<p className="kali-hud-label">{s.k}</p>
						<p className={`kali-display kali-pijar mt-0.5 truncate text-2xl font-bold ${s.warna}`}>{s.v}</p>
						<p className="truncate text-[10.5px] text-slate-500">{s.h}</p>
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
			<div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-slate-500">
				<p>
					<span className="text-red-600">●</span> kritis <span className="ml-2 text-orange-600">●</span> tinggi <span className="ml-2 text-amber-600">●</span> sedang{" "}
					<span className="ml-2 text-slate-400">✕</span> diblokir <span className="ml-2 text-emerald-600">●</span> pengunjung <span className="ml-2 text-blue-600">■</span> server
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

			{/* Hero: bar atas · globe (panel samping di atasnya) · pita KPI — tidak saling menimpa */}
			<section className={`kali-peta @container relative overflow-hidden rounded-2xl ${sim.guncang ? "kali-sim-guncang" : ""}`}>
				{barAtas}
				<HackerGlobe
					ref={globe}
					showStatic={!replayAktif && !sim.terlihat}
					overlay={
						<>
							{!sim.terlihat && !replayAktif && panelSamping}
							{replayAktif && <OverlayReplay r={replay} />}
							{panelReplay && !replayAktif && <PanelReplay r={replay} onTutup={() => setPanelReplay(false)} />}
							{sim.terlihat && <OverlaySimulasi sim={sim} />}
						</>
					}
					attackers={data.attackers}
					visitors={data.visitors}
					server={data.server}
					selectedIp={pilih?.ip}
					onSelect={(d, jenis) => setPilih({ ...d, jenis })}
					showArcs={opsi.arcs}
					showVisitors={opsi.visitors}
					autoRotate={opsi.rotate && !replayAktif}
					height={tinggiGlobe}
					skala={tinggiGlobe < 500 ? 0.4 : 0.37}
				/>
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

			<div className="grid gap-4 xl:grid-cols-2 [&>*]:min-w-0">
				{pilih ? (
					<IntelIp key={pilih.ip} item={pilih} onClose={() => setPilih(null)} onChanged={muat} />
				) : (
					<Card title="top targets" subtitle="IP paling berbahaya — klik untuk intel & blokir" icon={FiCrosshair} bodyClass="p-0">
						<ul className="max-h-[420px] divide-y divide-slate-100 overflow-auto text-[12px]">
							{data.attackers.slice(0, 20).map((a) => (
								<li key={a.ip}>
									<button onClick={() => setPilih({ ...a, jenis: "attacker" })} className="flex w-full items-center gap-2 px-4 py-1.5 text-left hover:bg-slate-50">
										<SeverityBadge severity={a.severity} />
										<span className="w-[120px] shrink-0 truncate text-slate-800">{a.ip}</span>
<span className="w-6 shrink-0 text-slate-500">{a.geo?.cc || (a.private ? "LAN" : "··")}</span>
											{a.negara_diblokir && !a.blocked && <span className="shrink-0 rounded bg-slate-200 px-1 text-[9.5px] font-bold text-slate-600">negara diblokir</span>}
										<span className="min-w-0 flex-1 truncate text-slate-500">{a.types.join(", ")}</span>
<span className={a.blocked || a.negara_diblokir ? "text-slate-400 line-through" : "text-slate-700"}>{a.n}</span>
									</button>
								</li>
							))}
							{!data.attackers.length && <li className="px-4 py-6 text-center text-xs text-slate-500">Tidak ada penyerang. Sistem bersih.</li>}
						</ul>
					</Card>
				)}
				<PanelNegara data={data} onChanged={muat} />
			</div>

			<UmpanLangsung onPilihIp={pilihIp} onBaru={tembakLangsung} onBaris={setTerbaru} />
		</div>
	);
};

export default ThreatMapTab;
