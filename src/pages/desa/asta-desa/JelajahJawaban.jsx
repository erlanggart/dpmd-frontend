/**
 * Penjelajah jawaban kuesioner: daftar pertanyaan di kiri, jawabannya di kanan.
 * Di HP, jawabannya terbuka tepat di bawah pertanyaan yang diketuk.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { SERI, angka } from '../../core-dashboard/asta-desa/warna';
import { kalimatBeda, susunSoal, tulisLabel } from './potret';

const EASE = [0.22, 1, 0.36, 1];
const PEGAS = { type: 'spring', stiffness: 110, damping: 20 };
const BARIS_AWAL = 8;
const SOAL_AWAL_HP = 10;

const persen = (n) => (n >= 10 || n === 0 ? Math.round(n) : n.toFixed(1).replace('.', ',')) + '%';
const desimal = (n) => Number(n).toLocaleString('id-ID', { maximumFractionDigits: 1 });

const useLebar = () => {
  const kueri = '(min-width: 1024px)';
  const [lebar, setLebar] = useState(() => window.matchMedia(kueri).matches);
  useEffect(() => {
    const m = window.matchMedia(kueri);
    const ubah = () => setLebar(m.matches);
    m.addEventListener('change', ubah);
    return () => m.removeEventListener('change', ubah);
  }, []);
  return lebar;
};

/** Batang desa dengan garis rata-rata kabupaten. Keduanya dalam persen lebar. */
const Batang = ({ isi, garis, tunda = 0 }) => (
  <div className="relative mt-1.5 h-3 rounded-r-[4px] bg-slate-100">
    <motion.div
      className="h-full rounded-r-[4px]"
      style={{ backgroundColor: SERI[0] }}
      initial={{ width: 0 }}
      animate={{ width: `${isi}%` }}
      transition={{ ...PEGAS, delay: tunda }}
    />
    {garis !== null && (
      <motion.span
        aria-hidden="true"
        className="absolute -inset-y-1 w-0.5 rounded-full bg-slate-900"
        initial={{ opacity: 0, left: '0%' }}
        animate={{ opacity: 1, left: `${garis}%` }}
        transition={PEGAS}
      />
    )}
  </div>
);

/** Kolom angka (luas lantai, jumlah ternak, …): desa dan kabupaten di satu skala. */
const SkalaAngka = ({ soal }) => {
  const baris = [
    ['Rata-rata', soal.statistik?.rata_rata, soal.kabStatistik?.rata_rata],
    ['Nilai tengah', soal.statistik?.median, soal.kabStatistik?.median]
  ].filter(([, v]) => v !== null && v !== undefined);
  const maks = Math.max(1, ...baris.flatMap(([, v, k]) => [v, k || 0])) * 1.1;
  return (
    <ul className="space-y-7">
      {baris.map(([nama, v, k]) => (
        <li key={nama}>
          <p className="flex items-baseline justify-between gap-3">
            <span className="text-sm text-slate-600">{nama}</span>
            <span className="text-3xl font-semibold tracking-tight tabular-nums text-slate-900">{desimal(v)}</span>
          </p>
          <Batang isi={(v / maks) * 100} garis={k === null || k === undefined ? null : (k / maks) * 100} />
        </li>
      ))}
    </ul>
  );
};

const Jawaban = ({ soal }) => {
  const [semua, setSemua] = useState(false);
  useEffect(() => setSemua(false), [soal.id]);
  const maks = Math.max(1, ...soal.baris.flatMap((b) => [b.persen || 0, b.kab || 0]));
  const tampil = semua ? soal.baris : soal.baris.slice(0, BARIS_AWAL);
  const { puncak } = soal;
  const adaKab = soal.kabStatistik || soal.baris.some((b) => b.kab !== null);

  return (
    <>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={soal.id}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.18, ease: EASE }}
        >
          <h3 className="hidden text-2xl font-semibold tracking-tight text-slate-900 lg:block">{soal.label}</h3>
          <p className="text-[15px] leading-relaxed text-slate-600 lg:mt-2">
            {puncak ? (
              <>
                <span className="font-semibold text-slate-900">{persen(puncak.persen)}</span> dari {angka(soal.penyebut)}{' '}
                {soal.satuan} {soal.satuan === 'keluarga' ? 'menjawab' : 'tercatat'}{' '}
                <span className="font-semibold text-slate-900">{tulisLabel(puncak.label)}</span>
                {puncak.kab !== null ? `, ${kalimatBeda(Math.round(puncak.persen - puncak.kab))}` : ''}.
              </>
            ) : (
              `Dihitung dari jawaban ${angka(soal.penyebut)} keluarga.`
            )}
            {soal.jenis === 'pilihan_ganda' && ' Satu keluarga boleh memilih lebih dari satu jawaban.'}
          </p>
        </motion.div>
      </AnimatePresence>

      <div className="mt-6">
        {soal.jenis === 'angka' ? (
          <SkalaAngka soal={soal} />
        ) : (
          // Kuncinya nomor urut, bukan label: batang pertanyaan lama berubah
          // panjang menjadi batang pertanyaan baru, tidak mulai dari nol.
          <ul className="space-y-4">
            <AnimatePresence initial={false}>
              {tampil.map((b, i) => (
                <motion.li
                  key={i}
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.25, ease: EASE }}
                >
                  <p className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="min-w-0 text-slate-700">{tulisLabel(b.label)}</span>
                    <span className="flex-shrink-0 tabular-nums text-slate-400">
                      {b.total === null ? '' : angka(b.total)}
                      <span className="ml-2 inline-block min-w-[3rem] text-right font-semibold text-slate-900">
                        {b.persen === null ? '<5' : persen(b.persen)}
                      </span>
                    </span>
                  </p>
                  <Batang
                    isi={((b.persen || 0) / maks) * 100}
                    garis={b.kab === null ? null : (b.kab / maks) * 100}
                    tunda={Math.min(i, 8) * 0.03}
                  />
                  <span className="block h-1" />
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        )}
        {soal.baris.length > BARIS_AWAL && (
          <button
            type="button"
            onClick={() => setSemua((s) => !s)}
            className="mt-4 text-sm font-semibold text-slate-900 underline decoration-slate-300 underline-offset-4 hover:decoration-slate-900"
          >
            {semua ? 'Ringkas lagi' : `Tampilkan ${soal.baris.length - BARIS_AWAL} jawaban lain`}
          </button>
        )}
      </div>
      {adaKab && (
        <p className="mt-6 flex items-center gap-2 text-xs text-slate-500">
          <span className="h-4 w-0.5 rounded-full bg-slate-900" /> rata-rata Kabupaten Bogor
        </p>
      )}
    </>
  );
};

const JelajahJawaban = ({ data }) => {
  const soal = useMemo(() => susunSoal(data), [data]);
  const kategori = useMemo(() => [...new Set(soal.map((s) => s.kategori))], [soal]);
  const [pilihKategori, setPilihKategori] = useState(null);
  const [cari, setCari] = useState('');
  const [urut, setUrut] = useState('kuesioner');
  const [idAktif, setIdAktif] = useState(null);
  const [semuaSoal, setSemuaSoal] = useState(false);
  const lebar = useLebar();
  const daftarRef = useRef(null);

  const daftar = useMemo(() => {
    const q = cari.trim().toLowerCase();
    const hasil = soal.filter(
      (s) =>
        (!pilihKategori || s.kategori === pilihKategori) &&
        (!q || s.label.toLowerCase().includes(q) || s.baris.some((b) => b.label.toLowerCase().includes(q)))
    );
    return urut === 'beda'
      ? hasil.sort((x, y) => Math.abs(y.beda?.poin || 0) - Math.abs(x.beda?.poin || 0))
      : hasil;
  }, [soal, pilihKategori, cari, urut]);

  const posisi = Math.max(0, daftar.findIndex((s) => s.id === idAktif));
  const aktif = daftar[posisi];
  const pindah = (geser) => {
    const baru = daftar[(posisi + geser + daftar.length) % daftar.length];
    setIdAktif(baru.id);
    // Gulir di dalam daftar saja; scrollIntoView ikut menggeser halaman.
    const wadah = daftarRef.current;
    const el = wadah?.querySelector(`[data-soal="${CSS.escape(baru.id)}"]`)?.parentElement;
    if (el) wadah.scrollTo({ top: el.offsetTop - wadah.clientHeight / 2, behavior: 'smooth' });
  };

  const tampil = lebar || semuaSoal ? daftar : daftar.slice(0, SOAL_AWAL_HP);
  const adaBeda = soal.some((s) => s.beda);

  return (
    <section aria-labelledby="judul-jelajah">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id="judul-jelajah" className="text-2xl font-semibold tracking-tight text-slate-900">
            Jawaban kuesioner
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {soal.length} pertanyaan. Jumlah di bawah 5 ditulis &quot;&lt;5&quot; untuk melindungi warga.
          </p>
        </div>
        <label className="relative w-full sm:w-72">
          <span className="sr-only">Cari pertanyaan atau jawaban</span>
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={cari}
            onChange={(e) => setCari(e.target.value)}
            placeholder="Cari, misalnya lantai atau PKH"
            className="h-11 w-full rounded-full border border-slate-200 bg-white pl-10 pr-4 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-slate-400 focus:ring-4 focus:ring-slate-900/5"
          />
        </label>
      </div>

      <div
        className="-mx-1 mt-5 flex gap-1 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        role="group"
        aria-label="Kelompok pertanyaan"
      >
        {[null, ...kategori].map((k) => (
          <button
            key={k ?? 'semua'}
            type="button"
            aria-pressed={pilihKategori === k}
            onClick={() => setPilihKategori(k)}
            className={`relative flex-shrink-0 rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 ${
              pilihKategori === k ? 'text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {pilihKategori === k && (
              <motion.span
                layoutId="pil-kategori"
                className="absolute inset-0 rounded-full bg-slate-900"
                transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              />
            )}
            <span className="relative">{k ?? 'Semua'}</span>
          </button>
        ))}
      </div>

      <div className="mt-4 overflow-hidden rounded-[20px] border border-slate-200 bg-white lg:grid lg:h-[640px] lg:grid-cols-[340px_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]">
        <div className="flex min-h-0 flex-col lg:border-r lg:border-slate-200">
          {adaBeda && (
            <div className="flex gap-5 border-b border-slate-200 px-5 text-[13px] font-medium" role="group" aria-label="Urutan">
              {[
                ['kuesioner', 'Urut kuesioner'],
                ['beda', 'Paling beda dari kabupaten']
              ].map(([kode, label]) => (
                <button
                  key={kode}
                  type="button"
                  aria-pressed={urut === kode}
                  onClick={() => {
                    setUrut(kode);
                    setIdAktif(null);
                    daftarRef.current?.scrollTo({ top: 0 });
                  }}
                  className={`relative py-3 transition-colors ${urut === kode ? 'text-slate-900' : 'text-slate-400 hover:text-slate-700'}`}
                >
                  {label}
                  {urut === kode && (
                    <motion.span layoutId="garis-urut" className="absolute inset-x-0 bottom-0 h-0.5 bg-slate-900" />
                  )}
                </button>
              ))}
            </div>
          )}
          <motion.ul ref={daftarRef} layoutScroll className="relative min-h-0 flex-1 overflow-y-auto [scrollbar-color:#cbd5e1_transparent] [scrollbar-width:thin]">
            {tampil.map((s) => {
              const dipilih = lebar ? s.id === aktif?.id : s.id === idAktif;
              return (
                <motion.li
                  key={s.id}
                  layout="position"
                  transition={{ duration: 0.35, ease: EASE }}
                  className="border-b border-slate-100"
                >
                  <button
                    type="button"
                    data-soal={s.id}
                    aria-expanded={lebar ? undefined : dipilih}
                    aria-current={lebar && dipilih ? 'true' : undefined}
                    onClick={() => setIdAktif(!lebar && dipilih ? null : s.id)}
                    className={`relative flex w-full items-center gap-3 px-5 py-3 text-left transition-colors focus:outline-none focus-visible:bg-slate-100 ${
                      dipilih && lebar ? 'bg-slate-100' : 'hover:bg-slate-50'
                    }`}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 text-sm font-medium text-slate-900">{s.label}</span>
                      <span className="mt-0.5 block truncate text-xs text-slate-500">
                        {urut === 'beda' && s.beda
                          ? `${tulisLabel(s.beda.label)}: ${Math.abs(s.beda.poin)} poin di ${s.beda.poin > 0 ? 'atas' : 'bawah'} kabupaten`
                          : s.puncak
                            ? tulisLabel(s.puncak.label)
                            : 'Rata-rata'}
                      </span>
                    </span>
                    <span className="flex-shrink-0 text-base font-semibold tabular-nums text-slate-900">
                      {s.puncak ? persen(s.puncak.persen) : s.statistik ? desimal(s.statistik.rata_rata) : ''}
                    </span>
                    {!lebar && (
                      <ChevronDown
                        className={`h-4 w-4 flex-shrink-0 text-slate-400 transition-transform duration-300 ${dipilih ? 'rotate-180' : ''}`}
                      />
                    )}
                  </button>
                  <AnimatePresence initial={false}>
                    {!lebar && dipilih && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.35, ease: EASE }}
                        className="overflow-hidden"
                      >
                        <div className="px-5 pb-6 pt-2">
                          <Jawaban soal={s} />
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.li>
              );
            })}
            {!daftar.length && (
              <li className="px-5 py-12 text-center text-sm text-slate-500">Tidak ada yang cocok dengan pencarian.</li>
            )}
          </motion.ul>
          {tampil.length < daftar.length && (
            <button
              type="button"
              onClick={() => setSemuaSoal(true)}
              className="w-full px-5 py-4 text-sm font-semibold text-slate-900 hover:bg-slate-50"
            >
              Tampilkan {daftar.length - tampil.length} pertanyaan lain
            </button>
          )}
        </div>

        {lebar && aktif && (
          <div className="min-h-0 overflow-y-auto px-9 py-7 [scrollbar-color:#cbd5e1_transparent] [scrollbar-width:thin]">
            <div className="mb-6 flex items-center justify-between text-xs text-slate-500">
              <span>
                {aktif.kategori}, {posisi + 1} dari {daftar.length}
              </span>
              <span className="flex gap-1.5">
                {[
                  [-1, ChevronLeft, 'Pertanyaan sebelumnya'],
                  [1, ChevronRight, 'Pertanyaan berikutnya']
                ].map(([geser, Ikon, label]) => (
                  <motion.button
                    key={geser}
                    type="button"
                    aria-label={label}
                    whileTap={{ scale: 0.9 }}
                    onClick={() => pindah(geser)}
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 text-slate-600 transition-colors hover:border-slate-900 hover:bg-slate-900 hover:text-white"
                  >
                    <Ikon className="h-4 w-4" />
                  </motion.button>
                ))}
              </span>
            </div>
            <Jawaban soal={aktif} />
          </div>
        )}
      </div>
    </section>
  );
};

export default JelajahJawaban;
