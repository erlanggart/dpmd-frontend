// Logika deteksi MediaPipe yang dipakai bersama oleh worker (pekerja.js) dan jalur cadangan thread utama.
const VERSI = '1.3.0'; // versi CDN
export const CDN = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSI}`;
const MODEL_TANGAN = 'https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task';
const MODEL_WAJAH = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

async function buat(vision, fileset, delegate) {
  const [tangan, wajah] = await Promise.all([
    vision.GestureRecognizer.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: MODEL_TANGAN, delegate }, numHands: 2, runningMode: 'VIDEO',
    }),
    vision.FaceLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: MODEL_WAJAH, delegate }, numFaces: 1, outputFaceBlendshapes: true, runningMode: 'VIDEO',
    }),
  ]);
  return { tangan, wajah };
}

// GPU dulu; bila gagal ulangi dengan CPU.
// dalamWorker: module worker tak punya importScripts, jadi pemuat wasm dimuat sebagai modul.
export async function muatModel(dalamWorker = false) {
  const vision = await import(/* @vite-ignore */ `${CDN}/vision_bundle.mjs`);
  const fileset = await vision.FilesetResolver.forVisionTasks(`${CDN}/wasm`, dalamWorker);
  let gpu;
  try {
    gpu = await buat(vision, fileset, 'GPU');
    panaskan(gpu); // GPU yang gagal baru ketahuan di inferensi pertama
    return gpu;
  } catch (e) {
    console.warn('[GayaFoto] GPU gagal, pakai CPU:', e?.message);
    try { gpu?.tangan.close(); gpu?.wajah.close(); } catch { /* abaikan */ }
    const cpu = await buat(vision, fileset, 'CPU');
    try { panaskan(cpu); } catch { /* frame pertama nanti yang memanaskan */ }
    return cpu;
  }
}

// Frame pertama lambat (±7 dtk: kompilasi shader/inisialisasi); dijalankan saat muat agar
// selesai lewat pra-muat, bukan saat pegawai sudah berpose. ts 1–2 < ts nyata pemanggil.
function panaskan(model) {
  jalankan(model, new ImageData(LEBAR_PANAS, 240), 1);
}
const LEBAR_PANAS = 320;

// Tangan memakai ts+1 (tiap model butuh ts naik ketat; pemanggil menaikkan ts minimal 2 per frame).
// sumber: ImageBitmap/video. giliran: 'wajah' | 'tangan' | undefined (keduanya). ts harus naik ketat.
// Hasil hanya memuat bagian yang dijalankan.
export function jalankan(model, sumber, ts, giliran) {
  const hasil = {};
  if (giliran !== 'tangan') {
    const kat = model.wajah.detectForVideo(sumber, ts).faceBlendshapes?.[0]?.categories;
    hasil.wajah = kat ? Object.fromEntries(kat.map((c) => [c.categoryName, c.score])) : null;
  }
  if (giliran !== 'wajah') {
    const g = model.tangan.recognizeForVideo(sumber, ts + 1).gestures || [];
    hasil.tangan = g.map((x) => x[0]).filter((c) => c && c.score >= 0.6).map((c) => c.categoryName);
  }
  return hasil;
}
