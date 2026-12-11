// Melukis tali tambang pilin, buhul, dan jumbainya di kanvas. Cahaya datang dari kiri atas.

import { TINGGI_JUMBAI as TINGGI } from "./fisika";

const SKALA = TINGGI / 48; // buhul & jumbai digambar pada tinggi 48
const SERAT = ["#8f6336", "#a97a45", "#c79a60", "#dcb67d", "#b88a52"];

/** Kurva halus lewat semua titik (Catmull-Rom), dikembalikan sebagai titik rapat. */
function haluskan(titik) {
	const hasil = [];
	for (let i = 0; i < titik.length - 1; i++) {
		const a = titik[Math.max(0, i - 1)];
		const b = titik[i];
		const c = titik[i + 1];
		const d = titik[Math.min(titik.length - 1, i + 2)];
		for (let s = 0; s < 6; s++) {
			const u = s / 6;
			const f = (k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u ** 3);
			hasil.push({ x: f("x"), y: f("y") });
		}
	}
	const u = titik[titik.length - 1];
	hasil.push({ x: u.x, y: u.y });
	return hasil;
}

const gradien = (ctx, x0, y0, x1, y1, ...warna) => {
	const g = ctx.createLinearGradient(x0, y0, x1, y1);
	warna.forEach((w, i) => g.addColorStop(i / (warna.length - 1), w));
	return g;
};

/** naik = berapa px tali sudah tergulung ke balik dudukan (0 = menggantung penuh). */
export function gambarTali(ctx, t, naik, sembunyi) {
	ctx.save();
	ctx.translate(0, -naik);
	const kurva = haluskan(t.titik);
	// melar = menipis dan pilinannya merenggang, seperti tambang sungguhan
	const regang = Math.max(0.9, t.panjang / t.panjangNormal);
	const tebal = 6.4 / Math.min(1.35, regang ** 0.35);

	const jejak = new Path2D();
	kurva.forEach((p, i) => (i ? jejak.lineTo(p.x, p.y) : jejak.moveTo(p.x, p.y)));
	ctx.lineCap = ctx.lineJoin = "round";
	ctx.save();
	ctx.shadowColor = "rgba(8, 12, 20, 0.38)";
	ctx.shadowBlur = 8;
	ctx.shadowOffsetX = 5;
	ctx.shadowOffsetY = 6;
	ctx.strokeStyle = "#5b3b1d";
	ctx.lineWidth = tebal;
	ctx.stroke(jejak);
	ctx.restore();

	// pilinan dihitung dari ujung bawah: saat melar jaraknya merenggang sedikit, sisanya seperti
	// terulur dari balik dudukan, jadi tidak ada pilinan yang muncul tiba-tiba di tengah tali
	let total = 0;
	const jarak = kurva.map((p, i) => (total += i ? Math.hypot(p.x - kurva[i - 1].x, p.y - kurva[i - 1].y) : 0));
	const pilin = 3.8 * Math.min(1.35, regang ** 0.35);
	const jumlah = Math.floor(total / pilin);
	const h = tebal / 2;
	ctx.lineWidth = 0.7;
	for (let n = jumlah, i = 1; n >= 0; n--) {
		const s = total - n * pilin;
		while (i < kurva.length - 1 && jarak[i] < s) i++;
		const a = kurva[i - 1];
		const b = kurva[i];
		const u = (s - jarak[i - 1]) / (jarak[i] - jarak[i - 1] || 1);
		ctx.save();
		ctx.translate(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u);
		ctx.rotate(Math.atan2(b.y - a.y, b.x - a.x));
		ctx.beginPath();
		ctx.ellipse(0, 0, h * 1.5, pilin * 0.56, 0.92, 0, Math.PI * 2);
		// sumbu y lokal menghadap kiri layar saat tali lurus: sisi itu yang terang
		ctx.fillStyle = gradien(ctx, 0, h, 0, -h, "#f2dcb0", "#d3a769", "#9a6d3c", "#6d4825");
		ctx.fill();
		ctx.strokeStyle = "rgba(66, 40, 16, 0.5)";
		ctx.stroke();
		// kilau serat di punggung pilinan
		ctx.beginPath();
		ctx.moveTo(-pilin * 0.15, h * 0.75);
		ctx.lineTo(pilin * 0.35, -h * 0.15);
		ctx.strokeStyle = "rgba(255, 240, 208, 0.45)";
		ctx.stroke();
		// bulu serat yang mencuat
		if (n % 3 === 1) {
			const sisi = n % 2 ? 1 : -1;
			ctx.beginPath();
			ctx.moveTo(0, sisi * h * 0.9);
			ctx.quadraticCurveTo(2, sisi * (h + 1.6), 4 + (n % 5), sisi * (h + 2.4));
			ctx.strokeStyle = "rgba(190, 146, 92, 0.65)";
			ctx.stroke();
		}
		ctx.restore();
	}

	gambarJumbai(ctx, t);
	ctx.restore();

	// dudukan kuningan di tepi atas, sekaligus tombol gulung/ulur
	ctx.save();
	ctx.translate(t.jangkarX, 0);
	ctx.shadowColor = "rgba(8, 12, 20, 0.3)";
	ctx.shadowBlur = 5;
	ctx.shadowOffsetY = 3;
	ctx.fillStyle = gradien(ctx, -14, 0, 14, 0, "#8d7020", "#f6e2a0", "#c6a73d", "#775d15");
	ctx.beginPath();
	ctx.roundRect(-15, -8, 30, 21, 6);
	ctx.fill();
	ctx.shadowColor = "transparent";
	ctx.beginPath();
	const ujungPanah = sembunyi ? 8.5 : 4;
	ctx.moveTo(-4, 12.5 - ujungPanah);
	ctx.lineTo(0, ujungPanah);
	ctx.lineTo(4, 12.5 - ujungPanah);
	ctx.strokeStyle = "rgba(62, 44, 6, 0.85)";
	ctx.lineWidth = 1.7;
	ctx.stroke();
	ctx.restore();
}

function gambarJumbai(ctx, t) {
	const ujung = t.titik[t.titik.length - 1];
	ctx.save();
	ctx.translate(ujung.x, ujung.y);
	ctx.rotate(-t.sudut);
	ctx.scale(SKALA, SKALA);
	ctx.lineCap = "round";

	// jumbai: helai belakang dulu (gelap), lalu depan (terang). Melebar saat bergerak cepat.
	const mekar = 1 + Math.min(0.7, Math.abs(t.vSudut) * 0.09 + Math.abs(t.vPanjang) * 0.0008);
	const geser = Math.max(-9, Math.min(9, -t.vSudut * 1.6));
	for (let lapis = 0; lapis < 2; lapis++) {
		const n = lapis ? 13 : 16;
		for (let i = 0; i < n; i++) {
			const u = (i / (n - 1)) * 2 - 1;
			const acak = Math.sin(i * 12.9 + lapis * 4.1);
			const bawah = 46 - u * u * 5 + acak * 2.6;
			ctx.beginPath();
			ctx.moveTo(u * 4.6, 21);
			ctx.bezierCurveTo(u * 8.2 * mekar, 27, u * 8.6 * mekar + geser * 0.35, 36, u * 9.6 * mekar + geser + acak, bawah);
			ctx.lineWidth = lapis ? 1.15 : 1.7;
			ctx.strokeStyle = lapis ? SERAT[(i * 3 + 2) % 5] : "#6e4a27";
			ctx.stroke();
		}
	}

	// buhul: tiga lilitan
	ctx.shadowColor = "rgba(8, 12, 20, 0.35)";
	ctx.shadowBlur = 5;
	ctx.shadowOffsetX = 2;
	ctx.shadowOffsetY = 3;
	const kulit = gradien(ctx, -9, 0, 9, 0, "#b98a50", "#f2dcb0", "#cfa166", "#8f6336", "#5e3d1e");
	for (const i of [0, 2, 1]) {
		ctx.beginPath();
		ctx.ellipse(0, 2 + i * 5.4, i === 1 ? 9 : 7.8, 3.9, -0.2, 0, Math.PI * 2);
		ctx.fillStyle = kulit;
		ctx.fill();
		ctx.shadowColor = "transparent";
		ctx.lineWidth = 0.8;
		ctx.strokeStyle = "rgba(66, 40, 16, 0.6)";
		ctx.stroke();
		for (let k = -2; k <= 2; k++) {
			ctx.beginPath();
			ctx.moveTo(k * 3.2 - 1.4, 4 + i * 5.4 - k * 0.6);
			ctx.lineTo(k * 3.2 + 1.2, 0.4 + i * 5.4 - k * 0.6);
			ctx.strokeStyle = "rgba(82, 52, 22, 0.35)";
			ctx.stroke();
		}
	}

	// pengikat emas
	ctx.fillStyle = gradien(ctx, -6, 0, 6, 0, "#8d7020", "#f6e2a0", "#c6a73d", "#775d15");
	ctx.beginPath();
	ctx.roundRect(-6, 17.4, 12, 5.2, 2);
	ctx.fill();
	ctx.strokeStyle = "rgba(70, 52, 8, 0.45)";
	ctx.beginPath();
	ctx.moveTo(-6, 20);
	ctx.lineTo(6, 20);
	ctx.stroke();
	ctx.restore();
}
