import { useRef } from "react";
import { motion, useReducedMotion, useInView } from "framer-motion";
import { EMOJI_TANGAN_KULIT } from "./katalog";

// Siklus: netral 0,5 dtk → berubah ke pose 0,5 dtk → tahan 1,7 dtk → kembali 0,4 dtk → jeda.
const D = 3.4;
const TIMES = [0, 0.5 / D, 1.0 / D, 2.7 / D, 3.1 / D, 1];
const fase = (netral, pose) => [netral, netral, pose, pose, netral, netral];

const KULIT = "#d9a27a", KULIT_GELAP = "#bf8660", RAMBUT = "#1c1512", BAJU = "#b9a57a", BAJU_GELAP = "#9c8a62";

// Sosok pegawai setengah badan (tampak selfie) yang memeragakan template:
// ekspresi wajah + satu lengan terangkat membawa gestur tangan (tangan satunya memegang HP).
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
	const gestur = tangan[0];
	// Melambai bergoyang; gestur lain berdenyut kecil supaya mata tertuju ke tangan.
	const goyang = diam ? {} : gestur === "Open_Palm"
		? { animate: { rotate: [-14, 12] }, transition: { duration: 0.32, repeat: Infinity, repeatType: "mirror", ease: "easeInOut" } }
		: { animate: { scale: [1, 1.12] }, transition: { duration: 0.45, repeat: Infinity, repeatType: "mirror", ease: "easeInOut" } };

	const mata = (cx, kanan) => (
		<motion.g
			animate={{ scaleY: kf(fase(1, kaget ? 1.3 : kedip && kanan ? 0.08 : 0.72)), scaleX: kaget ? kf(fase(1, 1.15)) : 1 }}
			transition={tr}
		>
			<ellipse cx={cx} cy="50" rx="4.6" ry="3.2" fill="#fff" />
			<circle cx={cx} cy="50.3" r="2.3" fill="#3b2416" />
			<circle cx={cx} cy="50.3" r="1.1" fill="#120b07" />
			<circle cx={cx + 0.8} cy="49.4" r="0.6" fill="#fff" />
			<path d={`M${cx - 5} 48.6 Q${cx} 45.6 ${cx + 5} 48.6`} stroke="#2a1a10" strokeWidth="1.1" fill="none" strokeLinecap="round" />
		</motion.g>
	);

	return (
		<div ref={ref} className="relative shrink-0 overflow-hidden rounded-2xl" style={{ width: ukuran, height: ukuran }} aria-hidden="true">
			<svg viewBox="0 0 120 120" className="absolute inset-0 w-full h-full">
				<defs>
					<radialGradient id={`latar-${template.id}`} cx="50%" cy="35%" r="75%">
						<stop offset="0%" stopColor={warna} stopOpacity="0.35" />
						<stop offset="100%" stopColor={warna} stopOpacity="0.12" />
					</radialGradient>
					<linearGradient id="pipiBayang" x1="0" x2="1">
						<stop offset="0" stopColor={KULIT_GELAP} stopOpacity="0.35" />
						<stop offset="0.25" stopColor={KULIT_GELAP} stopOpacity="0" />
						<stop offset="0.75" stopColor={KULIT_GELAP} stopOpacity="0" />
						<stop offset="1" stopColor={KULIT_GELAP} stopOpacity="0.35" />
					</linearGradient>
				</defs>
				<rect width="120" height="120" fill={`url(#latar-${template.id})`} />

				{/* Sosok digeser ke kiri memberi ruang tangan */}
				<g transform="translate(-8 0)">
				{/* Badan: seragam khaki, kerah, papan nama */}
				<path d="M8 120 C10 98 30 88 60 88 C90 88 110 98 112 120 Z" fill={BAJU} />
				<path d="M60 88 L49 88 L56 104 Z M60 88 L71 88 L64 104 Z" fill={BAJU_GELAP} />
				<path d="M60 94 L60 120" stroke={BAJU_GELAP} strokeWidth="1" />
				<rect x="68" y="104" width="16" height="4" rx="1" fill="#1f2937" />
				<rect x="38" y="103" width="12" height="9" rx="1.5" fill="none" stroke={BAJU_GELAP} strokeWidth="1" />

				{/* Kepala ikut miring sedikit ke arah tangan saat berpose */}
				<motion.g animate={{ rotate: kf(fase(0, gestur ? 5 : -3)), y: kf(fase(0, -1)) }} transition={tr} style={{ originX: "50%", originY: "90%" }}>
					<path d="M52 72 L52 90 Q60 94 68 90 L68 72 Z" fill={KULIT_GELAP} />
					<ellipse cx="37.5" cy="54" rx="3.6" ry="6" fill={KULIT_GELAP} />
					<ellipse cx="82.5" cy="54" rx="3.6" ry="6" fill={KULIT_GELAP} />
					<path d="M38 50 C38 28 48 22 60 22 C72 22 82 28 82 50 C82 68 72 80 60 80 C48 80 38 68 38 50 Z" fill={KULIT} />
					<path d="M38 50 C38 28 48 22 60 22 C72 22 82 28 82 50 C82 68 72 80 60 80 C48 80 38 68 38 50 Z" fill="url(#pipiBayang)" />
					{/* Rambut pendek rapi berbelah samping */}
					<path d="M36.5 52 C33 30 44 16 61 16 C78 16 88 28 83.5 52 C82 42 79 36 74 33 C66 36 55 36 46 31 C41 36 38 43 36.5 52 Z" fill={RAMBUT} />

					{/* Alis: naik saat kaget, turun di sisi kedip */}
					<motion.path d="M44 42 Q49.5 39 55 41.5" stroke={RAMBUT} strokeWidth="2.4" fill="none" strokeLinecap="round"
						animate={{ y: kf(fase(0, kaget ? -4.5 : -1)) }} transition={tr} />
					<motion.path d="M65 41.5 Q70.5 39 76 42" stroke={RAMBUT} strokeWidth="2.4" fill="none" strokeLinecap="round"
						animate={{ y: kf(fase(0, kaget ? -4.5 : kedip ? 1.5 : -1)) }} transition={tr} />

					{mata(49.5, false)}
					{mata(70.5, true)}
					{kedip && (
						<motion.path d="M65.5 50 Q70.5 53.5 75.5 50" stroke="#2a1a10" strokeWidth="1.6" fill="none" strokeLinecap="round"
							animate={{ opacity: kf(fase(0, 1)) }} transition={tr} />
					)}

					{/* Hidung */}
					<path d="M60 53 Q57.5 61 59 62.5 Q61 63.5 63 62" stroke={KULIT_GELAP} strokeWidth="1.4" fill="none" strokeLinecap="round" />

					{/* Pipi merona saat senyum */}
					{senyum && (
						<motion.g animate={{ opacity: kf(fase(0.1, 0.55)) }} transition={tr}>
							<ellipse cx="45" cy="62" rx="5" ry="3" fill="#e8737a" />
							<ellipse cx="75" cy="62" rx="5" ry="3" fill="#e8737a" />
						</motion.g>
					)}

					{/* Mulut: netral ⇄ senyum bergigi / "O" kaget (crossfade) */}
					<motion.path d="M53 69 Q60 71 67 69" stroke="#8a3b2a" strokeWidth="1.8" fill="none" strokeLinecap="round"
						animate={{ opacity: kf(fase(1, 0)) }} transition={tr} />
					{senyum && (
						<motion.g animate={{ opacity: kf(fase(0, 1)) }} transition={tr}>
							<path d="M49 66 Q60 80 71 66 Q60 69 49 66 Z" fill="#6e231b" />
							<path d="M51 67 Q60 69.5 69 67 L68 69.6 Q60 71.5 52 69.6 Z" fill="#fff" />
							<path d="M54 73.5 Q60 76 66 73.5 Q60 75 54 73.5 Z" fill="#d86a6a" />
						</motion.g>
					)}
					{kaget && (
						<motion.g animate={{ opacity: kf(fase(0, 1)) }} transition={tr}>
							<ellipse cx="60" cy="70.5" rx="5" ry="6.5" fill="#5a1a13" />
							<ellipse cx="60" cy="74" rx="3" ry="2" fill="#c85c5c" />
						</motion.g>
					)}
				</motion.g>
				</g>

				{/* Lengan bebas naik dari bawah membawa gestur */}
				{gestur && (
					<motion.g animate={{ y: kf(fase(60, 0)), rotate: kf(fase(18, 0)) }} transition={{ ...tr, ease: "easeOut" }} style={{ originX: "50%", originY: "100%" }}>
						<path d="M88 126 L91 92 Q99 85 107 92 L114 126 Z" fill={BAJU} />
						<path d="M92 93 Q99 87.5 106 93 L105.5 98 L92.5 98 Z" fill={KULIT} />
						<motion.text x="99" y="95" textAnchor="middle" fontSize="42" {...goyang} style={{ originX: "50%", originY: "90%" }}>
							{EMOJI_TANGAN_KULIT[gestur]}
						</motion.text>
					</motion.g>
				)}
			</svg>
		</div>
	);
}
