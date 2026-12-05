import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MapContainer, TileLayer, Marker, useMap } from "react-leaflet";
import L from "leaflet";
import Hls from "hls.js";
import toast from "react-hot-toast";
import {
	Search, LayoutGrid, Map as MapIcon, Plus, Pencil, Trash2, X,
	Radio, Video, MapPin, Loader2, ChevronLeft, ChevronRight, ExternalLink,
} from "lucide-react";
import { showAlert } from "../../../components/AlertPopup";
import { buatKameraPublik, getKameraPublik, hapusKameraPublik, ubahKameraPublik } from "../../../api/kameraPublikApi";

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
	iconRetinaUrl: "https://unpkg.com/leaflet@1.7.1/dist/images/marker-icon-2x.png",
	iconUrl: "https://unpkg.com/leaflet@1.7.1/dist/images/marker-icon.png",
	shadowUrl: "https://unpkg.com/leaflet@1.7.1/dist/images/marker-shadow.png",
});

const KOSONG = { nama: "", provinsi: "Jawa Barat", kota: "Bogor", lat: "", lng: "", protokol: "hls", url: "", sumber_nama: "", sumber_url: "", aktif: true };
const PROTOKOL = ["hls", "iframe", "mjpeg", "image"];
const LABEL_PROTO = { hls: "Video langsung", iframe: "YouTube/Web", mjpeg: "MJPEG", image: "Gambar" };
const inputKelas = "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-100";

const isYouTube = (u = "") => /youtube\.com|youtu\.be/i.test(u);
const ytId = (u = "") => (u.match(/(?:embed\/|v=|youtu\.be\/)([A-Za-z0-9_-]{11})/) || [])[1];
const ytThumb = (u) => { const id = ytId(u); return id ? `https://img.youtube.com/vi/${id}/hqdefault.jpg` : null; };
// Salurkan HLS restreamer Kota Bogor lewat proxy origin sendiri; di produksi
// (HTTP/2) satu koneksi melayani banyak stream → lewati batas 6-koneksi/host.
const proxikanHls = (u = "") => {
	const m = u.match(/^https:\/\/(restreamer2?)\.kotabogor\.go\.id\/memfs\/(.+)$/i);
	return m ? `/api/cctv-hls/${m[1]}/${m[2]}` : u;
};

/* ---------- Pemutar ---------- */
const PemutarHls = ({ url }) => {
	const ref = useRef(null);
	useEffect(() => {
		const v = ref.current;
		if (!v) return undefined;
		if (Hls.isSupported()) {
			const hls = new Hls({ lowLatencyMode: true, liveSyncDurationCount: 3 });
			hls.loadSource(proxikanHls(url));
			hls.attachMedia(v);
			return () => hls.destroy();
		}
		if (v.canPlayType("application/vnd.apple.mpegurl")) v.src = proxikanHls(url);
		return undefined;
	}, [url]);
	return <video ref={ref} controls autoPlay muted playsInline className="h-full w-full bg-black object-contain" />;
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
				<iframe
					src={url}
					title={nama}
					allow="autoplay; encrypted-media; picture-in-picture"
					allowFullScreen
					className="absolute left-1/2 w-[101%] -translate-x-1/2 border-0"
					style={{ top: "-12%", height: "124%" }}
				/>
			</div>
		);
	}
	return <iframe src={url} title={nama} loading="lazy" className="h-full w-full border-0 bg-black" />;
};

const Pemutar = ({ kamera }) => {
	const { protokol, url, nama } = kamera;
	if (protokol === "iframe") return <PemutarIframe url={url} nama={nama} />;
	if (protokol === "hls") return <PemutarHls key={url} url={url} />;
	return <PemutarGambar key={url} url={url} segar={protokol === "image"} />;
};

/* ---------- Kartu di galeri (dinding CCTV hidup) ---------- */
// Batas pemutar HLS serentak: browser hanya ~6 koneksi/host (HTTP/1.1), jadi
// lebih dari ini akan macet. Kartu tanpa slot tampil placeholder sampai kebagian.
// Origin HTTP/2 (produksi di balik nginx) bisa banyak stream serentak via 1 koneksi;
// HTTP/1.1 (dev) tetap dibatasi ~6 koneksi/host.
const pakaiH2 = (() => { try { const n = performance.getEntriesByType("navigation")[0]; return !!n && /h2|h3/.test(n.nextHopProtocol || ""); } catch { return false; } })();
const MAKS_HLS = pakaiH2 ? 24 : 6;
let hlsAktif = 0;
const penunggu = new Set();
const bangunkan = () => penunggu.forEach((fn) => fn());
const useSlotHls = (mau) => {
	const [punya, setPunya] = useState(false);
	const ref = useRef(false);
	useEffect(() => { ref.current = punya; }, [punya]);
	useEffect(() => {
		if (!mau) return undefined;
		const coba = () => { if (!ref.current && hlsAktif < MAKS_HLS) { hlsAktif++; ref.current = true; setPunya(true); } };
		coba();
		penunggu.add(coba);
		return () => { penunggu.delete(coba); if (ref.current) { hlsAktif--; ref.current = false; setPunya(false); bangunkan(); } };
	}, [mau]);
	return punya;
};

// Pemutar kecil HLS tanpa kontrol untuk pratinjau kartu.
const PratinjauHls = ({ url }) => {
	const ref = useRef(null);
	useEffect(() => {
		const v = ref.current;
		if (!v) return undefined;
		if (Hls.isSupported()) {
			const hls = new Hls({ enableWorker: true, maxBufferLength: 6, liveSyncDurationCount: 3 });
			hls.loadSource(proxikanHls(url));
			hls.attachMedia(v);
			return () => hls.destroy();
		}
		if (v.canPlayType("application/vnd.apple.mpegurl")) v.src = proxikanHls(url);
		return undefined;
	}, [url]);
	return <video ref={ref} autoPlay muted playsInline className="h-full w-full object-cover" />;
};

const KartuKamera = ({ kamera, onBuka }) => {
	const ref = useRef(null);
	const [tampak, setTampak] = useState(false);
	useEffect(() => {
		const el = ref.current;
		if (!el) return undefined;
		// shortcut: pratinjau hanya saat kartu terlihat lalu dilepas; bila ribuan kamera & tetap berat, tambah batas jumlah pemutar aktif.
		const io = new IntersectionObserver(([e]) => setTampak(e.isIntersecting), { rootMargin: "120px" });
		io.observe(el);
		return () => io.disconnect();
	}, []);

	const thumb = ytThumb(kamera.url);
	const hidup = tampak && kamera.aktif;
	const bolehHls = useSlotHls(hidup && kamera.protokol === "hls");

	return (
		<button
			ref={ref}
			type="button"
			onClick={onBuka}
			className="group relative overflow-hidden rounded-xl border border-slate-200 bg-slate-900 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-sky-300 hover:shadow-md"
		>
			<div className="relative aspect-video w-full overflow-hidden bg-slate-800">
				{bolehHls ? (
					<PratinjauHls url={kamera.url} />
				) : hidup && kamera.protokol === "iframe" ? (
					<div className="pointer-events-none absolute inset-0 overflow-hidden">
						<iframe src={kamera.url} title={kamera.nama} allow="autoplay; encrypted-media" className="absolute left-1/2 w-[101%] -translate-x-1/2 border-0" style={{ top: "-16%", height: "132%" }} />
					</div>
				) : hidup && (kamera.protokol === "mjpeg" || kamera.protokol === "image") ? (
					<img src={kamera.url} alt={kamera.nama} className="h-full w-full object-cover" />
				) : thumb ? (
					<img src={thumb} alt={kamera.nama} loading="lazy" className="h-full w-full object-cover opacity-90" />
				) : (
					<div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-slate-700 to-slate-900">
						<Video className="h-9 w-9 text-slate-500" />
					</div>
				)}
				<div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/85 via-transparent to-transparent" />
				{kamera.aktif ? (
					<span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-rose-600/90 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
						<span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" /> Live
					</span>
				) : (
					<span className="absolute left-2 top-2 rounded-full bg-slate-700/90 px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-300">Nonaktif</span>
				)}
			</div>
			<div className="pointer-events-none absolute inset-x-0 bottom-0 p-2.5">
				<p className="truncate text-sm font-semibold text-white drop-shadow">{kamera.nama}</p>
				<p className="truncate text-xs text-slate-300">{[kamera.kota, kamera.provinsi].filter(Boolean).join(", ")}</p>
			</div>
		</button>
	);
};

/* ---------- Lightbox pemutar ---------- */
const Lightbox = ({ kamera, onTutup, onPrev, onNext, onUbah, onHapus }) => {
	useEffect(() => {
		const onKey = (e) => {
			if (e.key === "Escape") onTutup();
			if (e.key === "ArrowLeft") onPrev();
			if (e.key === "ArrowRight") onNext();
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [onTutup, onPrev, onNext]);

	return (
		<div className="fixed inset-0 z-[1200] flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm" onClick={onTutup}>
			<div className="relative w-full max-w-4xl overflow-hidden rounded-2xl bg-slate-900 shadow-2xl ring-1 ring-white/10" onClick={(e) => e.stopPropagation()}>
				<button type="button" onClick={onTutup} className="absolute right-3 top-3 z-10 rounded-full bg-black/50 p-1.5 text-white transition hover:bg-black/80" title="Tutup (Esc)">
					<X className="h-5 w-5" />
				</button>
				<div className="relative aspect-video w-full bg-black">
					<Pemutar kamera={kamera} />
					<button type="button" onClick={onPrev} className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-black/40 p-2 text-white transition hover:bg-black/70" title="Sebelumnya (←)">
						<ChevronLeft className="h-5 w-5" />
					</button>
					<button type="button" onClick={onNext} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-black/40 p-2 text-white transition hover:bg-black/70" title="Berikutnya (→)">
						<ChevronRight className="h-5 w-5" />
					</button>
				</div>
				<div className="flex flex-wrap items-center justify-between gap-3 p-4">
					<div className="min-w-0">
						<div className="flex items-center gap-2">
							{kamera.aktif && <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold uppercase text-white"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />Live</span>}
							<h3 className="truncate text-base font-semibold text-white">{kamera.nama}</h3>
						</div>
						<p className="mt-0.5 flex items-center gap-1 text-sm text-slate-300"><MapPin className="h-3.5 w-3.5" />{[kamera.kota, kamera.provinsi].filter(Boolean).join(", ")}</p>
						{kamera.sumber_nama && (
							<p className="mt-1 text-xs text-slate-400">
								Sumber:{" "}
								{kamera.sumber_url
									? <a href={kamera.sumber_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 text-sky-400 hover:underline">{kamera.sumber_nama}<ExternalLink className="h-3 w-3" /></a>
									: <span className="text-slate-300">{kamera.sumber_nama}</span>}
							</p>
						)}
					</div>
					<div className="flex gap-2">
						<button type="button" onClick={() => onUbah(kamera)} className="rounded-lg border border-white/15 p-2 text-slate-200 transition hover:bg-white/10" title="Ubah"><Pencil className="h-4 w-4" /></button>
						<button type="button" onClick={() => onHapus(kamera)} className="rounded-lg border border-white/15 p-2 text-rose-400 transition hover:bg-rose-500/15" title="Hapus"><Trash2 className="h-4 w-4" /></button>
					</div>
				</div>
			</div>
		</div>
	);
};

/* ---------- Peta ---------- */
const Terbang = ({ titik }) => {
	const peta = useMap();
	useEffect(() => { if (titik) peta.flyTo(titik, Math.max(peta.getZoom(), 13)); }, [titik, peta]);
	return null;
};

/* ---------- Form tambah/ubah ---------- */
const FormKamera = ({ form, setForm, menyimpan, onSimpan, onTutup }) => (
	<div className="fixed inset-0 z-[1100] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm" onClick={onTutup}>
		<form onSubmit={onSimpan} className="w-full max-w-lg space-y-3 rounded-2xl bg-white p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
			<div className="flex items-center justify-between">
				<h3 className="text-base font-semibold text-slate-900">{form.id ? "Ubah kamera" : "Tambah kamera"}</h3>
				<button type="button" onClick={onTutup} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"><X className="h-5 w-5" /></button>
			</div>
			<input required className={inputKelas} placeholder="Nama kamera" value={form.nama} onChange={(e) => setForm((f) => ({ ...f, nama: e.target.value }))} />
			<div className="grid grid-cols-2 gap-2">
				<input required className={inputKelas} placeholder="Provinsi" value={form.provinsi} onChange={(e) => setForm((f) => ({ ...f, provinsi: e.target.value }))} />
				<input className={inputKelas} placeholder="Kota" value={form.kota || ""} onChange={(e) => setForm((f) => ({ ...f, kota: e.target.value }))} />
				<input required type="number" step="any" className={inputKelas} placeholder="Lat (-11..6)" value={form.lat} onChange={(e) => setForm((f) => ({ ...f, lat: e.target.value }))} />
				<input required type="number" step="any" className={inputKelas} placeholder="Lng (95..141)" value={form.lng} onChange={(e) => setForm((f) => ({ ...f, lng: e.target.value }))} />
			</div>
			<select className={inputKelas} value={form.protokol} onChange={(e) => setForm((f) => ({ ...f, protokol: e.target.value }))}>
				{PROTOKOL.map((p) => <option key={p} value={p}>{LABEL_PROTO[p]} ({p})</option>)}
			</select>
			<input required className={inputKelas} placeholder="URL feed (m3u8 / embed YouTube / gambar)" value={form.url} onChange={(e) => setForm((f) => ({ ...f, url: e.target.value }))} />
			<div className="grid grid-cols-2 gap-2">
				<input className={inputKelas} placeholder="Nama sumber" value={form.sumber_nama} onChange={(e) => setForm((f) => ({ ...f, sumber_nama: e.target.value }))} />
				<input className={inputKelas} placeholder="Tautan sumber (opsional)" value={form.sumber_url || ""} onChange={(e) => setForm((f) => ({ ...f, sumber_url: e.target.value }))} />
			</div>
			<label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={!!form.aktif} onChange={(e) => setForm((f) => ({ ...f, aktif: e.target.checked }))} /> Aktif</label>
			<div className="flex justify-end gap-2 pt-1">
				<button type="button" onClick={onTutup} className="rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50">Batal</button>
				<button type="submit" disabled={menyimpan} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60">{menyimpan ? "Menyimpan…" : "Simpan"}</button>
			</div>
		</form>
	</div>
);

/* ---------- Halaman ---------- */
const KameraPublikPage = () => {
	const [daftar, setDaftar] = useState([]);
	const [memuat, setMemuat] = useState(true);
	const [tampilan, setTampilan] = useState("galeri"); // galeri | peta
	const [cari, setCari] = useState("");
	const [filterProto, setFilterProto] = useState("semua");
	const [bukaId, setBukaId] = useState(null);
	const [form, setForm] = useState(null);
	const [menyimpan, setMenyimpan] = useState(false);

	const muat = useCallback(async () => {
		try {
			const r = await getKameraPublik();
			setDaftar(r.data?.data || []);
		} catch (e) {
			toast.error(e.response?.data?.message || "Gagal memuat kamera publik.");
		} finally { setMemuat(false); }
	}, []);
	useEffect(() => { muat(); }, [muat]);

	const terfilter = useMemo(() => {
		const q = cari.trim().toLowerCase();
		return daftar.filter((k) =>
			(filterProto === "semua" || k.protokol === filterProto) &&
			(!q || [k.nama, k.kota, k.provinsi].filter(Boolean).join(" ").toLowerCase().includes(q)));
	}, [daftar, cari, filterProto]);

	const idxBuka = terfilter.findIndex((k) => String(k.id) === String(bukaId));
	const kameraBuka = idxBuka >= 0 ? terfilter[idxBuka] : null;
	const geser = (d) => { if (!terfilter.length) return; const n = (idxBuka + d + terfilter.length) % terfilter.length; setBukaId(String(terfilter[n].id)); };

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

	return (
		<div className="space-y-5">
			{/* Header */}
			<div className="overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-r from-slate-900 to-slate-800 p-5 text-white shadow-sm">
				<div className="flex flex-wrap items-center justify-between gap-4">
					<div className="flex items-center gap-3">
						<span className="grid h-11 w-11 place-items-center rounded-xl bg-white/10 ring-1 ring-white/15"><Radio className="h-6 w-6" /></span>
						<div>
							<h1 className="text-lg font-bold">Kamera Publik</h1>
							<p className="text-sm text-slate-300">Pantau CCTV publik se-wilayah dalam satu layar.</p>
						</div>
					</div>
					<div className="flex items-center gap-2">
						<span className="inline-flex items-center gap-1.5 rounded-full bg-rose-600/90 px-3 py-1 text-sm font-semibold"><span className="h-2 w-2 animate-pulse rounded-full bg-white" />{aktifCount} live</span>
						<span className="rounded-full bg-white/10 px-3 py-1 text-sm">{daftar.length} total</span>
					</div>
				</div>
			</div>

			{/* Toolbar */}
			<div className="flex flex-wrap items-center gap-2">
				<div className="relative flex-1 min-w-[200px]">
					<Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
					<input value={cari} onChange={(e) => setCari(e.target.value)} placeholder="Cari nama atau lokasi…" className={`${inputKelas} pl-9`} />
				</div>
				<div className="flex rounded-lg border border-slate-200 bg-white p-0.5">
					{[["semua", "Semua"], ["hls", "Video"], ["iframe", "YouTube"], ["image", "Gambar"]].map(([v, l]) => (
						<button key={v} type="button" onClick={() => setFilterProto(v)} className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition ${filterProto === v ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"}`}>{l}</button>
					))}
				</div>
				<div className="flex rounded-lg border border-slate-200 bg-white p-0.5">
					<button type="button" onClick={() => setTampilan("galeri")} className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition ${tampilan === "galeri" ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"}`}><LayoutGrid className="h-3.5 w-3.5" />Galeri</button>
					<button type="button" onClick={() => setTampilan("peta")} className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition ${tampilan === "peta" ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"}`}><MapIcon className="h-3.5 w-3.5" />Peta</button>
				</div>
				<button type="button" onClick={() => setForm({ ...KOSONG })} className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-sky-700"><Plus className="h-4 w-4" />Tambah</button>
			</div>

			{/* Konten */}
			{memuat ? (
				<div className="flex justify-center py-20 text-slate-400"><Loader2 className="h-6 w-6 animate-spin" /></div>
			) : terfilter.length === 0 ? (
				<div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
					<Video className="mx-auto mb-3 h-10 w-10 text-slate-300" />
					<p className="text-sm font-medium text-slate-600">{daftar.length === 0 ? "Belum ada kamera." : "Tidak ada kamera yang cocok."}</p>
					<p className="mt-1 text-xs text-slate-400">{daftar.length === 0 ? "Klik Tambah untuk mendaftarkan kamera publik." : "Ubah kata kunci atau filter."}</p>
				</div>
			) : tampilan === "galeri" ? (
				<div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
					{terfilter.map((k) => <KartuKamera key={k.id} kamera={k} onBuka={() => setBukaId(String(k.id))} />)}
				</div>
			) : (
				<div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
					<MapContainer center={[-6.595, 106.806]} zoom={12} style={{ height: 540, width: "100%" }}>
						<TileLayer attribution="&copy; OpenStreetMap" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
						{terfilter.map((k) => <Marker key={k.id} position={[k.lat, k.lng]} eventHandlers={{ click: () => setBukaId(String(k.id)) }} />)}
						<Terbang titik={kameraBuka ? [kameraBuka.lat, kameraBuka.lng] : null} />
					</MapContainer>
				</div>
			)}

			{kameraBuka && (
				<Lightbox
					kamera={kameraBuka}
					onTutup={() => setBukaId(null)}
					onPrev={() => geser(-1)}
					onNext={() => geser(1)}
					onUbah={(k) => { setBukaId(null); setForm({ ...KOSONG, ...k, id: k.id }); }}
					onHapus={hapus}
				/>
			)}

			{form && <FormKamera form={form} setForm={setForm} menyimpan={menyimpan} onSimpan={simpan} onTutup={() => setForm(null)} />}
		</div>
	);
};

export default KameraPublikPage;
