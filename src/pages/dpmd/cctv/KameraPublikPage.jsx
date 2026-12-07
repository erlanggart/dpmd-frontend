import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { MapContainer, TileLayer, Marker, Tooltip, useMap } from "react-leaflet";
import L from "leaflet";
import Hls from "hls.js";
import toast from "react-hot-toast";
import {
	Search, LayoutGrid, Map as MapIcon, Plus, Pencil, Trash2, X, Radio, Video, MapPin,
	ChevronLeft, ChevronRight, ExternalLink, Play, WifiOff, RotateCw, Loader2,
} from "lucide-react";
import { showAlert } from "../../../components/AlertPopup";
import { buatKameraPublik, getCuplikanKameraPublik, getKameraPublik, hapusKameraPublik, ubahKameraPublik } from "../../../api/kameraPublikApi";
import { ambilToken } from "../../../utils/tokenSesi";
import { useAksesCctv } from "../../../hooks/useAksesCctv";

const KOSONG = { nama: "", provinsi: "Jawa Barat", kota: "Kabupaten Bogor", kecamatan: "", lat: "", lng: "", protokol: "hls", url: "", sumber_nama: "", sumber_url: "", aktif: true };
const PROTOKOL = ["hls", "iframe", "mjpeg", "image"];
const LABEL_PROTO = { hls: "Video langsung (HLS)", iframe: "YouTube / halaman web", mjpeg: "MJPEG", image: "Gambar berkala" };
const UKURAN_HALAMAN = [12, 24, 48];
const inputKelas = "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-100";

const isYouTube = (u = "") => /youtube\.com|youtu\.be/i.test(u);
const ytId = (u = "") => (u.match(/(?:embed\/|v=|youtu\.be\/)([A-Za-z0-9_-]{11})/) || [])[1];
const ytThumb = (u) => { const id = ytId(u); return id ? `https://img.youtube.com/vi/${id}/hqdefault.jpg` : null; };
const wilayahDari = (k) => k.kota || k.provinsi;
const lokasi = (k) => [k.kecamatan, k.kota || k.provinsi].filter(Boolean).join(", ");
const hitungPer = (xs, kunci) => {
	const hitung = new Map();
	xs.forEach((k) => { const w = kunci(k); if (w) hitung.set(w, (hitung.get(w) || 0) + 1); });
	return [...hitung.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
};
// Semua restreamer BSW Kota Bogor dialirkan lewat proxy origin: dari jaringan
// kantor unduhan langsung hanya ±25 KB/s (stream rata-rata 4 Mbps), lewat server ±3 MB/s.
const proxikanHls = (u = "") => {
	const m = u.match(/^https:\/\/(restreamer\d{0,2})\.kotabogor\.go\.id\/memfs\/(.+)$/i);
	if (m) return `/api/cctv-hls/${m[1]}/${m[2]}`;
	// Tol Cimanggis–Cibitung: sertifikat hulu kedaluwarsa, browser menolak langsung.
	const c = u.match(/^https:\/\/streaming-cct\.co\.id\/LiveApp\/streams\/([A-Za-z0-9]+\.m3u8)$/i);
	return c ? `/api/cctv-hls/cct/${c[1]}` : u;
};
// Proxy wajib login (bukan relay terbuka & tidak memakan rate-limit IP kantor).
// Hanya ke origin sendiri: stream tol (Jasa Marga/TJT) diambil langsung dan tidak boleh menerima token.
const sisipToken = (xhr, u) => {
	const t = ambilToken();
	if (t && new URL(u, window.location.href).origin === window.location.origin) xhr.setRequestHeader("Authorization", `Bearer ${t}`);
};
const lalu = (waktu, kini) => {
	const d = Math.max(0, Math.round((kini - waktu) / 1000));
	return d < 60 ? `${d} dtk lalu` : `${Math.round(d / 60)} mnt lalu`;
};

/* ---------- Cuplikan bergilir ----------
 * Stream BSW 1–9 Mbps tanpa varian kecil, jadi kartu galeri tidak memutar video.
 * Server membuat JPEG ±25 KB per kamera (ffmpeg, cache 60 dtk, dibagi semua penonton);
 * kartu yang terlihat memintanya bergilir dan menyegarkan tiap SEGAR_MS.
 * Video live hanya di pemutar besar. */
const KERJA = 4; // server sendiri membatasi ffmpeg serentak
const SEGAR_MS = 60000;
const ULANG_CEPAT_MS = 15000;
const cuplikan = new Map(); // id -> { src, waktu, gagal, beruntun, ulangPada }
const pendengar = new Set();
const terdaftar = new Map(); // id -> jumlah kartu yang menampilkannya
const sedang = new Set();
let jeda = 0;
let jumlahGagal = 0;

const langganan = (fn) => { pendengar.add(fn); return () => pendengar.delete(fn); };
const setCuplikan = (id, isi) => {
	const lama = cuplikan.get(id)?.src;
	if (lama && lama !== isi.src && lama.startsWith("blob:")) URL.revokeObjectURL(lama);
	cuplikan.set(id, isi);
	jumlahGagal = [...cuplikan.values()].filter((c) => c.gagal).length;
	pendengar.forEach((fn) => fn());
};
const useCuplikan = (id) => useSyncExternalStore(langganan, () => cuplikan.get(id));
const useJumlahGagal = () => useSyncExternalStore(langganan, () => jumlahGagal);

const ambilBingkai = async (id) => {
	const r = await getCuplikanKameraPublik(id);
	// Server memberi umur JPEG (bisa hingga 60 dtk di cache-nya), dihitung ke jam lokal.
	return { src: URL.createObjectURL(r.data), waktu: Date.now() - (Number(r.headers["x-cuplikan-umur"]) || 0) };
};

const pompa = () => {
	if (jeda > 0 || document.hidden) return;
	const kini = Date.now();
	const jatuhTempo = [...terdaftar.entries()]
		.filter(([id]) => !sedang.has(id))
		.map(([id]) => { const c = cuplikan.get(id); return [id, c?.ulangPada ?? (c ? c.waktu + SEGAR_MS : 0)]; })
		.filter(([, tempo]) => kini >= tempo)
		.sort((a, b) => a[1] - b[1]);
	for (const [id] of jatuhTempo) {
		if (sedang.size >= KERJA) break;
		sedang.add(id);
		ambilBingkai(id)
			.then(({ src, waktu }) => setCuplikan(id, { src, waktu, gagal: false }))
			.catch(() => {
				// Sumber BSW sering tersendat sesaat lalu pulih: gagal pertama dicoba lagi cepat
				// (gambar lama tetap tampil), baru "Tanpa sinyal" setelah 2 kali beruntun.
				const lama = cuplikan.get(id) || {};
				const beruntun = (lama.beruntun || 0) + 1;
				const jedaUlang = beruntun >= 2 ? SEGAR_MS : ULANG_CEPAT_MS;
				setCuplikan(id, { ...lama, beruntun, gagal: beruntun >= 2, ulangPada: Date.now() + jedaUlang });
			})
			.finally(() => { sedang.delete(id); pompa(); });
	}
};
setInterval(pompa, 5000);
document.addEventListener("visibilitychange", pompa);

const useDaftarCuplikan = (id, mau) => {
	useEffect(() => {
		if (!mau) return undefined;
		terdaftar.set(id, (terdaftar.get(id) || 0) + 1);
		pompa();
		return () => {
			const n = terdaftar.get(id) || 0;
			if (n <= 1) terdaftar.delete(id); else terdaftar.set(id, n - 1);
		};
	}, [id, mau]);
};
const ulangCuplikan = (id) => { setCuplikan(id, { ...cuplikan.get(id), gagal: false, beruntun: 0, ulangPada: 0 }); pompa(); };

/* ---------- Pemutar live (lightbox) ---------- */
const PemutarHls = ({ url, poster }) => {
	const ref = useRef(null);
	const [status, setStatus] = useState("menyambung"); // menyambung | main | gagal
	const [coba, setCoba] = useState(0);
	useEffect(() => {
		const v = ref.current;
		if (!v) return undefined;
		setStatus("menyambung");
		const main = () => setStatus("main");
		v.addEventListener("playing", main);
		if (!Hls.isSupported()) {
			v.src = proxikanHls(url);
			v.addEventListener("error", () => setStatus("gagal"), { once: true });
			return () => v.removeEventListener("playing", main);
		}
		const hls = new Hls({ xhrSetup: sisipToken, enableWorker: true, liveSyncDurationCount: 3, maxBufferLength: 10 });
		let ulangJaringan = 0;
		let ulangMedia = 0;
		let tunda;
		hls.on(Hls.Events.ERROR, (_, d) => {
			if (!d.fatal) return;
			if (d.type === Hls.ErrorTypes.NETWORK_ERROR && ulangJaringan < 3) {
				ulangJaringan += 1;
				tunda = setTimeout(() => hls.startLoad(-1), 1500 * ulangJaringan);
			} else if (d.type === Hls.ErrorTypes.MEDIA_ERROR && ulangMedia < 2) {
				ulangMedia += 1;
				if (ulangMedia === 2) hls.swapAudioCodec();
				hls.recoverMediaError();
			} else {
				setStatus("gagal");
				hls.destroy();
			}
		});
		hls.loadSource(proxikanHls(url));
		hls.attachMedia(v);
		return () => { clearTimeout(tunda); v.removeEventListener("playing", main); hls.destroy(); };
	}, [url, coba]);

	return (
		<>
			<video ref={ref} controls autoPlay muted playsInline poster={poster} className="h-full w-full bg-black object-contain" />
			{status !== "main" && (
				<div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/45">
					{status === "menyambung" ? (
						<span className="inline-flex items-center gap-2 rounded-full bg-black/60 px-4 py-2 text-sm text-white"><Loader2 className="h-4 w-4 animate-spin" />Menyambungkan siaran…</span>
					) : (
						<div className="pointer-events-auto text-center text-white">
							<WifiOff className="mx-auto mb-2 h-9 w-9 text-slate-300" />
							<p className="text-sm font-medium">Sumber kamera tidak merespons</p>
							<p className="mt-0.5 text-xs text-slate-300">Gangguan ada di server CCTV pemilik kamera.</p>
							<button type="button" onClick={() => setCoba((c) => c + 1)} className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1.5 text-sm hover:bg-white/25"><RotateCw className="h-4 w-4" />Coba lagi</button>
						</div>
					)}
				</div>
			)}
		</>
	);
};

const PemutarGambar = ({ url, segar }) => {
	const [detak, setDetak] = useState(Date.now());
	useEffect(() => {
		if (!segar) return undefined;
		const t = setInterval(() => setDetak(Date.now()), 3000);
		return () => clearInterval(t);
	}, [segar]);
	const src = segar ? `${url}${url.includes("?") ? "&" : "?"}_=${detak}` : url;
	return <img src={src} alt="Kamera" className="h-full w-full bg-black object-contain" />;
};

// Crop chrome YouTube (bar/judul merah) dengan membesarkan iframe lalu menyembunyikan tepinya.
const PemutarIframe = ({ url, nama }) => {
	if (isYouTube(url)) {
		return (
			<div className="absolute inset-0 overflow-hidden bg-black">
				<iframe src={url} title={nama} allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen className="absolute left-1/2 w-[101%] -translate-x-1/2 border-0" style={{ top: "-12%", height: "124%" }} />
			</div>
		);
	}
	return <iframe src={url} title={nama} loading="lazy" className="h-full w-full border-0 bg-black" />;
};

const Pemutar = ({ kamera, poster }) => {
	const { protokol, url, nama } = kamera;
	if (protokol === "iframe") return <PemutarIframe url={url} nama={nama} />;
	if (protokol === "hls") return <PemutarHls key={url} url={url} poster={poster} />;
	return <PemutarGambar key={url} url={url} segar={protokol === "image"} />;
};

/* ---------- Kartu galeri ---------- */
const KartuKamera = ({ kamera, kini, onBuka }) => {
	const ref = useRef(null);
	const [tampak, setTampak] = useState(false);
	useEffect(() => {
		const el = ref.current;
		if (!el) return undefined;
		const io = new IntersectionObserver(([e]) => setTampak(e.isIntersecting), { rootMargin: "200px" });
		io.observe(el);
		return () => io.disconnect();
	}, []);

	const id = String(kamera.id);
	const hls = kamera.protokol === "hls";
	useDaftarCuplikan(id, tampak && kamera.aktif && hls);
	const c = useCuplikan(id);
	const gambar = hls ? c?.src : kamera.protokol === "iframe" ? ytThumb(kamera.url) : kamera.url;
	const gagal = hls && c?.gagal;

	return (
		<div ref={ref} className="group relative overflow-hidden rounded-xl border border-slate-200 bg-slate-900 shadow-sm transition hover:-translate-y-0.5 hover:border-sky-300 hover:shadow-lg">
			<button type="button" onClick={onBuka} className="block w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400" title={`Putar ${kamera.nama}`}>
				<div className="relative aspect-video w-full overflow-hidden bg-slate-800">
					{gambar ? (
						<img src={gambar} alt={kamera.nama} loading="lazy" className={`h-full w-full object-cover transition duration-500 group-hover:scale-[1.03] ${gagal ? "opacity-40 grayscale" : ""}`} />
					) : gagal ? null : (
						<div className="absolute inset-0 animate-pulse bg-gradient-to-br from-slate-700 to-slate-800" />
					)}
					{gagal && !gambar && <div className="absolute inset-0 bg-gradient-to-br from-slate-800 to-slate-900" />}
					<div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/10 to-transparent" />

					{/* Status di pojok kiri atas */}
					<div className="absolute left-2 top-2 flex items-center gap-1">
						{!kamera.aktif ? (
							<span className="rounded-full bg-slate-700/90 px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-300">Nonaktif</span>
						) : gagal ? (
							<span className="inline-flex items-center gap-1 rounded-full bg-amber-500/95 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-950"><WifiOff className="h-3 w-3" />Tanpa sinyal</span>
						) : (
							<span className="inline-flex items-center gap-1 rounded-full bg-rose-600/90 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />Live</span>
						)}
						{kamera.protokol === "iframe" && <span className="rounded-full bg-black/55 px-2 py-0.5 text-[10px] font-medium text-white">YouTube</span>}
					</div>

					{/* Tengah: memuat / tombol putar */}
					{hls && kamera.aktif && !gambar && !gagal && (
						<span className="absolute inset-0 flex items-center justify-center text-xs text-slate-300"><Loader2 className="mr-1.5 h-4 w-4 animate-spin" />Mengambil cuplikan…</span>
					)}
					{gagal && !gambar && (
						<span className="absolute inset-0 flex flex-col items-center justify-center text-xs text-slate-400"><WifiOff className="mb-1 h-6 w-6" />Sumber tidak merespons</span>
					)}
					<span className="absolute inset-0 flex items-center justify-center opacity-0 transition group-hover:opacity-100">
						<span className="grid h-12 w-12 place-items-center rounded-full bg-white/90 text-slate-900 shadow-lg"><Play className="ml-0.5 h-5 w-5 fill-current" /></span>
					</span>

					<div className="absolute inset-x-0 bottom-0 p-2.5">
						<p className="truncate text-sm font-semibold text-white drop-shadow">{kamera.nama}</p>
						<div className="flex items-center justify-between gap-2 text-[11px] text-slate-300">
							<span className="truncate">{lokasi(kamera)}</span>
							{hls && c?.src && !gagal && <span className="shrink-0 text-slate-400">{lalu(c.waktu, kini)}</span>}
						</div>
					</div>
				</div>
			</button>
			{gagal && (
				<button type="button" onClick={() => ulangCuplikan(id)} className="absolute right-2 top-2 rounded-full bg-black/55 p-1.5 text-white opacity-0 transition hover:bg-black/80 group-hover:opacity-100" title="Coba ambil ulang">
					<RotateCw className="h-3.5 w-3.5" />
				</button>
			)}
		</div>
	);
};

const KerangkaKartu = () => (
	<div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
		<div className="aspect-video w-full animate-pulse bg-slate-200" />
	</div>
);

/* ---------- Pagination ---------- */
const nomorHalaman = (kini, total) => {
	if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
	const set = [...new Set([1, total, kini - 1, kini, kini + 1])].filter((n) => n >= 1 && n <= total).sort((a, b) => a - b);
	return set.flatMap((n, i) => (i && n - set[i - 1] > 1 ? ["…", n] : [n]));
};

const Paginasi = ({ halaman, totalHalaman, setHalaman, ukuran, setUkuran, total }) => {
	const awal = total ? (halaman - 1) * ukuran + 1 : 0;
	const akhir = Math.min(total, halaman * ukuran);
	const tombol = "grid h-9 min-w-9 place-items-center rounded-lg px-2 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-40";
	return (
		<div className="flex flex-col items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm sm:flex-row">
			<p className="text-sm text-slate-600">
				Menampilkan <span className="font-semibold text-slate-900">{awal}–{akhir}</span> dari <span className="font-semibold text-slate-900">{total}</span> kamera
			</p>
			<div className="flex items-center gap-1">
				<button type="button" onClick={() => setHalaman(halaman - 1)} disabled={halaman <= 1} className={`${tombol} text-slate-600 hover:bg-slate-100`} aria-label="Halaman sebelumnya"><ChevronLeft className="h-4 w-4" /></button>
				{nomorHalaman(halaman, totalHalaman).map((n, i) => (n === "…" ? (
					<span key={`j${i}`} className="px-1 text-slate-400">…</span>
				) : (
					<button key={n} type="button" onClick={() => setHalaman(n)} aria-current={n === halaman ? "page" : undefined} className={`${tombol} ${n === halaman ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"}`}>{n}</button>
				)))}
				<button type="button" onClick={() => setHalaman(halaman + 1)} disabled={halaman >= totalHalaman} className={`${tombol} text-slate-600 hover:bg-slate-100`} aria-label="Halaman berikutnya"><ChevronRight className="h-4 w-4" /></button>
			</div>
			<label className="flex items-center gap-2 text-sm text-slate-600">
				Per halaman
				<select value={ukuran} onChange={(e) => setUkuran(Number(e.target.value))} className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm focus:border-sky-400 focus:outline-none">
					{UKURAN_HALAMAN.map((u) => <option key={u} value={u}>{u}</option>)}
				</select>
			</label>
		</div>
	);
};

/* ---------- Lightbox pemutar ---------- */
const Lightbox = ({ kamera, posisi, total, onTutup, onPrev, onNext, onUbah, onHapus }) => {
	// Bebaskan bandwidth untuk siaran live: cuplikan galeri berhenti selama pemutar terbuka.
	useEffect(() => { jeda += 1; return () => { jeda -= 1; pompa(); }; }, []);
	useEffect(() => {
		const onKey = (e) => {
			if (e.key === "Escape") onTutup();
			if (e.key === "ArrowLeft") onPrev();
			if (e.key === "ArrowRight") onNext();
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [onTutup, onPrev, onNext]);
	const c = useCuplikan(String(kamera.id));

	return (
		<div className="fixed inset-0 z-[1200] flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm" onClick={onTutup}>
			<div className="relative w-full max-w-5xl overflow-hidden rounded-2xl bg-slate-900 shadow-2xl ring-1 ring-white/10" onClick={(e) => e.stopPropagation()}>
				<div className="relative aspect-video w-full bg-black">
					<Pemutar kamera={kamera} poster={c?.src} />
					<button type="button" onClick={onTutup} className="absolute right-3 top-3 z-10 rounded-full bg-black/55 p-1.5 text-white transition hover:bg-black/80" title="Tutup (Esc)"><X className="h-5 w-5" /></button>
					<span className="absolute left-3 top-3 z-10 rounded-full bg-black/55 px-2.5 py-1 text-xs font-medium text-white">{posisi} / {total}</span>
					<button type="button" onClick={onPrev} className="absolute left-2 top-1/2 z-10 -translate-y-1/2 rounded-full bg-black/45 p-2 text-white transition hover:bg-black/75" title="Sebelumnya (←)"><ChevronLeft className="h-6 w-6" /></button>
					<button type="button" onClick={onNext} className="absolute right-2 top-1/2 z-10 -translate-y-1/2 rounded-full bg-black/45 p-2 text-white transition hover:bg-black/75" title="Berikutnya (→)"><ChevronRight className="h-6 w-6" /></button>
				</div>
				<div className="flex flex-wrap items-center justify-between gap-3 p-4">
					<div className="min-w-0">
						<h3 className="truncate text-base font-semibold text-white">{kamera.nama}</h3>
						<p className="mt-0.5 flex items-center gap-1 text-sm text-slate-300"><MapPin className="h-3.5 w-3.5" />{lokasi(kamera)}</p>
						{kamera.sumber_nama && (
							<p className="mt-1 text-xs text-slate-400">
								Sumber:{" "}
								{kamera.sumber_url
									? <a href={kamera.sumber_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 text-sky-400 hover:underline">{kamera.sumber_nama}<ExternalLink className="h-3 w-3" /></a>
									: <span className="text-slate-300">{kamera.sumber_nama}</span>}
							</p>
						)}
					</div>
					<div className="flex items-center gap-2">
						<span className="hidden text-xs text-slate-500 sm:inline">← → pindah kamera · Esc tutup</span>
						{onUbah && <>
						<button type="button" onClick={() => onUbah(kamera)} className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-2 text-sm text-slate-200 transition hover:bg-white/10"><Pencil className="h-4 w-4" />Ubah</button>
						<button type="button" onClick={() => onHapus(kamera)} className="rounded-lg border border-white/15 p-2 text-rose-400 transition hover:bg-rose-500/15" title="Hapus"><Trash2 className="h-4 w-4" /></button>
						</>}
					</div>
				</div>
			</div>
		</div>
	);
};

/* ---------- Peta ---------- */
const titikIkon = (warna) => L.divIcon({
	className: "",
	iconSize: [18, 18],
	iconAnchor: [9, 9],
	html: `<span style="display:block;width:18px;height:18px;border-radius:9999px;background:${warna};border:3px solid #fff;box-shadow:0 1px 5px rgba(0,0,0,.45)"></span>`,
});
const IKON_AKTIF = titikIkon("#e11d48");
const IKON_NONAKTIF = titikIkon("#64748b");

const PasBatas = ({ titik }) => {
	const peta = useMap();
	useEffect(() => { if (titik.length) peta.fitBounds(titik, { padding: [40, 40], maxZoom: 14 }); }, [titik, peta]);
	return null;
};

/* ---------- Form tambah/ubah ---------- */
const Kolom = ({ label, children, className = "" }) => (
	<label className={`block ${className}`}>
		<span className="mb-1 block text-xs font-medium text-slate-600">{label}</span>
		{children}
	</label>
);

const FormKamera = ({ form, setForm, menyimpan, onSimpan, onTutup }) => {
	const isi = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
	return (
		<div className="fixed inset-0 z-[1100] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm" onClick={onTutup}>
			<form onSubmit={onSimpan} className="max-h-[92vh] w-full max-w-lg space-y-3 overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
				<div className="flex items-center justify-between">
					<h3 className="text-base font-semibold text-slate-900">{form.id ? "Ubah kamera" : "Tambah kamera"}</h3>
					<button type="button" onClick={onTutup} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"><X className="h-5 w-5" /></button>
				</div>
				<Kolom label="Nama kamera"><input required className={inputKelas} placeholder="mis. Simpang Tugu Kujang" value={form.nama} onChange={isi("nama")} /></Kolom>
				<div className="grid grid-cols-2 gap-3">
					<Kolom label="Provinsi"><input required className={inputKelas} value={form.provinsi} onChange={isi("provinsi")} /></Kolom>
					<Kolom label="Kota/Kabupaten"><input className={inputKelas} value={form.kota || ""} onChange={isi("kota")} /></Kolom>
					<Kolom label="Kecamatan"><input className={inputKelas} placeholder="mis. Bogor Tengah" value={form.kecamatan || ""} onChange={isi("kecamatan")} /></Kolom>
					<div />
					<Kolom label="Lintang (lat)"><input required type="number" step="any" className={inputKelas} placeholder="-6.59" value={form.lat} onChange={isi("lat")} /></Kolom>
					<Kolom label="Bujur (lng)"><input required type="number" step="any" className={inputKelas} placeholder="106.80" value={form.lng} onChange={isi("lng")} /></Kolom>
				</div>
				<Kolom label="Jenis siaran">
					<select className={inputKelas} value={form.protokol} onChange={isi("protokol")}>
						{PROTOKOL.map((p) => <option key={p} value={p}>{LABEL_PROTO[p]}</option>)}
					</select>
				</Kolom>
				<Kolom label="URL siaran"><input required className={inputKelas} placeholder="https://…/stream.m3u8 atau tautan embed YouTube" value={form.url} onChange={isi("url")} /></Kolom>
				<div className="grid grid-cols-2 gap-3">
					<Kolom label="Nama sumber"><input required className={inputKelas} placeholder="mis. Diskominfo Kota Bogor" value={form.sumber_nama} onChange={isi("sumber_nama")} /></Kolom>
					<Kolom label="Tautan sumber (opsional)"><input className={inputKelas} value={form.sumber_url || ""} onChange={isi("sumber_url")} /></Kolom>
				</div>
				<label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={!!form.aktif} onChange={(e) => setForm((f) => ({ ...f, aktif: e.target.checked }))} /> Tampilkan sebagai kamera aktif</label>
				<div className="flex justify-end gap-2 pt-1">
					<button type="button" onClick={onTutup} className="rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50">Batal</button>
					<button type="submit" disabled={menyimpan} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60">{menyimpan ? "Menyimpan…" : "Simpan"}</button>
				</div>
			</form>
		</div>
	);
};

/* ---------- Halaman ---------- */
const KameraPublikPage = () => {
	const [daftar, setDaftar] = useState([]);
	const [memuat, setMemuat] = useState(true);
	const [tampilan, setTampilan] = useState("galeri"); // galeri | peta
	const [cari, setCari] = useState("");
	const [wilayah, setWilayah] = useState("semua");
	const [kec, setKec] = useState("semua");
	const [halaman, setHalaman] = useState(1);
	const [ukuran, setUkuran] = useState(12);
	const [bukaId, setBukaId] = useState(null);
	const [form, setForm] = useState(null);
	const [menyimpan, setMenyimpan] = useState(false);
	const [kini, setKini] = useState(Date.now());
	const atasRef = useRef(null);
	const jumlahGagalSinyal = useJumlahGagal();
	// Pengguna berizin "publik" hanya melihat; tambah/ubah/hapus khusus superadmin.
	const pengelola = !!useAksesCctv().akses?.superadmin;

	useEffect(() => { const t = setInterval(() => setKini(Date.now()), 15000); return () => clearInterval(t); }, []);

	const muat = useCallback(async () => {
		try {
			const r = await getKameraPublik();
			setDaftar(r.data?.data || []);
		} catch (e) {
			toast.error(e.response?.data?.message || "Gagal memuat kamera publik.");
		} finally { setMemuat(false); }
	}, []);
	useEffect(() => { muat(); }, [muat]);

	const daftarWilayah = useMemo(() => hitungPer(daftar, wilayahDari), [daftar]);
	// Daerah tingkat dua: kecamatan di dalam kota/kabupaten yang dipilih.
	const daftarKec = useMemo(
		() => (wilayah === "semua" ? [] : hitungPer(daftar.filter((k) => wilayahDari(k) === wilayah), (k) => k.kecamatan)),
		[daftar, wilayah],
	);
	useEffect(() => { setKec("semua"); }, [wilayah]);

	const terfilter = useMemo(() => {
		const q = cari.trim().toLowerCase();
		return daftar.filter((k) =>
			(wilayah === "semua" || wilayahDari(k) === wilayah) &&
			(kec === "semua" || k.kecamatan === kec) &&
			(!q || [k.nama, k.kecamatan, k.kota, k.provinsi, k.sumber_nama].filter(Boolean).join(" ").toLowerCase().includes(q)));
	}, [daftar, cari, wilayah, kec]);

	const totalHalaman = Math.max(1, Math.ceil(terfilter.length / ukuran));
	useEffect(() => { setHalaman(1); }, [cari, wilayah, kec, ukuran]);
	useEffect(() => { if (halaman > totalHalaman) setHalaman(totalHalaman); }, [halaman, totalHalaman]);
	const isiHalaman = terfilter.slice((halaman - 1) * ukuran, halaman * ukuran);
	const gantiHalaman = (n) => {
		setHalaman(Math.min(totalHalaman, Math.max(1, n)));
		atasRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
	};

	const idxBuka = terfilter.findIndex((k) => String(k.id) === String(bukaId));
	const kameraBuka = idxBuka >= 0 ? terfilter[idxBuka] : null;
	const geser = (d) => {
		if (!terfilter.length) return;
		const n = (idxBuka + d + terfilter.length) % terfilter.length;
		setBukaId(String(terfilter[n].id));
		setHalaman(Math.floor(n / ukuran) + 1); // galeri ikut ke halaman kamera yang sedang diputar
	};

	const titikPeta = useMemo(() => terfilter.map((k) => [k.lat, k.lng]), [terfilter]);

	const simpan = async (e) => {
		e.preventDefault();
		setMenyimpan(true);
		try {
			const { id, ...isi } = form;
			const kirim = { ...isi, lat: Number(isi.lat), lng: Number(isi.lng) };
			await (id ? ubahKameraPublik(id, kirim) : buatKameraPublik(kirim));
			toast.success("Kamera tersimpan.");
			setForm(null);
			muat();
		} catch (err) {
			toast.error(err.response?.data?.message || "Gagal menyimpan.");
		} finally { setMenyimpan(false); }
	};

	const hapus = async (k) => {
		const ok = await showAlert({ title: "Hapus kamera?", text: `"${k.nama}" akan dihapus.`, icon: "warning", showCancelButton: true, confirmButtonText: "Hapus", cancelButtonText: "Batal" });
		if (!ok.isConfirmed) return;
		try { await hapusKameraPublik(k.id); toast.success("Kamera dihapus."); setBukaId(null); muat(); }
		catch (e) { toast.error(e.response?.data?.message || "Gagal menghapus."); }
	};

	const aktifCount = daftar.filter((k) => k.aktif).length;
	const chip = (aktif) => `inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-medium transition ${aktif ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50"}`;
	const jumlahChip = (aktif) => `rounded-full px-1.5 text-[10px] ${aktif ? "bg-white/20" : "bg-slate-100 text-slate-500"}`;

	return (
		<div className="space-y-4">
			{/* Header */}
			<div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-slate-900 via-slate-900 to-sky-950 p-5 text-white shadow-sm ring-1 ring-slate-800">
				<div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-sky-500/15 blur-3xl" />
				<div className="relative flex flex-wrap items-center justify-between gap-4">
					<div className="flex items-center gap-3">
						<span className="grid h-12 w-12 place-items-center rounded-xl bg-white/10 ring-1 ring-white/15"><Radio className="h-6 w-6" /></span>
						<div>
							<h1 className="text-lg font-bold">Kamera Publik</h1>
							<p className="text-sm text-slate-300">Klik kamera untuk menonton siaran langsung. Gambar di galeri diperbarui otomatis tiap menit.</p>
						</div>
					</div>
					<div className="flex flex-wrap items-center gap-2 text-sm">
						<span className="inline-flex items-center gap-1.5 rounded-full bg-rose-600/90 px-3 py-1 font-semibold"><span className="h-2 w-2 animate-pulse rounded-full bg-white" />{aktifCount} aktif</span>
						<span className="rounded-full bg-white/10 px-3 py-1">{daftar.length} kamera</span>
						{jumlahGagalSinyal > 0 && <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-3 py-1 text-amber-200"><WifiOff className="h-3.5 w-3.5" />{jumlahGagalSinyal} tanpa sinyal</span>}
					</div>
				</div>
			</div>

			{/* Toolbar */}
			<div ref={atasRef} className="scroll-mt-4 space-y-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
				<div className="flex flex-wrap items-center gap-2">
					<div className="relative min-w-[220px] flex-1">
						<Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
						<input value={cari} onChange={(e) => setCari(e.target.value)} placeholder="Cari nama jalan, simpang, atau lokasi…" className={`${inputKelas} pl-9 pr-8`} />
						{cari && <button type="button" onClick={() => setCari("")} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-600" aria-label="Hapus pencarian"><X className="h-4 w-4" /></button>}
					</div>
					<div className="flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
						{[["galeri", "Galeri", LayoutGrid], ["peta", "Peta", MapIcon]].map(([v, l, Ikon]) => (
							<button key={v} type="button" onClick={() => setTampilan(v)} className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${tampilan === v ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"}`}><Ikon className="h-3.5 w-3.5" />{l}</button>
						))}
					</div>
					{pengelola && <button type="button" onClick={() => setForm({ ...KOSONG })} className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-sky-700"><Plus className="h-4 w-4" />Tambah kamera</button>}
				</div>
				{daftarWilayah.length > 1 && (
					<div className="flex gap-1.5 overflow-x-auto pb-0.5">
						<button type="button" onClick={() => setWilayah("semua")} className={chip(wilayah === "semua")}>Semua wilayah <span className={jumlahChip(wilayah === "semua")}>{daftar.length}</span></button>
						{daftarWilayah.map(([w, n]) => (
							<button key={w} type="button" onClick={() => setWilayah(w)} className={chip(wilayah === w)}><MapPin className="h-3 w-3" />{w} <span className={jumlahChip(wilayah === w)}>{n}</span></button>
						))}
					</div>
				)}
				{daftarKec.length > 1 && (
					<div className="flex items-center gap-1.5 overflow-x-auto border-l-2 border-sky-200 pb-0.5 pl-2.5">
						<span className="whitespace-nowrap text-[11px] font-medium uppercase tracking-wide text-slate-400">Kecamatan</span>
						<button type="button" onClick={() => setKec("semua")} className={chip(kec === "semua")}>Semua <span className={jumlahChip(kec === "semua")}>{daftarKec.reduce((n, [, j]) => n + j, 0)}</span></button>
						{daftarKec.map(([w, n]) => (
							<button key={w} type="button" onClick={() => setKec(w)} className={chip(kec === w)}>{w} <span className={jumlahChip(kec === w)}>{n}</span></button>
						))}
					</div>
				)}
			</div>

			{/* Konten */}
			{memuat ? (
				<div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
					{Array.from({ length: 8 }, (_, i) => <KerangkaKartu key={i} />)}
				</div>
			) : terfilter.length === 0 ? (
				<div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
					<Video className="mx-auto mb-3 h-10 w-10 text-slate-300" />
					<p className="text-sm font-medium text-slate-600">{daftar.length === 0 ? "Belum ada kamera." : "Tidak ada kamera yang cocok."}</p>
					<p className="mt-1 text-xs text-slate-400">{daftar.length === 0 ? (pengelola ? "Klik Tambah kamera untuk mendaftarkan kamera publik." : "Belum ada kamera publik yang terdaftar.") : "Ubah kata kunci atau pilih wilayah lain."}</p>
					{daftar.length > 0 && <button type="button" onClick={() => { setCari(""); setWilayah("semua"); }} className="mt-4 rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50">Tampilkan semua</button>}
				</div>
			) : tampilan === "galeri" ? (
				<>
					<div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
						{isiHalaman.map((k) => <KartuKamera key={k.id} kamera={k} kini={kini} onBuka={() => setBukaId(String(k.id))} />)}
					</div>
					{terfilter.length > UKURAN_HALAMAN[0] && (
						<Paginasi halaman={halaman} totalHalaman={totalHalaman} setHalaman={gantiHalaman} ukuran={ukuran} setUkuran={setUkuran} total={terfilter.length} />
					)}
				</>
			) : (
				<div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
					<MapContainer center={[-6.595, 106.806]} zoom={12} className="h-[65vh] min-h-[420px] w-full">
						<TileLayer attribution="&copy; OpenStreetMap" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
						{terfilter.map((k) => (
							<Marker key={k.id} position={[k.lat, k.lng]} icon={k.aktif ? IKON_AKTIF : IKON_NONAKTIF} eventHandlers={{ click: () => setBukaId(String(k.id)) }}>
								<Tooltip direction="top" offset={[0, -8]}>
									<span className="font-semibold">{k.nama}</span><br /><span className="text-slate-500">Klik untuk menonton</span>
								</Tooltip>
							</Marker>
						))}
						<PasBatas titik={titikPeta} />
					</MapContainer>
					<p className="border-t border-slate-100 px-4 py-2 text-xs text-slate-500">{terfilter.length} kamera di peta · klik titik untuk menonton siaran langsung</p>
				</div>
			)}

			{kameraBuka && (
				<Lightbox
					kamera={kameraBuka}
					posisi={idxBuka + 1}
					total={terfilter.length}
					onTutup={() => setBukaId(null)}
					onPrev={() => geser(-1)}
					onNext={() => geser(1)}
					onUbah={pengelola ? (k) => { setBukaId(null); setForm({ ...KOSONG, ...k, id: k.id }); } : null}
					onHapus={hapus}
				/>
			)}

			{form && <FormKamera form={form} setForm={setForm} menyimpan={menyimpan} onSimpan={simpan} onTutup={() => setForm(null)} />}
		</div>
	);
};

export default KameraPublikPage;
