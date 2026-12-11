// Menyusun baris ekspor dari jawaban GET /desa/asta-desa (hanya angka, tanpa identitas warga).
import { rapikanLabel } from '../../core-dashboard/asta-desa/warna';

// Persen satu desimal; kosong bila jumlah bukan angka (mis. "<5") atau pembagi 0.
const persenDesimal = (jumlah, pembagi) =>
  typeof jumlah === 'number' && pembagi > 0 ? Math.round((jumlah / pembagi) * 1000) / 10 : '';

export const susunBaris = (data) => {
  const baris = [];
  const tambah = (kelompok, pertanyaan, jawaban, jumlah, pembagi) =>
    baris.push({
      kelompok,
      pertanyaan,
      jawaban,
      jumlah: jumlah === null || jumlah === undefined ? '<5' : jumlah,
      persen: persenDesimal(jumlah, pembagi)
    });

  const a = data.anggota || {};
  tambah('Ringkasan', 'Keluarga terdata', '', data.total_keluarga, 0);
  tambah('Ringkasan', 'Anggota keluarga tercatat', '', a.total_anggota, 0);

  const daftar = (kelompok, rows) =>
    (rows || []).forEach((r) => tambah(kelompok, kelompok, rapikanLabel(r.label), r.total, a.total_anggota));

  daftar('Jenis kelamin', a.per_jenis_kelamin);
  (a.piramida || []).forEach((k) => {
    tambah('Kelompok usia', 'Kelompok usia', `${k.label} laki-laki`, k.L, a.total_anggota);
    tambah('Kelompok usia', 'Kelompok usia', `${k.label} perempuan`, k.P, a.total_anggota);
  });
  daftar('Pendidikan terakhir', a.per_pendidikan);
  if (a.per_pekerjaan?.length) daftar('Pekerjaan', a.per_pekerjaan);
  daftar('Hubungan dalam keluarga', a.per_hubungan);
  daftar('Disabilitas', a.per_disabilitas);

  (data.kategori || []).forEach((kat) =>
    kat.kolom.forEach((k) => {
      if (k.jenis === 'angka') {
        tambah(kat.label, k.label, 'Rata-rata', k.statistik?.rata_rata, 0);
        tambah(kat.label, k.label, 'Median', k.statistik?.median, 0);
        return;
      }
      const pembagi = k.jenis === 'pilihan_ganda' ? data.total_keluarga : k.terisi;
      (k.nilai || []).forEach((n) => tambah(kat.label, k.label, rapikanLabel(n.label), n.total, pembagi));
    })
  );
  return baris;
};
