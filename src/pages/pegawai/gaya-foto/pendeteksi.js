// Pendeteksi gaya: MediaPipe dimuat lazy dari CDN (tanpa paket npm) dan dijalankan di Web Worker;
// bila Worker tak didukung/gagal, jatuh ke thread utama (model wajah & tangan bergantian per frame).
import { muatModel, jalankan } from './inti';

const BATAS_MUAT_MS = 45000;
const LEBAR_FRAME = 320;
const BATAS_FRAME_MS = 8000;

let janji = null; // singleton: pembukaan kamera berikutnya langsung siap
let pekerjaAktif = null;
let pekerjaDibangun = null; // worker yang masih memuat model; dimatikan bila waktu muat habis

const kecilkan = (video) => createImageBitmap(video, { resizeWidth: LEBAR_FRAME, resizeQuality: 'low' });

async function buatPekerja() {
  const w = new Worker(new URL('./pekerja.js', import.meta.url), { type: 'module' });
  pekerjaDibangun = w;
  try {
    await new Promise((ok, gagal) => {
      w.onmessage = (e) => (e.data.t === 'siap' ? ok() : gagal(new Error(e.data.pesan || 'pekerja gagal')));
      w.onerror = (e) => gagal(new Error(e.message || 'pekerja error'));
      w.postMessage({ t: 'init' });
    });
  } catch (e) { w.terminate(); throw e; } finally { if (pekerjaDibangun === w) pekerjaDibangun = null; }
  return w;
}

function pendeteksiPekerja(w) {
  let tunggu = null; // { ok, gagal }, hanya satu frame dalam perjalanan
  const d = {
    mati: false,
    async deteksi(video, ts) {
      if (d.mati) throw new Error('pekerja mati');
      if (tunggu) return null;
      const bitmap = await kecilkan(video);
      return new Promise((ok, gagal) => {
        // Worker macet (tak membalas) → dimatikan, supaya layar menampilkan "Coba lagi", bukan diam.
        const batas = setTimeout(() => d.tutup(), BATAS_FRAME_MS);
        tunggu = {
          ok: (h) => { clearTimeout(batas); ok(h); },
          gagal: (e) => { clearTimeout(batas); gagal(e); },
        };
        w.postMessage({ t: 'frame', bitmap, ts }, [bitmap]);
      });
    },
    tutup() {
      d.mati = true; w.terminate();
      tunggu?.gagal(new Error('pekerja mati')); tunggu = null;
      if (pekerjaAktif === d) { pekerjaAktif = null; janji = null; }
    },
  };
  w.onmessage = (e) => {
    const t = tunggu; tunggu = null;
    if (e.data.t === 'hasil') t?.ok(e.data.hasil);
    else if (e.data.t === 'lewat') t?.ok(null); // galat satu frame: dilewati
    else if (e.data.t === 'galat') d.tutup();
  };
  w.onerror = () => d.tutup();
  w.onmessageerror = () => d.tutup();
  return d;
}

function pendeteksiUtama(model) {
  let sibuk = false, genap = false, wajah = null, tangan = [];
  return {
    mati: false,
    async deteksi(video, ts) {
      if (sibuk) return null;
      sibuk = true;
      let bitmap;
      try {
        bitmap = await kecilkan(video);
        genap = !genap;
        const h = jalankan(model, bitmap, ts, genap ? 'wajah' : 'tangan');
        if ('wajah' in h) wajah = h.wajah;
        if ('tangan' in h) tangan = h.tangan;
        return { wajah, tangan };
      } finally { bitmap?.close(); sibuk = false; }
    },
    tutup() {},
  };
}

async function muat() {
  if (typeof Worker !== 'undefined' && typeof createImageBitmap === 'function') {
    try {
      const d = pendeteksiPekerja(await buatPekerja());
      pekerjaAktif = d;
      return d;
    } catch (e) {
      console.warn('[GayaFoto] Worker tak bisa dipakai, pakai thread utama:', e?.message);
    }
  }
  return pendeteksiUtama(await muatModel());
}

// Dibatasi 45 dtk; bila gagal/lewat batas, singleton di-reset agar "Coba lagi" memuat ulang.
export function muatPendeteksi() {
  if (!janji) {
    let waktu;
    const p = Promise.race([
      muat(),
      new Promise((_, gagal) => {
        waktu = setTimeout(() => {
          // Tanpa ini "Coba lagi" membuat worker kedua sementara yang pertama masih mengunduh model.
          pekerjaDibangun?.terminate(); pekerjaDibangun = null;
          gagal(new Error('Gagal memuat pendeteksi gaya (waktu habis)'));
        }, BATAS_MUAT_MS);
      }),
    ]).finally(() => clearTimeout(waktu));
    janji = p;
    p.catch(() => { if (janji === p) janji = null; });
  }
  return janji;
}

// Timestamp dijamin naik ketat (MediaPipe melempar galat bila tidak); naik min. 2 karena dua model.
let tsTerakhir = 0;
// Mengembalikan { wajah, tangan } atau null (frame sebelumnya masih berjalan / dilewati).
export function deteksi(pendeteksi, video) {
  tsTerakhir = Math.max(tsTerakhir + 2, Math.round(performance.now()));
  return pendeteksi.deteksi(video, tsTerakhir);
}
