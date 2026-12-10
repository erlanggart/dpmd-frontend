// Module worker: menjalankan model wajah+tangan di luar thread utama.
import { muatModel, jalankan } from './inti';

let model = null;

self.onmessage = async (e) => {
  const m = e.data;
  try {
    if (m.t === 'init') {
      model = await muatModel(true);
      self.postMessage({ t: 'siap' });
    } else if (m.t === 'frame') {
      try {
        // Satu ts per model sudah dijaga naik oleh pemanggil (ts untuk wajah, ts+1 untuk tangan).
        self.postMessage({ t: 'hasil', hasil: jalankan(model, m.bitmap, m.ts) });
      } catch (err) {
        self.postMessage({ t: 'lewat', pesan: String(err?.message || err) });
      } finally {
        m.bitmap.close();
      }
    }
  } catch (err) {
    self.postMessage({ t: 'galat', pesan: String(err?.message || err) });
  }
};
