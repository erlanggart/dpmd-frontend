import { useRef } from "react";
import { motion, useReducedMotion, useInView } from "framer-motion";
import { EMOJI_TANGAN } from "./katalog";

// Siklus: netral 0,6 dtk → ekspresi+tangan muncul 0,4 dtk → tahan 1,6 dtk → kembali 0,4 dtk → jeda.
const D = 3.2;
const TIMES = [0, 0.6 / D, 1.0 / D, 2.6 / D, 3.0 / D, 1];
const fase = (netral, pose) => [netral, netral, pose, pose, netral, netral];

// Tokoh kartun yang memeragakan template: wajah (senyum/kaget/kedip) + emoji tangan.
export default function ContohGaya({ template, ukuran = 96 }) {
	const ref = useRef(null);
	const terlihat = useInView(ref);
	// Statik (pose akhir) bila pengguna minta gerak dikurangi, atau kartu di luar layar (hemat CPU).
	const diam = useReducedMotion() || !terlihat;
	const kf = (v) => (diam ? v[2] : v);
	const tr = diam ? { duration: 0 } : { duration: D, times: TIMES, repeat: Infinity, ease: "easeInOut" };
	const { wajah, tangan, warna } = template;
	const kaget = wajah === "kaget", kedip = wajah === "kedip";
	const senyum = !kaget;

	return (
		<div ref={ref} className="relative shrink-0" style={{ width: ukuran, height: ukuran }} aria-hidden="true">
			<div className="absolute inset-0 rounded-full" style={{ background: warna, opacity: 0.18 }} />
			<svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full">
				<circle cx="50" cy="52" r="30" fill="#fcd9b6" stroke="#e0b38a" strokeWidth="1.5" />
				{/* alis: naik saat kaget */}
				<motion.g animate={{ y: kaget ? kf(fase(0, -5)) : 0 }} transition={tr}>
					<path d="M33 40 Q39 37 45 40" stroke="#5b3a21" strokeWidth="2.2" fill="none" strokeLinecap="round" />
					<path d="M55 40 Q61 37 67 40" stroke="#5b3a21" strokeWidth="2.2" fill="none" strokeLinecap="round" />
				</motion.g>
				<circle cx="39" cy="48" r="3" fill="#2b1b10" />
				{/* mata kanan: bulat → garis lengkung saat kedip */}
				<motion.circle cx="61" cy="48" r="3" fill="#2b1b10" animate={{ opacity: kedip ? kf(fase(1, 0)) : 1 }} transition={tr} />
				{kedip && (
					<motion.path d="M57 48 Q61 52 65 48" stroke="#2b1b10" strokeWidth="2.2" fill="none" strokeLinecap="round" animate={{ opacity: kf(fase(0, 1)) }} transition={tr} />
				)}
				{/* mulut: netral ⇄ senyum lebar / "O" kaget (crossfade) */}
				<motion.path d="M43 65 Q50 67 57 65" stroke="#8a3b2a" strokeWidth="2.4" fill="none" strokeLinecap="round" animate={{ opacity: kf(fase(1, 0)) }} transition={tr} />
				{senyum && (
					<motion.path d="M38 61 Q50 78 62 61 Z" fill="#fff" stroke="#8a3b2a" strokeWidth="2.4" strokeLinejoin="round" animate={{ opacity: kf(fase(0, 1)) }} transition={tr} />
				)}
				{kaget && (
					<motion.ellipse cx="50" cy="67" rx="6" ry="8" fill="#6b1f14" stroke="#8a3b2a" strokeWidth="2" animate={{ opacity: kf(fase(0, 1)) }} transition={tr} />
				)}
			</svg>
			{tangan.map((t, i) => {
				const dua = tangan.length > 1;
				const kiri = dua ? (i === 0 ? "-6%" : "62%") : "66%";
				return (
					<motion.span
						key={i}
						className="absolute leading-none select-none"
						style={{ left: kiri, bottom: "4%", fontSize: ukuran * 0.38, willChange: diam ? "auto" : "transform, opacity" }}
						animate={{ y: kf(fase(ukuran * 0.6, 0)), opacity: kf([0, 0, 1, 1, 0, 0]), rotate: kf([0, 0, i ? 12 : -12, i ? -12 : 12, 0, 0]) }}
						transition={diam ? { duration: 0 } : { ...tr, ease: "easeOut" }}
					>
						{EMOJI_TANGAN[t]}
					</motion.span>
				);
			})}
		</div>
	);
}
