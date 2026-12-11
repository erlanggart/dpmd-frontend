// Tali tambang: rantai titik (integrasi Verlet) yang digantung di tepi atas layar.
// Koordinat = piksel layar. Panjangnya pegas tersendiri, jadi tali bisa melar saat ditarik
// lalu memantul saat dilepas, sementara lekuk dan ayunannya datang dari rantai titik.

const JUMLAH = 13;
const DT = 1 / 120;
const GRAVITASI = 2600; // px/dtk²
const REDAM = 0.989; // gesekan udara per langkah
const MELAR_MAKS = 100;

export const TINGGI_JUMBAI = 36; // buhul + jumbai di bawah ujung tali
export const LANGKAH = DT;

export function buatTali(x, panjang) {
	// mulai tergulung di atas: tali jatuh dan berayun saat pertama muncul
	const awal = panjang * 0.2;
	return {
		jangkarX: x, tujuanX: x, vJangkar: 0,
		panjang: awal, vPanjang: 0, panjangNormal: panjang,
		tarik: null, // {x, y} tujuan ujung tali saat dipegang
		sudut: 0, vSudut: 0, // arah jumbai, 0 = lurus ke bawah
		titik: Array.from({ length: JUMLAH }, (_, i) => {
			const y = (awal * i) / (JUMLAH - 1);
			return { x: x + i * 1.6, y, px: x + i * 1.6, py: y };
		}),
	};
}

/** Makin jauh ditarik makin berat, tidak pernah lewat MELAR_MAKS. */
const melar = (jarak) => MELAR_MAKS * (1 - Math.exp((-jarak * 0.62) / MELAR_MAKS));

const sudutUjung = ({ titik }) => Math.atan2(titik[JUMLAH - 1].x - titik[JUMLAH - 4].x, titik[JUMLAH - 1].y - titik[JUMLAH - 4].y);

export function langkah(t) {
	const { titik } = t;
	const ujung = titik[JUMLAH - 1];

	t.vJangkar += ((t.tujuanX - t.jangkarX) * 30 - t.vJangkar * 10) * DT;
	t.jangkarX += t.vJangkar * DT;

	let pegang = null;
	if (t.tarik) {
		const dx = t.tarik.x - t.jangkarX;
		const dy = Math.max(6, t.tarik.y);
		const jarak = Math.hypot(dx, dy);
		t.panjang = t.panjangNormal + (jarak > t.panjangNormal ? melar(jarak - t.panjangNormal) : 0);
		t.vPanjang = 0;
		const r = Math.min(1, t.panjang / jarak);
		pegang = { x: t.jangkarX + dx * r, y: dy * r };
	} else {
		t.vPanjang += ((t.panjangNormal - t.panjang) * 300 - t.vPanjang * 9) * DT;
		t.panjang += t.vPanjang * DT;
		// tali hanya bisa mengerut sedikit; sisanya jadi kendur dan melenting ke atas
		const pendek = t.panjangNormal * 0.85;
		if (t.panjang < pendek && t.vPanjang < 0) {
			t.vPanjang *= -0.25;
			if (t.panjang > pendek * 0.9) t.panjang = pendek;
		}
	}

	for (let i = 1; i < JUMLAH; i++) {
		const p = titik[i];
		const vx = (p.x - p.px) * REDAM;
		const vy = (p.y - p.py) * REDAM;
		p.px = p.x;
		p.py = p.y;
		p.x += vx;
		p.y += vy + GRAVITASI * DT * DT;
	}
	titik[0].x = titik[0].px = t.jangkarX;
	titik[0].y = 0;
	if (pegang) Object.assign(ujung, pegang);

	// bobot balik: jangkar dan ujung yang dipegang tidak bergerak; jumbai lebih berat dari tali
	const bobot = (i) => (i === 0 ? 0 : i === JUMLAH - 1 ? (pegang ? 0 : 0.35) : 1);
	const ruas = t.panjang / (JUMLAH - 1);
	const jaga = (i, j, jarak, kuat, hanyaMendorong) => {
		const a = titik[i];
		const b = titik[j];
		const dx = b.x - a.x;
		const dy = b.y - a.y;
		const d = Math.hypot(dx, dy) || 0.001;
		const total = bobot(i) + bobot(j);
		if (!total || (hanyaMendorong && d >= jarak)) return;
		const k = (((d - jarak) / d) * kuat) / total;
		a.x += dx * k * bobot(i);
		a.y += dy * k * bobot(i);
		b.x -= dx * k * bobot(j);
		b.y -= dy * k * bobot(j);
	};
	for (let n = 0; n < 18; n++) {
		for (let i = 0; i < JUMLAH - 1; i++) jaga(i, i + 1, ruas, 1);
		// tambang itu kaku: tidak bisa terlipat tajam seperti benang
		for (let i = 0; i < JUMLAH - 2; i++) jaga(i, i + 2, ruas * 1.8, 0.18, true);
	}

	// melenting ke atas: tertahan langit-langit (tepi layar), bukan hilang ke luar layar
	for (let i = 1; i < JUMLAH; i++) {
		const p = titik[i];
		const batas = Math.min(10, i * 2);
		if (p.y < batas) {
			p.y = batas;
			p.py = batas + Math.min(0, p.py - batas) * 0.3;
		}
	}

	// jumbai mengikuti arah tali sedikit terlambat
	t.vSudut += ((sudutUjung(t) - t.sudut) * 170 - t.vSudut * 10) * DT;
	t.sudut += t.vSudut * DT;
}

export const diam = (t) =>
	!t.tarik &&
	Math.abs(t.panjang - t.panjangNormal) < 0.05 &&
	Math.abs(t.vPanjang) < 0.5 &&
	Math.abs(t.tujuanX - t.jangkarX) < 0.1 &&
	// di puncak ayunan kecepatannya juga nol, jadi posisinya ikut diperiksa
	Math.abs(t.titik[JUMLAH - 1].x - t.jangkarX) < 0.4 &&
	Math.abs(t.sudut) < 0.02 &&
	t.titik.every((p) => Math.abs(p.x - p.px) + Math.abs(p.y - p.py) < 0.012);
