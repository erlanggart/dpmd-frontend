import assert from "node:assert/strict";
import { kelompokkanOnline, menitWib, susunTitik } from "../src/pages/superadmin/dashboard/hitung.js";

const k = kelompokkanOnline([{ id: 1, kecamatan: { nama: "Gunung Putri" } }, { id: 2, kecamatan: null }, { id: 3, kecamatan: { nama: "GUNUNGPUTRI" } }]);
assert.deepEqual(k.get("gunungputri").map((u) => u.id), [1, 3]);
assert.deepEqual(k.get("cibinong").map((u) => u.id), [2]);

assert.equal(menitWib("1970-01-01T00:30:00.000Z"), 450); // 07.30 WIB
assert.equal(menitWib("1970-01-01T23:00:00.000Z"), 360); // lewat tengah malam UTC = 06.00 WIB
assert.equal(menitWib(null), null);

const area = { lebar: 400, tinggi: 120, dari: 360, sampai: 720 };
const padat = susunTitik(Array.from({ length: 90 }, (_, i) => ({ menit: 440 + (i % 20) })), area);
assert.equal(padat.titik.length, 90);
assert.equal(new Set(padat.titik.map((t) => `${t.x},${t.y}`)).size, 90, "titik tidak boleh bertumpuk");
assert.ok(padat.titik.every((t) => t.y >= 0 && t.x >= 0 && t.x <= 400));
assert.equal(susunTitik([{ menit: 1140 }], area).titik[0].x <= 400, true); // absen malam dijepit ke tepi kanan
assert.deepEqual(susunTitik([], area).titik, []);
console.log("uji dashboard superadmin: lolos");
