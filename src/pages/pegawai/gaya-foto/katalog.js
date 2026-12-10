// Katalog template gaya foto presensi (sumber tunggal: halaman absen & admin).
// wajah: 'senyum' | 'kaget' | 'kedip'; tangan: kategori Gesture Recognizer yang wajib ada.
// Maksimal SATU tangan: tangan satunya memegang HP.
export const TEMPLATE_GAYA = [
  { id: 'senyum_jempol', nama: 'Senyum + Jempol', wajah: 'senyum', tangan: ['Thumb_Up'], warna: '#f59e0b' },
  { id: 'senyum_peace', nama: 'Senyum + Peace', wajah: 'senyum', tangan: ['Victory'], warna: '#ec4899' },
  { id: 'senyum_dadah', nama: 'Senyum Melambai', wajah: 'senyum', tangan: ['Open_Palm'], warna: '#0ea5e9' },
  { id: 'kedip_peace', nama: 'Kedip + Peace', wajah: 'kedip', tangan: ['Victory'], warna: '#10b981' },
  { id: 'wow_semangat', nama: 'Wow Semangat!', wajah: 'kaget', tangan: ['Closed_Fist'], warna: '#8b5cf6' },
  { id: 'kaget_dadah', nama: 'Kaget + Telapak', wajah: 'kaget', tangan: ['Open_Palm'], warna: '#ef4444' },
  { id: 'kedip_jempol', nama: 'Kedip + Jempol', wajah: 'kedip', tangan: ['Thumb_Up'], warna: '#f97316' },
  { id: 'semangat', nama: 'Kepal Semangat', wajah: 'senyum', tangan: ['Closed_Fist'], warna: '#dc2626' },
  { id: 'salam_metal', nama: 'Salam Metal', wajah: 'senyum', tangan: ['ILoveYou'], warna: '#6366f1' },
  { id: 'punya_ide', nama: 'Punya Ide!', wajah: 'kaget', tangan: ['Pointing_Up'], warna: '#eab308' },
  { id: 'senyum_lebar', nama: 'Senyum Lebar', wajah: 'senyum', tangan: [], warna: '#14b8a6' },
  { id: 'kedip_metal', nama: 'Kedip + Metal', wajah: 'kedip', tangan: ['ILoveYou'], warna: '#d946ef' },
];
export const EMOJI_TANGAN = { Thumb_Up: '👍', Victory: '✌️', Open_Palm: '✋', Closed_Fist: '✊', ILoveYou: '🤟', Pointing_Up: '☝️' };
// Versi berwarna kulit (sawo matang) untuk sosok contoh, agar menyatu dengan lengannya.
export const EMOJI_TANGAN_KULIT = { Thumb_Up: '👍🏽', Victory: '✌🏽', Open_Palm: '✋🏽', Closed_Fist: '✊🏽', ILoveYou: '🤟🏽', Pointing_Up: '☝🏽' };
export const LABEL_WAJAH = { senyum: 'Senyum', kaget: 'Mulut terbuka (kaget)', kedip: 'Kedipkan satu mata' };
export const templateDari = (ids) => TEMPLATE_GAYA.filter((t) => ids?.includes(t.id));

// Pencocokan murni. hasil = { wajah: { [blendshape]: skor } | null, tangan: string[] }
export function cocokkanGaya(template, hasil) {
  const b = hasil?.wajah;
  const g = (k) => b?.[k] ?? 0;
  let wajah = false;
  if (b) {
    if (template.wajah === 'senyum') wajah = (g('mouthSmileLeft') + g('mouthSmileRight')) / 2 >= 0.5;
    else if (template.wajah === 'kaget') wajah = g('jawOpen') >= 0.4;
    else if (template.wajah === 'kedip') {
      const a = g('eyeBlinkLeft'), c = g('eyeBlinkRight');
      wajah = Math.max(a, c) >= 0.5 && Math.min(a, c) < 0.3;
    }
  }
  // Multiset: tiap gestur terdeteksi hanya memenuhi satu item.
  const sisa = [...(hasil?.tangan || [])];
  const tangan = template.tangan.map((t) => {
    const i = sisa.indexOf(t);
    if (i < 0) return false;
    sisa.splice(i, 1);
    return true;
  });
  if (!b) return { wajah: false, tangan: tangan.map(() => false), semua: false };
  return { wajah, tangan, semua: wajah && tangan.every(Boolean) };
}
