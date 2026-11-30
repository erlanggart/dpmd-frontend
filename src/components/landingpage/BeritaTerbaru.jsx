// Berita terbaru: satu berita utama besar + daftar berita lain di sampingnya.
// Memilih item daftar mengganti berita utama; klik berita utama membuka detailnya.
import { useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Link } from "react-router-dom";
import { ArrowRight, Eye, Newspaper } from "lucide-react";

const STORAGE_BASE = import.meta.env.VITE_IMAGE_BASE_URL || "http://127.0.0.1:3001";
const KATEGORI = { pengumuman: "Pengumuman", bumdes: "BUMDes", perjadin: "Perjalanan Dinas", musdesus: "Musdesus", umum: "Umum" };
const MAKS = 6;

const tanggal = (b) => {
	const d = b.tanggal_publish || b.created_at;
	return d ? new Date(d).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" }) : "";
};
const kunci = (b) => b.id_berita ?? b.slug;

function Sampul({ berita, className = "" }) {
	const [rusak, setRusak] = useState(false);
	if (berita.gambar && !rusak) {
		return <img src={`${STORAGE_BASE}/storage/uploads/berita/${berita.gambar}`} alt="" loading="lazy" onError={() => setRusak(true)} className={`h-full w-full object-cover ${className}`} />;
	}
	return (
		<div className="flex h-full w-full items-center justify-center bg-[#0f1a2c]">
			<Newspaper className="h-1/4 max-h-12 w-1/4 max-w-12 text-[#e3b23c]/30" strokeWidth={1.5} />
		</div>
	);
}

function Meta({ berita }) {
	return (
		<div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px]">
			<span className="font-bold uppercase tracking-[0.18em] text-[#e3b23c]">{KATEGORI[berita.kategori] || "Umum"}</span>
			<span className="text-white/50">{tanggal(berita)}</span>
			{berita.views > 0 && (
				<span className="inline-flex items-center gap-1 text-white/40">
					<Eye className="h-3.5 w-3.5" aria-hidden />
					{Number(berita.views).toLocaleString("id-ID")}
					<span className="sr-only">kali dibaca</span>
				</span>
			)}
		</div>
	);
}

export default function BeritaTerbaru({ beritaList }) {
	const daftar = beritaList.slice(0, MAKS);
	const [aktif, setAktif] = useState(0);
	const refUtama = useRef(null);
	const utama = daftar[aktif] || daftar[0];

	const pilih = (i) => {
		setAktif(i);
		// Di layar sempit berita utama ada di atas daftar: bawa ke sana agar pergantiannya terlihat.
		if (!window.matchMedia("(min-width: 1024px)").matches) refUtama.current?.scrollIntoView({ behavior: "smooth", block: "center" });
	};

	return (
		<div className="mx-auto grid max-w-6xl gap-5 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] lg:gap-6">
			<Link
				ref={refUtama}
				to={`/berita/${utama.slug}`}
				className="group relative block overflow-hidden rounded-[20px] border border-[#1e293b] bg-[#101b2e] shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_24px_48px_-24px_rgba(0,0,0,0.6)] transition-colors hover:border-[#e3b23c]/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e3b23c]"
			>
				<AnimatePresence mode="wait" initial={false}>
					<motion.div key={kunci(utama)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.22 }}>
						<div className="relative aspect-[16/9] overflow-hidden">
							<Sampul berita={utama} className="transition-transform duration-700 group-hover:scale-[1.03]" />
							<div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-[#101b2e] to-transparent" />
						</div>
						<div className="relative -mt-10 px-6 pb-6 md:px-7">
							<Meta berita={utama} />
							<h3 className="mt-2 line-clamp-2 text-[22px] font-bold leading-snug tracking-tight text-[#eef2f7] md:text-[26px]">{utama.judul}</h3>
							{utama.ringkasan && <p className="mt-2 line-clamp-2 text-[15px] leading-relaxed text-white/60">{utama.ringkasan}</p>}
							<span className="mt-4 inline-flex items-center gap-1.5 text-[14px] font-semibold text-[#e3b23c]">
								Baca berita <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
							</span>
						</div>
					</motion.div>
				</AnimatePresence>
			</Link>

			<ol className="flex flex-col gap-1.5" aria-label="Daftar berita terbaru">
				{daftar.map((b, i) => {
					const dipilih = i === aktif;
					return (
						<li key={kunci(b)}>
							<button
								type="button"
								onClick={() => pilih(i)}
								aria-current={dipilih ? "true" : undefined}
								className={`group flex w-full items-center gap-4 rounded-2xl border p-2.5 pr-4 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#e3b23c] ${dipilih ? "border-[#e3b23c]/35 bg-[#e3b23c]/[0.06]" : "border-transparent hover:border-[#1e293b] hover:bg-white/[0.03]"}`}
							>
								<div className="h-16 w-24 shrink-0 overflow-hidden rounded-xl border border-white/5">
									<Sampul berita={b} />
								</div>
								<div className="min-w-0">
									<p className={`line-clamp-2 text-[15px] font-semibold leading-snug ${dipilih ? "text-[#eef2f7]" : "text-white/75 group-hover:text-[#eef2f7]"}`}>{b.judul}</p>
									<p className="mt-1 text-[12px] text-white/45">{tanggal(b)}</p>
								</div>
							</button>
						</li>
					);
				})}
			</ol>
		</div>
	);
}
