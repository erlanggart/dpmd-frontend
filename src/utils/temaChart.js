// Chart.js menggambar di kanvas, jadi CSS tema gelap tidak menjangkaunya. Warna data dibiarkan;
// yang disesuaikan hanya teks gelap, garis pemisah putih, dan kotak keterangan putih.
// Dimuat oleh utils/tema.js hanya saat tema gelap pernah dipakai.
import { Chart } from "chart.js";

const gelap = () => document.documentElement.dataset.tema === "gelap";
// ctx.fillStyle selalu berbentuk #rrggbb atau rgba(r, g, b, a)
const teksGelap = (w) => (w[0] === "#" ? w.match(/[0-9a-f]{2}/gi).map((x) => parseInt(x, 16)) : w.match(/\d+/g).slice(0, 3).map(Number)).every((x) => x < 150);
const putih = (w) => /^(#ffffff|rgba\(255, 255, 255, 0\.9\d*\))$/i.test(w);

const bungkus = (ctx, metode, sifat, pengganti) => {
	const asli = ctx[metode];
	ctx[metode] = function (...argumen) {
		const semula = this[sifat];
		const baru = gelap() && typeof semula === "string" ? pengganti(semula) : null;
		if (baru) this[sifat] = baru;
		asli.apply(this, argumen);
		if (baru) this[sifat] = semula;
	};
};

const sudah = new WeakSet();
Chart.register({
	id: "temaGelap",
	beforeDraw({ ctx }) {
		if (sudah.has(ctx)) return;
		sudah.add(ctx);
		bungkus(ctx, "fillText", "fillStyle", (w) => teksGelap(w) && "#aab3c2");
		bungkus(ctx, "fill", "fillStyle", (w) => putih(w) && "#1f252f");
		bungkus(ctx, "stroke", "strokeStyle", (w) => (putih(w) ? "#151a23" : /^rgba\(0, 0, 0, 0\./.test(w) && "rgba(255, 255, 255, 0.08)"));
	},
});

export const gambarUlangChart = () => Object.values(Chart.instances).forEach((c) => c.update("none"));
