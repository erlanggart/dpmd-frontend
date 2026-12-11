/** Piramida usia cermin, dengan garis rata-rata Kabupaten Bogor di tiap batang. */
import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { AngkaBergerak } from '../../core-dashboard/asta-desa/ui';
import { SERI, angka, persen } from '../../core-dashboard/asta-desa/warna';

const WARNA_L = SERI[0];
const WARNA_P = SERI[1];

const Sisi = ({ nilai, kab, maks, warna, kiri, urut }) => (
  <div className={`flex h-8 min-w-0 flex-1 items-center gap-3 ${kiri ? 'flex-row-reverse' : ''}`}>
    <div className={`relative flex h-full min-w-0 flex-1 items-center ${kiri ? 'justify-end' : ''}`}>
      <motion.div
        className={`h-6 flex-shrink-0 sm:h-7 ${kiri ? 'rounded-l-[5px]' : 'rounded-r-[5px]'}`}
        style={{ backgroundColor: warna }}
        initial={{ width: 0 }}
        whileInView={{ width: `${(nilai / maks) * 100}%` }}
        viewport={{ once: true, margin: '-40px' }}
        transition={{ type: 'spring', stiffness: 70, damping: 15, delay: urut * 0.07 }}
      />
      {kab !== null && (
        <motion.span
          aria-hidden="true"
          className="absolute inset-y-0 w-0.5 rounded-full bg-slate-900"
          style={{ [kiri ? 'right' : 'left']: `${(kab / maks) * 100}%` }}
          initial={{ opacity: 0, scaleY: 0 }}
          whileInView={{ opacity: 1, scaleY: 1 }}
          viewport={{ once: true, margin: '-40px' }}
          transition={{ duration: 0.3, delay: 0.5 + urut * 0.07 }}
        />
      )}
    </div>
    <span className={`w-10 flex-shrink-0 text-xs font-medium tabular-nums text-slate-600 sm:w-12 sm:text-[13px] ${kiri ? 'text-right' : ''}`}>
      {angka(nilai)}
    </span>
  </div>
);

const Fakta = ({ nilai, satuan, judul, kab }) => (
  <div className="border-t border-slate-200 py-4">
    <dt className="text-sm text-slate-500">{judul}</dt>
    <dd className="mt-1 text-3xl font-semibold tracking-tight tabular-nums text-slate-900">
      {typeof nilai === 'number' ? <AngkaBergerak nilai={nilai} /> : nilai}
      <span className="ml-2 text-sm font-normal tracking-normal text-slate-500">{satuan}</span>
    </dd>
    {kab && <dd className="mt-0.5 text-xs text-slate-400">Kabupaten Bogor {kab}</dd>}
  </div>
);

const PiramidaUsia = ({ data }) => {
  const [sorot, setSorot] = useState(null);
  const a = data.anggota;
  const kab = data.pembanding;
  const total = a.total_anggota;
  const kelompok = a.piramida || [];
  if (!kelompok.some((k) => k.total)) return null;

  const kabOrang = (label, sisi) => (kab ? ((kab.piramida[label]?.[sisi] || 0) / 100) * total : null);
  const maks = Math.max(1, ...kelompok.flatMap((k) => [k.L, k.P, kabOrang(k.label, 'L') || 0, kabOrang(k.label, 'P') || 0]));

  const jumlah = (label) => kelompok.filter((k) => label.includes(k.label)).reduce((n, k) => n + k.total, 0);
  const muda = jumlah(['0–4', '5–14']);
  const kerja = jumlah(['15–24', '25–39', '40–54', '55–64']);
  const lansia = jumlah(['65+']);
  const jk = (nama) => (a.per_jenis_kelamin || []).find((x) => x.label === nama)?.total || 0;
  const desimal = (n) => n.toFixed(1).replace('.', ',');

  const k = kelompok.find((x) => x.label === sorot);
  const kabSorot = k && kab ? (kab.piramida[k.label]?.L || 0) + (kab.piramida[k.label]?.P || 0) : null;

  return (
    <section aria-labelledby="judul-piramida" className="grid gap-x-12 gap-y-8 rounded-[20px] border border-slate-200 bg-white p-5 sm:p-8 lg:grid-cols-[minmax(0,1fr)_280px]">
      <div className="min-w-0">
        <h2 id="judul-piramida" className="text-2xl font-semibold tracking-tight text-slate-900">
          Piramida usia
        </h2>
        <p className="mt-1 min-h-[2.5rem] text-sm leading-relaxed text-slate-500 sm:min-h-0">
          {k
            ? `Usia ${k.label} tahun: ${angka(k.total)} orang, ${persen(k.total, total)} dari seluruh anggota${
                kabSorot !== null ? ` (Kabupaten Bogor ${Math.round(kabSorot)}%)` : ''
              }.`
            : 'Pilih satu kelompok usia untuk melihat porsinya.'}
        </p>

        <div className="mt-5 flex items-center text-sm font-semibold">
          <span className="flex flex-1 items-center justify-end gap-2 text-slate-700">
            Laki-laki <span className="h-2.5 w-2.5 rounded-[3px]" style={{ backgroundColor: WARNA_L }} />
          </span>
          <span className="w-16" />
          <span className="flex flex-1 items-center gap-2 text-slate-700">
            <span className="h-2.5 w-2.5 rounded-[3px]" style={{ backgroundColor: WARNA_P }} /> Perempuan
          </span>
        </div>

        <ul className="mt-2" onPointerLeave={() => setSorot(null)}>
          {[...kelompok].reverse().map((x, i) => (
            <li
              key={x.label}
              tabIndex={0}
              onPointerEnter={() => setSorot(x.label)}
              onFocus={() => setSorot(x.label)}
              onBlur={() => setSorot(null)}
              aria-label={`Usia ${x.label}: ${angka(x.L)} laki-laki, ${angka(x.P)} perempuan`}
              className="flex items-center rounded-lg py-0.5 transition-opacity duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-300"
              style={{ opacity: sorot && sorot !== x.label ? 0.3 : 1 }}
            >
              <Sisi kiri nilai={x.L} kab={kabOrang(x.label, 'L')} maks={maks} warna={WARNA_L} urut={kelompok.length - 1 - i} />
              <span className="w-16 flex-shrink-0 text-center text-xs font-semibold tabular-nums text-slate-500">{x.label}</span>
              <Sisi nilai={x.P} kab={kabOrang(x.label, 'P')} maks={maks} warna={WARNA_P} urut={kelompok.length - 1 - i} />
            </li>
          ))}
        </ul>
        <p className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-500">
          {kab && (
            <span className="inline-flex items-center gap-2">
              <span className="h-4 w-0.5 rounded-full bg-slate-900" /> bila porsinya sama dengan Kabupaten Bogor
            </span>
          )}
          {a.tanpa_usia > 0 && <span>{angka(a.tanpa_usia)} anggota tanpa tanggal lahir tidak ikut digambar.</span>}
        </p>
      </div>

      <dl className="grid content-start sm:grid-cols-2 sm:gap-x-8 lg:grid-cols-1">
        <Fakta
          judul="Anggota per keluarga"
          nilai={desimal(total / Math.max(1, data.total_keluarga))}
          satuan="orang"
          kab={kab && desimal(kab.anggota_per_keluarga)}
        />
        {jk('Perempuan') > 0 && (
          <Fakta
            judul="Rasio jenis kelamin"
            nilai={Math.round((jk('Laki-laki') / jk('Perempuan')) * 100)}
            satuan="laki-laki per 100 perempuan"
          />
        )}
        {kerja > 0 && (
          <Fakta
            judul="Beban tanggungan"
            nilai={Math.round(((muda + lansia) / kerja) * 100)}
            satuan="anak dan lansia per 100 usia kerja"
          />
        )}
        <Fakta judul="Usia 65 tahun ke atas" nilai={lansia} satuan="orang" />
      </dl>
    </section>
  );
};

export default PiramidaUsia;
