// Menyusun jawaban GET /desa/asta-desa menjadi bahan tampilan. Tanpa React dan
// tanpa impor, supaya bisa diuji langsung dengan node.

const jumlahkan = (daftar) => daftar.reduce((a, n) => a + (n || 0), 0);

/** Bagi 100 orang ke tiap kelompok sesuai porsinya; jumlahnya selalu tepat 100. */
export const bagiSeratus = (daftarTotal) => {
  const jumlah = jumlahkan(daftarTotal);
  if (!jumlah) return daftarTotal.map(() => 0);
  const porsi = daftarTotal.map((n) => ((n || 0) / jumlah) * 100);
  const hasil = porsi.map(Math.floor);
  porsi
    .map((p, i) => [p - hasil[i], i])
    .sort((a, b) => b[0] - a[0])
    .slice(0, 100 - jumlahkan(hasil))
    .forEach(([, i]) => {
      hasil[i] += 1;
    });
  return hasil;
};

const USIA = [
  ['Anak', '0–14 tahun', ['0–4', '5–14']],
  ['Usia kerja', '15–64 tahun', ['15–24', '25–39', '40–54', '55–64']],
  ['Lansia', '65 tahun ke atas', ['65+']]
];
const MAKS_KELOMPOK = 4;

/** Sudut pandang panggung "100 anggota keluarga". */
export const susunDimensi = (data) => {
  const a = data.anggota;
  const kab = data.pembanding;
  const total = (label) => {
    const k = (a.piramida || []).find((x) => x.label === label);
    return k ? k.L + k.P + k.lain : 0;
  };
  const dariSifat = (kunci) => {
    const isi = (a[kunci] || [])
      .filter((x) => x.total)
      .map((x) => ({ label: x.label, total: x.total, kab: kab?.sifat[kunci]?.[x.label.toLowerCase()] ?? null }));
    if (isi.length <= MAKS_KELOMPOK + 1) return isi;
    return [
      ...isi.slice(0, MAKS_KELOMPOK),
      { label: 'Lainnya', total: jumlahkan(isi.slice(MAKS_KELOMPOK).map((x) => x.total)), kab: null, sisa: true }
    ];
  };
  return [
    {
      kode: 'usia',
      label: 'Usia',
      kelompok: USIA.map(([label, rentang, isi]) => ({
        label,
        rentang,
        total: jumlahkan(isi.map(total)),
        kab: kab ? jumlahkan(isi.map((l) => (kab.piramida[l]?.L || 0) + (kab.piramida[l]?.P || 0))) : null
      }))
    },
    { kode: 'jk', label: 'Jenis kelamin', kelompok: dariSifat('per_jenis_kelamin') },
    { kode: 'pendidikan', label: 'Pendidikan', kelompok: dariSifat('per_pendidikan') },
    { kode: 'hubungan', label: 'Hubungan keluarga', kelompok: dariSifat('per_hubungan') }
  ].filter((d) => jumlahkan(d.kelompok.map((k) => k.total)) > 0);
};

const SIFAT = [
  ['per_pendidikan', 'Pendidikan terakhir'],
  ['per_pekerjaan', 'Pekerjaan'],
  ['per_hubungan', 'Hubungan dengan kepala keluarga'],
  ['per_disabilitas', 'Disabilitas']
];

const susunBarisSoal = (nilai, penyebut, kab) =>
  nilai.map((n) => ({
    label: n.label,
    total: n.total,
    persen: n.total === null || !penyebut ? null : (n.total / penyebut) * 100,
    kab: kab?.[n.label.toLowerCase()] ?? null
  }));

/** Seluruh pertanyaan dalam satu daftar rata, siap dicari dan diurutkan. */
export const susunSoal = (data) => {
  const a = data.anggota;
  const kab = data.pembanding;
  const soal = SIFAT.filter(([k]) => a[k]?.length).map(([k, label]) => ({
    id: k,
    kategori: 'Anggota keluarga',
    label,
    jenis: 'kategori',
    satuan: 'anggota keluarga',
    penyebut: a.total_anggota,
    baris: susunBarisSoal(a[k], a.total_anggota, kab?.sifat[k])
  }));

  (data.kategori || []).forEach((kat) =>
    kat.kolom.forEach((k) => {
      // Satu kolom bisa dinilai "angka" se-kabupaten tetapi "kategori" di desa
      // yang jawabannya sedikit; yang bentuknya beda tidak dibandingkan.
      const banding = kab?.kolom[k.kunci]?.jenis === k.jenis ? kab.kolom[k.kunci] : null;
      const penyebut = k.jenis === 'pilihan_ganda' ? data.total_keluarga : k.terisi;
      soal.push({
        id: k.kunci,
        kategori: kat.label,
        label: k.label,
        jenis: k.jenis,
        satuan: 'keluarga',
        penyebut,
        baris: k.nilai ? susunBarisSoal(k.nilai, penyebut, banding?.persen) : [],
        statistik: k.statistik,
        kabStatistik: k.jenis === 'angka' ? banding : null
      });
    })
  );

  return soal.map((s) => {
    const berisi = s.baris.filter((b) => b.persen !== null);
    const beda = berisi
      .filter((b) => b.kab !== null)
      .map((b) => ({ label: b.label, poin: Math.round(b.persen - b.kab) }))
      .sort((x, y) => Math.abs(y.poin) - Math.abs(x.poin))[0];
    return {
      ...s,
      puncak: berisi.reduce((m, b) => (!m || b.total > m.total ? b : m), null),
      beda: beda && beda.poin !== 0 ? beda : null
    };
  });
};

/** Label dari server apa adanya ("Laki-laki"); hanya kode ber-garis-bawah yang dirapikan. */
export const tulisLabel = (label) => {
  const s = String(label ?? '').replace(/_+/g, ' ').trim();
  return s ? s[0].toUpperCase() + s.slice(1) : '—';
};

/** "9 poin di atas rata-rata Kabupaten Bogor" */
export const kalimatBeda = (poin) =>
  poin === 0
    ? 'setara rata-rata Kabupaten Bogor'
    : `${Math.abs(poin)} poin di ${poin > 0 ? 'atas' : 'bawah'} rata-rata Kabupaten Bogor`;
