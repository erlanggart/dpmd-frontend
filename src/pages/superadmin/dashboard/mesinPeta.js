// Maket Kabupaten Bogor: 40 kecamatan sebagai kepingan tebal di kanvas 2D.
// Proyeksinya sejajar, jadi satu kepingan = satu Path2D + matriks affine; tebalnya dilukis
// sebagai lapisan yang digeser ke atas. Tidak butuh WebGL, dan berhenti total saat diam.
import { pusatPoli } from "../../../components/landingpage/petaWilayah";
import { KANTOR, norm } from "./hitung";

const TEBAL = 13; // px
const LAPIS = 1.5; // px antar-lapisan sisi
const PUTAR = -0.13; // radian
const GEPENG = 0.7;
const MUNCUL = 0.8; // detik tiap kepingan menjulang dari tanah
const INTRO = 2; // detik kamera miring dari tampak atas ke maket 3D
const PEGAS = 150;
const REDAM = 11;
const KECIL = 12; // pengecilan kanvas bayangan
const LAJU_OMBAK = 62; // satuan peta per detik

const proyeksi = ([lat, lng]) => [(lng - 106.82) * 99.35, (-6.55 - lat) * 100];

const halus = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
// sedikit melampaui lalu kembali: kepingan "menghentak" naik
const lenting = (t) => 1 + 2.3 * (t - 1) ** 3 + 1.3 * (t - 1) ** 2;

const campur = (a, b, t) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(" ")})`;
const PALET = {
	terang: { atas: [29, 64, 118], atas2: [45, 88, 152], sisi: [14, 34, 66], emas: [233, 178, 60], sisiEmas: [150, 104, 22], sorot: [86, 138, 214], emas2: [244, 203, 110], garis: "rgb(255 255 255 / 0.22)", bayang: 0.3 },
	gelap: { atas: [40, 68, 112], atas2: [54, 88, 140], sisi: [14, 22, 36], emas: [226, 172, 62], sisiEmas: [122, 86, 20], sorot: [98, 148, 220], emas2: [238, 194, 100], garis: "rgb(255 255 255 / 0.16)", bayang: 0.7 },
};

function bangunKeping(geo) {
	return geo.kecamatan.map((k, i) => {
		const bentuk = new Path2D();
		for (const poli of k.poli) for (const cincin of poli) {
			cincin.forEach(([lng, lat], j) => bentuk[j ? "lineTo" : "moveTo"](...proyeksi([lat, lng])));
			bentuk.closePath();
		}
		const [x, y] = pusatPoli(k.poli, proyeksi);
		return {
			kunci: norm(k.nama), nama: k.nama, desa: geo.desa.filter((d) => norm(d.kec) === norm(k.nama)).length,
			bentuk, x, y, corak: ((i * 37) % 40) / 40,
			z: 0, v: 0, dasar: 0, nyala: 0, sorot: 0, alfa: 0, t: 0, tebal: 0, kilau: 0, tunda: 0,
		};
	});
}

/**
 * @param saatLukis (posisi: kunci => [x, y]) dipanggil tiap bingkai untuk menaruh penanda DOM.
 */
export function buatMesin({ kanvas, geo, tenang, gelap, saatLukis }) {
	const ctx = kanvas.getContext("2d");
	const gelapan = document.createElement("canvas").getContext("2d");
	const keping = bangunKeping(geo);
	const menurutKunci = new Map(keping.map((p) => [p.kunci, p]));
	const pusat = menurutKunci.get(KANTOR);
	const ombak = [];
	let palet = gelap ? PALET.gelap : PALET.terang;
	let lebar = 0, tinggi = 0, rapat = 1, skala = 1;
	let putar = PUTAR, putarTuju = PUTAR, gepeng = GEPENG, gepengTuju = GEPENG;
	let sorot = null, bingkai = 0, sebelum = 0, jam = 0, kamera = tenang ? 1 : 0;

	let kotak = [Infinity, Infinity, -Infinity, -Infinity];
	for (const k of geo.kecamatan) for (const poli of k.poli) for (const [lng, lat] of poli[0]) {
		const [x, y] = proyeksi([lat, lng]);
		kotak = [Math.min(kotak[0], x), Math.min(kotak[1], y), Math.max(kotak[2], x), Math.max(kotak[3], y)];
	}
	const tengah = [(kotak[0] + kotak[2]) / 2, (kotak[1] + kotak[3]) / 2];

	for (const p of keping) {
		p.jarak = Math.hypot(p.x - pusat.x, p.y - pusat.y);
		// pembukaan: gelombang dari Cibinong, kepingan menjulang dari tanah (tidak jatuh)
		if (tenang) Object.assign(p, { t: 1, alfa: 1, tebal: TEBAL });
		else p.tunda = 0.25 + p.jarak * 0.011 + p.corak * 0.08;
	}
	let pembukaan = !tenang;

	/* matriks peta -> layar pada ketinggian z */
	// selama pembukaan kamera berangkat dari tampak atas (gepeng 1, tebal tak terlihat) yang sedikit jauh
	const matriks = (z, dpr) => {
		const lepas = 1 - kamera;
		const g = Math.min(1, gepeng + lepas * (1 - GEPENG));
		const angkat = Math.sqrt(1 - g * g) / Math.sqrt(1 - GEPENG * GEPENG);
		const sk = skala * (0.82 + 0.18 * kamera);
		const c = Math.cos(putar + lepas * 0.35) * sk, s = Math.sin(putar + lepas * 0.35) * sk;
		const [tx, ty] = tengah;
		return [c, s * g, -s, c * g, lebar / 2 - (c * tx - s * ty), tinggi * 0.53 - g * (s * tx + c * ty) - z * angkat].map((v) => v * dpr);
	};
	const posisi = (kunci) => {
		const p = menurutKunci.get(kunci);
		if (!p) return null;
		const [a, b, c, d, e, f] = matriks(p.z + p.tebal, 1);
		return [a * p.x + c * p.y + e, b * p.x + d * p.y + f];
	};

	const isi = (p, z, warna) => {
		ctx.setTransform(...matriks(z, rapat));
		ctx.fillStyle = warna;
		ctx.fill(p.bentuk, "evenodd");
	};
	const sisi = (p) => {
		const warna = campur(palet.sisi, palet.sisiEmas, p.nyala);
		for (let h = 0; h < p.tebal; h += LAPIS) isi(p, p.z + h, warna);
	};
	const muka = (p) => {
		const seling = (a, b) => a.map((v, i) => v + (b[i] - v) * p.corak);
		const dasar = seling(palet.atas, palet.atas2);
		const terang = dasar.map((v, i) => v + (palet.sorot[i] - v) * p.sorot);
		const emas = seling(palet.emas, palet.emas2);
		const warna = terang.map((v, i) => v + (emas[i] - v) * p.nyala);
		isi(p, p.z + p.tebal, campur(warna, [255, 255, 255], p.kilau * 0.6));
		ctx.strokeStyle = palet.garis;
		ctx.lineWidth = 0.9 / skala;
		ctx.stroke(p.bentuk);
	};

	const lukis = () => {
		ctx.setTransform(1, 0, 0, 1, 0, 0);
		ctx.clearRect(0, 0, kanvas.width, kanvas.height);
		const urut = keping.filter((p) => p.alfa > 0).sort((p, q) => Math.sin(putar) * (p.x - q.x) + Math.cos(putar) * (p.y - q.y));
		const rata = urut.filter((p) => p.z < 0.6 && p.t >= 1);
		const naik = urut.filter((p) => p.z >= 0.6 || p.t < 1);

		// bayangan tanah: digambar sangat kecil lalu dibesarkan, jadi buram tanpa filter blur
		gelapan.setTransform(1, 0, 0, 1, 0, 0);
		gelapan.clearRect(0, 0, gelapan.canvas.width, gelapan.canvas.height);
		gelapan.setTransform(...matriks(-22, 1 / KECIL));
		gelapan.fillStyle = "rgb(6 16 34)";
		for (const p of urut) if (p.t >= 1) gelapan.fill(p.bentuk, "evenodd");
		ctx.globalAlpha = palet.bayang;
		ctx.drawImage(gelapan.canvas, 0, 0, kanvas.width, kanvas.height);
		ctx.globalAlpha = 1;
		rata.forEach(sisi);
		rata.forEach(muka);
		for (const p of naik) {
			ctx.globalAlpha = Math.max(0.1, 0.5 - p.z / 400) * p.alfa;
			isi(p, 0, "rgb(6 14 28)");
			ctx.globalAlpha = p.alfa;
			sisi(p);
			muka(p);
			ctx.globalAlpha = 1;
		}
		// muka gelombang pembukaan: cincin cahaya yang membuka maket dari Cibinong
		const muka0 = (jam - 0.25) / 0.011;
		if (pembukaan && muka0 > 0 && muka0 < 110) {
			ctx.setTransform(...matriks(TEBAL, rapat));
			for (const [lebarGaris, kuat] of [[9, 0.12], [2.2, 0.85]]) {
				ctx.beginPath();
				ctx.arc(pusat.x, pusat.y, muka0, 0, Math.PI * 2);
				ctx.strokeStyle = `rgb(${palet.emas2.join(" ")} / ${kuat * (1 - muka0 / 110)})`;
				ctx.lineWidth = lebarGaris / skala;
				ctx.stroke();
			}
		}
		for (const o of ombak) {
			if (!o.cincin || o.r <= 0) continue;
			ctx.setTransform(...matriks(TEBAL, rapat));
			ctx.beginPath();
			ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2);
			ctx.strokeStyle = `rgb(${palet.emas.join(" ")} / ${Math.max(0, 0.9 - o.r / 30)})`;
			ctx.lineWidth = 2 / skala;
			ctx.stroke();
		}
		saatLukis(posisi);
	};

	const gerak = (dt) => {
		jam += dt;
		let diam = true;
		if (kamera < 1) {
			kamera = halus(Math.min(1, jam / INTRO));
			diam = false;
		}
		putar += (putarTuju - putar) * (1 - Math.exp(-dt * 7));
		gepeng += (gepengTuju - gepeng) * (1 - Math.exp(-dt * 7));
		if (Math.abs(putarTuju - putar) > 0.0006 || Math.abs(gepengTuju - gepeng) > 0.0006) diam = false;

		for (const o of ombak) {
			o.r += LAJU_OMBAK * dt;
			for (const p of keping) {
				if (o.kena.has(p) || p.t < 1) continue;
				const jarak = Math.hypot(p.x - o.x, p.y - o.y);
				if (jarak > o.r) continue;
				o.kena.add(p);
				p.v += o.kuat * Math.exp(-jarak / o.jangkau);
			}
		}
		for (let i = ombak.length; i--; ) if (ombak[i].r > 95) ombak.splice(i, 1);
		if (ombak.length) diam = false;

		for (const p of keping) {
			if (p.t < 1) {
				diam = false;
				p.t = Math.min(1, Math.max(0, (jam - p.tunda) / MUNCUL));
				p.alfa = Math.min(1, p.t * 3);
				p.tebal = TEBAL * lenting(p.t);
				p.kilau = p.t > 0 ? (1 - p.t) ** 2 : 0; // kilat saat menjulang, lalu meredup ke warnanya
				p.nyala = p.dasar ? 1 : 0; // kecamatan yang online langsung muncul keemasan
				continue;
			}
			const tuju = p.dasar + p.sorot * 12;
			p.v += (PEGAS * (tuju - p.z) - REDAM * p.v) * dt;
			p.z += p.v * dt;
			if (p.z < 0) { p.z = 0; p.v *= -0.3; }
			const nyala = p.dasar ? 1 : 0;
			const sorotTuju = p === sorot ? 1 : 0;
			p.nyala += (nyala - p.nyala) * (1 - Math.exp(-dt * 6));
			p.sorot += (sorotTuju - p.sorot) * (1 - Math.exp(-dt * 14));
			if (Math.abs(p.v) > 0.6 || Math.abs(tuju - p.z) > 0.15 || Math.abs(nyala - p.nyala) > 0.01 || Math.abs(sorotTuju - p.sorot) > 0.01) diam = false;
		}
		if (pembukaan && kamera >= 1 && keping.every((p) => p.t >= 1)) {
			pembukaan = false;
			tambahOmbak(pusat, 160, 60, true);
			diam = false;
		}
		return diam;
	};

	const putaran = (kini) => {
		// cap waktu rAF bisa sedikit lebih awal dari performance.now() di bangun(): jangan sampai dt negatif
		const dt = Math.min(0.033, Math.max(0, (kini - sebelum) / 1000));
		sebelum = kini;
		// dinolkan dulu: bila satu bingkai melempar galat, bangun() berikutnya tetap bisa menyalakan ulang
		bingkai = 0;
		const diam = gerak(dt);
		lukis();
		if (!diam) bingkai = requestAnimationFrame(putaran);
	};
	const bangun = () => {
		if (bingkai || !lebar) return;
		sebelum = performance.now();
		bingkai = requestAnimationFrame(putaran);
	};
	function tambahOmbak(p, kuat, jangkau, cincin) {
		if (!tenang) ombak.push({ x: p.x, y: p.y, r: 0, kuat, jangkau, cincin, kena: new Set() });
	}

	const ukur = () => {
		const r = kanvas.getBoundingClientRect();
		lebar = r.width;
		tinggi = r.height;
		rapat = Math.min(2, window.devicePixelRatio || 1);
		kanvas.width = Math.round(lebar * rapat);
		kanvas.height = Math.round(tinggi * rapat);
		// kanvas 0 px membuat drawImage melempar galat
		gelapan.canvas.width = Math.max(1, Math.ceil(lebar / KECIL));
		gelapan.canvas.height = Math.max(1, Math.ceil(tinggi / KECIL));
		const w = kotak[2] - kotak[0], h = kotak[3] - kotak[1];
		skala = Math.min(lebar / (w * 1.06 + h * 0.13), (tinggi - 40) / ((h + w * 0.13) * GEPENG));
		bangun();
	};
	const pengamat = new ResizeObserver(ukur);
	pengamat.observe(kanvas);
	ukur();

	return {
		info: (kunci) => menurutKunci.get(kunci),
		aturTema: (g) => { palet = g ? PALET.gelap : PALET.terang; bangun(); },
		aturOnline: (kelompok) => {
			for (const p of keping) p.dasar = kelompok.has(p.kunci) ? 9 : 0;
			bangun();
		},
		aturSorot: (kunci) => { sorot = kunci ? menurutKunci.get(kunci) : null; bangun(); },
		/* kepingan di titik kanvas (px CSS), yang paling depan lebih dulu */
		cari: (x, y) => {
			const urut = [...keping].sort((p, q) => Math.sin(putar) * (q.x - p.x) + Math.cos(putar) * (q.y - p.y));
			return urut.find((p) => {
				ctx.setTransform(...matriks(p.z + TEBAL, rapat));
				return ctx.isPointInPath(p.bentuk, x * rapat, y * rapat, "evenodd");
			})?.kunci ?? null;
		},
		/* mx, my: posisi kursor -1..1; seret: putaran tambahan dalam radian */
		arahkan: (mx, my, seret = 0) => {
			if (tenang) return;
			putarTuju = PUTAR + mx * 0.05 + Math.max(-0.6, Math.min(0.6, seret));
			gepengTuju = GEPENG - my * 0.05;
			bangun();
		},
		/* seseorang di kecamatan ini baru saja melakukan sesuatu */
		getar: (kunci) => {
			const p = menurutKunci.get(kunci);
			if (p && !tenang) { tambahOmbak(p, 300, 9, true); bangun(); }
		},
		segarkan: () => { tambahOmbak(pusat, 70, 80, false); bangun(); },
		hancurkan: () => { cancelAnimationFrame(bingkai); pengamat.disconnect(); },
	};
}
