import { useEffect, useImperativeHandle, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useGeoWilayah } from "../../../components/landingpage/petaWilayah";
import { useTemaGelap } from "../../../utils/tema";
import Wajah from "./Wajah";
import { KANTOR } from "./hitung";
import { buatMesin } from "./mesinPeta";

/**
 * Peta 40 kecamatan yang menunjukkan siapa sedang online dan di mana.
 * ref.getar(kecamatan) menjentikkan kepingannya; ref.segarkan() gelombang halus seluruh peta.
 */
export default function PetaHidup({ ref, kelompok, onPilih }) {
	const geo = useGeoWilayah();
	const gelap = useTemaGelap();
	const tenang = useReducedMotion();
	const kanvas = useRef(null);
	const mesin = useRef(null);
	const penanda = useRef(new Map());
	const keterangan = useRef(null);
	const seret = useRef(null);
	const sorotRef = useRef(null);
	const awal = useRef({ gelap, kelompok });
	const [sorot, setSorot] = useState(null);
	const [siap, setSiap] = useState(false);

	useEffect(() => {
		if (!geo) return undefined;
		const taruh = (el, titik) => {
			if (el && titik) el.style.transform = `translate3d(${titik[0]}px, ${titik[1]}px, 0)`;
		};
		const m = buatMesin({
			kanvas: kanvas.current, geo, tenang, gelap: awal.current.gelap,
			saatLukis: (posisi) => {
				penanda.current.forEach((el, kunci) => taruh(el, posisi(kunci)));
				const el = keterangan.current, t = sorotRef.current && posisi(sorotRef.current);
				taruh(el, t);
				// kecamatan dekat tepi atas: keterangan dibalik ke bawah titik agar tidak terpotong
				if (el && t) el.dataset.bawah = t[1] < el.firstChild.offsetHeight + 80;
			},
		});
		mesin.current = m;
		m.aturOnline(awal.current.kelompok);
		// penanda baru menancap setelah kepingan mendarat
		const t = setTimeout(() => setSiap(true), tenang ? 0 : 2100);
		return () => { clearTimeout(t); m.hancurkan(); mesin.current = null; };
	}, [geo, tenang]);

	useEffect(() => { awal.current.gelap = gelap; mesin.current?.aturTema(gelap); }, [gelap]);
	useEffect(() => { awal.current.kelompok = kelompok; mesin.current?.aturOnline(kelompok); }, [kelompok, siap]);
	useImperativeHandle(ref, () => ({
		getar: (k) => mesin.current?.getar(k),
		segarkan: () => mesin.current?.segarkan(),
	}), []);

	const aturSorot = (kunci) => {
		if (sorotRef.current === kunci) return;
		sorotRef.current = kunci;
		setSorot(kunci);
		mesin.current?.aturSorot(kunci);
	};
	const titik = (e) => {
		const k = kanvas.current.getBoundingClientRect();
		return [e.clientX - k.left, e.clientY - k.top, k];
	};
	const bergerak = (e) => {
		const [x, y, k] = titik(e);
		const geser = seret.current === null ? 0 : (e.clientX - seret.current.x) / k.width;
		if (Math.abs(geser) > 0.01) seret.current.jauh = true;
		mesin.current?.arahkan((x / k.width) * 2 - 1, (y / k.height) * 2 - 1, geser * 1.6);
		if (e.target !== kanvas.current) return; // di atas penanda, sorotnya diatur penanda itu sendiri
		aturSorot(seret.current?.jauh ? null : mesin.current?.cari(x, y) ?? null);
	};
	const lepas = () => {
		seret.current = null;
		mesin.current?.arahkan(0, 0);
	};
	const pilih = (kunci) => {
		const orang = kelompok.get(kunci);
		if (orang) onPilih(orang.length === 1 ? orang[0] : null);
	};

	const info = sorot && mesin.current?.info(sorot);
	const orangSorot = kelompok.get(sorot) || [];

	return (
		<div
			className="sd-peta"
			onPointerMove={bergerak}
			onPointerUp={(e) => {
				const jauh = seret.current?.jauh;
				lepas();
				if (jauh || e.target !== kanvas.current) return;
				const [x, y] = titik(e);
				pilih(mesin.current?.cari(x, y));
			}}
			onPointerLeave={(e) => {
				lepas();
				if (e.pointerType === "mouse") aturSorot(null); // di layar sentuh keterangan dibiarkan terbaca
			}}
		>
			<canvas
				ref={kanvas}
				role="img"
				aria-label={`Peta 40 kecamatan Kabupaten Bogor, ${kelompok.size} kecamatan punya pengguna online`}
				style={{ cursor: kelompok.has(sorot) ? "pointer" : "grab" }}
				onPointerDown={(e) => { seret.current = { x: e.clientX, jauh: false }; }}
			/>
			<AnimatePresence>
				{siap && [...kelompok].map(([kunci, orang]) => (
					<div
						key={kunci}
						className="sd-pin"
						ref={(el) => {
							if (el) { penanda.current.set(kunci, el); mesin.current?.aturOnline(kelompok); }
							else penanda.current.delete(kunci);
						}}
					>
						<motion.button
							type="button"
							initial={{ y: -90, opacity: 0, scale: 0.4 }}
							animate={{ y: 0, opacity: 1, scale: 1 }}
							exit={{ opacity: 0, scale: 0 }}
							transition={{ type: "spring", stiffness: 420, damping: 17, delay: Math.random() * 0.35 }}
							onClick={() => pilih(kunci)}
							onFocus={() => aturSorot(kunci)}
							onBlur={() => aturSorot(null)}
							onMouseEnter={() => aturSorot(kunci)}
							aria-label={`${mesin.current?.info(kunci)?.nama ?? kunci}: ${orang.length} online`}
						>
							<Wajah user={orang[0]} />
							{orang.length > 1 && <b>{orang.length}</b>}
						</motion.button>
					</div>
				))}
			</AnimatePresence>
			{info && (
				<div ref={keterangan} className="sd-ket">
					<div>
						<strong>{info.nama}</strong>
						<span>{info.desa} desa/kelurahan{orangSorot.length > 0 && `, ${orangSorot.length} online`}</span>
						{sorot === KANTOR && orangSorot.length > 0 && <span>termasuk pegawai DPMD dan dinas</span>}
						{orangSorot.slice(0, 4).map((u) => <em key={u.id}>{u.name}</em>)}
						{orangSorot.length > 4 && <span>dan {orangSorot.length - 4} lainnya</span>}
					</div>
				</div>
			)}
		</div>
	);
}
