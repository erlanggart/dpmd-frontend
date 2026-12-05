// src/pages/superadmin/server/HackerGlobe.jsx
//
// Globe ancaman sinematik: bola dunia berputar (canvas 2D, proyeksi ortografis) berisi
// titik daratan, IP penyerang beserta busur serangan menuju server, dan IP
// pengunjung. Bisa diseret untuk memutar, titik bisa diarahkan (tooltip) dan
// diklik (onSelect). Saat sebuah IP dipilih, globe berputar menghadapnya.
//
// Tanpa library 3D: ±5.000 titik daratan + busur diproyeksikan ulang tiap
// frame, cukup ringan untuk 60 fps. Animasi berhenti saat tab peramban
// tersembunyi atau globe keluar layar, dan putar otomatis dimatikan bila
// pengguna memilih "kurangi gerakan".

import React, { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { titikDaratan } from "./landMask";

const RAD = Math.PI / 180;

const WARNA = {
	critical: [239, 68, 68],
	high: [251, 146, 60],
	medium: [251, 191, 36],
	blocked: [120, 130, 150],
	visitor: [110, 231, 183],
	server: [34, 211, 238],
};

const rgba = ([r, g, b], a) => `rgba(${r},${g},${b},${a})`;

// Lintasan busur ke path kanvas; titik tak tampak (sisi belakang globe) memutus garis.
const jalur = (ctx, pts, dari = 0, sampai = pts.length - 1) => {
	ctx.beginPath();
	let mulai = true;
	for (let i = dari; i <= sampai; i += 1) {
		const p = pts[i];
		if (!p[3]) { mulai = true; continue; }
		if (mulai) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]);
		mulai = false;
	}
};
// Gradasi sepanjang busur: pudar di asal, terang di sasaran.
const gradasi = (ctx, pts, warna, a0, a1) => {
	const p = pts[0];
	const q = pts[pts.length - 1];
	if (Math.hypot(q[0] - p[0], q[1] - p[1]) < 2) return rgba(warna, a1);
	const g = ctx.createLinearGradient(p[0], p[1], q[0], q[1]);
	g.addColorStop(0, rgba(warna, a0));
	g.addColorStop(1, rgba(warna, a1));
	return g;
};
// Komet: ekor meruncing & memudar, pendar warna, kepala putih panas.
const komet = (ctx, pts, ujung, panjang, warna, alfa, lebar, dpr) => {
	const ekor = Math.max(0, ujung - panjang);
	ctx.lineCap = "round";
	for (let j = ekor; j < ujung; j += 1) {
		const p1 = pts[j];
		const p2 = pts[j + 1];
		if (!p1[3] || !p2[3]) continue;
		const f = (j - ekor + 1) / (ujung - ekor);
		ctx.strokeStyle = rgba(warna, f * f * alfa);
		ctx.lineWidth = (0.3 + f * lebar) * dpr;
		ctx.beginPath();
		ctx.moveTo(p1[0], p1[1]);
		ctx.lineTo(p2[0], p2[1]);
		ctx.stroke();
	}
	ctx.lineCap = "butt";
	const h = pts[ujung];
	if (!h?.[3]) return;
	ctx.fillStyle = rgba(warna, 0.3 * alfa);
	ctx.beginPath();
	ctx.arc(h[0], h[1], (lebar + 3) * dpr, 0, Math.PI * 2);
	ctx.fill();
	ctx.fillStyle = `rgba(255,255,255,${0.95 * alfa})`;
	ctx.beginPath();
	ctx.arc(h[0], h[1], (0.5 + lebar * 0.42) * dpr, 0, Math.PI * 2);
	ctx.fill();
};
// Warna tembakan/jejak per keparahan; "low" hijau muda.
const warnaSev = (sev) => WARNA[sev] || (sev === "low" ? [110, 231, 183] : WARNA.medium);

/** Lintang/bujur (derajat) → vektor satuan bumi-tetap. */
const keVektor = (lat, lon) => {
	const p = lat * RAD;
	const l = lon * RAD;
	return [Math.cos(p) * Math.cos(l), Math.cos(p) * Math.sin(l), Math.sin(p)];
};

/** Tinggi lengkung busur di peta datar (derajat), sebanding jarak lurus kedua titik di peta. */
const angkatBusurDatar = (a, b) => Math.min(22, Math.hypot(b.lon - a.lon, b.lat - a.lat) * 0.16);

// Batas peta datar (derajat): satu dunia utuh tanpa pengulangan; Antartika tidak digambar.
const DUNIA = { lonMin: -180, lonMax: 180, latMin: -58, latMax: 84 };

/** Titik-titik busur lingkaran besar A → B, terangkat di tengah. */
const buatBusur = (a, b, n = 40) => {
	const va = keVektor(a.lat, a.lon);
	const vb = keVektor(b.lat, b.lon);
	const dot = Math.min(1, Math.max(-1, va[0] * vb[0] + va[1] * vb[1] + va[2] * vb[2]));
	const sudut = Math.acos(dot);
	// Busur terangkat tinggi dari permukaan supaya terasa 3D; dibatasi agar
	// serangan dari sisi seberang bumi tidak melingkar keluar layar.
	const tinggi = Math.min(0.3, 0.06 + sudut * 0.13);
	// Peta datar memakai lintasan sendiri: garis lurus di bidang peta (tanpa melintasi
	// ±180°) yang melengkung ke atas sebanding jaraknya — [.., lintangDatar, bujurDatar] (derajat).
	const angkatDatar = angkatBusurDatar(a, b);
	const titik = [];
	for (let i = 0; i <= n; i += 1) {
		const t = i / n;
		let v;
		if (sudut < 1e-4) v = va;
		else {
			const s = Math.sin(sudut);
			const k1 = Math.sin((1 - t) * sudut) / s;
			const k2 = Math.sin(t * sudut) / s;
			v = [va[0] * k1 + vb[0] * k2, va[1] * k1 + vb[1] * k2, va[2] * k1 + vb[2] * k2];
		}
		const lat = Math.asin(Math.max(-1, Math.min(1, v[2])));
		const lon = Math.atan2(v[1], v[0]);
		titik.push([
			lat,
			lon,
			1 + tinggi * Math.sin(Math.PI * t),
			a.lat + (b.lat - a.lat) * t + angkatDatar * Math.sin(Math.PI * t),
			a.lon + (b.lon - a.lon) * t,
		]);
	}
	return titik;
};

const namaWilayah = typeof Intl !== "undefined" && Intl.DisplayNames ? new Intl.DisplayNames(["id"], { type: "region" }) : null;

/** Kode negara yang memuat titik (derajat) menurut batasNegara.json; "" = tak berkode, null = laut. */
const cariNegara = (B, lat, lon) => {
	const x = lon * 10;
	const y = lat * 10;
	for (const [cc, cincin] of B) {
		// Ray casting genap-ganjil atas semua cincin (lubang ikut terhitung benar).
		let dalam = false;
		for (const r of cincin) {
			for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
				const yi = r[i + 1];
				const yj = r[j + 1];
				if (yi > y !== yj > y && x < ((r[j] - r[i]) * (y - yi)) / (yj - yi) + r[i]) dalam = !dalam;
			}
		}
		if (dalam) return cc;
	}
	return null;
};

// Geometri per negara (pusat & bentang dari cincin terbesar), di-memo per objek data batas.
const cacheGeo = new WeakMap();
const geoNegara = (B) => {
	let h = cacheGeo.get(B);
	if (h) return h;
	h = new Map();
	for (const [cc, cincin] of B) {
		if (!cc) continue;
		let besar = null;
		for (const r of cincin) if (!besar || r.length > besar.length) besar = r;
		if (!besar || besar.length < 2) continue;
		let x0 = Infinity;
		let x1 = -Infinity;
		let y0 = Infinity;
		let y1 = -Infinity;
		for (let i = 0; i < besar.length; i += 2) {
			x0 = Math.min(x0, besar[i]);
			x1 = Math.max(x1, besar[i]);
			y0 = Math.min(y0, besar[i + 1]);
			y1 = Math.max(y1, besar[i + 1]);
		}
		h.set(cc, {
			lat: (y0 + y1) / 20,
			lon: (x0 + x1) / 20,
			spanLon: Math.max(6, ((x1 - x0) / 10) * 1.4),
			spanLat: Math.max(4, ((y1 - y0) / 10) * 1.4),
		});
	}
	cacheGeo.set(B, h);
	return h;
};

// bbox cincin wilayah (x0,y0,x1,y1; skala 100) di-memo per objek supaya uji titik-dalam ratusan wilayah tetap cepat.
const cacheBbox = new WeakMap();
const bboxCincin = (r) => {
	let h = cacheBbox.get(r);
	if (h) return h;
	h = [Infinity, Infinity, -Infinity, -Infinity];
	for (let i = 0; i < r.length; i += 2) {
		h[0] = Math.min(h[0], r[i]);
		h[1] = Math.min(h[1], r[i + 1]);
		h[2] = Math.max(h[2], r[i]);
		h[3] = Math.max(h[3], r[i + 1]);
	}
	cacheBbox.set(r, h);
	return h;
};

// Ray casting genap-ganjil per cincin (skala 100); cincin yang bbox-nya tak memuat titik pasti genap sehingga dilewati.
const dalamWilayah = (cincin, x, y) => {
	let dalam = false;
	for (const r of cincin) {
		const bb = bboxCincin(r);
		if (x < bb[0] || x > bb[2] || y < bb[1] || y > bb[3]) continue;
		for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
			const yi = r[i + 1];
			const yj = r[j + 1];
			if (yi > y !== yj > y && x < ((r[j] - r[i]) * (y - yi)) / (yj - yi) + r[i]) dalam = !dalam;
		}
	}
	return dalam;
};

/** Provinsi & kab/kota (nama) yang memuat titik; null bila di luar atau datanya belum termuat. */
const wilayahId = (P, Kb, lat, lon) => {
	const x = lon * 100;
	const y = lat * 100;
	const prov = P ? P.prov.find((e) => dalamWilayah(e[2], x, y)) : null;
	const kab = Kb ? Kb.kab.find((e) => dalamWilayah(e[2], x, y)) : null;
	return { prov: prov ? prov[1] : null, kab: kab ? kab[0] : null };
};

/** Jumlah kejadian per provinsi/kab untuk penyerang ber-negara ID. */
const hitungWilayahId = (L, P, Kb) => {
	const prov = new Map();
	const kab = new Map();
	for (const a of L.serang) {
		if (a.geo.cc !== "ID") continue;
		const w = wilayahId(P, Kb, a.geo.lat, a.geo.lon);
		if (w.prov) prov.set(w.prov, (prov.get(w.prov) || 0) + a.n);
		if (w.kab) kab.set(w.kab, (kab.get(w.kab) || 0) + a.n);
	}
	return { L, adaKab: !!Kb, prov, kab, maksProv: Math.max(1, ...prov.values()), maksKab: Math.max(1, ...kab.values()) };
};

// Pusat label wilayah [lon, lat] (derajat) = tengah bbox cincin terbesar.
const cachePusat = new WeakMap();
const pusatCincin = (cincin) => {
	let h = cachePusat.get(cincin);
	if (h) return h;
	let besar = cincin[0];
	for (const r of cincin) if (r.length > besar.length) besar = r;
	const bb = bboxCincin(besar);
	h = [(bb[0] + bb[2]) / 200, (bb[1] + bb[3]) / 200];
	cachePusat.set(cincin, h);
	return h;
};

const muatKabupaten = (ref) => {
	import("./batasKabupaten.json")
		.then((m) => {
			ref.current = m.default;
		})
		.catch(() => {}); // gagal muat: tetap provinsi saja
};

/** Deklinasi & bujur sub-matahari (radian) dari waktu UTC. */
const posisiMatahari = (now) => {
	const d = new Date(now);
	const n = Math.floor((now - Date.UTC(d.getUTCFullYear(), 0, 0)) / 864e5);
	const dek = -23.44 * RAD * Math.cos(((2 * Math.PI) / 365) * (n + 10));
	const jam = d.getUTCHours() + d.getUTCMinutes() / 60 + d.getUTCSeconds() / 3600;
	const lonS = ((((-(jam - 12) * 15 + 540) % 360) + 360) % 360 - 180) * RAD;
	return { t: now, dek, sinD: Math.sin(dek), cosD: Math.cos(dek), lonS };
};

/** Baris waktu setempat kasar dari bujur (1 jam = 15°). */
const waktuSetempat = (lon) => {
	const d = new Date();
	const j = (((d.getUTCHours() + d.getUTCMinutes() / 60 + lon / 15) % 24) + 24) % 24;
	const dua = (v) => String(Math.floor(v)).padStart(2, "0");
	return `≈ ${dua(j)}.${dua((j % 1) * 60)} waktu setempat · ${j < 5 || j >= 19 ? "malam" : "siang"}`;
};

const WARNA_KAMPANYE = [[34,211,238],[167,139,250],[250,204,21],[244,114,182],[52,211,153],[96,165,250],[251,146,60],[163,230,53]];

/** Waktu relatif singkat dari ISO/Date; "-" bila tak sah. */
const waktuLalu = (t) => {
	const d = t ? new Date(t).getTime() : NaN;
	if (Number.isNaN(d)) return "-";
	const s = Math.max(0, Math.round((Date.now() - d) / 1000));
	if (s < 60) return "baru saja";
	if (s < 3600) return `${Math.floor(s / 60)} mnt lalu`;
	if (s < 86400) return `${Math.floor(s / 3600)} jam lalu`;
	return `${Math.floor(s / 86400)} hari lalu`;
};

const kurangiGerak = () =>
	typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

const DURASI_TEMBAK = 1.5; // detik busur berjalan dari asal ke server
const DURASI_DAMPAK = 0.9;
const PERINGKAT_SEV = { low: 1, medium: 2, high: 3, critical: 4 };
const MAKS_JEJAK = 300;

const HackerGlobe = forwardRef(function HackerGlobe(
	{
		attackers = [],
		visitors = [],
		server,
		selectedIp,
		onSelect,
		height = 520,
		showArcs = true,
		showVisitors = true,
		showStatic = true,
		autoRotate = true,
		skala = 0.4, // radius bola terhadap sisi terpendek kanvas
		overlay = null,
		datarIp = null, // IP penyerang yang sedang difokuskan: globe membuka jadi peta datar
		onKeluarDatar,
		bisaDatar = true, // false saat replay: klik area kosong tidak membuka peta datar
		kepadatan = true, // peta datar: negara diwarnai menurut jumlah serangan
		onAksi = null, // (jenis "intel" | "blokir", penyerang) — tombol di kartu busur fokus
	kampanye = [], // [{ kunci, jenis: "subnet"|"asn", label, ips, jumlah_ip, n, serius }]
	kampanyeSorot = null, // kunci kampanye yang disorot
	tampilKonstelasi = true,
	trenNegara = null, // [{ cc, n, n_lalu }]; null = tidak digambar
	cincinSasaran = [], // [{ nama, n, warna: [r,g,b] }] — cincin di server
	pembanding = null, // [{ ip, n, lat, lon, cc }] titik hantu periode lalu
		tiang3d = true, // tiang tinggi per kelompok penyerang
		siangMalam = true, // terminator + redup sisi malam
		jejakPindah = false, // kampanye: jejak berurutan menurut first_seen
		negaraAnomali = null, // larik cc yang berdenyut
		catatan = [], // [{ id, lat, lon, teks, ip_address, kampanye, dibuat_oleh, created_at }]
		onCatatan = null, // (catatan) => void
		onTambahCatatan = null, // ({ lat, lon }) => void
		onServer = null, // () => void
	},
	ref,
) {
	const wadah = useRef(null);
	const kanvas = useRef(null);
	const keadaan = useRef({
		lonC: server ? server.lon - 25 : 100,
		latC: 12,
		vLon: 0,
		vLat: 0,
		zoom: 1,
		seret: null,
		hover: null,
		target: null,
		terlihat: true,
		tanda: [],
		tembakan: [], // serangan langsung/replay: { busur, warna, lat, lon, mulai }
		dampak: 0, // waktu dampak terakhir di server (untuk kilatan merah)
		m: 0, // 0 = globe, 1 = peta datar (diinterpolasi selama transisi)
		morph: null, // transisi berjalan: { dari, ke, mulai }
		fokus: null, // busur yang difokuskan di peta datar
		luncur: null, // peta datar meluncur ke fokus baru: { dari, ke, mulai }
		asal: new Map(), // titik asal tembakan (dibulatkan 0,1°) -> { kunci, lat, lon, warna, peringkat, n, t }
		jejak: new Map(), // rekap replay: lokasi asal -> { busur, warna, lat, lon, cc, n, peringkat }
	});

	// Jejak replay: busur yang TETAP setelah tembakannya lewat, supaya di akhir
	// replay peta memperlihatkan rekap seluruh serangan. Satu entri per lokasi
	// asal (dibulatkan 0,1° ≈ satu kota); warnanya keparahan tertinggi yang pernah lewat.
	const tambahJejak = ({ lat, lon, sev, cc }) => {
		if (lat === null || lat === undefined || lon === null || lon === undefined) return;
		const j = keadaan.current.jejak;
		const kunci = `${Math.round(lat * 10) / 10},${Math.round(lon * 10) / 10}`;
		const peringkat = PERINGKAT_SEV[sev] || 0;
		const ada = j.get(kunci);
		if (ada) {
			ada.n += 1;
			if (peringkat > ada.peringkat) {
				ada.peringkat = peringkat;
				ada.warna = warnaSev(sev);
			}
			return;
		}
		// Batas entri: buang yang paling sedikit supaya globe tetap ringan.
		if (j.size >= MAKS_JEJAK) {
			let kecil = null;
			for (const [k2, v] of j) if (!kecil || v.n < kecil[1].n) kecil = [k2, v];
			j.delete(kecil[0]);
		}
		j.set(kunci, { busur: buatBusur({ lat, lon }, lapisanRef.current.sv, 36), warna: warnaSev(sev), lat, lon, cc, n: 1, peringkat });
	};

	// strike({ lat, lon, sev }) — tembakkan satu serangan ke server. Dipakai
	// umpan langsung dan replay; tidak memicu render React.
	useImperativeHandle(ref, () => ({
		/** Tambah satu kejadian ke jejak rekap replay (tanpa animasi tembakan). */
		jejak: tambahJejak,
		/** Ganti seluruh jejak dengan daftar kejadian ini ([] = kosongkan). */
		aturJejak: (daftar) => {
			keadaan.current.jejak.clear();
			daftar.forEach(tambahJejak);
		},
		strike: ({ lat, lon, sev }) => {
			if (lat === null || lat === undefined || lon === null || lon === undefined) return;
			const k = keadaan.current;
			const sv = lapisanRef.current.sv;
			k.tembakan.push({
				busur: buatBusur({ lat, lon }, sv, 36),
				warna: warnaSev(sev),
				lat,
				lon,
				mulai: performance.now(),
			});
			if (k.tembakan.length > 90) k.tembakan.splice(0, k.tembakan.length - 90);
			// Asal tembakan jadi titik yang bisa diklik (dipakai saat titik statis disembunyikan, mis. simulasi).
			const kunci = `${Math.round(lat * 10) / 10},${Math.round(lon * 10) / 10}`;
			const ada = k.asal.get(kunci);
			const peringkat = PERINGKAT_SEV[sev] || 0;
			if (ada) {
				ada.n += 1;
				ada.t = performance.now();
				if (peringkat > ada.peringkat) Object.assign(ada, { peringkat, warna: warnaSev(sev) });
			} else {
				if (k.asal.size >= 300) k.asal.delete(k.asal.keys().next().value);
				k.asal.set(kunci, { kunci, lat, lon, warna: warnaSev(sev), peringkat, n: 1, t: performance.now() });
			}
		},
		focus: (lat, lon) => {
			keadaan.current.target = { lon, lat: Math.max(-60, Math.min(60, lat)) };
		},
		/** Terbang ke negara (kode ISO-2) sebagai peta datar bebas. false bila batas belum termuat / tak dikenal. */
		lihatNegara: (cc) => {
			const g = batasRef.current && geoNegara(batasRef.current).get(String(cc).toUpperCase());
			if (!g) return false;
			setBebas({ lat: g.lat, lon: g.lon, spanLon: g.spanLon, spanLat: g.spanLat });
			return true;
		},
		/** Gambar peta saat ini + judul/legenda sebagai PNG (Blob). */
		fotoPng: ({ judul = "GLOBAL THREAT MAP", subjudul = "", baris = [], legendaTambahan = [] } = {}) =>
			new Promise((selesai) => {
				const cv = kanvas.current;
				if (!cv) {
					selesai(null);
					return;
				}
				const s = cv.width / Math.max(1, cv.clientWidth);
				const atas = 64 * s;
				const bawah = 58 * s;
				const o = document.createElement("canvas");
				o.width = cv.width;
				o.height = Math.round(cv.height + atas + bawah);
				const c = o.getContext("2d");
				const mono = `"JetBrains Mono", ui-monospace, monospace`;
				c.fillStyle = "#05070d";
				c.fillRect(0, 0, o.width, o.height);
				c.drawImage(cv, 0, atas);
				c.textBaseline = "top";
				c.font = `700 ${20 * s}px ${mono}`;
				c.fillStyle = "#22d3ee";
				c.fillText(judul, 16 * s, 14 * s);
				c.font = `${12 * s}px ${mono}`;
				c.fillStyle = "#8590aa";
				c.fillText(subjudul, 16 * s, 42 * s);
				const wib = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date());
				c.textAlign = "right";
				c.fillText(`${wib} WIB`, o.width - 16 * s, 18 * s);
				const y0 = atas + cv.height;
				c.textAlign = "left";
				c.textBaseline = "middle";
				c.font = `${11 * s}px ${mono}`;
				let x = 16 * s;
				const legenda = [
					["kritis", WARNA.critical],
					["tinggi", WARNA.high],
					["sedang", WARNA.medium],
					["diblokir", WARNA.blocked],
					["pengunjung", WARNA.visitor],
					["server", WARNA.server],
					...legendaTambahan.map((l) => [l.teks, l.warna]),
				];
				for (const [teks, w] of legenda) {
					c.fillStyle = rgba(w, 1);
					c.beginPath();
					c.arc(x + 5 * s, y0 + 14 * s, 5 * s, 0, Math.PI * 2);
					c.fill();
					c.fillStyle = "#dde2ec";
					c.fillText(teks, x + 14 * s, y0 + 14 * s);
					x += 14 * s + c.measureText(teks).width + 14 * s;
				}
				c.fillStyle = "#8590aa";
				baris.forEach((t, i) => c.fillText(t, 16 * s, y0 + (30 + i * 13) * s));
				c.textAlign = "right";
				c.fillStyle = "#5b6478";
				c.fillText("Manajemen Server · DPMD Kab. Bogor", o.width - 16 * s, y0 + bawah - 12 * s);
				o.toBlob(selesai, "image/png");
			}),
	}));
	const [tip, setTip] = useState(null);
	const [zoom, setZoom] = useState(1);
	const [bebas, setBebas] = useState(null); // { lat, lon } peta datar dari klik area kosong
	const bisaDatarRef = useRef(bisaDatar);
	bisaDatarRef.current = bisaDatar;
	const ipKampanye = useMemo(() => {
		const p = new Map();
		for (const c of kampanye) for (const ip of c.ips || []) p.set(ip, [...(p.get(ip) || []), c]);
		return p;
	}, [kampanye]);
	const aksiRef = useRef(null); // tombol aksi yang menempel di kartu busur (digeser tiap frame)

	// Garis pantai & batas negara (Natural Earth 110m, ±33 KB gzip) dimuat terpisah
	// supaya tidak membebani bundel utama; dipakai hanya di peta datar.
	const batasRef = useRef(null);
	useEffect(() => {
		let batal = false;
		import("./batasNegara.json")
			.then((m) => {
				if (!batal) batasRef.current = m.default;
			})
			.catch(() => {}); // gagal muat: peta datar tetap jalan dengan titik daratan saja
		return () => {
			batal = true;
		};
	}, []);

	// Batas provinsi (muat saat peta datar pertama aktif) & kab/kota (muat saat zoom dekat) Indonesia.
	const provRef = useRef(null);
	const kabRef = useRef(null);

	const daratan = useMemo(() => {
		const t = titikDaratan(1.5);
		const n = t.length / 2;
		const sinLat = new Float32Array(n);
		const cosLat = new Float32Array(n);
		const lon = new Float32Array(n);
		const latDeg = new Float32Array(n); // untuk proyeksi peta datar
		for (let i = 0; i < n; i += 1) {
			sinLat[i] = Math.sin(t[i * 2]);
			cosLat[i] = Math.cos(t[i * 2]);
			lon[i] = t[i * 2 + 1];
			latDeg[i] = t[i * 2] / RAD;
		}
		return { n, sinLat, cosLat, lon, latDeg };
	}, []);

	// Data yang digambar: penyerang ber-lokasi + busur ke server.
	const lapisan = useMemo(() => {
		const sv = server || { lat: -6.48, lon: 106.85 };
		const serang = attackers
			.filter((a) => a.geo && a.geo.lat !== null && a.geo.lon !== null)
			.map((a, i) => ({
					...a,
					// IP dari negara yang diblokir diperlakukan sebagai ditolak (tanpa busur/label).
					ip_diblokir: a.blocked,
					blocked: a.blocked || a.negara_diblokir,
					lat: a.geo.lat,
				lon: a.geo.lon,
				ukuran: 2.5 + Math.min(6, Math.log10(1 + a.n) * 2.6),
				warna: a.blocked ? WARNA.blocked : a.warnaKustom || WARNA[a.severity] || WARNA.medium,
				fase: (i * 0.137) % 1,
				laju: 0.18 + ((i * 7) % 10) / 60,
			}));
		// Busur hanya untuk 70 IP teratas yang belum diblokir supaya tidak riuh.
		const tamu = visitors
			.filter((v) => v.geo && v.geo.lat !== null)
			.map((v) => ({ ...v, lat: v.geo.lat, lon: v.geo.lon }));
		const kembar = new Map();
		for (const p of [...serang, ...tamu]) {
			const kunci = `${p.lat.toFixed(3)},${p.lon.toFixed(3)}`;
			const i = kembar.get(kunci) || 0;
			kembar.set(kunci, i + 1);
			if (!i) continue;
			const r = 0.01 * Math.sqrt(i); // titik sekota disebar ±1 km·√i supaya terpisah saat diperbesar
			p.lat += r * Math.sin(i * 2.39996);
			p.lon += (r * Math.cos(i * 2.39996)) / Math.max(0.2, Math.cos(p.lat * RAD));
		}
		const berbusur = serang.filter((a) => !a.blocked).slice(0, 70);
		for (const a of berbusur) a.busur = buatBusur(a, sv);
		// Jumlah kejadian per negara untuk pewarnaan kepadatan di peta datar.
		const perNegara = new Map();
		for (const a of serang) if (a.geo.cc) perNegara.set(a.geo.cc, (perNegara.get(a.geo.cc) || 0) + a.n);
		const maksNegara = Math.max(1, ...perNegara.values());
		return { serang, tamu, sv, perNegara, maksNegara };
	}, [attackers, visitors, server]);

	const lapisanRef = useRef(lapisan);
	lapisanRef.current = lapisan;
	const opsiRef = useRef({ showArcs, showVisitors, autoRotate, selectedIp });
	opsiRef.current = { showArcs, showVisitors, showStatic, autoRotate, selectedIp, skala, kepadatan, kampanye, kampanyeSorot, tampilKonstelasi, trenNegara, cincinSasaran, pembanding, tiang3d, siangMalam, jejakPindah, negaraAnomali, catatan };
	const onSelectRef = useRef(onSelect);
	onSelectRef.current = onSelect;
	const onCatatanRef = useRef(onCatatan);
	onCatatanRef.current = onCatatan;
	const onTambahCatatanRef = useRef(onTambahCatatan);
	onTambahCatatanRef.current = onTambahCatatan;
	const onServerRef = useRef(onServer);
	onServerRef.current = onServer;

	// Putar menghadap IP yang dipilih.
	useEffect(() => {
		if (!selectedIp) return;
		const a = lapisan.serang.find((x) => x.ip === selectedIp) || lapisan.tamu.find((x) => x.ip === selectedIp);
		if (a) keadaan.current.target = { lon: a.lon, lat: Math.max(-60, Math.min(60, a.lat)) };
	}, [selectedIp, lapisan]);

	// Fokus penyerang: globe berputar menghadap titik tengah busur lalu "membuka"
	// menjadi peta datar diam yang membingkai busur penyerang → server.
	useEffect(() => {
		const k = keadaan.current;
		const a = datarIp ? lapisan.serang.find((x) => x.ip === datarIp) : null;
		// Data dimuat ulang berkala: fokus yang sama tidak dibangun ulang supaya
		// geseran & zoom pengguna di peta datar tidak terlompat balik.
		const kunci = a ? `ip:${a.ip}` : bebas ? `bebas:${bebas.lat},${bebas.lon}` : null;
		// Sudah di peta datar lalu pindah fokus (klik penyerang lain / tur TV): kamera
		// meluncur ke busur baru alih-alih melompat.
		const lama = k.fokus;
		const meluncur = !!(kunci && lama && kunci !== lama.kunci && k.m > 0.99 && !k.morph);
		if (kunci && kunci === k.fokus?.kunci) {
			if (a) k.fokus.a = a;
		} else if (a) {
			const sv = lapisan.sv;
			const va = keVektor(a.lat, a.lon);
			const vb = keVektor(sv.lat, sv.lon);
			const sudut = Math.acos(Math.min(1, Math.max(-1, va[0] * vb[0] + va[1] * vb[1] + va[2] * vb[2])));
			// Klik penyerang = zoom ke lokasinya (±36° × 20°); busur menjulur ke arah DPMD.
			k.fokus = {
				kunci,
				a,
				busur: buatBusur(a, sv, 72),
				lonF: a.lon,
				latF: a.lat,
				spanLon: 36,
				spanLat: 20,
				km: Math.round(sudut * 6371),
			};
			k.target = { lon: a.lon, lat: Math.max(-60, Math.min(60, a.lat)) };
		} else if (bebas) {
			// Tanpa penyerang: peta kawasan ±80° × 45° berpusat di titik yang diklik.
			k.fokus = { kunci, a: null, busur: null, titik: bebas, lonF: bebas.lon, latF: bebas.lat, spanLon: bebas.spanLon || 80, spanLat: bebas.spanLat || 45 };
			k.target = { lon: bebas.lon, lat: Math.max(-60, Math.min(60, bebas.lat)) };
		}
		if (meluncur) {
			const F = k.fokus;
			// Bentang dibagi zoom lama supaya skala awal luncuran sama dengan yang sedang tampak.
			const dari = { lonF: lama.lonF, latF: lama.latF, spanLon: lama.spanLon / k.zoom, spanLat: lama.spanLat / k.zoom };
			k.luncur = { dari, ke: { lonF: F.lonF, latF: F.latF, spanLon: F.spanLon, spanLat: F.spanLat }, mulai: performance.now() };
			Object.assign(F, dari);
			k.zoom = 1;
			setZoom(1);
		} else if (kunci !== lama?.kunci) k.luncur = null;
		const ke = a || bebas ? 1 : 0;
		if ((k.morph ? k.morph.ke : k.m) !== ke) {
			k.morph = { dari: k.m, ke, mulai: performance.now() };
			// Masuk: bingkai pas busur. Keluar: globe berputar ke pusat peta terakhir lalu menutup.
			setZoom(1);
			if (!ke && k.fokus) k.target = { lon: k.fokus.lonF, lat: Math.max(-60, Math.min(60, k.fokus.latF)) };
		}
	}, [datarIp, bebas, lapisan]);

	// Replay mulai → keluar dari peta datar bebas.
	useEffect(() => {
		if (!bisaDatar) setBebas(null);
	}, [bisaDatar]);

	const keluarDatar = () => {
		setBebas(null);
		if (datarIp) onKeluarDatar?.();
	};
	const keluarRef = useRef(keluarDatar);
	keluarRef.current = keluarDatar;
	const datarAktif = !!(datarIp || bebas);
	const aFokus = datarIp ? lapisan.serang.find((x) => x.ip === datarIp) : null;

	useEffect(() => {
		if (!datarAktif || provRef.current) return undefined;
		let batal = false;
		import("./batasProvinsi.json")
			.then((m) => {
				if (!batal) provRef.current = m.default;
			})
			.catch(() => {}); // gagal muat: peta datar tanpa provinsi
		return () => {
			batal = true;
		};
	}, [datarAktif]);

	// Esc = kembali ke globe.
	useEffect(() => {
		if (!datarAktif) return undefined;
		const esc = (e) => e.key === "Escape" && keluarRef.current();
		window.addEventListener("keydown", esc);
		return () => window.removeEventListener("keydown", esc);
	}, [datarAktif]);

	useEffect(() => {
		keadaan.current.zoom = zoom;
	}, [zoom]);

	useEffect(() => {
		const cv = kanvas.current;
		const box = wadah.current;
		if (!cv || !box) return undefined;
		const ctx = cv.getContext("2d");
		const k = keadaan.current;
		const gerakMin = kurangiGerak();
		let lebar = 0;
		let tinggi = 0;
		let dpr = 1;
		let raf = 0;
		let bintang = [];
		let lalu = performance.now();
		const mulaiIntro = lalu;

		const ukur = () => {
			dpr = Math.min(2, window.devicePixelRatio || 1);
			lebar = box.clientWidth;
			tinggi = box.clientHeight;
			cv.width = Math.round(lebar * dpr);
			cv.height = Math.round(tinggi * dpr);
			cv.style.width = `${lebar}px`;
			cv.style.height = `${tinggi}px`;
			// Bintang latar: [x, y, ukuran, fase kelip, kedekatan]. Yang dekat lebih
			// besar/terang dan bergeser lebih jauh saat globe berputar (paralaks).
			bintang = Array.from({ length: Math.round((lebar * tinggi) / 2200) }, () => {
				const dekat = Math.random();
				return [Math.random() * lebar * dpr, Math.random() * tinggi * dpr, 0.3 + dekat * dekat * 1.6, Math.random() * 6, 0.15 + dekat * 0.85];
			});
		};
		ukur();
		const ro = new ResizeObserver(ukur);
		ro.observe(box);
		const io = new IntersectionObserver(([e]) => {
			k.terlihat = e.isIntersecting;
		});
		io.observe(box);

		const gambar = (kini) => {
			raf = requestAnimationFrame(gambar);
			if (!k.terlihat || document.visibilityState !== "visible") return;
			const dt = Math.min(0.05, (kini - lalu) / 1000);
			lalu = kini;
			const opsi = opsiRef.current;
			const L = lapisanRef.current;
			// Pembukaan sinematik: globe membesar dari jauh sambil berputar cepat lalu melambat.
			const intro = gerakMin ? 1 : 1 - (1 - Math.min(1, (performance.now() - mulaiIntro) / 2200)) ** 3;
			if (intro < 1 && !k.seret) k.lonC += (1 - intro) * 70 * dt;
			// Transisi globe ↔ peta datar, ease-in-out 1,8 dtk.
			if (k.morph) {
				const t = gerakMin ? 1 : Math.min(1, (performance.now() - k.morph.mulai) / 1800);
				const e = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
				k.m = k.morph.dari + (k.morph.ke - k.morph.dari) * e;
				if (t >= 1) {
					k.m = k.morph.ke;
					k.morph = null;
					if (!k.m) k.fokus = null;
				}
			}
			const F = k.fokus;
			const m = F ? k.m : 0;
			// Luncuran antar-fokus 1,6 dtk: geser pusat & bentang, sedikit mundur di tengah jalan.
			if (k.luncur && F) {
				const t = gerakMin ? 1 : Math.min(1, (performance.now() - k.luncur.mulai) / 1600);
				const e = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
				const { dari, ke } = k.luncur;
				const mundur = 1 + 0.45 * Math.sin(Math.PI * t);
				F.lonF = dari.lonF + (ke.lonF - dari.lonF) * e; // peta tidak membungkus: jalur lurus
				F.latF = dari.latF + (ke.latF - dari.latF) * e;
				F.spanLon = (dari.spanLon + (ke.spanLon - dari.spanLon) * e) * mundur;
				F.spanLat = (dari.spanLat + (ke.spanLat - dari.spanLat) * e) * mundur;
				if (t >= 1) {
					Object.assign(F, ke);
					k.luncur = null;
				}
			}
			const munculBusur = k.luncur ? Math.min(1, (performance.now() - k.luncur.mulai) / 1600) : 1; // busur baru memudar masuk

			// Rotasi: tuju target → inersia seret → putar otomatis.
			if (k.target) {
				let dl = ((k.target.lon - k.lonC + 540) % 360) - 180;
				const dp = k.target.lat - k.latC;
				k.lonC += dl * Math.min(1, dt * 3.2);
				k.latC += dp * Math.min(1, dt * 3.2);
				if (Math.abs(dl) < 0.2 && Math.abs(dp) < 0.2) k.target = null;
			} else if (!k.seret) {
				k.lonC += k.vLon * dt;
				k.latC += k.vLat * dt;
				k.vLon *= 0.94;
				k.vLat *= 0.9;
				if (opsi.autoRotate && !F && !gerakMin && !k.hover && Math.abs(k.vLon) < 2) k.lonC += 6 * dt;
			}
			k.latC = Math.max(-75, Math.min(75, k.latC));

			const W = lebar * dpr;
			const H = tinggi * dpr;
			const cx = W / 2;
			const cy = H / 2;
			const R = Math.min(W, H) * opsi.skala * k.zoom * (0.55 + 0.45 * intro);
			const lc = k.lonC * RAD;
			const sinC = Math.sin(k.latC * RAD);
			const cosC = Math.cos(k.latC * RAD);

			// Skala peta datar (px per derajat): busur fokus mengisi ±60% lebar / 50% tinggi.
			// Zoom keluar paling jauh = seluruh dunia selebar layar (tidak pernah lebih kecil).
			const sDunia = W / 360;
			const sDasar = F ? Math.min(Math.min((W * 0.6) / F.spanLon, (H * 0.5) / F.spanLat), W / 1.5) : 0;
			if (F && sDasar * k.zoom < sDunia) k.zoom = sDunia / sDasar;
			const S = F ? Math.max(sDunia, sDasar * k.zoom) : 0;
			k.S = S; // dipakai seret & roda mouse untuk menggeser/zoom peta datar
			k.sDunia = sDunia;
			// Mentok di tepi dunia: pusat peta dijaga supaya layar tidak keluar dari peta.
			if (F) {
				const hw = W / 2 / S;
				const hh = H / 2 / S;
				F.lonF = hw >= 180 ? 0 : Math.max(DUNIA.lonMin + hw, Math.min(DUNIA.lonMax - hw, F.lonF));
				F.latF = hh * 2 >= DUNIA.latMax - DUNIA.latMin
					? (DUNIA.latMin + DUNIA.latMax) / 2
					: Math.max(DUNIA.latMin + hh, Math.min(DUNIA.latMax - hh, F.latF));
			}
			// Sapuan radar peta datar: kiri → kanan, jeda sebentar di luar layar.
			const xSapu = gerakMin ? -1 : (((kini / 1000) * 0.11) % 1.3) * W;
			const ekorSapu = W * 0.14;
			// Ekuirektangular satu dunia utuh (tanpa pembungkusan ±180°).
			const datar = (latDeg, lonDeg) => [cx + (lonDeg - F.lonF) * S, cy - (latDeg - F.latF) * S, latDeg >= DUNIA.latMin];

			// Proyeksi (radian, radius r) → [x, y, z, terlihat]. Selama transisi
			// posisi globe dan peta datar dicampur dengan bobot m; sisi belakang bola
			// (z < 0) ikut muncul perlahan saat bola "dibuka". Titik busur membawa
			// posisi datarnya sendiri (latD/lonD, derajat) karena lintasan datarnya berbeda.
			const proyeksi = (lat, lon, r = 1, latD, lonD) => {
				const cl = Math.cos(lat);
				const sl = Math.sin(lat);
				const d = lon - lc;
				const cd = Math.cos(d);
				const x = cl * Math.sin(d);
				const y = cosC * sl - sinC * cl * cd;
				const z = sinC * sl + cosC * cl * cd;
				const tampak = z > 0 || x * x * r * r + y * y * r * r > 1;
				const gx = cx + R * r * x;
				const gy = cy - R * r * y;
				if (!m) return [gx, gy, z, tampak];
				const [fx, fy, ok] = latD === undefined ? datar(lat / RAD, lon / RAD) : datar(latD, lonD);
				const zz = z + (1 - z) * m;
				return [gx + (fx - gx) * m, gy + (fy - gy) * m, zz, (zz > 0 || tampak) && (m < 0.6 || ok)];
			};

			// Dua orbit elips miring, masing-masing dengan satelit berpendar. Digambar
			// dua kali: separuh belakang sebelum bola (tertutup), separuh depan paling akhir.
			const orbit = (depan) => {
				const t = kini / 1000;
				for (const [rx, ry, miring, laju, w] of [
					[1.34, 0.3, -0.36, 0.21, "138,164,255"],
					[1.2, 0.46, 0.5, -0.15, "34,211,238"],
				]) {
					ctx.save();
					ctx.translate(cx, cy);
					ctx.rotate(miring);
					const g = ctx.createLinearGradient(-R * rx, 0, R * rx, 0);
					g.addColorStop(0, `rgba(${w},0)`);
					g.addColorStop(0.5, `rgba(${w},${depan ? 0.42 : 0.16})`);
					g.addColorStop(1, `rgba(${w},0)`);
					ctx.strokeStyle = g;
					ctx.lineWidth = 1 * dpr;
					ctx.beginPath();
					ctx.ellipse(0, 0, R * rx, R * ry, 0, depan ? 0 : Math.PI, depan ? Math.PI : Math.PI * 2);
					ctx.stroke();
					const a = t * laju;
					if (Math.sin(a) >= 0 === depan) {
						ctx.fillStyle = `rgba(${w},0.95)`;
						ctx.shadowColor = `rgba(${w},1)`;
						ctx.shadowBlur = 14 * dpr;
						ctx.beginPath();
						ctx.arc(Math.cos(a) * R * rx, Math.sin(a) * R * ry, 2.2 * dpr, 0, Math.PI * 2);
						ctx.fill();
						ctx.shadowBlur = 0;
					}
					ctx.restore();
				}
			};

			ctx.clearRect(0, 0, W, H);

			// Bintang latar dengan paralaks putaran
			for (const [bx, by, br, bf, dekat] of bintang) {
				const x = (((bx - k.lonC * dekat * 2.2 * dpr) % W) + W) % W;
				ctx.fillStyle = `rgba(200,215,255,${(0.3 + 0.5 * Math.abs(Math.sin(kini / 1600 + bf))) * (0.35 + dekat * 0.65)})`;
				ctx.fillRect(x, by, br * dpr, br * dpr);
			}

			// Bola, atmosfer, orbit, dan pindai memudar saat globe membuka jadi peta datar.
			ctx.globalAlpha = 1 - m;
			orbit(false);

			// Atmosfer berlapis; berpendar merah sesaat ketika serangan tiba di server.
			const kilat = Math.max(0, 1 - (kini - k.dampak) / 900);
			const atm = ctx.createRadialGradient(cx, cy, R * 0.92, cx, cy, R * 1.45);
			atm.addColorStop(0, `rgba(${Math.round(56 + 183 * kilat)},${Math.round(189 - 121 * kilat)},${Math.round(248 - 180 * kilat)},${0.34 + 0.2 * kilat})`);
			atm.addColorStop(0.22, "rgba(99,102,241,0.12)");
			atm.addColorStop(1, "rgba(99,102,241,0)");
			ctx.fillStyle = atm;
			ctx.beginPath();
			ctx.arc(cx, cy, R * 1.45, 0, Math.PI * 2);
			ctx.fill();
			// Bola diterangi dari kiri atas: sisi kanan bawah jatuh ke malam.
			const bola = ctx.createRadialGradient(cx - R * 0.4, cy - R * 0.45, R * 0.05, cx, cy, R * 1.05);
			bola.addColorStop(0, "#1f3566");
			bola.addColorStop(0.55, "#0d1631");
			bola.addColorStop(1, "#04070f");
			ctx.fillStyle = bola;
			ctx.beginPath();
			ctx.arc(cx, cy, R, 0, Math.PI * 2);
			ctx.fill();
			const tepi = ctx.createRadialGradient(cx, cy, R * 0.72, cx, cy, R);
			tepi.addColorStop(0, "rgba(56,189,248,0)");
			tepi.addColorStop(1, "rgba(56,189,248,0.42)");
			ctx.fillStyle = tepi;
			ctx.fill();
			ctx.strokeStyle = "rgba(165,225,255,0.6)";
			ctx.lineWidth = 1.2 * dpr;
			ctx.stroke();
			ctx.globalAlpha = 1;

			// Graticule tiap 30°
			ctx.strokeStyle = "rgba(138,164,255,0.09)";
			ctx.lineWidth = 0.8 * dpr;
			for (let lon = -180; lon < 180; lon += 30) {
				ctx.beginPath();
				let mulai = true;
				for (let lat = -90; lat <= 90; lat += 4) {
					const [x, y, z] = proyeksi(lat * RAD, lon * RAD);
					if (z < 0) { mulai = true; continue; }
					if (mulai) ctx.moveTo(x, y); else ctx.lineTo(x, y);
					mulai = false;
				}
				ctx.stroke();
			}
			for (let lat = -60; lat <= 60; lat += 30) {
				ctx.beginPath();
				let mulai = true;
				for (let lon = -180; lon <= 180; lon += 4) {
					const [x, y, z] = proyeksi(lat * RAD, lon * RAD);
					if (z < 0) { mulai = true; continue; }
					if (mulai) ctx.moveTo(x, y); else ctx.lineTo(x, y);
					mulai = false;
				}
				ctx.stroke();
			}

			// Matahari dihitung ulang paling sering 1×/detik; sisi malam daratan diredupkan.
			if (opsi.siangMalam && (!k.matahari || Date.now() - k.matahari.t >= 1000)) k.matahari = posisiMatahari(Date.now());
			const mt = opsi.siangMalam ? k.matahari : null;
			// Titik daratan — kecerahan mengikuti kedalaman supaya terasa 3D.
			const s = Math.max(1, 1.5 * dpr * Math.sqrt(k.zoom));
			const { n, sinLat, cosLat, lon, latDeg } = daratan;
			for (let i = 0; i < n; i += 1) {
				const d = lon[i] - lc;
				const cd = Math.cos(d);
				const z0 = sinC * sinLat[i] + cosC * cosLat[i] * cd;
				const z = m ? z0 + (1 - z0) * m : z0;
				if (z <= 0.02) continue;
				const x = cosLat[i] * Math.sin(d);
				const y = cosC * sinLat[i] - sinC * cosLat[i] * cd;
				let px = cx + R * x;
				let py = cy - R * y;
				let redup = 1;
				let sorot = 0;
				if (m) {
					const [fx, fy, ok] = datar(latDeg[i], lon[i] / RAD);
					if (!ok && m > 0.6) continue;
					px += (fx - px) * m;
					py += (fy - py) * m;
					if (px < -s || px > W + s || py < -s || py > H + s) continue;
					// Kedalaman ruang tajam: tajam di tengah, memudar ke tepi bingkai.
					redup = 1 - Math.min(1, Math.hypot((px - cx) / W, (py - cy) / H) * 1.5) * 0.7 * m;
					const di = xSapu - px;
					if (di >= 0 && di < ekorSapu) sorot = (1 - di / ekorSapu) * m;
				}
				const gelap = mt ? 1 - 0.6 * Math.min(1, Math.max(0, (0.1 - (sinLat[i] * mt.sinD + cosLat[i] * mt.cosD * Math.cos(lon[i] - mt.lonS))) / 0.2)) : 1;
				// Cahaya dari kiri atas depan: sisi siang putih kebiruan, sisi malam biru redup.
				// Di peta datar cahayanya rata; yang baru disapu radar menyala cyan.
				const terang = Math.max(0, -0.42 * x + 0.48 * y + 0.77 * z0) * (1 - m) + 0.75 * m;
				ctx.fillStyle = `rgba(${Math.round(120 + terang * 120 - sorot * 70)},${Math.round(160 + terang * 85 + sorot * 10)},255,${((0.1 + z * 0.3 + terang * 0.55) * redup + sorot * 0.6) * gelap})`;
				ctx.fillRect(px - s / 2, py - s / 2, s, s);
			}

			// Terminator siang–malam (lingkaran besar tegak lurus vektor matahari) + ikon matahari.
			if (mt) {
				const sx = mt.cosD * Math.cos(mt.lonS);
				const sy = mt.cosD * Math.sin(mt.lonS);
				const sz = mt.sinD;
				const ul = Math.hypot(sx, sy) || 1;
				const u = [sy / ul, -sx / ul, 0];
				const v = [sy * u[2] - sz * u[1], sz * u[0] - sx * u[2], sx * u[1] - sy * u[0]];
				ctx.setLineDash([4 * dpr, 4 * dpr]);
				ctx.strokeStyle = "rgba(250,204,21,0.35)";
				ctx.lineWidth = 1 * dpr;
				ctx.beginPath();
				let mulai = true;
				let lonLalu = 0;
				for (let q = 0; q <= 360; q += 3) {
					const t = q * RAD;
					const qx = Math.cos(t) * u[0] + Math.sin(t) * v[0];
					const qy = Math.cos(t) * u[1] + Math.sin(t) * v[1];
					const qz = Math.cos(t) * u[2] + Math.sin(t) * v[2];
					const lo = Math.atan2(qy, qx);
					const p = proyeksi(Math.asin(Math.max(-1, Math.min(1, qz))), lo);
					// Di peta datar loncatan bujur ±180° tidak boleh ditarik melintang.
					const lompat = m > 0 && q > 0 && Math.abs(lo - lonLalu) > Math.PI;
					lonLalu = lo;
					if (p[2] <= 0 || !p[3]) { mulai = true; continue; }
					if (mulai || lompat) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]);
					mulai = false;
				}
				ctx.stroke();
				ctx.setLineDash([]);
				const [mx, my, mz] = proyeksi(mt.dek, mt.lonS);
				if (mz > 0) {
					ctx.fillStyle = "rgba(250,204,21,0.9)";
					ctx.shadowColor = "rgba(250,204,21,1)";
					ctx.shadowBlur = 12 * dpr;
					ctx.beginPath();
					ctx.arc(mx, my, 4 * dpr, 0, Math.PI * 2);
					ctx.fill();
					ctx.shadowBlur = 0;
				}
			}

			// Peta datar: kisi koordinat adaptif (rapat saat diperbesar), pita sapuan
			// radar, dan vinyet. Semua ikut memudar masuk bersama m.
			if (m > 0) {
				ctx.globalAlpha = m;
				// Batas negara: isi merah menurut jumlah serangan + garis pantai/batas neon.
				// Baru muncul di paruh akhir transisi karena hanya pas dengan posisi datar.
				const B = batasRef.current;
				if (B && m > 0.5) {
					const am = ((m - 0.5) / 0.5) ** 2;
					const tegas = Math.min(1, Math.max(0.35, (S / dpr - 3) / 12)); // makin diperbesar makin tegas
					ctx.lineWidth = 0.8 * dpr;
					ctx.lineJoin = "round";
					for (const [cc, cincin] of B) {
						if (cc === "ID" && provRef.current && S / dpr >= 6) continue;
						const n = opsi.kepadatan && cc ? L.perNegara.get(cc) || 0 : 0;
						ctx.beginPath();
						for (const r of cincin) {
							for (let i = 0; i < r.length; i += 2) {
								const x = cx + (r[i] / 10 - F.lonF) * S;
								const y = cy - (r[i + 1] / 10 - F.latF) * S;
								if (i) ctx.lineTo(x, y);
								else ctx.moveTo(x, y);
							}
							ctx.closePath();
						}
						if (n) {
							const kuat = Math.log(1 + n) / Math.log(1 + L.maksNegara);
							ctx.fillStyle = `rgba(239,68,68,${(0.05 + 0.3 * kuat) * am})`;
							ctx.fill();
						}
						ctx.strokeStyle = n ? `rgba(248,113,113,${(0.3 + 0.4 * tegas) * am})` : `rgba(34,211,238,${(0.1 + 0.3 * tegas) * am})`;
						ctx.stroke();
					}
				}
				// Indonesia: provinsi (≥ 6 px/derajat) dan kab/kota (≥ 60 px/derajat; seluruh Indonesia ≈ 37), isi merah menurut jumlah serangan.
				k.provTampak = false;
				const Pv = provRef.current;
				if (Pv && m > 0.5) {
					const am = ((m - 0.5) / 0.5) ** 2;
					const tegas = Math.min(1, Math.max(0.35, (S / dpr - 3) / 12));
					const skl = S / dpr;
					const Kb = kabRef.current;
					if (!k.kabMuat && skl >= 40) {
						k.kabMuat = true;
						muatKabupaten(kabRef);
					}
					if (!k.hitungId || k.hitungId.L !== L || k.hitungId.adaKab !== !!Kb) k.hitungId = hitungWilayahId(L, Pv, Kb);
					const hi = k.hitungId;
					// Jalur wilayah hanya dari cincin yang bbox-nya masuk layar.
					const jalur = (cincin) => {
						let ada = false;
						ctx.beginPath();
						for (const r of cincin) {
							const bb = bboxCincin(r);
							if (cx + (bb[2] / 100 - F.lonF) * S < 0 || cx + (bb[0] / 100 - F.lonF) * S > W || cy - (bb[1] / 100 - F.latF) * S < 0 || cy - (bb[3] / 100 - F.latF) * S > H) continue;
							ada = true;
							for (let i = 0; i < r.length; i += 2) {
								const x = cx + (r[i] / 100 - F.lonF) * S;
								const y = cy - (r[i + 1] / 100 - F.latF) * S;
								if (i) ctx.lineTo(x, y);
								else ctx.moveTo(x, y);
							}
							ctx.closePath();
						}
						return ada;
					};
					if (skl >= 6) {
						k.provTampak = cx + (141 - F.lonF) * S > 0 && cx + (95 - F.lonF) * S < W && cy - (6 - F.latF) * S < H && cy - (-11 - F.latF) * S > 0;
						ctx.lineWidth = 0.7 * dpr;
						ctx.lineJoin = "round";
						for (const [, nama, cincin] of Pv.prov) {
							if (!jalur(cincin)) continue;
							const n = opsi.kepadatan ? hi.prov.get(nama) || 0 : 0;
							if (n) {
								ctx.fillStyle = `rgba(239,68,68,${(0.05 + 0.3 * (Math.log(1 + n) / Math.log(1 + hi.maksProv))) * am})`;
								ctx.fill();
							}
							ctx.strokeStyle = `rgba(34,211,238,${(0.18 + 0.25 * tegas) * am})`;
							ctx.stroke();
						}
					}
					if (Kb && skl >= 60) {
						ctx.setLineDash([2 * dpr, 2 * dpr]);
						ctx.lineWidth = 0.5 * dpr;
						ctx.strokeStyle = `rgba(34,211,238,${0.14 * am})`;
						for (const [nama, , cincin] of Kb.kab) {
							if (!jalur(cincin)) continue;
							const n = opsi.kepadatan ? hi.kab.get(nama) || 0 : 0;
							if (n) {
								ctx.fillStyle = `rgba(239,68,68,${(0.05 + 0.3 * (Math.log(1 + n) / Math.log(1 + hi.maksKab))) * am})`;
								ctx.fill();
							}
							ctx.stroke();
						}
						ctx.setLineDash([]);
					}
				}
				const langkah =[30, 15, 10, 5, 2, 1].reduce((pilih, l) => (l * S >= 70 * dpr ? l : pilih), 30);
				// Kotak dunia di layar: kisi hanya di dalamnya, di luarnya digelapkan.
				const xKiri = cx + (DUNIA.lonMin - F.lonF) * S;
				const xKanan = cx + (DUNIA.lonMax - F.lonF) * S;
				const yAtas = cy - (DUNIA.latMax - F.latF) * S;
				const yBawah = cy - (DUNIA.latMin - F.latF) * S;
				const kiriTeks = Math.max(0, xKiri) + 6 * dpr;
				const atasTeks = Math.max(0, yAtas) + 6 * dpr;
				ctx.font = `${9 * dpr}px "JetBrains Mono", ui-monospace, monospace`;
				ctx.textBaseline = "top";
				ctx.lineWidth = 1 * dpr;
				for (let lo = Math.ceil(Math.max(DUNIA.lonMin, F.lonF - cx / S) / langkah) * langkah; lo <= Math.min(DUNIA.lonMax, F.lonF + cx / S); lo += langkah) {
					const x = cx + (lo - F.lonF) * S;
					ctx.strokeStyle = lo === 0 ? "rgba(34,211,238,0.16)" : "rgba(138,164,255,0.07)";
					ctx.beginPath();
					ctx.moveTo(x, Math.max(0, yAtas));
					ctx.lineTo(x, Math.min(H, yBawah));
					ctx.stroke();
					ctx.fillStyle = "rgba(138,164,255,0.45)";
					ctx.fillText(`${Math.abs(lo)}°${lo < 0 ? "W" : lo > 0 ? "E" : ""}`, x + 4 * dpr, atasTeks);
				}
				for (let la = Math.floor(Math.min(DUNIA.latMax, F.latF + cy / S) / langkah) * langkah; la >= Math.max(DUNIA.latMin, F.latF - cy / S); la -= langkah) {
					const y = cy - (la - F.latF) * S;
					ctx.strokeStyle = la === 0 ? "rgba(34,211,238,0.16)" : "rgba(138,164,255,0.07)";
					ctx.beginPath();
					ctx.moveTo(Math.max(0, xKiri), y);
					ctx.lineTo(Math.min(W, xKanan), y);
					ctx.stroke();
					ctx.fillStyle = "rgba(138,164,255,0.45)";
					ctx.fillText(`${Math.abs(la)}°${la < 0 ? "S" : la > 0 ? "N" : ""}`, kiriTeks, y + 3 * dpr);
				}
				// Tepi dunia ("mentok"): luar peta digelapkan, garis tepi neon tipis.
				ctx.fillStyle = "rgba(2,4,9,0.6)";
				ctx.beginPath();
				ctx.rect(0, 0, W, H);
				ctx.rect(xKiri, yAtas, xKanan - xKiri, yBawah - yAtas);
				ctx.fill("evenodd");
				ctx.strokeStyle = "rgba(34,211,238,0.35)";
				ctx.strokeRect(xKiri, yAtas, xKanan - xKiri, yBawah - yAtas);
				if (xSapu >= 0 && xSapu <= W + ekorSapu) {
					const pita = ctx.createLinearGradient(xSapu - ekorSapu, 0, xSapu, 0);
					pita.addColorStop(0, "rgba(34,211,238,0)");
					pita.addColorStop(1, "rgba(34,211,238,0.09)");
					ctx.fillStyle = pita;
					ctx.fillRect(xSapu - ekorSapu, 0, ekorSapu, H);
					ctx.strokeStyle = "rgba(34,211,238,0.45)";
					ctx.beginPath();
					ctx.moveTo(xSapu, 0);
					ctx.lineTo(xSapu, H);
					ctx.stroke();
				}
				const vinyet = ctx.createRadialGradient(cx, cy, Math.min(W, H) * 0.35, cx, cy, Math.max(W, H) * 0.7);
				vinyet.addColorStop(0, "rgba(4,6,12,0)");
				vinyet.addColorStop(1, "rgba(4,6,12,0.8)");
				ctx.fillStyle = vinyet;
				ctx.fillRect(0, 0, W, H);
				ctx.globalAlpha = 1;
			}

			const tanda = [];
			const waktu = kini / 1000;
			let kotakKartu = null; // kartu busur fokus: label wilayah tidak boleh menimpanya

			// Busur serangan: garis tipis bergradasi (pudar di asal) + komet meruncing berkepala putih.
			// Meredup di peta datar supaya busur fokus menonjol.
			if (opsi.showArcs && opsi.showStatic) {
				ctx.globalAlpha = 1 - (F?.a ? 0.85 : 0.3) * m;
				ctx.globalCompositeOperation = "lighter";
				for (const a of L.serang) {
					if (!a.busur) continue;
					const pts = a.busur.map(([la, lo, r, laD, loD]) => proyeksi(la, lo, r, laD, loD));
					const dipilih = opsi.selectedIp === a.ip;
					ctx.strokeStyle = gradasi(ctx, pts, a.warna, 0.02, dipilih ? 0.85 : 0.3);
					ctx.lineWidth = (dipilih ? 1.6 : 0.8) * dpr;
					jalur(ctx, pts);
					ctx.stroke();
					const t = (waktu * a.laju + a.fase) % 1;
					komet(ctx, pts, Math.floor(t * (pts.length - 1)), 9, a.warna, 0.95, dipilih ? 2.4 : 1.8, dpr);
				}
				ctx.globalCompositeOperation = "source-over";
				ctx.globalAlpha = 1;
			}

			// Peta datar bebas (tanpa penyerang): bidikan "target lock" di titik geografisnya;
			// bisa diseret atau dipindah dengan klik, koordinat & negaranya ikut berganti.
			if (m > 0 && !F.a) {
				const bidik = F.titik;
				const [tx, ty] = proyeksi(bidik.lat * RAD, bidik.lon * RAD);
				const rr = 26 * dpr;
				const putar = (kini / 1000) * 0.6;
				ctx.globalAlpha = m;
				ctx.strokeStyle = "rgba(34,211,238,0.85)";
				ctx.lineWidth = 1.4 * dpr;
				for (let q = 0; q < 4; q += 1) {
					ctx.beginPath();
					ctx.arc(tx, ty, rr, putar + (q * Math.PI) / 2, putar + (q * Math.PI) / 2 + 0.9);
					ctx.stroke();
				}
				ctx.beginPath();
				for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
					ctx.moveTo(tx + ax * rr * 0.45, ty + ay * rr * 0.45);
					ctx.lineTo(tx + ax * rr * 1.5, ty + ay * rr * 1.5);
				}
				ctx.stroke();
				ctx.fillStyle = "rgba(34,211,238,0.95)";
				ctx.fillRect(tx - 1.5 * dpr, ty - 1.5 * dpr, 3 * dpr, 3 * dpr);
				ctx.font = `${10.5 * dpr}px "JetBrains Mono", ui-monospace, monospace`;
				ctx.textBaseline = "top";
				ctx.fillText(
					`${Math.abs(bidik.lat).toFixed(2)}°${bidik.lat < 0 ? "S" : "N"}  ${Math.abs(bidik.lon).toFixed(2)}°${bidik.lon < 0 ? "W" : "E"}`,
					tx + rr * 1.2,
					ty + rr * 0.9,
				);
				// Nama negara di bawah bidikan; dicari ulang hanya bila pusat bergeser ≥ 0,1°.
				const B = batasRef.current;
				const kunciBidik = `${bidik.lat.toFixed(1)},${bidik.lon.toFixed(1)}${provRef.current ? "p" : ""}${kabRef.current ? "k" : ""}`;
				if (B && F.kunciNegara !== kunciBidik) {
					F.kunciNegara = kunciBidik;
					const cc = cariNegara(B, bidik.lat, bidik.lon);
					const w = cc === "ID" && provRef.current ? wilayahId(provRef.current, kabRef.current, bidik.lat, bidik.lon) : null;
					F.negara = w ? `${w.kab ? `${w.kab} · ` : ""}${w.prov || "INDONESIA"}`.toUpperCase() : cc === null ? "PERAIRAN INTERNASIONAL" : cc ? `${namaWilayah?.of(cc) || cc} · ${cc}`.toUpperCase() : "WILAYAH SENGKETA";
				}
				if (F.negara) {
					ctx.font = `600 ${12.5 * dpr}px "JetBrains Mono", ui-monospace, monospace`;
					ctx.fillStyle = "rgba(221,226,236,0.95)";
					ctx.shadowColor = "rgba(34,211,238,0.8)";
					ctx.shadowBlur = 8 * dpr;
					ctx.fillText(F.negara, tx + rr * 1.2, ty + rr * 0.9 + 16 * dpr);
					ctx.shadowBlur = 0;
				}
				ctx.globalAlpha = 1;
			}

			// Busur fokus di peta datar: garis dasar bercahaya + tiga komet beruntun
			// mengalir ke server, lalu kartu keterangan di titik asal.
			const elAksi = aksiRef.current;
			if (elAksi && !(m > 0.95 && F.a)) {
				elAksi.style.opacity = "0";
				elAksi.style.pointerEvents = "none";
			}
			if (m > 0 && F.a) {
				const pts = F.busur.map(([la, lo, r, laD, loD]) => proyeksi(la, lo, r, laD, loD));
				const warna = F.a.warna;
				ctx.globalAlpha = m * munculBusur;
				ctx.globalCompositeOperation = "lighter";
				ctx.shadowColor = rgba(warna, 0.9);
				ctx.shadowBlur = 12 * dpr;
				ctx.strokeStyle = gradasi(ctx, pts, warna, 0.12, 0.6);
				ctx.lineWidth = 1.6 * dpr;
				jalur(ctx, pts);
				ctx.stroke();
				ctx.shadowBlur = 0;
				ctx.setLineDash([1.5 * dpr, 11 * dpr]);
				ctx.lineDashOffset = -(kini / 1000) * 46 * dpr;
				ctx.lineCap = "round";
				ctx.strokeStyle = "rgba(255,255,255,0.55)";
				ctx.lineWidth = 2.2 * dpr;
				jalur(ctx, pts);
				ctx.stroke();
				ctx.setLineDash([]);
				ctx.lineDashOffset = 0;
				ctx.lineCap = "butt";
				for (let c = 0; c < 3; c += 1) {
					komet(ctx, pts, Math.floor((((kini / 1000) * 0.42 + c / 3) % 1) * (pts.length - 1)), 16, warna, 1, 3.4, dpr);
				}
				ctx.globalCompositeOperation = "source-over";
				const [ax, ay] = proyeksi(F.a.lat * RAD, F.a.lon * RAD);
				// Penyerang di luar layar (peta digeser jauh): kartu disembunyikan, tidak ditempel di tepi.
				const kartuTampak = ax > -40 * dpr && ax < W + 40 * dpr && ay > -40 * dpr && ay < H + 40 * dpr;
				if (!kartuTampak) ctx.globalAlpha = 0;
				const baris = [
					`▲ ${F.a.ip}`,
					[F.a.geo?.city, F.a.geo?.country].filter(Boolean).join(", ") || "Lokasi tidak diketahui",
					`${F.km.toLocaleString("id-ID")} km → ${L.sv.label || "server"} · ${F.a.n} kejadian`,
				];
				ctx.font = `${11 * dpr}px "JetBrains Mono", ui-monospace, monospace`;
				const lebarKartu = Math.max(...baris.map((b) => ctx.measureText(b).width)) + 20 * dpr;
				const tinggiKartu = 58 * dpr;
				const kx = Math.min(Math.max(8 * dpr, ax - lebarKartu / 2), W - lebarKartu - 8 * dpr);
				const ky = Math.max(8 * dpr, ay + 18 * dpr + tinggiKartu > H ? ay - tinggiKartu - 18 * dpr : ay + 18 * dpr);
				ctx.fillStyle = "rgba(6,10,20,0.88)";
				ctx.fillRect(kx, ky, lebarKartu, tinggiKartu);
				if (kartuTampak) kotakKartu = [kx, ky, kx + lebarKartu, ky + tinggiKartu];
				ctx.fillStyle = rgba(warna, 1);
				ctx.fillRect(kx, ky, 2 * dpr, tinggiKartu);
				ctx.textBaseline = "top";
				baris.forEach((b, i) => {
					ctx.fillStyle = i === 0 ? rgba(warna, 1) : i === 1 ? "#dde2ec" : "#8590aa";
					ctx.fillText(b, kx + 10 * dpr, ky + (7 + i * 16) * dpr);
				});
				ctx.globalAlpha = 1;
				// Tombol aksi (DOM) menempel di bawah kartu; di atasnya bila kartu mepet bawah.
				if (elAksi && m > 0.95 && !kartuTampak) {
					elAksi.style.opacity = "0";
					elAksi.style.pointerEvents = "none";
				} else if (elAksi && m > 0.95) {
					const bawah = ky + tinggiKartu + 34 * dpr < H;
					elAksi.style.transform = `translate(${kx / dpr}px, ${bawah ? (ky + tinggiKartu) / dpr + 4 : ky / dpr - 30}px)`;
					elAksi.style.opacity = String(munculBusur);
					elAksi.style.pointerEvents = "auto";
				}
			}

			// Jejak rekap replay: busur tetap dari tiap lokasi asal yang sudah
			// lewat. Makin banyak serangan, makin tebal busur dan besar titiknya.
			if (k.jejak.size) {
				const tampak = [];
				ctx.globalCompositeOperation = "lighter";
				for (const [kunciJ, j] of k.jejak) {
					const bobot = Math.min(1, Math.log10(1 + j.n) / 2.5);
					if (opsi.showArcs) {
						const pts = j.busur.map(([la, lo, r, laD, loD]) => proyeksi(la, lo, r, laD, loD));
						ctx.strokeStyle = gradasi(ctx, pts, j.warna, 0.03, 0.22 + bobot * 0.3);
						ctx.lineWidth = (0.8 + bobot * 0.8) * dpr;
						jalur(ctx, pts);
						ctx.stroke();
						ctx.setLineDash([1.5 * dpr, 10 * dpr]);
						ctx.lineDashOffset = -(waktu * (26 + bobot * 30) + j.lat) * dpr;
						ctx.lineCap = "round";
						ctx.strokeStyle = rgba(j.warna, 0.45 + bobot * 0.45);
						ctx.lineWidth = (1.4 + bobot * 1.2) * dpr;
						jalur(ctx, pts);
						ctx.stroke();
						ctx.setLineDash([]);
						ctx.lineDashOffset = 0;
						ctx.lineCap = "butt";
					}
					const [x, y, z] = proyeksi(j.lat * RAD, j.lon * RAD);
					if (z <= 0) continue;
					const rj = (2 + bobot * 4.5) * dpr;
					ctx.fillStyle = rgba(j.warna, 0.16);
					ctx.beginPath();
					ctx.arc(x, y, rj * (1.8 + 0.35 * Math.sin(waktu * 3 + j.lon)), 0, Math.PI * 2);
					ctx.fill();
					ctx.fillStyle = rgba(j.warna, 0.95);
					ctx.beginPath();
					ctx.arc(x, y, rj, 0, Math.PI * 2);
					ctx.fill();
					tampak.push({ x, y, j });
					tanda.push({ x, y, r: Math.max((m > 0.5 ? 12 : 8) * dpr, (2 + bobot * 4.5) * dpr + 4 * dpr), jenis: "asal", data: { kunci: kunciJ, lat: j.lat, lon: j.lon, n: j.n, cc: j.cc } });
				}
				ctx.globalCompositeOperation = "source-over";
				ctx.font = `${10 * dpr}px ui-monospace, Consolas, monospace`;
				ctx.textBaseline = "middle";
				tampak.sort((a, b) => b.j.n - a.j.n);
				for (const { x, y, j } of tampak.slice(0, 6)) {
					const teks = `${j.cc || "??"} ${j.n}`;
					const w = ctx.measureText(teks).width;
					ctx.fillStyle = "rgba(12,17,29,0.75)";
					ctx.fillRect(x + 9 * dpr, y - 7 * dpr, w + 8 * dpr, 14 * dpr);
					ctx.fillStyle = rgba(j.warna, 1);
					ctx.fillText(teks, x + 13 * dpr, y);
				}
			}

			// Pengunjung
			if (opsi.showVisitors) {
				for (const v of L.tamu) {
					const [x, y, z] = proyeksi(v.lat * RAD, v.lon * RAD);
					if (z <= 0) continue;
					ctx.fillStyle = rgba(WARNA.visitor, 0.55 + z * 0.4);
					ctx.beginPath();
					ctx.arc(x, y, 2.2 * dpr, 0, Math.PI * 2);
					ctx.fill();
					tanda.push({ x, y, r: 6 * dpr, jenis: "visitor", data: v });
				}
			}

			// Titik hantu periode lalu (tak bisa diklik)
			if (opsi.pembanding?.length) {
				ctx.setLineDash([2 * dpr, 3 * dpr]);
				ctx.strokeStyle = "rgba(167,139,250,0.9)";
				ctx.fillStyle = "rgba(167,139,250,0.14)";
				ctx.lineWidth = 1.4 * dpr;
				for (const p of opsi.pembanding) {
					const [x, y, z] = proyeksi(p.lat * RAD, p.lon * RAD);
					if (z <= 0) continue;
					ctx.beginPath();
					ctx.arc(x, y, (4 + Math.min(6, Math.log10(1 + p.n) * 2.6)) * dpr, 0, Math.PI * 2);
					ctx.fill();
					ctx.stroke();
				}
				ctx.setLineDash([]);
			}

			// Asal tembakan saat titik statis disembunyikan: tetap tampak ±60 dtk lalu memudar 30 dtk.
			if (!opsi.showStatic && k.asal.size && !k.jejak.size) {
				for (const [kunci, p] of k.asal) {
					const umur = (kini - p.t) / 1000;
					if (umur > 90) {
						k.asal.delete(kunci);
						continue;
					}
					const [x, y, z] = proyeksi(p.lat * RAD, p.lon * RAD);
					if (z <= 0) continue;
					const alfa = umur < 60 ? 1 : 1 - (umur - 60) / 30;
					const r = (3.5 + Math.min(5, Math.log10(1 + p.n) * 2.4)) * dpr;
					const denyut = (waktu * 0.9 + (p.lat + p.lon) * 0.01) % 1;
					ctx.strokeStyle = rgba(p.warna, (1 - denyut) * 0.7 * alfa);
					ctx.lineWidth = 1.2 * dpr;
					ctx.beginPath();
					ctx.arc(x, y, r + denyut * 12 * dpr, 0, Math.PI * 2);
					ctx.stroke();
					ctx.fillStyle = rgba(p.warna, 0.95 * alfa);
					ctx.shadowColor = rgba(p.warna, 0.9 * alfa);
					ctx.shadowBlur = 10 * dpr;
					ctx.beginPath();
					ctx.arc(x, y, r, 0, Math.PI * 2);
					ctx.fill();
					ctx.shadowBlur = 0;
					tanda.push({ x, y, r: Math.max((m > 0.5 ? 12 : 8) * dpr, r + 4 * dpr), jenis: "asal", data: p });
				}
			}

			// Tiang 3D: satu per sel 1°, tinggi ~ log jumlah; di peta datar jadi batang tegak.
			if (opsi.tiang3d && opsi.showStatic) {
				if (k.tiang?.L !== L) {
					const sel = new Map();
					for (const a of L.serang) {
						if (a.blocked) continue;
						const kk = `${Math.round(a.lat)},${Math.round(a.lon)}`;
						const g = sel.get(kk);
						if (!g) sel.set(kk, { lat: a.lat, lon: a.lon, n: a.n, warna: a.warna, nMaks: a.n });
						else {
							g.n += a.n;
							if (a.n > g.nMaks) Object.assign(g, { lat: a.lat, lon: a.lon, warna: a.warna, nMaks: a.n });
						}
					}
					const daftar = [...sel.values()];
					k.tiang = { L, daftar, maksN: Math.max(1, ...daftar.map((g) => g.n)) };
				}
				ctx.globalCompositeOperation = "lighter";
				ctx.lineCap = "round";
				ctx.lineWidth = 3 * dpr;
				for (const g of k.tiang.daftar) {
					const h = 0.04 + (0.22 * Math.log(1 + g.n)) / Math.log(1 + k.tiang.maksN);
					const dasar = proyeksi(g.lat * RAD, g.lon * RAD, 1);
					if (dasar[2] <= 0) continue;
					const puncak = proyeksi(g.lat * RAD, g.lon * RAD, 1 + h * (1 - m));
					const topY = puncak[1] - h * 260 * dpr * m;
					const grad = ctx.createLinearGradient(dasar[0], dasar[1], puncak[0], topY);
					grad.addColorStop(0, rgba(g.warna, 0.85));
					grad.addColorStop(1, rgba(g.warna, 0.04));
					ctx.strokeStyle = grad;
					ctx.beginPath();
					ctx.moveTo(dasar[0], dasar[1]);
					ctx.lineTo(puncak[0], topY);
					ctx.stroke();
					ctx.fillStyle = rgba(g.warna, 0.6);
					ctx.beginPath();
					ctx.arc(puncak[0], topY, 2 * dpr, 0, Math.PI * 2);
					ctx.fill();
				}
				ctx.lineCap = "butt";
				ctx.globalCompositeOperation = "source-over";
			}

			// Penyerang
			for (const a of opsi.showStatic ? L.serang : []) {
				const [x, y, z] = proyeksi(a.lat * RAD, a.lon * RAD);
				if (z <= 0) continue;
				const r = a.ukuran * dpr;
				const pilih = opsi.selectedIp === a.ip;
				if (a.blocked) {
					ctx.strokeStyle = rgba(a.warna, 0.9);
					ctx.lineWidth = 1.6 * dpr;
					ctx.beginPath();
					ctx.moveTo(x - r, y - r); ctx.lineTo(x + r, y + r);
					ctx.moveTo(x + r, y - r); ctx.lineTo(x - r, y + r);
					ctx.stroke();
				} else {
					const denyut = (waktu * 0.9 + a.fase) % 1;
					ctx.strokeStyle = rgba(a.warna, (1 - denyut) * 0.7);
					ctx.lineWidth = 1.2 * dpr;
					ctx.beginPath();
					ctx.arc(x, y, r + denyut * 12 * dpr, 0, Math.PI * 2);
					ctx.stroke();
					ctx.fillStyle = rgba(a.warna, 0.95);
					ctx.shadowColor = rgba(a.warna, 0.9);
					ctx.shadowBlur = 10 * dpr;
					ctx.beginPath();
					ctx.arc(x, y, r * 0.6, 0, Math.PI * 2);
					ctx.fill();
					ctx.shadowBlur = 0;
				}
				if (pilih) {
					ctx.strokeStyle = "rgba(255,255,255,0.95)";
					ctx.lineWidth = 1.4 * dpr;
					ctx.setLineDash([4 * dpr, 3 * dpr]);
					ctx.beginPath();
					ctx.arc(x, y, r + 7 * dpr, 0, Math.PI * 2);
					ctx.stroke();
					ctx.setLineDash([]);
				}
				tanda.push({ x, y, r: Math.max((m > 0.5 ? 12 : 8) * dpr, r + 4 * dpr), jenis: "attacker", data: a });
			}

			// Konstelasi kampanye: pusat + garis ke tiap IP anggota yang tampak
			if (opsi.tampilKonstelasi && opsi.kampanye.length) {
				const pos = new Map();
				for (const t of tanda) if (t.jenis === "attacker") pos.set(t.data.ip, [t.x, t.y]);
				const sorot = opsi.kampanyeSorot;
				const awal = new Map(L.serang.map((a) => [a.ip, Date.parse(a.first_seen) || Infinity]));
				opsi.kampanye.slice(0, 8).forEach((c, i) => {
					const anggota = (c.ips || []).filter((ip) => pos.has(ip));
					// Jejak pindah: urut menurut first_seen; tanpa first_seen paling akhir.
					if (opsi.jejakPindah) {
						anggota.sort((p, q) => {
							const p1 = awal.get(p) ?? Infinity;
							const q1 = awal.get(q) ?? Infinity;
							return p1 === q1 ? 0 : p1 < q1 ? -1 : 1;
						});
					}
					const titik = anggota.map((ip) => pos.get(ip));
					if (titik.length < 2) return;
					const w = WARNA_KAMPANYE[i];
					const px = titik.reduce((t, q) => t + q[0], 0) / titik.length;
					const py = titik.reduce((t, q) => t + q[1], 0) / titik.length;
					const alfa = sorot ? (c.kunci === sorot ? 1 : 0.12) : 0.55;
					ctx.setLineDash([3 * dpr, 4 * dpr]);
					ctx.lineWidth = 1 * dpr;
					ctx.strokeStyle = rgba(w, 0.6 * alfa);
					let jarakMaks = 0;
					ctx.beginPath();
					for (const q of titik) {
						if (!opsi.jejakPindah) ctx.moveTo(px, py);
						if (!opsi.jejakPindah) ctx.lineTo(q[0], q[1]);
						jarakMaks = Math.max(jarakMaks, Math.hypot(q[0] - px, q[1] - py));
					}
					ctx.stroke();
					if (opsi.jejakPindah) {
						ctx.lineWidth = 1.6 * dpr;
						ctx.strokeStyle = rgba(w, 0.85 * alfa);
						ctx.fillStyle = rgba(w, 0.9 * alfa);
						for (let q = 1; q < titik.length; q += 1) {
							const [x0, y0] = titik[q - 1];
							const [x1, y1] = titik[q];
							if (Math.hypot(x1 - x0, y1 - y0) < 2 * dpr) continue;
							ctx.setLineDash([6 * dpr, 6 * dpr]);
							ctx.lineDashOffset = -waktu * 20 * dpr;
							ctx.beginPath();
							ctx.moveTo(x0, y0);
							ctx.lineTo(x1, y1);
							ctx.stroke();
							// Mata panah di tengah ruas mengarah ke titik berikutnya.
							const ang = Math.atan2(y1 - y0, x1 - x0);
							const mx = (x0 + x1) / 2;
							const my = (y0 + y1) / 2;
							const sz = 4.5 * dpr;
							ctx.beginPath();
							ctx.moveTo(mx + Math.cos(ang) * sz, my + Math.sin(ang) * sz);
							ctx.lineTo(mx + Math.cos(ang + 2.5) * sz, my + Math.sin(ang + 2.5) * sz);
							ctx.lineTo(mx + Math.cos(ang - 2.5) * sz, my + Math.sin(ang - 2.5) * sz);
							ctx.closePath();
							ctx.fill();
						}
						ctx.setLineDash([]);
						ctx.lineDashOffset = 0;
						ctx.font = `600 ${9 * dpr}px "JetBrains Mono", ui-monospace, monospace`;
						ctx.textAlign = "center";
						ctx.textBaseline = "middle";
						titik.slice(0, 12).forEach((q, i) => {
							ctx.fillStyle = rgba(w, 0.95 * alfa);
							ctx.beginPath();
							ctx.arc(q[0], q[1], 7 * dpr, 0, Math.PI * 2);
							ctx.fill();
							ctx.fillStyle = "#06080f";
							ctx.fillText(String(i + 1), q[0], q[1] + 0.5 * dpr);
						});
					}
					const rad = Math.min(140 * dpr, Math.max(14 * dpr, jarakMaks + 8 * dpr));
					ctx.setLineDash([1 * dpr, 3 * dpr]);
					ctx.strokeStyle = rgba(w, 0.4 * alfa);
					ctx.beginPath();
					ctx.arc(px, py, rad, 0, Math.PI * 2);
					ctx.stroke();
					ctx.setLineDash([]);
					ctx.fillStyle = rgba(w, 0.9 * alfa);
					ctx.beginPath();
					ctx.moveTo(px, py - 3.5 * dpr);
					ctx.lineTo(px + 3.5 * dpr, py);
					ctx.lineTo(px, py + 3.5 * dpr);
					ctx.lineTo(px - 3.5 * dpr, py);
					ctx.closePath();
					ctx.fill();
					if (c.kunci === sorot) {
						ctx.strokeStyle = rgba(w, 0.9);
						for (const q of titik) {
							ctx.beginPath();
							ctx.arc(q[0], q[1], 9 * dpr, 0, Math.PI * 2);
							ctx.stroke();
						}
					}
					if (c.kunci === sorot || (!sorot && (m > 0.5 || i < 3))) {
						ctx.font = `${9.5 * dpr}px "JetBrains Mono", ui-monospace, monospace`;
						ctx.textAlign = "center";
						ctx.textBaseline = "bottom";
						ctx.fillStyle = rgba(w, 0.95 * alfa);
						ctx.fillText(`${c.jenis === "asn" ? c.label || c.kunci : c.kunci} · ${c.jumlah_ip} IP`.slice(0, 34), px, py - rad - 4 * dpr);
					}
				});
				ctx.setLineDash([]);
				ctx.textAlign = "start";
				ctx.globalAlpha = 1;
			}

			// Pin catatan analis: tiang + bendera kuning, bisa diklik.
			for (const c of opsi.catatan || []) {
				const [x, y, z] = proyeksi(Number(c.lat) * RAD, Number(c.lon) * RAD);
				if (z <= 0) continue;
				ctx.strokeStyle = "rgba(250,204,21,0.9)";
				ctx.lineWidth = 1.2 * dpr;
				ctx.beginPath();
				ctx.moveTo(x, y);
				ctx.lineTo(x, y - 14 * dpr);
				ctx.stroke();
				ctx.fillStyle = "rgba(250,204,21,0.95)";
				ctx.beginPath();
				ctx.moveTo(x, y - 14 * dpr);
				ctx.lineTo(x + 8 * dpr, y - 11 * dpr);
				ctx.lineTo(x, y - 8 * dpr);
				ctx.closePath();
				ctx.fill();
				ctx.beginPath();
				ctx.arc(x, y, 1.8 * dpr, 0, Math.PI * 2);
				ctx.fill();
				tanda.push({ x, y: y - 7 * dpr, r: 11 * dpr, jenis: "catatan", data: c });
			}

			// Persegi label peta datar yang sudah terpakai (tren + wilayah) supaya tidak bertumpuk.
			const terpasang = kotakKartu ? [kotakKartu] : [];
			// Label tren negara (peta datar): pil "CC jumlah ▲%" tanpa saling menimpa
			const trenAktif = !!(opsi.trenNegara && m > 0.5);
			if (trenAktif && batasRef.current) {
				const geo = geoNegara(batasRef.current);
				const alfa = (m - 0.5) / 0.5;
				ctx.font = `600 ${10 * dpr}px "JetBrains Mono", ui-monospace, monospace`;
				ctx.textBaseline = "middle";
				ctx.globalAlpha = alfa;
				for (const t of [...opsi.trenNegara].sort((p, q) => q.n - p.n).slice(0, 12)) {
					const g = geo.get(t.cc);
					if (!g) continue;
					const [x, y, z] = proyeksi(g.lat * RAD, g.lon * RAD);
					if (x < 0 || x > W || y < 0 || y > H || z <= 0) continue;
					let delta;
					let wd;
					if (t.n_lalu === 0) [delta, wd] = ["BARU", [248, 113, 113]];
					else {
						const pct = Math.round(((t.n - t.n_lalu) / t.n_lalu) * 100);
						if (pct > 0) [delta, wd] = [`▲${pct}%`, [248, 113, 113]];
						else if (pct < 0) [delta, wd] = [`▼${-pct}%`, [52, 211, 153]];
						else [delta, wd] = ["= 0%", [148, 163, 184]];
					}
					const depan = `${t.cc} ${t.n.toLocaleString("id-ID")} `;
					const wDepan = ctx.measureText(depan).width;
					const lebarPil = wDepan + ctx.measureText(delta).width + 12 * dpr;
					const kotak = [x - lebarPil / 2, y - 8 * dpr, x + lebarPil / 2, y + 8 * dpr];
					if (terpasang.some((q) => kotak[0] < q[2] && kotak[2] > q[0] && kotak[1] < q[3] && kotak[3] > q[1])) continue;
					terpasang.push(kotak);
					ctx.fillStyle = "rgba(6,10,20,0.82)";
					ctx.fillRect(kotak[0], kotak[1], lebarPil, 16 * dpr);
					ctx.strokeStyle = rgba(wd, 0.8);
					ctx.lineWidth = 1 * dpr;
					ctx.strokeRect(kotak[0], kotak[1], lebarPil, 16 * dpr);
					ctx.fillStyle = "#dde2ec";
					ctx.fillText(depan, kotak[0] + 6 * dpr, y);
					ctx.fillStyle = rgba(wd, 1);
					ctx.fillText(delta, kotak[0] + 6 * dpr + wDepan, y);
				}
				ctx.globalAlpha = 1;
			}

			// Label provinsi (6–60 px/derajat) / kab-kota (≥ 60) Indonesia yang punya serangan.
			if (m > 0.5 && provRef.current && k.hitungId && S / dpr >= 6) {
				const hi = k.hitungId;
				const kab = S / dpr >= 60 && kabRef.current;
				const calon = [];
				if (kab) for (const e of kabRef.current.kab) { const n = hi.kab.get(e[0]); if (n) calon.push([e[0], n, e[2]]); }
				else for (const e of provRef.current.prov) { const n = hi.prov.get(e[1]); if (n) calon.push([e[1], n, e[2]]); }
				calon.sort((p, q) => q[1] - p[1]);
				ctx.font = `600 ${10 * dpr}px "JetBrains Mono", ui-monospace, monospace`;
				ctx.textBaseline = "middle";
				ctx.textAlign = "start";
				ctx.globalAlpha = (m - 0.5) / 0.5;
				for (const [nama, n, cincin] of calon) {
					const [lo, la] = pusatCincin(cincin);
					const x = cx + (lo - F.lonF) * S;
					const y = cy - (la - F.latF) * S;
					if (x < 0 || x > W || y < 0 || y > H) continue;
					const teks = `${nama} ${n}`;
					const lebarPil = ctx.measureText(teks).width + 12 * dpr;
					const kotak = [x - lebarPil / 2, y - 8 * dpr, x + lebarPil / 2, y + 8 * dpr];
					if (terpasang.some((q) => kotak[0] < q[2] && kotak[2] > q[0] && kotak[1] < q[3] && kotak[3] > q[1])) continue;
					terpasang.push(kotak);
					ctx.fillStyle = "rgba(6,10,20,0.82)";
					ctx.fillRect(kotak[0], kotak[1], lebarPil, 16 * dpr);
					ctx.strokeStyle = "rgba(248,113,113,0.8)";
					ctx.lineWidth = 1 * dpr;
					ctx.strokeRect(kotak[0], kotak[1], lebarPil, 16 * dpr);
					ctx.fillStyle = "#dde2ec";
					ctx.fillText(teks, kotak[0] + 6 * dpr, y);
				}
				ctx.globalAlpha = 1;
			}

			// Negara dengan lonjakan anomali: dua cincin berdenyut + teks peringatan.
			if (opsi.negaraAnomali?.length && batasRef.current) {
				const geo = geoNegara(batasRef.current);
				ctx.font = `600 ${9 * dpr}px "JetBrains Mono", ui-monospace, monospace`;
				ctx.textAlign = "center";
				ctx.textBaseline = "middle";
				for (const cc of opsi.negaraAnomali) {
					const g = geo.get(cc);
					if (!g) continue;
					const [x, y, z] = proyeksi(g.lat * RAD, g.lon * RAD);
					if (z <= 0 || x < -40 * dpr || x > W + 40 * dpr || y < -40 * dpr || y > H + 40 * dpr) continue;
					for (let j = 0; j < 2; j += 1) {
						const d = (waktu * 0.7 + j * 0.5) % 1;
						ctx.strokeStyle = `rgba(239,68,68,${(1 - d) * 0.8})`;
						ctx.lineWidth = 1.6 * dpr;
						ctx.beginPath();
						ctx.arc(x, y, (14 + d * 30) * dpr, 0, Math.PI * 2);
						ctx.stroke();
					}
					ctx.fillStyle = "rgba(248,113,113,0.95)";
					ctx.fillText("⚠ LONJAKAN", x, y + 16 * dpr);
				}
				ctx.textAlign = "start";
			}

			// Label negara untuk 6 penyerang teratas yang tampak
			ctx.font = `${10 * dpr}px ui-monospace, Consolas, monospace`;
			ctx.textBaseline = "middle";
			let label = 0;
			for (const tnd of tanda) {
				if (tnd.jenis !== "attacker" || label >= (m > 0.5 ? (trenAktif ? (S / dpr >= 8 ? 6 : 0) : 14) : 6) || tnd.data.blocked || (m > 0.5 && provRef.current && S / dpr >= 6 && tnd.data.geo?.cc === "ID")) continue;
				const teks = `${tnd.data.geo?.cc || "??"} ${tnd.data.n}`;
				ctx.fillStyle = "rgba(12,17,29,0.75)";
				const w = ctx.measureText(teks).width;
				ctx.fillRect(tnd.x + 9 * dpr, tnd.y - 7 * dpr, w + 8 * dpr, 14 * dpr);
				ctx.fillStyle = rgba(tnd.data.warna, 1);
				ctx.fillText(teks, tnd.x + 13 * dpr, tnd.y);
				label += 1;
			}

			// Server
			{
				const [x, y, z] = proyeksi(L.sv.lat * RAD, L.sv.lon * RAD);
				if (z > 0) {
					const denyut = (waktu * 0.6) % 1;
					for (let j = 0; j < 2; j += 1) {
						const d = (denyut + j * 0.5) % 1;
						ctx.strokeStyle = rgba(WARNA.server, (1 - d) * 0.8);
						ctx.lineWidth = 1.5 * dpr;
						ctx.beginPath();
						ctx.arc(x, y, 4 * dpr + d * 22 * dpr, 0, Math.PI * 2);
						ctx.stroke();
					}
					ctx.fillStyle = rgba(WARNA.server, 1);
					ctx.fillRect(x - 3.5 * dpr, y - 3.5 * dpr, 7 * dpr, 7 * dpr);
					// Pilar cahaya di atas server
					const pilar = ctx.createLinearGradient(x, y, x, y - 54 * dpr);
					pilar.addColorStop(0, rgba(WARNA.server, 0.85));
					pilar.addColorStop(1, rgba(WARNA.server, 0));
					ctx.strokeStyle = pilar;
					ctx.lineWidth = 2 * dpr;
					ctx.beginPath();
					ctx.moveTo(x, y);
					ctx.lineTo(x, y - 54 * dpr);
					ctx.stroke();
					ctx.fillStyle = rgba(WARNA.server, 0.95);
					ctx.fillText(L.sv.label || "SERVER", x + 10 * dpr, y + 12 * dpr);
					const total = opsi.cincinSasaran.reduce((t, c) => t + c.n, 0);
					if (total > 0) {
						const rIn = (m > 0.5 ? 30 : 20) * dpr;
						const celah = 0.07;
						const putar = waktu * 0.15;
						let a0 = putar;
						ctx.lineWidth = (3.5 + 2 * kilat) * dpr;
						ctx.lineCap = "butt";
						for (const c of opsi.cincinSasaran) {
							const sudut = (c.n / total) * Math.PI * 2;
							if (sudut - celah > 0.02) {
								ctx.strokeStyle = rgba(c.warna, 0.85);
								ctx.beginPath();
								ctx.arc(x, y, rIn, a0 + celah / 2, a0 + sudut - celah / 2);
								ctx.stroke();
							}
							a0 += sudut;
						}
						const rLuar = rIn + 7 * dpr;
						ctx.strokeStyle = "rgba(96,165,250,0.25)";
						ctx.lineWidth = 1 * dpr;
						ctx.beginPath();
						ctx.arc(x, y, rLuar, 0, Math.PI * 2);
						for (let j = 0; j < 24; j += 1) {
							const th = -putar + (j / 24) * Math.PI * 2;
							ctx.moveTo(x + Math.cos(th) * rLuar, y + Math.sin(th) * rLuar);
							ctx.lineTo(x + Math.cos(th) * (rLuar + 3 * dpr), y + Math.sin(th) * (rLuar + 3 * dpr));
						}
						ctx.stroke();
					}
					tanda.push({ x, y, r: 10 * dpr, jenis: "server", data: L.sv });
				}
			}

			// Serangan langsung / replay: busur terang dengan kepala komet, kilatan
			// di titik asal, lalu cincin dampak di server.
			if (k.tembakan.length) {
				const sisa = [];
				for (const s of k.tembakan) {
					const umur = (kini - s.mulai) / 1000;
					if (umur > DURASI_TEMBAK + DURASI_DAMPAK) continue;
					sisa.push(s);
					const pts = s.busur.map(([la, lo, r, laD, loD]) => proyeksi(la, lo, r, laD, loD));
					const maju = Math.min(1, umur / DURASI_TEMBAK);
					const e = maju < 0.5 ? 2 * maju * maju : 1 - (-2 * maju + 2) ** 2 / 2;
					const ujung = Math.floor(e * (pts.length - 1));
					const pudar = umur > DURASI_TEMBAK ? 1 - (umur - DURASI_TEMBAK) / DURASI_DAMPAK : 1;
					ctx.globalCompositeOperation = "lighter";
					ctx.strokeStyle = gradasi(ctx, pts, s.warna, 0, 0.3 * pudar);
					ctx.lineWidth = 0.9 * dpr;
					jalur(ctx, pts, 0, ujung);
					ctx.stroke();
					if (umur < DURASI_TEMBAK) komet(ctx, pts, ujung, 14, s.warna, 1, 3, dpr);
					if (umur < 0.8) {
						const [x, y, z] = proyeksi(s.lat * RAD, s.lon * RAD);
						if (z > 0) {
							const d = umur / 0.8;
							ctx.fillStyle = rgba(s.warna, 0.55 * (1 - d));
							ctx.beginPath();
							ctx.arc(x, y, (2 + d * 7) * dpr, 0, Math.PI * 2);
							ctx.fill();
							ctx.strokeStyle = rgba(s.warna, 1 - d);
							ctx.lineWidth = 1.5 * dpr;
							ctx.beginPath();
							ctx.arc(x, y, (3 + (1 - (1 - d) ** 3) * 22) * dpr, 0, Math.PI * 2);
							ctx.stroke();
						}
					}
					ctx.globalCompositeOperation = "source-over";
					if (umur >= DURASI_TEMBAK && !s.tiba) {
						s.tiba = true;
						k.dampak = kini;
						k.dampakWarna = s.warna;
					}
				}
				k.tembakan = sisa;
			}

			// Dampak di server: kilat putih, dua gelombang kejut, percikan memancar.
			if (kini - k.dampak < 900) {
				const [x, y, z] = proyeksi(L.sv.lat * RAD, L.sv.lon * RAD);
				if (z > 0) {
					const d = (kini - k.dampak) / 900;
					const w = k.dampakWarna || [239, 68, 68];
					const keluar = 1 - (1 - d) ** 3;
					ctx.globalCompositeOperation = "lighter";
					ctx.fillStyle = `rgba(255,255,255,${0.55 * (1 - d) ** 2})`;
					ctx.beginPath();
					ctx.arc(x, y, (3 + keluar * 7) * dpr, 0, Math.PI * 2);
					ctx.fill();
					for (const [tunda, skala] of [[0, 1], [0.2, 0.6]]) {
						const q = (d - tunda) / (1 - tunda);
						if (q <= 0) continue;
						ctx.strokeStyle = rgba(w, (1 - q) * 0.9);
						ctx.lineWidth = (0.4 + 2.6 * (1 - q)) * dpr;
						ctx.beginPath();
						ctx.arc(x, y, (6 + (1 - (1 - q) ** 3) * 40 * skala) * dpr, 0, Math.PI * 2);
						ctx.stroke();
					}
					ctx.strokeStyle = rgba(w, 1 - d);
					ctx.lineWidth = 1.2 * dpr;
					ctx.lineCap = "round";
					ctx.beginPath();
					for (let i = 0; i < 10; i += 1) {
						const sudut = i * 0.628 + (k.dampak % 628) / 100;
						const r0 = (8 + keluar * 22) * dpr;
						const r1 = r0 + (2 + 6 * (1 - d)) * dpr;
						ctx.moveTo(x + Math.cos(sudut) * r0, y + Math.sin(sudut) * r0);
						ctx.lineTo(x + Math.cos(sudut) * r1, y + Math.sin(sudut) * r1);
					}
					ctx.stroke();
					ctx.lineCap = "butt";
					ctx.globalCompositeOperation = "source-over";
				}
			}

			// Garis pindai radar
			ctx.globalAlpha = 1 - m;
			const pindai = ((waktu * 0.25) % 1) * 2 - 1;
			const yPindai = cy + pindai * R;
			const lebarPindai = Math.sqrt(Math.max(0, R * R - (yPindai - cy) ** 2));
			ctx.save();
			ctx.beginPath();
			ctx.arc(cx, cy, R, 0, Math.PI * 2);
			ctx.clip();
			const pita = ctx.createLinearGradient(0, yPindai - R * 0.22, 0, yPindai);
			pita.addColorStop(0, "rgba(34,211,238,0)");
			pita.addColorStop(1, "rgba(34,211,238,0.10)");
			ctx.fillStyle = pita;
			ctx.fillRect(cx - R, yPindai - R * 0.22, R * 2, R * 0.22);
			ctx.restore();
			ctx.strokeStyle = "rgba(34,211,238,0.35)";
			ctx.lineWidth = 1 * dpr;
			ctx.beginPath();
			ctx.moveTo(cx - lebarPindai, yPindai);
			ctx.lineTo(cx + lebarPindai, yPindai);
			ctx.stroke();

			orbit(true);
			ctx.globalAlpha = 1;

			// HUD peta datar: siku bingkai, koordinat pusat & zoom, skala jarak, petunjuk.
			if (m > 0) {
				ctx.globalAlpha = m;
				const t = 14 * dpr;
				const p = 18 * dpr;
				ctx.strokeStyle = "rgba(34,211,238,0.75)";
				ctx.lineWidth = 1.5 * dpr;
				ctx.beginPath();
				for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
					const x0 = sx > 0 ? t : W - t;
					const y0 = sy > 0 ? t : H - t;
					ctx.moveTo(x0, y0 + sy * p);
					ctx.lineTo(x0, y0);
					ctx.lineTo(x0 + sx * p, y0);
				}
				ctx.stroke();
				ctx.font = `${10 * dpr}px "JetBrains Mono", ui-monospace, monospace`;
				ctx.textBaseline = "top";
				ctx.textAlign = "right";
				ctx.fillStyle = "rgba(34,211,238,0.85)";
				ctx.fillText(
					`PETA TAKTIS · ${Math.abs(F.latF).toFixed(2)}°${F.latF < 0 ? "S" : "N"} ${Math.abs(F.lonF).toFixed(2)}°${F.lonF < 0 ? "W" : "E"} · ${k.zoom.toFixed(1)}×`,
					W - t - 6 * dpr,
					t + 6 * dpr,
				);
				ctx.textAlign = "start";
				// Skala jarak di kiri bawah: panjang "bulat" terdekat ±140 px.
				const kmPerPx = (111.32 * Math.cos(F.latF * RAD)) / S;
				const km = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000].find((v) => v / kmPerPx >= 90 * dpr) || 5000;
				const panjang = km / kmPerPx;
				const by = H - t - 8 * dpr;
				ctx.strokeStyle = "rgba(221,226,236,0.7)";
				ctx.lineWidth = 1.2 * dpr;
				ctx.beginPath();
				ctx.moveTo(t + 6 * dpr, by - 4 * dpr);
				ctx.lineTo(t + 6 * dpr, by);
				ctx.lineTo(t + 6 * dpr + panjang, by);
				ctx.lineTo(t + 6 * dpr + panjang, by - 4 * dpr);
				ctx.stroke();
				ctx.fillStyle = "rgba(221,226,236,0.75)";
				ctx.textBaseline = "bottom";
				ctx.fillText(`${km.toLocaleString("id-ID")} km`, t + 10 * dpr, by - 5 * dpr);
				if (k.provTampak && provRef.current?.sumber) {
					ctx.font = `${9 * dpr}px "JetBrains Mono", ui-monospace, monospace`;
					ctx.fillStyle = "rgba(133,144,170,0.7)";
					ctx.fillText(provRef.current.sumber, t + 6 * dpr, by - 20 * dpr);
					ctx.font = `${10 * dpr}px "JetBrains Mono", ui-monospace, monospace`;
				}
				ctx.textAlign = "center";
				ctx.fillStyle = "rgba(133,144,170,0.75)";
				ctx.fillText(F.a ? "seret = geser · roda mouse = zoom · Esc = kembali ke globe" : "seret bidikan = bidik · klik = pindah bidikan · seret peta = geser · roda = zoom · Esc = globe", cx, H - t);
				ctx.textAlign = "start";
				ctx.globalAlpha = 1;
			}

			k.tanda = tanda;
		};
		raf = requestAnimationFrame(gambar);

		const posisi = (e) => {
			const b = cv.getBoundingClientRect();
			return [(e.clientX - b.left) * dpr, (e.clientY - b.top) * dpr];
		};
		const cari = (px, py) => {
			let terbaik = null;
			let jarak = Infinity;
			for (const t of k.tanda) {
				const d = Math.hypot(t.x - px, t.y - py);
				if (d <= t.r && d < jarak) {
					terbaik = t;
					jarak = d;
				}
			}
			return terbaik;
		};

		// Bidikan peta datar bebas di layar, atau null bila tidak bisa dipegang.
		const posBidik = () => {
			const F = k.fokus;
			if (!F || F.a || !F.titik || k.m < 0.99 || !k.S) return null;
			return [(lebar * dpr) / 2 + (F.titik.lon - F.lonF) * k.S, (tinggi * dpr) / 2 - (F.titik.lat - F.latF) * k.S];
		};
		const diBidik = (px, py) => {
			const b = posBidik();
			return !!b && Math.hypot(b[0] - px, b[1] - py) <= 40 * dpr;
		};
		const layarKeGeo = (px, py) => {
			const F = k.fokus;
			return {
				lat: Math.max(DUNIA.latMin, Math.min(DUNIA.latMax, F.latF - (py - (tinggi * dpr) / 2) / k.S)),
				lon: Math.max(DUNIA.lonMin, Math.min(DUNIA.lonMax, F.lonF + (px - (lebar * dpr) / 2) / k.S)),
			};
		};

		const turun = (e) => {
			jari.set(e.pointerId, [e.clientX, e.clientY]);
			if (jari.size === 2) {
				// Jari kedua: hentikan seret, mulai cubit.
				k.seret = null;
				cubit = { d: jarakJari()[0], zoom: k.zoom };
				return;
			}
			const [px0, py0] = posisi(e);
			if (diBidik(px0, py0)) {
				// Pegang bidikan: yang bergerak bidikannya, bukan peta.
				k.geserBidik = true;
				cv.style.cursor = "grabbing";
				cv.setPointerCapture?.(e.pointerId);
				return;
			}
			k.seret = { x: e.clientX, y: e.clientY, lon: k.lonC, lat: k.latC, lonF: k.fokus?.lonF, latF: k.fokus?.latF, t: performance.now(), pindah: 0 };
			if (!k.fokus) k.target = null;
			else cv.style.cursor = "grabbing";
			cv.setPointerCapture?.(e.pointerId);
		};
		const gerak = (e) => {
			if (k.geserBidik) {
				if (k.fokus?.titik && k.S) k.fokus.titik = layarKeGeo(...posisi(e));
				return;
			}
			if (jari.has(e.pointerId)) jari.set(e.pointerId, [e.clientX, e.clientY]);
			if (cubit && jari.size === 2) {
				const [d, mx, my] = jarakJari();
				const b = cv.getBoundingClientRect();
				if (cubit.d > 0) zoomKe((cubit.zoom * d) / cubit.d, (mx - b.left) * dpr, (my - b.top) * dpr);
				return;
			}
			if (k.seret) {
				const R = Math.min(lebar, tinggi) * opsiRef.current.skala * k.zoom;
				const dx = e.clientX - k.seret.x;
				const dy = e.clientY - k.seret.y;
				k.seret.pindah = Math.max(k.seret.pindah, Math.hypot(dx, dy));
				// Peta datar: seret menggeser peta (setelah transisi selesai), bukan memutar bola.
				if (k.fokus) {
					if (k.m < 0.99 || !k.S || k.seret.lonF === undefined) return;
					// Tanpa pembungkusan; batas tepi dunia dijaga gambar() tiap frame.
					k.fokus.lonF = k.seret.lonF - (dx * dpr) / k.S;
					k.fokus.latF = k.seret.latF + (dy * dpr) / k.S;
					return;
				}
				const lonBaru = k.seret.lon - (dx / R) * 57;
				const latBaru = k.seret.lat + (dy / R) * 57;
				const kini = performance.now();
				const dtt = Math.max(1, kini - (k.seret.tAkhir || k.seret.t)) / 1000;
				k.vLon = (lonBaru - k.lonC) / dtt;
				k.vLat = (latBaru - k.latC) / dtt;
				k.seret.tAkhir = kini;
				k.lonC = lonBaru;
				k.latC = latBaru;
				return;
			}
			const [px, py] = posisi(e);
			const t = cari(px, py);
			const kunci = t ? `${t.jenis}:${t.data.ip || t.data.kunci || t.data.id || "srv"}` : null;
			if (kunci !== k.hover) {
				k.hover = kunci;
				// Wilayah ID dihitung sekali per hover (bukan tiap render tooltip).
				const wil = t && t.jenis === "attacker" && t.data.geo?.cc === "ID" && provRef.current ? wilayahId(provRef.current, kabRef.current, t.data.lat, t.data.lon) : null;
				setTip(t ? { jenis: t.jenis, data: t.data, wil } : null);
			}
			if (t) {
				const b = cv.getBoundingClientRect();
				setTip((s) => (s ? { ...s, x: e.clientX - b.left, y: e.clientY - b.top } : s));
			}
			cv.style.cursor = t ? "pointer" : diBidik(px, py) ? "move" : "grab";
		};
		const naik = (e) => {
			jari.delete(e.pointerId);
			if (jari.size < 2) cubit = null;
			if (k.geserBidik) {
				k.geserBidik = false;
				cv.style.cursor = "move";
				return;
			}
			const s = k.seret;
			k.seret = null;
			if (s && s.pindah < 5) {
				const [px, py] = posisi(e);
				const t = cari(px, py);
				// Asal tembakan tidak punya IP: klik = zoom peta datar ke lokasinya.
				if (t?.jenis === "server" && onServerRef.current) {
					onServerRef.current();
				} else if (t?.jenis === "catatan") {
					onCatatanRef.current?.(t.data);
				} else if (t?.jenis === "asal") {
					if (bisaDatarRef.current) {
						keluarRef.current();
						setBebas({ lat: t.data.lat, lon: t.data.lon, spanLon: 3, spanLat: 1.8 });
					}
				} else if (t && t.jenis !== "server") onSelectRef.current?.(t.data, t.jenis);
				else if (k.fokus && !k.fokus.a && k.fokus.titik && k.m >= 0.99 && k.S) {
					// Klik area kosong peta datar bebas: bidikan pindah ke titik itu.
					k.fokus.titik = layarKeGeo(px, py);
				}
				else if (!k.fokus && bisaDatarRef.current) {
					// Klik server/area kosong bola → peta datar berpusat di titik itu.
					// Balikan proyeksi ortografis: layar → lintang/bujur.
					const R = Math.min(lebar, tinggi) * dpr * opsiRef.current.skala * k.zoom;
					const x = (px - (lebar * dpr) / 2) / R;
					const y = ((tinggi * dpr) / 2 - py) / R;
					if (t || x * x + y * y <= 1) {
						const sinC = Math.sin(k.latC * RAD);
						const cosC = Math.cos(k.latC * RAD);
						const z = Math.sqrt(Math.max(0, 1 - x * x - y * y));
						const lat = t ? t.data.lat : Math.asin(Math.max(-1, Math.min(1, cosC * y + sinC * z))) / RAD;
						const lon = t ? t.data.lon : k.lonC + Math.atan2(x, cosC * z - sinC * y) / RAD;
						setBebas({ lat, lon: ((lon + 540) % 360) - 180 });
					}
				}
			}
			k.vLon = Math.max(-240, Math.min(240, k.vLon));
			k.vLat = Math.max(-120, Math.min(120, k.vLat));
		};
		const keluar = () => {
			k.hover = null;
			setTip(null);
		};
		// Roda mouse = zoom peta datar ke arah kursor. Di mode globe roda dibiarkan
		// menggulir halaman seperti biasa.
		// Zoom ke titik layar (px, py): titik peta di bawahnya tetap di tempat.
		// Peta datar 0,5–10×; globe 0,6–2,6× (zoom ke tengah).
		const zoomKe = (z, px, py) => {
			const F = k.fokus;
			if (!F) {
				k.zoom = Math.max(0.6, Math.min(2.6, z));
				setZoom(k.zoom);
				return;
			}
			if (k.m < 0.99 || !k.S) return;
			const dx = px - (lebar * dpr) / 2;
			const dy = py - (tinggi * dpr) / 2;
			const lonTitik = F.lonF + dx / k.S;
			const latTitik = F.latF - dy / k.S;
			// Batas bawah: seluruh dunia selebar layar (k.sDunia); batas atas ±4000 px/derajat (tingkat kota).
			const zBaru = Math.max((k.sDunia / k.S) * k.zoom, Math.min((4000 * dpr * k.zoom) / k.S, z));
			const sBaru = (k.S * zBaru) / k.zoom;
			k.zoom = zBaru;
			k.S = sBaru;
			F.lonF = lonTitik - dx / sBaru;
			F.latF = latTitik + dy / sBaru;
			setZoom(zBaru);
		};
		const roda = (e) => {
			if (!k.fokus || k.m < 0.99 || !k.S) return;
			e.preventDefault();
			const [px, py] = posisi(e);
			zoomKe(k.zoom * Math.exp(-e.deltaY * 0.0015), px, py);
		};
		// Cubit dua jari (layar sentuh): zoom ke titik tengah kedua jari.
		const jari = new Map();
		let cubit = null;
		const jarakJari = () => {
			const [[x1, y1], [x2, y2]] = [...jari.values()];
			return [Math.hypot(x2 - x1, y2 - y1), (x1 + x2) / 2, (y1 + y2) / 2];
		};

		// Seret dengan klik kanan juga menggeser peta: menu konteks browser dimatikan di atas kanvas.
		const tolakMenu = (e) => e.preventDefault();
		cv.addEventListener("contextmenu", tolakMenu);
		cv.addEventListener("wheel", roda, { passive: false });
		cv.addEventListener("pointerdown", turun);
		cv.addEventListener("pointermove", gerak);
		cv.addEventListener("pointerup", naik);
		cv.addEventListener("pointercancel", naik);
		cv.addEventListener("pointerleave", keluar);
		return () => {
			cancelAnimationFrame(raf);
			ro.disconnect();
			io.disconnect();
			cv.removeEventListener("contextmenu", tolakMenu);
			cv.removeEventListener("wheel", roda);
			cv.removeEventListener("pointerdown", turun);
			cv.removeEventListener("pointermove", gerak);
			cv.removeEventListener("pointerup", naik);
			cv.removeEventListener("pointercancel", naik);
			cv.removeEventListener("pointerleave", keluar);
		};
	}, [daratan]);

	return (
		<div ref={wadah} className="relative w-full select-none" style={{ height }}>
			<canvas ref={kanvas} className="absolute inset-0 touch-none" style={{ cursor: "grab" }} />
			{overlay}

			{/* Aksi kartu busur fokus; posisi & opasitasnya diatur tiap frame oleh gambar(). */}
			{onAksi && aFokus && (
				<div ref={aksiRef} className="absolute left-0 top-0 z-20 flex gap-1" style={{ opacity: 0, pointerEvents: "none" }}>
					<button type="button" onClick={() => onAksi("intel", aFokus)} className="kali-ikon kali-baru !h-6 !w-auto px-2 text-[10.5px] font-semibold">
						intel &amp; riwayat ↓
					</button>
					{!aFokus.blocked && (
						<button
							type="button"
							onClick={() => onAksi("blokir", aFokus)}
							className="kali-ikon !h-6 !w-auto px-2 text-[10.5px] font-semibold !text-red-400 hover:!bg-red-500/15"
						>
							blokir 24 jam
						</button>
					)}
				</div>
			)}

			{datarAktif && (
				<button
					type="button"
					onClick={keluarDatar}
					className="kali-ikon kali-baru absolute left-3 top-3 z-30 !w-auto gap-1.5 px-2.5 text-[11px] font-semibold"
					title="Kembali ke globe (Esc)"
				>
					◀ kembali ke globe
				</button>
			)}

			{bebas && !datarIp && onTambahCatatan && (
				<button
					type="button"
					onClick={() => {
						const t = keadaan.current.fokus?.titik;
						if (t) onTambahCatatanRef.current?.({ lat: t.lat, lon: t.lon });
					}}
					className="kali-ikon kali-baru absolute left-3 top-12 z-30 !w-auto gap-1.5 px-2.5 text-[11px] font-semibold"
					title="Catat di titik bidikan"
				>
					📌 catat di bidikan
				</button>
			)}

			<div className="absolute bottom-3 right-3 z-20 flex gap-1">
				{/* Di peta datar batasnya sama dengan roda mouse (0,5–10×). */}
				<button type="button" onClick={() => setZoom((z) => Math.min(datarAktif ? 10 : 2.6, z * 1.25))} className="kali-ikon" title="Perbesar">+</button>
				<button type="button" onClick={() => setZoom((z) => Math.max(datarAktif ? 0.5 : 0.6, z / 1.25))} className="kali-ikon" title="Perkecil">−</button>
				<button
					type="button"
					onClick={() => {
						if (datarAktif) return keluarDatar();
						setZoom(1);
						keadaan.current.target = { lon: (server?.lon ?? 106.85) - 25, lat: 12 };
					}}
					className="kali-ikon"
					title={datarAktif ? "Kembali ke globe" : "Kembali ke server"}
				>
					⌂
				</button>
			</div>

			{tip && tip.x !== undefined && (
				<div
					className="pointer-events-none absolute z-10 min-w-[190px] max-w-[280px] rounded border border-[#334062] bg-[#0c111d]/95 px-2.5 py-2 text-[11px] leading-relaxed text-[#dde2ec]"
					style={{ left: Math.min(tip.x + 14, (wadah.current?.clientWidth || 300) - 290), top: Math.max(4, tip.y - 10) }}
				>
					{tip.jenis === "attacker" ? (
						<>
							<p className="font-bold text-[#f87171]">
{tip.data.blocked ? (tip.data.negara_diblokir && !tip.data.ip_diblokir ? "■ DITOLAK (negara diblokir)" : "■ DIBLOKIR") : "▲ PENYERANG"} · {tip.data.ip}
							</p>
							<p>{[tip.data.geo?.city, tip.data.geo?.country].filter(Boolean).join(", ") || "Lokasi tidak diketahui"}</p>
							{tip.wil && (tip.wil.kab || tip.wil.prov) && <p className="text-[#8590aa]">{[tip.wil.kab, tip.wil.prov].filter(Boolean).join(", ")}</p>}
							{siangMalam && <p className="text-[#8590aa]">{waktuSetempat(tip.data.lon)}</p>}
							{tip.data.geo?.asn && <p className="text-[#8590aa]">{String(tip.data.geo.asn).slice(0, 40)}</p>}
							<p className="text-[#8590aa]">
								{tip.data.geo?.isp || "-"}
								{tip.data.geo?.proxy && <span className="ml-1 rounded px-1 text-[9.5px] text-amber-300 ring-1 ring-amber-500/50">proxy/VPN</span>}
								{tip.data.geo?.hosting && <span className="ml-1 rounded px-1 text-[9.5px] text-amber-300 ring-1 ring-amber-500/50">hosting</span>}
							</p>
							<div className="my-1 flex h-1 overflow-hidden rounded-full bg-white/10">
								<div className="bg-red-500" style={{ width: `${((tip.data.critical || 0) / (tip.data.n || 1)) * 100}%` }} />
								<div className="bg-orange-500" style={{ width: `${((tip.data.high || 0) / (tip.data.n || 1)) * 100}%` }} />
								<div className="bg-amber-400" style={{ width: `${(Math.max(0, tip.data.n - (tip.data.critical || 0) - (tip.data.high || 0)) / (tip.data.n || 1)) * 100}%` }} />
							</div>
							<p>
								{tip.data.n} kejadian · {tip.data.critical || 0} kritis · {tip.data.high || 0} tinggi · skor {tip.data.score}
							</p>
							<p className="text-[#8590aa]">terakhir {waktuLalu(tip.data.last_seen)}</p>
							<p className="text-[#8590aa]">{(tip.data.types || []).slice(0, 4).join(", ")}</p>
							{(ipKampanye.get(tip.data.ip) || []).slice(0, 2).map((c) => (
								<p key={c.kunci} className="text-violet-300">◆ kampanye {c.jenis === "asn" ? c.label || c.kunci : c.kunci} · {c.jumlah_ip} IP</p>
							))}
							<p className="mt-1 text-[#8aa4ff]">klik untuk detail &amp; aksi →</p>
						</>
					) : tip.jenis === "asal" ? (
						<>
							<p className="font-bold text-[#f87171]">▲ ASAL SERANGAN · {tip.data.n} tembakan</p>
							<p>
								{Math.abs(tip.data.lat).toFixed(2)}°{tip.data.lat < 0 ? "S" : "N"} {Math.abs(tip.data.lon).toFixed(2)}°{tip.data.lon < 0 ? "W" : "E"}
							</p>
							<p className="mt-1 text-[#8aa4ff]">klik untuk zoom ke lokasi →</p>
						</>
					) : tip.jenis === "catatan" ? (
						<>
							<p className="font-bold text-amber-300">📌 CATATAN</p>
							<p className="line-clamp-4 whitespace-pre-wrap">{tip.data.teks}</p>
							<p className="text-[#8590aa]">
								{tip.data.dibuat_oleh || "-"} · {waktuLalu(tip.data.created_at)}
							</p>
							{tip.data.ip_address && <p className="text-[#8590aa]">IP {tip.data.ip_address}</p>}
							{tip.data.kampanye && <p className="text-violet-300">◆ kampanye {tip.data.kampanye}</p>}
							<p className="mt-1 text-[#8aa4ff]">klik untuk buka →</p>
						</>
					) : tip.jenis === "visitor" ? (
						<>
							<p className="font-bold text-[#6ee7b7]">● PENGUNJUNG · {tip.data.ip}</p>
							<p>{[tip.data.geo?.city, tip.data.geo?.country].filter(Boolean).join(", ")}</p>
							<p className="text-[#8590aa]">{tip.data.geo?.isp || "-"}</p>
							<p>{tip.data.count} request · {tip.data.errors} error</p>
						</>
					) : (
						<>
								<p className="font-bold text-[#22d3ee]">◆ {tip.data.label || "Server"}</p>
									{onServer && <p className="text-[#8aa4ff]">klik untuk melihat ke dalam DPMD →</p>}
								{cincinSasaran.length > 0 && (
									<>
										<p className="mt-1 text-[10px] text-[#8590aa]">serangan masuk menurut jenis</p>
										{cincinSasaran.slice(0, 6).map((c) => (
											<p key={c.nama}>
												<span className="mr-1 inline-block h-2 w-2 rounded-full" style={{ background: rgba(c.warna, 1) }} />
												{c.nama} · {Math.round((c.n / (cincinSasaran.reduce((t, x) => t + x.n, 0) || 1)) * 100)}%
											</p>
										))}
									</>
								)}
							</>
					)}
				</div>
			)}
		</div>
	);
});

export default HackerGlobe;
