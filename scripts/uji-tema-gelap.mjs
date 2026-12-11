// Uji kecil plugin tema gelap: node scripts/uji-tema-gelap.mjs
import assert from "node:assert";
import postcss from "postcss";
import temaGelap from "./postcss-tema-gelap.js";

const css = `:root{--color-white:#fff;--color-slate-900:oklch(20.8% .042 265.755);--color-amber-400:oklch(82.8% .189 84.429)}
.bg-white{background-color:var(--color-white)}
.text-white{color:var(--color-white)}
.kaca{background-color:color-mix(in oklab,var(--color-white) 10%,transparent)}
.after\\:bg-white:after{background-color:var(--color-white)}
.text-slate-900{color:var(--color-slate-900)}
.bg-amber-400{background-color:var(--color-amber-400)}
.ikon{background:url("data:image/svg+xml,#fff")}
@media print{.cetak{color:#000}}`;
const jadi = postcss([temaGelap()]).process(css, { from: undefined }).css;
const ada = (s) => assert(jadi.includes(s), `harus ada: ${s}\n${jadi}`);

ada(".bg-white{background-color:var(--gb-white, var(--color-white))}"); // latar dibalik, warna asli jadi cadangan
ada(".text-white{color:var(--color-white)}"); // teks putih dipertahankan
ada("var(--color-white) 10%,transparent)}"); // kaca putih tipis dipertahankan
ada(":after{background-color:var(--color-white)}"); // kenop sakelar tetap putih
ada('url("data:image/svg+xml,#fff")'); // isi url() tidak disentuh
ada(".cetak{color:#000}"); // cetak tidak ikut gelap
ada('@media screen'); // nilai gelap hanya untuk layar
assert.match(jadi, /:is\(\.bg-amber-400\)\s*\{[^}]*--gt-slate_900:\s*initial/); // teks gelap di atas kuning tetap gelap
const terang = (hex) => parseInt(hex.slice(1, 3), 16);
assert(terang(jadi.match(/--gb-white:\s*(#\w{6})/)[1]) < 40 && terang(jadi.match(/--gt-slate_900:\s*(#\w{6})/)[1]) > 200);
console.log("tema gelap: lolos");
