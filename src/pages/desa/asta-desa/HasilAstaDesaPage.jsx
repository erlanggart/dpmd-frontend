/**
 * Hasil olahan kuesioner Asta Desa untuk operator desa.
 *
 * Angka agregat desanya sendiri, ditambah daftar keluarga yang nama dan NIK-nya
 * sudah berbintang dari server. Data TIDAK disimpan ke localStorage dan tidak
 * lewat useAstaDesa (jalur Core Dashboard).
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { MotionConfig, motion } from 'framer-motion';
import { Download } from 'lucide-react';
import api from '../../../api';
import { eksporExcel, eksporPdf } from '../../../utils/eksporTabel';
import { AngkaBergerak, Galat, Kerangka, Kosong } from '../../core-dashboard/asta-desa/ui';
import { tanggalSingkat } from '../../core-dashboard/asta-desa/warna';
import { susunBaris } from './barisEkspor';
import { susunDimensi } from './potret';
import SeratusWarga from './SeratusWarga';
import PiramidaUsia from './PiramidaUsia';
import JelajahJawaban from './JelajahJawaban';
import DaftarKeluarga from './DaftarKeluarga';

const EASE = [0.22, 1, 0.36, 1];
const JEDA_ULANG = 15000;
const KOLOM = [
  { label: 'Kelompok', nilai: (b) => b.kelompok },
  { label: 'Pertanyaan', nilai: (b) => b.pertanyaan },
  { label: 'Jawaban', nilai: (b) => b.jawaban },
  { label: 'Jumlah', nilai: (b) => b.jumlah },
  { label: '%', nilai: (b) => b.persen }
];

/** Nama desa yang naik huruf demi huruf dari balik garisnya. */
const NamaDesa = ({ nama }) => {
  const kata = nama.split(/\s+/);
  return (
    <h1
      aria-label={nama}
      // Nama sepanjang "Parungpanjang" harus muat tanpa dipenggal.
      className={`font-semibold leading-[1.08] tracking-tight text-white ${
        Math.max(...kata.map((k) => k.length)) > 11 ? 'text-[34px] sm:text-[46px]' : 'text-4xl sm:text-[56px]'
      }`}
    >
      {kata.map((k, w) => {
        const sebelum = kata.slice(0, w).join('').length;
        return (
          <span key={w} aria-hidden="true" className="mr-[0.25em] inline-block overflow-hidden whitespace-nowrap pb-[0.12em] align-bottom last:mr-0">
            {[...k].map((huruf, i) => (
              <motion.span
                key={i}
                className="inline-block"
                initial={{ y: '115%' }}
                animate={{ y: 0 }}
                transition={{ duration: 0.75, ease: EASE, delay: 0.1 + (sebelum + i) * 0.028 }}
              >
                {huruf}
              </motion.span>
            ))}
          </span>
        );
      })}
    </h1>
  );
};

const AngkaPokok = ({ nilai, label }) => (
  <div className="flex flex-col-reverse border-t border-white/10 py-4 xl:py-5">
    <dt className="mt-1 text-sm text-slate-400">{label}</dt>
    <dd className="text-4xl font-semibold leading-none tracking-tight tabular-nums text-white sm:text-5xl">
      <AngkaBergerak nilai={nilai} />
    </dd>
  </div>
);

const HasilAstaDesaPage = () => {
  const [data, setData] = useState(null);
  const [galat, setGalat] = useState(null);
  const [percobaan, setPercobaan] = useState(0);
  const [mengunduh, setMengunduh] = useState(null);
  const [galatUnduh, setGalatUnduh] = useState(null);

  useEffect(() => {
    let batal = false;
    let timer;
    const ulangiNanti = () => {
      timer = setTimeout(() => setPercobaan((n) => n + 1), JEDA_ULANG);
    };
    api
      .get('/desa/asta-desa')
      .then((res) => {
        if (batal) return;
        setGalat(null);
        setData(res.data.data);
        if (!res.data.data?.siap) ulangiNanti();
      })
      .catch((err) => {
        if (batal) return;
        setGalat(err.response?.data?.message || 'Gagal memuat hasil Asta Desa.');
        ulangiNanti();
      });
    return () => {
      batal = true;
      clearTimeout(timer);
    };
  }, [percobaan]);

  const muatUlang = useCallback(() => {
    setGalat(null);
    setPercobaan((n) => n + 1);
  }, []);

  const rincian = Boolean(data?.siap && !data.terlalu_sedikit);
  const dimensi = useMemo(() => (rincian ? susunDimensi(data) : []), [rincian, data]);

  const unduh = async (jenis) => {
    setMengunduh(jenis);
    setGalatUnduh(null);
    try {
      const res = await api.get('/desa/asta-desa', { params: { unduh: jenis } });
      const d = res.data.data;
      if (!d?.siap || d.terlalu_sedikit) throw new Error('Rincian belum tersedia untuk diunduh.');
      const opsi = {
        kolom: KOLOM,
        baris: susunBaris(d),
        namaBerkas: `asta-desa-${String(d.desa).toLowerCase().replace(/\s+/g, '-')}`,
        namaSheet: 'Asta Desa',
        judul: 'Hasil Kuesioner Asta Desa',
        subjudul: `Desa ${d.desa}, Kecamatan ${d.kecamatan}`
      };
      await (jenis === 'excel' ? eksporExcel(opsi) : eksporPdf(opsi));
    } catch (err) {
      setGalatUnduh(err.response?.data?.message || err.message || 'Gagal mengunduh.');
    } finally {
      setMengunduh(null);
    }
  };

  if (galat) return <Galat pesan={galat} onUlang={muatUlang} />;
  if (!data) return <Kerangka pesan="Memuat hasil Asta Desa…" />;
  if (!data.siap) {
    return (
      <Kerangka pesan="Server sedang menghitung hasil Asta Desa desa Anda. Halaman ini terisi sendiri, tidak perlu dimuat ulang." />
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="mx-auto max-w-[1280px] space-y-14 pb-12 sm:space-y-20">
        <motion.header
          initial={{ opacity: 0, scale: 0.985 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.6, ease: EASE }}
          className={`grid gap-x-12 gap-y-10 rounded-[28px] bg-[#0b1120] px-5 py-8 sm:px-10 sm:py-10 ${
            dimensi.length ? 'xl:grid-cols-[minmax(0,4fr)_minmax(0,7fr)]' : ''
          }`}
        >
          <div className="flex min-w-0 flex-col">
            <p className="mb-3 text-sm text-slate-400">Hasil kuesioner Asta Desa</p>
            <NamaDesa nama={data.desa} />
            <p className="mt-2 text-lg text-slate-400">Kecamatan {data.kecamatan}</p>

            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: EASE, delay: 0.45 }}
              className="mt-8 flex flex-1 flex-col justify-between gap-8"
            >
              <dl className="grid grid-cols-2 gap-x-6 xl:grid-cols-1">
                <AngkaPokok nilai={data.total_keluarga} label="keluarga terdata" />
                {rincian && <AngkaPokok nilai={data.total_keluarga + data.anggota.total_anggota} label="jiwa" />}
              </dl>
              <div>
                <div className="flex flex-wrap gap-2">
                  {[
                    ['excel', 'Unduh Excel'],
                    ['pdf', 'Unduh PDF']
                  ].map(([jenis, label]) => (
                    <motion.button
                      key={jenis}
                      type="button"
                      whileTap={{ scale: 0.96 }}
                      onClick={() => unduh(jenis)}
                      disabled={Boolean(mengunduh) || !rincian}
                      className="inline-flex items-center gap-2 rounded-full border border-white/20 px-4 py-2.5 text-sm font-medium text-white transition-colors enabled:hover:border-white enabled:hover:bg-white enabled:hover:text-slate-950 disabled:opacity-40"
                    >
                      <Download className={`h-4 w-4 ${mengunduh === jenis ? 'animate-bounce' : ''}`} />
                      {label}
                    </motion.button>
                  ))}
                </div>
                {galatUnduh && <p className="mt-2 text-sm text-rose-300">{galatUnduh}</p>}
                <p className="mt-4 text-xs text-slate-400">Data per {tanggalSingkat(data.disusun_pada)}</p>
              </div>
            </motion.div>
          </div>
          {dimensi.length > 0 && <SeratusWarga dimensi={dimensi} totalAnggota={data.anggota.total_anggota} />}
        </motion.header>

        {rincian ? (
          <>
            <PiramidaUsia data={data} />
            <JelajahJawaban data={data} />
            <DaftarKeluarga />
          </>
        ) : (
          <Kosong
            pesan={
              data.total_keluarga
                ? 'Keluarga yang terdata masih kurang dari 5, sehingga rincian disembunyikan demi pelindungan data pribadi warga.'
                : 'Belum ada keluarga yang terdata.'
            }
          />
        )}
      </div>
    </MotionConfig>
  );
};

export default HasilAstaDesaPage;
