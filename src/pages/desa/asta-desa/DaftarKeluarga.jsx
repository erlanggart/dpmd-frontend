/** Daftar keluarga desa sendiri. Nama dan NIK sudah berbintang sejak dari server. */
import React, { useEffect, useRef, useState } from 'react';
import { motion, useInView } from 'framer-motion';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import api from '../../../api';
import { angka, rapikanLabel, tanggalSingkat } from '../../core-dashboard/asta-desa/warna';

const STATUS = {
  verified: 'Terverifikasi',
  pending_desa: 'Menunggu desa',
  pending_kecamatan: 'Menunggu kecamatan',
  perlu_revisi: 'Perlu revisi'
};

const DaftarKeluarga = () => {
  const [halaman, setHalaman] = useState(1);
  const [data, setData] = useState(null);
  const [galat, setGalat] = useState(null);
  const [memuat, setMemuat] = useState(true);
  const ref = useRef(null);
  // Baru diminta saat mendekati layar: kebanyakan kunjungan hanya membaca grafik.
  const dekat = useInView(ref, { once: true, margin: '400px' });

  useEffect(() => {
    if (!dekat) return undefined;
    let batal = false;
    setMemuat(true);
    api
      .get('/desa/asta-desa/keluarga', { params: { halaman } })
      .then((res) => {
        if (batal) return;
        setGalat(null);
        setData(res.data.data);
      })
      .catch((err) => !batal && setGalat(err.response?.data?.message || 'Daftar keluarga gagal dimuat.'))
      .finally(() => !batal && setMemuat(false));
    return () => {
      batal = true;
    };
  }, [dekat, halaman]);

  const baris = data?.baris || [];
  const adaTanggal = baris.some((b) => b.tanggal);
  const adaStatus = baris.some((b) => b.status);
  const awal = data?.siap ? (data.halaman - 1) * data.per_halaman : 0;

  return (
    <section ref={ref} aria-labelledby="judul-keluarga">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id="judul-keluarga" className="text-2xl font-semibold tracking-tight text-slate-900">
            Daftar keluarga
          </h2>
          <p className="mt-1 text-sm text-slate-500">Nama dan NIK kepala keluarga ditulis berbintang.</p>
        </div>
        {data?.halaman_akhir > 1 && (
          <div className="flex items-center gap-2 text-sm tabular-nums text-slate-500">
            <span className="mr-1">
              {angka(awal + 1)}–{angka(awal + baris.length)} dari {angka(data.total)}
            </span>
            {[
              [-1, ChevronLeft, 'Halaman sebelumnya', data.halaman <= 1],
              [1, ChevronRight, 'Halaman berikutnya', data.halaman >= data.halaman_akhir]
            ].map(([geser, Ikon, label, mati]) => (
              <motion.button
                key={geser}
                type="button"
                aria-label={label}
                whileTap={{ scale: 0.9 }}
                disabled={mati || memuat}
                onClick={() => setHalaman(data.halaman + geser)}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 text-slate-600 transition-colors enabled:hover:border-slate-900 enabled:hover:bg-slate-900 enabled:hover:text-white disabled:opacity-35"
              >
                <Ikon className="h-4 w-4" />
              </motion.button>
            ))}
          </div>
        )}
      </div>

      {galat ? (
        <p className="mt-5 rounded-[20px] border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-900">{galat}</p>
      ) : (
        <div
          aria-busy={memuat}
          className={`mt-5 overflow-hidden rounded-[20px] border border-slate-200 bg-white transition-opacity ${
            memuat && data ? 'opacity-50' : ''
          }`}
        >
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                <th className="hidden w-20 px-5 py-3 font-medium sm:table-cell">No.</th>
                <th className="px-5 py-3 font-medium">Nama</th>
                <th className="px-5 py-3 font-medium">NIK</th>
                {adaTanggal && <th className="hidden px-5 py-3 font-medium md:table-cell">Didata</th>}
                {adaStatus && <th className="hidden px-5 py-3 font-medium md:table-cell">Status</th>}
              </tr>
            </thead>
            <tbody>
              {baris.map((b, i) => (
                <motion.tr
                  key={`${data.halaman}-${i}`}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.3, delay: i * 0.02, ease: [0.22, 1, 0.36, 1] }}
                  className="border-b border-slate-100 last:border-0 hover:bg-slate-50"
                >
                  <td className="hidden px-5 py-3 tabular-nums text-slate-400 sm:table-cell">{angka(awal + i + 1)}</td>
                  <td className="px-5 py-3 font-medium text-slate-900">{b.nama || '—'}</td>
                  <td className="whitespace-nowrap px-5 py-3 tabular-nums text-slate-600">{b.nik_samar || '—'}</td>
                  {adaTanggal && (
                    <td className="hidden px-5 py-3 text-slate-500 md:table-cell">{tanggalSingkat(b.tanggal)}</td>
                  )}
                  {adaStatus && (
                    <td className="hidden px-5 py-3 text-slate-500 md:table-cell">
                      {STATUS[b.status] || rapikanLabel(b.status)}
                    </td>
                  )}
                </motion.tr>
              ))}
            </tbody>
          </table>
          {!baris.length && (
            <p className="px-5 py-16 text-center text-sm text-slate-500">
              {memuat
                ? 'Memuat daftar keluarga…'
                : data?.siap === false
                  ? 'Server masih menyiapkan daftar ini.'
                  : 'Belum ada keluarga yang terdata.'}
            </p>
          )}
        </div>
      )}
    </section>
  );
};

export default DaftarKeluarga;
