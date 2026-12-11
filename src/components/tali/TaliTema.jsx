import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { gantiTema, useTemaGelap } from "../../utils/tema";
import { buatTali, diam, LANGKAH, langkah, TINGGI_JUMBAI } from "./fisika";
import { gambarTali } from "./gambar";

/**
 * Sakelar tema: tali tambang yang menggantung di pojok kanan atas, ditarik untuk mengganti
 * tema. Satu-satunya tombol tema, dipasang sekali di App.jsx untuk semua halaman.
 * Tali mencari sendiri celah yang tidak menutupi tombol, lalu bergeser ke sana. Dudukan
 * kuningannya menggulung tali sampai hilang (juga bisa didorong ke atas) dan mengulurnya lagi.
 */

const LEBAR = 360; // kanvas, cukup untuk tali yang ditarik miring
const TINGGI = 340;
const TARIK_CUKUP = 24; // px melar minimal supaya tema berganti
const PANJANG = 46; // px tali di atas jumbai
const KUNCI_SEMBUNYI = "dpmd-tali";
const SETENGAH = 20; // separuh lebar daerah pegang

const KLIK = 'a[href], button, input, select, textarea, label, summary, [role="button"], [role="tab"], [role="switch"], [role="menuitem"], [role="combobox"], [role="option"]';
const MEDIA = "img, svg, canvas, video";

/** Apa saja yang ada di kolom x: ketinggian (px) semua titik tombol, dan titik pertama isi biasa (teks/gambar). */
function ukurKolom(x, bungkus) {
	const tombol = [];
	let isi = Infinity;
	for (let y = 8; y <= PANJANG + 18 + TINGGI_JUMBAI + 8; y += 14) {
		for (const dx of [-SETENGAH - 8, 0, SETENGAH + 8]) {
			const el = document.elementsFromPoint(x + dx, y).find((e) => !bungkus.contains(e));
			if (!el) continue;
			const klik = el.closest(KLIK);
			// kartu besar yang bisa diklik bukan tombol: jumbai sekecil ini tidak menghalanginya
			const k = klik?.getBoundingClientRect();
			if (k && (k.width < 280 || k.height < 90)) tombol.push(y);
			else if (klik || el.closest(MEDIA) || [...el.childNodes].some((n) => n.nodeType === 3 && n.data.trim())) isi = Math.min(isi, y);
		}
	}
	return { tombol, isi };
}

const bebas = (tombol, panjang) => tombol.every((y) => y > panjang + TINGGI_JUMBAI + 8);

/** → { x, panjang } sedekat mungkin ke kanan, tidak menutupi tombol, sebisanya juga tidak menutupi isi. */
function cariTempat(bungkus) {
	const lebar = document.documentElement.clientWidth;
	const kolom = [];
	for (let x = lebar - 34; x > Math.max(30, lebar * 0.3); x -= 10) {
		const k = { x, ...ukurKolom(x, bungkus) };
		if (x > lebar * 0.6 && k.isi === Infinity && bebas(k.tombol, PANJANG)) return { x, panjang: PANJANG };
		kolom.push(k);
	}
	for (const [panjang, isiBebas, jangkauan] of [[30, true, 0.4], [PANJANG, false, 0.5], [30, false, 0.6], [18, false, 1]]) {
		const k = kolom.find((c) => c.x > lebar * (1 - jangkauan) && bebas(c.tombol, panjang) && (!isiBebas || c.isi > panjang + TINGGI_JUMBAI + 8));
		if (k) return { x: k.x, panjang };
	}
	// tepi atas penuh tombol: biarkan talinya melintas (tidak menangkap klik), asal jumbainya jatuh di tempat kosong
	for (const panjang of [PANJANG, PANJANG + 18]) {
		const k = kolom.find((c) => c.tombol.every((y) => y < panjang - 8 || y > panjang + TINGGI_JUMBAI + 8));
		if (k) return { x: k.x, panjang };
	}
	return { x: lebar - 34, panjang: 18 };
}

const bacaSembunyi = () => {
	try {
		return localStorage.getItem(KUNCI_SEMBUNYI) === "sembunyi";
	} catch {
		return false;
	}
};

const tenang = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

function Tali({ jalur }) {
	const gelap = useTemaGelap();
	const bungkus = useRef(null);
	const kanvas = useRef(null);
	const pegangan = useRef(null);
	const dudukan = useRef(null);
	const [sembunyi, setSembunyi] = useState(bacaSembunyi);
	const sembunyiAwal = useRef(sembunyi);
	const mesin = useRef(null);

	useEffect(() => {
		const wadah = bungkus.current;
		const ctx = kanvas.current.getContext("2d");
		const rapat = Math.min(3, window.devicePixelRatio || 1);
		kanvas.current.width = LEBAR * rapat;
		kanvas.current.height = TINGGI * rapat;

		const tempat = cariTempat(wadah);
		const t = buatTali(tempat.x, tempat.panjang);
		let bingkai = 0;
		let sebelum = 0;
		let sisa = 0;
		// tergulung: 0 = menggantung, TERGULUNG = hilang di balik dudukan
		const TERGULUNG = PANJANG + TINGGI_JUMBAI + 40;
		let gulungan = sembunyiAwal.current;
		let naik = gulungan ? TERGULUNG : 0;

		const lukis = () => {
			const kiri = Math.round(t.jangkarX - LEBAR / 2);
			kanvas.current.style.transform = `translate3d(${kiri}px, 0, 0)`;
			ctx.setTransform(rapat, 0, 0, rapat, -kiri * rapat, 0);
			ctx.clearRect(kiri, 0, LEBAR, TINGGI);
			gambarTali(ctx, t, naik, gulungan);
			const u = t.titik.at(-1);
			pegangan.current.style.transform = `translate3d(${u.x - SETENGAH}px, ${u.y - 8}px, 0) rotate(${-t.sudut}rad)`;
			dudukan.current.style.transform = `translate3d(${t.jangkarX - 20}px, 0, 0)`;
		};
		const putar = (kini) => {
			const dt = Math.min(0.05, (kini - sebelum) / 1000);
			sisa += dt;
			const tujuan = gulungan ? TERGULUNG : 0;
			naik += (tujuan - naik) * (1 - Math.exp(-dt * 11));
			if (Math.abs(tujuan - naik) < 0.3) naik = tujuan;
			sebelum = kini;
			for (; sisa >= LANGKAH; sisa -= LANGKAH) langkah(t);
			lukis();
			// tali yang sudah diam tidak memakai CPU sama sekali
			bingkai = diam(t) && naik === tujuan ? 0 : requestAnimationFrame(putar);
		};
		const bangun = () => {
			if (bingkai) return;
			sebelum = performance.now();
			bingkai = requestAnimationFrame(putar);
		};
		if (tenang()) for (let i = 0; i < 1200; i++) langkah(t);

		const tempatkan = (paksa) => {
			if (document.hidden || t.tarik) return;
			if (!paksa) {
				// tempat sekarang masih bebas tombol: jangan pindah-pindah
				const { tombol } = ukurKolom(t.tujuanX, wadah);
				if (bebas(tombol, t.panjangNormal) && t.tujuanX < document.documentElement.clientWidth - 20) return;
			}
			const b = cariTempat(wadah);
			if (b.x === t.tujuanX && b.panjang === t.panjangNormal) return;
			t.tujuanX = b.x;
			t.panjangNormal = b.panjang;
			bangun();
		};

		const lepas = (ganti) => {
			const cukup = t.panjang - t.panjangNormal >= TARIK_CUKUP;
			t.tarik = null;
			bangun();
			if (ganti && cukup) {
				const u = t.titik.at(-1);
				gantiTema(u.x, u.y + 20);
			}
		};
		// diketuk atau lewat papan ketik: tali menarik dirinya sendiri
		const tarikSendiri = () => {
			if (t.tarik) return;
			if (tenang()) return gantiTema(t.jangkarX, t.panjang);
			const mulai = performance.now();
			const turun = (kini) => {
				const u = Math.min(1, (kini - mulai) / 190);
				t.tarik = { x: t.jangkarX + 4 * u, y: t.panjangNormal + 78 * (1 - (1 - u) ** 3) };
				bangun();
				if (u < 1) requestAnimationFrame(turun);
				else lepas(true);
			};
			requestAnimationFrame(turun);
		};

		const gulung = (ya) => {
			if (ya === gulungan) return;
			gulungan = ya;
			if (!ya) {
				// jatuh lagi dari dudukan, lalu memantul
				naik = Math.min(naik, 50);
				t.panjang = t.panjangNormal * 0.7;
				t.vPanjang = 0;
			}
			bangun();
		};

		mesin.current = { t, bangun, gulung, tempatkan, lepas, tarikSendiri };
		bangun();

		let jeda;
		const nanti = () => {
			clearTimeout(jeda);
			jeda = setTimeout(tempatkan, 160);
		};
		const ubahUkuran = () => {
			clearTimeout(jeda);
			jeda = setTimeout(() => tempatkan(true), 160);
		};
		window.addEventListener("resize", ubahUkuran);
		window.addEventListener("scroll", nanti, { capture: true, passive: true });
		const ronda = setInterval(tempatkan, 1500); // isi halaman bisa datang belakangan
		return () => {
			cancelAnimationFrame(bingkai);
			clearTimeout(jeda);
			clearInterval(ronda);
			window.removeEventListener("resize", ubahUkuran);
			window.removeEventListener("scroll", nanti, { capture: true });
		};
	}, []);

	useEffect(() => {
		mesin.current.gulung(sembunyi);
		try {
			localStorage.setItem(KUNCI_SEMBUNYI, sembunyi ? "sembunyi" : "tampil");
		} catch {
			/* mode privat: cukup di memori */
		}
	}, [sembunyi]);

	// halaman baru: tunggu isinya tergambar, lalu cari tempat lagi
	useEffect(() => {
		const jeda = [120, 900, 2200].map((ms) => setTimeout(() => mesin.current.tempatkan(true), ms));
		return () => jeda.forEach(clearTimeout);
	}, [jalur]);

	const genggam = useRef(null); // { dx, dy, geser, lewat }

	return (
		<div ref={bungkus} className="tali-tema rahasia-cermin">
			{/* rahasia-cermin: gerak tali tidak ikut direkam cermin layar */}
			<canvas ref={kanvas} aria-hidden="true" style={{ width: LEBAR, height: TINGGI }} />
			<button
				ref={dudukan}
				type="button"
				className="tali-dudukan"
				aria-label={sembunyi ? "Munculkan tali tema" : "Sembunyikan tali tema"}
				title={sembunyi ? "Munculkan tali" : "Sembunyikan tali"}
				onClick={() => setSembunyi((s) => !s)}
			/>
			<button
				ref={pegangan}
				type="button"
				hidden={sembunyi}
				role="switch"
				aria-checked={gelap}
				aria-label="Tema gelap"
				title={`Tarik untuk tema ${gelap ? "terang" : "gelap"}`}
				style={{ width: SETENGAH * 2, height: TINGGI_JUMBAI + 12 }}
				onPointerDown={(e) => {
					if (e.button) return;
					const { t, bangun } = mesin.current;
					const u = t.titik.at(-1);
					e.currentTarget.setPointerCapture(e.pointerId);
					genggam.current = { dx: e.clientX - u.x, dy: e.clientY - u.y, x: e.clientX, y: e.clientY, aktif: true, geser: false, lewat: false };
					t.tarik = { x: u.x, y: u.y };
					bangun();
				}}
				onPointerMove={(e) => {
					const g = genggam.current;
					if (!g?.aktif) return;
					const { t } = mesin.current;
					if (Math.hypot(e.clientX - g.x, e.clientY - g.y) > 5) g.geser = true;
					t.tarik = { x: e.clientX - g.dx, y: e.clientY - g.dy };
					const lewat = t.panjang - t.panjangNormal >= TARIK_CUKUP;
					if (lewat && !g.lewat) navigator.vibrate?.(12);
					g.lewat = lewat;
				}}
				onPointerUp={(e) => {
					const g = genggam.current;
					if (!g?.aktif) return;
					g.aktif = false;
					mesin.current.lepas(g.geser);
					if (g.y - e.clientY > 28) setSembunyi(true); // didorong ke atas = disimpan
				}}
				onPointerCancel={() => {
					if (!genggam.current?.aktif) return;
					genggam.current.aktif = false;
					mesin.current.lepas(false);
				}}
				onPointerEnter={(e) => {
					// tersenggol tetikus yang lewat
					if (e.pointerType !== "mouse" || genggam.current?.aktif || tenang()) return;
					const dorong = Math.max(-5, Math.min(5, e.movementX * 0.5));
					mesin.current.t.titik.forEach((p, i, s) => { p.px -= (dorong * i) / s.length; });
					mesin.current.bangun();
				}}
				onClick={(e) => {
					// detail 0 = papan ketik; tarikan sungguhan sudah ditangani saat dilepas
					if (e.detail === 0 || !genggam.current?.geser) mesin.current.tarikSendiri();
				}}
			/>
		</div>
	);
}

// Landing page dan ruang layar penuh (jelajah 3D, rapat video) warnanya memang tetap.
const TANPA_TALI = /^\/($|jelajah|meet\/|join\/|watch\/)/;

export default function TaliTema() {
	const { pathname } = useLocation();
	return TANPA_TALI.test(pathname) ? null : <Tali jalur={pathname} />;
}
