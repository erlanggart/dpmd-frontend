// Peta 40 kecamatan untuk panel login: kecamatan menyala bergiliran (atau saat
// disorot) dengan nama dan jumlah desanya. Geometri dari batas Asta Desa yang
// juga dipakai landing (public/geo/wilayah-bogor.json, di-cache bersama).
import { useTemaGelap } from "../../utils/tema";
import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useGeoWilayah } from "../landingpage/petaWilayah";
import { KECAMATAN_DATA } from "../landingpage/dataWilayah";

const LEBAR = 1000;
const JEDA_MS = 2600;
const norm = (s) => String(s).toLowerCase().replace(/[^a-z]/g, "");

function bangunPeta(geo) {
	let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
	for (const k of geo.kecamatan) for (const p of k.poli) for (const [lng, lat] of p[0]) {
		minX = Math.min(minX, lng); maxX = Math.max(maxX, lng);
		minY = Math.min(minY, lat); maxY = Math.max(maxY, lat);
	}
	const skala = LEBAR / (maxX - minX);
	const tinggi = (maxY - minY) * skala;
	const titik = (lng, lat) => [(lng - minX) * skala, (maxY - lat) * skala];
	const kecamatan = KECAMATAN_DATA.map((k) => {
		const f = geo.kecamatan.find((x) => norm(x.nama) === norm(k.name));
		let d = "";
		for (const p of f?.poli || []) for (const cincin of p) {
			cincin.forEach(([lng, lat], i) => {
				const [x, y] = titik(lng, lat);
				d += `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
			});
			d += "Z";
		}
		const [x, y] = titik(k.lng, k.lat);
		return { ...k, d, x: (x / LEBAR) * 100, y: (y / tinggi) * 100 };
	});
	return { tinggi, kecamatan };
}

const PetaLogin = () => {
	const geo = useGeoWilayah();
	const gelap = useTemaGelap();
	const dasar = gelap ? "#1f252f" : "#ffffff";
	const peta = useMemo(() => (geo ? bangunPeta(geo) : null), [geo]);
	const [aktif, setAktif] = useState(0);
	const [disorot, setDisorot] = useState(false);

	// Lompat 7 langkah (relatif prima terhadap 40) supaya sorotan berpindah ke
	// seluruh penjuru peta, bukan merambat ke tetangga.
	useEffect(() => {
		if (!peta || disorot) return;
		const t = setTimeout(() => setAktif((i) => (i + 7) % peta.kecamatan.length), JEDA_MS);
		return () => clearTimeout(t);
	}, [peta, aktif, disorot]);

	if (!peta) return <div className="aspect-[3/2] w-full" />;
	const k = peta.kecamatan[aktif];

	return (
		<div className="relative w-full" style={{ aspectRatio: `${LEBAR} / ${peta.tinggi}` }}>
			<svg
				viewBox={`0 0 ${LEBAR} ${peta.tinggi}`}
				className="absolute inset-0 h-full w-full overflow-visible drop-shadow-[0_18px_30px_rgba(15,23,42,0.10)]"
				onMouseLeave={() => setDisorot(false)}
				role="img"
				aria-label="Peta 40 kecamatan Kabupaten Bogor"
			>
				{peta.kecamatan.map((kec, i) => (
					<motion.path
						key={kec.name}
						d={kec.d}
						vectorEffect="non-scaling-stroke"
						strokeWidth={1}
						stroke={gelap ? "#343a46" : "#cbd5e1"}
						initial={{ opacity: 0, fill: dasar }}
						animate={{ opacity: 1, fill: i === aktif ? gelap ? "#c6a73d" : "rgb(17,38,66)" : dasar }}
						transition={{ opacity: { delay: 0.3 + i * 0.02, duration: 0.5 }, fill: { duration: 0.45 } }}
						onMouseEnter={() => { setDisorot(true); setAktif(i); }}
						className="cursor-pointer"
					/>
				))}
			</svg>

			<AnimatePresence mode="wait">
				<motion.div
					key={k.name}
					initial={{ opacity: 0, y: 6 }}
					animate={{ opacity: 1, y: 0 }}
					exit={{ opacity: 0, y: -4 }}
					transition={{ duration: 0.25 }}
					className="pointer-events-none absolute -translate-x-1/2 -translate-y-full"
					style={{ left: `${Math.min(86, Math.max(14, k.x))}%`, top: `calc(${k.y}% - 14px)` }}
				>
					<div className="whitespace-nowrap rounded-xl border border-slate-200/80 bg-white px-3.5 py-2 shadow-[0_1px_2px_rgba(15,23,42,0.06),0_12px_28px_-12px_rgba(15,23,42,0.25)]">
						<p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">Kecamatan</p>
						<p className="text-sm font-bold text-slate-950">{k.name}</p>
						<p className="text-xs tabular-nums text-slate-500">
							{k.desa} desa{k.kelurahan ? ` · ${k.kelurahan} kelurahan` : ""}
						</p>
					</div>
				</motion.div>
			</AnimatePresence>
			<span
				className="pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[rgb(var(--color-secondary))] ring-[3px] ring-white transition-[left,top] duration-500"
				style={{ left: `${k.x}%`, top: `${k.y}%` }}
			/>
		</div>
	);
};

export default PetaLogin;
