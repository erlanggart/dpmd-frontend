// Tema terang/gelap untuk seluruh aplikasi. Satu-satunya sumber keadaan: atribut
// html[data-tema="gelap"], dipasang skrip kecil di index.html sebelum halaman tergambar.
// Warna gelapnya dibuat otomatis oleh scripts/postcss-tema-gelap.js.
import { useSyncExternalStore } from "react";

const KUNCI = "dpmd-tema";
const akar = document.documentElement;
const pendengar = new Set();
const gelapSekarang = () => akar.dataset.tema === "gelap";

let chartDipakai = false;
const sesuaikanChart = () => {
	if (!gelapSekarang() && !chartDipakai) return;
	chartDipakai = true;
	import("./temaChart").then((m) => m.gambarUlangChart()).catch(() => {});
};

const terapkan = (gelap) => {
	if (gelap) akar.dataset.tema = "gelap";
	else delete akar.dataset.tema;
	pendengar.forEach((fn) => fn());
	sesuaikanChart();
};

/** Balik tema; tema baru menyingkap melingkar dari titik (x, y) di layar. */
export const gantiTema = (x, y) => {
	const gelap = !gelapSekarang();
	try {
		localStorage.setItem(KUNCI, gelap ? "gelap" : "terang");
	} catch {
		/* mode privat: cukup di memori */
	}
	if (!document.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) return terapkan(gelap);

	const jari = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
	akar.classList.add("ganti-tema");
	const transisi = document.startViewTransition(() => terapkan(gelap));
	transisi.ready
		.then(() =>
			akar.animate(
				{ clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${jari}px at ${x}px ${y}px)`] },
				{ duration: 620, easing: "cubic-bezier(0.65, 0, 0.2, 1)", pseudoElement: "::view-transition-new(root)" },
			),
		)
		.catch(() => {});
	transisi.finished.finally(() => akar.classList.remove("ganti-tema"));
};

// tab lain ikut berganti
window.addEventListener("storage", (e) => e.key === KUNCI && terapkan(e.newValue === "gelap"));

export const useTemaGelap = () =>
	useSyncExternalStore((fn) => {
		pendengar.add(fn);
		return () => pendengar.delete(fn);
	}, gelapSekarang);

sesuaikanChart();
