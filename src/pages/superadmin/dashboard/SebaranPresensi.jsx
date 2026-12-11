import { useMemo, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { menitWib, susunTitik } from "./hitung";

const LEBAR = 480;
const TINGGI = 190;
const jamTeks = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}.${String(m % 60).padStart(2, "0")}`;

/** Satu titik = satu pegawai, jatuh di jam ia absen masuk. Garis = batas jam masuk. */
export default function SebaranPresensi({ catatan, jamMasuk }) {
	const tenang = useReducedMotion();
	const [tunjuk, setTunjuk] = useState(null);

	const { r, titik, dari, sampai } = useMemo(() => {
		const masuk = catatan
			.map((c) => ({
				id: c.id,
				nama: c.user?.pegawai?.nama_pegawai || c.user?.name || "Pegawai",
				menit: menitWib(c.jam_masuk),
				telat: c.telat_masuk_menit || 0,
			}))
			.filter((c) => c.menit !== null)
			.sort((a, b) => a.menit - b.menit);
		// rentang mengikuti kerumunan pagi; absen siang/malam (shift) dijepit ke tepi kanan
		const jam = masuk.map((c) => c.menit / 60);
		const rentang = {
			dari: 60 * Math.max(4, Math.min(7, ...jam.map(Math.floor))),
			sampai: 60 * Math.min(10, Math.max(9, ...jam.map(Math.ceil))),
		};
		return { ...susunTitik(masuk, { lebar: LEBAR, tinggi: TINGGI, ...rentang }), ...rentang };
	}, [catatan]);

	const x = (m) => ((m - dari) / (sampai - dari)) * LEBAR;
	const [j, mnt] = String(jamMasuk || "").split(":").map(Number);
	const batas = j * 60 + (mnt || 0);
	const dilihat = tunjuk ?? titik.at(-1);

	return (
		<div>
			<svg viewBox={`-8 -18 ${LEBAR + 16} ${TINGGI + 44}`} className="sd-sebaran" role="img" aria-label={`Sebaran jam masuk ${titik.length} pegawai`} onPointerLeave={() => setTunjuk(null)}>
				{batas > dari && batas < sampai && (
					<>
						<line x1={x(batas)} x2={x(batas)} y1={-4} y2={TINGGI} className="sd-batas" />
						<text x={x(batas)} y={-8} textAnchor="middle">batas {jamTeks(batas)}</text>
					</>
				)}
				<line x1={0} x2={LEBAR} y1={TINGGI + 1} y2={TINGGI + 1} className="sd-alas" />
				{Array.from({ length: (sampai - dari) / 60 + 1 }, (_, i) => dari + i * 60).map((m, i, a) => (
					<text key={m} x={x(m)} y={TINGGI + 19} textAnchor={i === 0 ? "start" : i === a.length - 1 ? "end" : "middle"}>{jamTeks(m)}{m === sampai && titik.some((t) => t.menit > sampai) && "+"}</text>
				))}
				{titik.map((t) => (
					<motion.circle
						key={t.id}
						cx={t.x}
						r={r}
						className={t.telat > 0 ? "sd-telat" : "sd-tepat"}
						data-tunjuk={tunjuk?.id === t.id}
						initial={tenang ? false : { cy: -160, opacity: 0 }}
						animate={{ cy: t.y, opacity: 1 }}
						transition={{ cy: { type: "spring", stiffness: 130, damping: 13, delay: 0.3 + (t.x / LEBAR) * 0.9 }, opacity: { duration: 0.2, delay: 0.3 + (t.x / LEBAR) * 0.9 } }}
						onPointerEnter={() => setTunjuk(t)}
					/>
				))}
			</svg>
			{dilihat && (
				<p className="sd-sebaran-ket">
					{!tunjuk && "Terakhir masuk: "}
					<b>{dilihat.nama}</b> pukul {jamTeks(dilihat.menit)}
					{dilihat.telat > 0 && `, telat ${dilihat.telat} menit`}
				</p>
			)}
		</div>
	);
}
