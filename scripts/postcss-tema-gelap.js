/**
 * Tema gelap untuk SELURUH aplikasi tanpa menyunting halaman.
 *
 * Tiap warna di CSS jadi (termasuk hasil Tailwind) dibungkus variabel menurut PERANNYA:
 *   .bg-white   { background-color: var(--color-white) }  →  var(--gb-white, var(--color-white))
 *   .text-white { color: var(--color-white) }             →  tetap, teks putih tidak dibalik
 * Nilai --gb-* (latar), --gt-* (teks), --gl-* (garis) hanya didefinisikan di bawah
 * html[data-tema="gelap"], jadi tema terang persis seperti semula. Pada cetak (@media print)
 * dan di dalam .tema-asli variabelnya kosong, jadi warna aslinya yang terpakai.
 */

// ---------- warna: hex/rgb/oklch ⇄ OKLCH ----------
const keLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const keSrgb = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

function rgbKeOklch(r, g, b) {
	[r, g, b] = [r, g, b].map((v) => keLinear(v / 255));
	const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
	const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
	const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
	const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
	const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
	return { L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, C: Math.hypot(A, B), H: (Math.atan2(B, A) * 180) / Math.PI };
}

function oklchKeRgb({ L, C, H }) {
	const a = C * Math.cos((H * Math.PI) / 180);
	const b = C * Math.sin((H * Math.PI) / 180);
	const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
	const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
	const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
	return [
		4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
		-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
		-0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s,
	].map(keSrgb);
}

function keHex(w) {
	let { C } = w;
	let rgb = oklchKeRgb(w);
	// di luar gamut sRGB: turunkan chroma, bukan potong kanal, supaya ronanya tidak bergeser
	while (C > 0.004 && rgb.some((v) => v < -0.001 || v > 1.001)) rgb = oklchKeRgb({ ...w, C: (C -= 0.004) });
	return "#" + rgb.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, "0")).join("");
}

/** → { L, C, H, a } atau null bila bukan warna yang dikenal */
export function urai(teks) {
	const t = teks.trim().toLowerCase();
	if (t === "white") return { L: 1, C: 0, H: 0, a: 1 };
	if (t === "black") return { L: 0, C: 0, H: 0, a: 1 };
	let m = t.match(/^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/);
	if (m) {
		const h = m[1].length < 5 ? [...m[1]].map((x) => x + x).join("") : m[1];
		const n = h.match(/../g).map((x) => parseInt(x, 16));
		return { ...rgbKeOklch(n[0], n[1], n[2]), a: n.length > 3 ? n[3] / 255 : 1 };
	}
	m = t.match(/^(rgba?|oklch)\(([^()]+)\)$/);
	if (!m) return null;
	const n = m[2].split(/[\s,/]+/).filter(Boolean).map((x) => (x.endsWith("%") ? parseFloat(x) / 100 : parseFloat(x)));
	if (n.length < 3 || n.some(Number.isNaN)) return null;
	const a = n[3] ?? 1;
	if (m[1] === "oklch") return { L: n[0], C: n[1], H: n[2], a };
	return { ...rgbKeOklch(n[0], n[1], n[2]), a };
}

// ---------- aturan warna gelap ----------
const HUE = 262; // tinta kebiruan, searah navy logo DPMD
const KELUARGA_NETRAL = /^(white|black|(slate|gray|zinc|neutral|stone)-\d+)$/;
const netral = (nama, w) => (nama ? KELUARGA_NETRAL.test(nama) : w.C < 0.013 || (w.C < 0.03 && w.L < 0.93) || (w.L < 0.42 && w.C < 0.06));

/** Warna pengganti di tema gelap, atau null bila warna aslinya dipertahankan. */
export function gelapkan(peran, w, nama, sorot) {
	const n = netral(nama, w);
	const tinta = (L, C = 0.02) => ({ L, C, H: HUE });

	if (peran === "b") {
		if (w.a < 0.45 && w.L > 0.86) return null; // kaca putih tipis di atas bidang gelap
		if (n && w.L > 0.86) {
			if (sorot) return tinta(w.L > 0.96 ? 0.262 : 0.3, 0.024); // hover harus lebih terang dari kartu
			if (w.L > 0.995) return tinta(0.217);
			if (w.L > 0.975) return tinta(0.192);
			if (w.L > 0.945) return tinta(0.262, 0.022);
			if (w.L > 0.9) return tinta(0.315, 0.024);
			return tinta(0.385, 0.026);
		}
		if (w.L > 0.86 && w.C < 0.135) return { L: 0.25 + (0.985 - w.L) * 0.85, C: Math.min(0.07, Math.max(0.032, w.C * 1.1)), H: w.H };
		if (nama && n && w.L < 0.42 && w.L > 0.15) {
			if (w.a <= 0.12) return { L: 0.9, C: 0.01, H: HUE }; // selapis tipis gelap → selapis tipis terang
			if (w.a < 1) return null; // tirai modal
			return tinta(0.3 + Math.max(0, w.L - 0.2) * 0.55, 0.04);
		}
		return null;
	}

	if (peran === "t") {
		if (n) {
			if (w.L > 0.9) return null;
			if (w.L > 0.8) return tinta(0.7);
			if (w.L > 0.65) return tinta(0.655);
			return tinta(Math.min(0.965, 1.09 - 0.65 * w.L), 0.016);
		}
		if (w.L >= 0.68) return null;
		const biru = w.H > 230 && w.H < 320;
		return { L: Math.min(0.83, Math.max(0.74, 0.87 - 0.18 * w.L)), C: Math.min(biru ? 0.11 : 0.14, w.C), H: w.H };
	}

	// garis
	if (w.a < 0.45 && w.L > 0.86) return null;
	if (n && w.L > 0.995) return tinta(0.217);
	if (n && w.L > 0.84) return tinta(Math.min(0.39, 0.262 + (0.985 - w.L) * 0.75), 0.022);
	if (w.L > 0.84 && w.C < 0.135) return { L: 0.39, C: Math.min(0.065, Math.max(0.035, w.C)), H: w.H };
	if (/-300$/.test(nama) && !n) return { L: 0.5, C: Math.min(0.1, w.C), H: w.H };
	if (n && w.L > 0 && w.L < 0.25) return tinta(0.62);
	if (n && w.L > 0 && w.L < 0.42) return tinta(0.42, 0.03);
	return null;
}

const PERAN = [
	[/^(background(-color|-image)?|--tw-gradient-(from|via|to)|--tw-ring-offset-color)$/, "b"],
	[/^(color|fill|stroke|caret-color|text-decoration-color|-webkit-text-fill-color|--tw-prose-body)$/, "t"],
	[/^(border(-.*)?|outline(-color)?|--tw-ring-color|column-rule-color)$/, "l"],
];
const peranDari = (prop) => PERAN.find(([pola]) => pola.test(prop))?.[1];

// urutan penting: url() dilewati utuh; color-mix menyumbang alpha untuk token di dalamnya
const WARNA = /url\([^)]*\)|color-mix\(in \w+,\s*(?:var\(--color-([\w-]+)\)|(#[0-9a-f]{3,8}))\s*([\d.]+)%|var\(--color-([\w-]+)(?:,[^()]*)?\)|#[0-9a-f]{3,8}\b|(?:rgba?|oklch)\([^()]*\)|(?<![\w-])(?:white|black)(?![\w-])/gi;

// kali.css sudah gelap sejak awal; tema.css berisi warna gelap yang ditulis tangan
const LEWATI = /node_modules|[\\/](kali|tema)\.css/;

export default function temaGelap() {
	return {
		postcssPlugin: "tema-gelap",
		OnceExit(root, { Rule, AtRule }) {
			const berkas = root.source?.input?.file || "";
			if (LEWATI.test(berkas)) return;

			const token = new Map();
			root.walkDecls(/^--color-/, (d) => token.set(d.prop.slice(8), d.value));

			const gelap = new Map(); // --gb-white → #hex
			const pulau = new Map(); // .bg-amber-400 (latar cerah yang bertahan): teks gelap di dalamnya jangan dibalik

			const ganti = (peran, sorot, pseudo) => (cocok, mixNama, mixHex, persen, tokNama) => {
				if (/^url/i.test(cocok)) return cocok;
				const nama = mixNama || tokNama;
				const asli = mixHex || (nama ? token.get(nama) : cocok);
				const w = asli && urai(asli);
				if (!w) return cocok;
				const alpha = persen ? Number(persen) / 100 : w.a;
				if (pseudo && w.L > 0.995) return cocok; // kenop sakelar (after:bg-white) tetap putih
				const baru = gelapkan(peran, { ...w, a: alpha }, nama, sorot);
				if (!baru) return cocok;

				const penuh = persen ? mixHex || `var(--color-${nama})` : cocok;
				// sufiks: hasil bisa berbeda untuk sorot dan untuk lapisan transparan
				const kunci = `--g${peran}${sorot ? "h" : ""}${alpha <= 0.12 ? "a" : ""}-${(nama || asli).toLowerCase().replace(/[^\w]+/g, "_")}`;
				let hex = keHex(baru);
				if (!persen && w.a < 1) hex += Math.round(w.a * 255).toString(16).padStart(2, "0");
				gelap.set(kunci, hex);
				return cocok.replace(penuh, `var(${kunci}, ${penuh})`);
			};

			root.walkDecls((d) => {
				const peran = peranDari(d.prop);
				if (!peran || d.value.includes("--g")) return;
				let atas = d.parent;
				let pilih = "";
				for (; atas && atas.type !== "root"; atas = atas.parent) {
					if (atas.type === "atrule" && /keyframes$/.test(atas.name)) return;
					if (atas.type === "atrule" && atas.name === "media" && /print/.test(atas.params)) return;
					if (atas.type === "rule") pilih += atas.selector;
				}
				const sorot = peran === "b" && /:(hover|focus|active)/.test(pilih);
				const baru = d.value.replace(WARNA, ganti(peran, sorot, peran === "b" && /:(after|before)/.test(pilih)));
				if (baru !== d.value) d.value = baru;
				else if (peran === "b" && d.prop === "background-color" && /^\.[\w\\[\]#-]+$/.test(pilih)) {
					const nama = d.value.match(/^var\(--color-([\w-]+)\)$/)?.[1];
					const w = urai(nama ? token.get(nama) || "" : d.value);
					if (w && w.a === 1 && w.L > 0.74 && w.C > 0.08) pulau.set(pilih, true);
				}
			});

			if (!gelap.size) return;
			const layar = new AtRule({ name: "media", params: "screen" });
			const tambah = (selector, isi) => layar.append(new Rule({ selector, nodes: isi }));
			const deklarasi = (saring, nilai) => {
				const r = new Rule({ selector: "x" });
				for (const [k, v] of gelap) if (saring(k)) r.append({ prop: k, value: nilai ?? v });
				return r.nodes;
			};
			tambah('html[data-tema="gelap"]', deklarasi(() => true));
			tambah('html[data-tema="gelap"] :is(.tema-asli, .kali-ops, .kali-shell)', deklarasi(() => true, "initial"));
			if (pulau.size) tambah(`html[data-tema="gelap"] :is(${[...pulau.keys()].join(",")})`, deklarasi((k) => k.startsWith("--gt-"), "initial"));
			root.append(layar);
		},
	};
}
temaGelap.postcss = true;
