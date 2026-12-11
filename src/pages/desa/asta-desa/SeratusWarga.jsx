/**
 * Panggung "100 anggota keluarga": seratus figur yang berpindah kelompok saat
 * sudut pandangnya diganti. Satu baris = 20 orang, jadi porsinya bisa dihitung.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useInView, useReducedMotion } from 'framer-motion';
import { angka } from '../../core-dashboard/asta-desa/warna';
import { bagiSeratus, tulisLabel } from './potret';

// Lolos validator (latar #0b1120): keterbacaan buta warna dan kontras.
const WARNA = ['#3987e5', '#d95926', '#199e70', '#c98500', '#d55181', '#9085e9'];
const WARNA_SISA = '#64748b';
const PER_BARIS = 20;
const JARAK = 16;
const JEDA_TUR = 4200;
const EASE = [0.22, 1, 0.36, 1];
// Pengacak urutan figur per sudut pandang (semuanya prima terhadap 100),
// supaya mereka benar-benar bersilangan jalan saat berpindah.
const LANGKAH = [1, 37, 63, 71];

// `tinggiTersedia`: sisa tinggi dibagikan jadi jarak antarkelompok.
const tataLetak = (jumlah, lebar, tinggiTersedia = 0) => {
  const sempit = lebar < 520;
  const kolomLabel = sempit ? 0 : 172;
  const sel = Math.min(26, (lebar - kolomLabel) / PER_BARIS);
  const tinggiSel = sel * 1.5;
  const kepala = sempit ? 30 : 0;
  const tinggiPita = (n) => {
    const isi = Math.ceil(n / PER_BARIS) * tinggiSel;
    return sempit ? kepala + isi : Math.max(42, isi);
  };
  const polos = jumlah.reduce((a, n) => a + tinggiPita(n) + JARAK, 0);
  const jarak = JARAK + Math.min(sempit ? 12 : 28, Math.max(0, tinggiTersedia - polos) / jumlah.length);
  const pita = [];
  const titik = [];
  let y = 0;
  jumlah.forEach((n, g) => {
    for (let i = 0; i < n; i += 1) {
      titik.push({ x: kolomLabel + (i % PER_BARIS) * sel, y: y + kepala + Math.floor(i / PER_BARIS) * tinggiSel, g });
    }
    const tinggi = tinggiPita(n);
    pita.push({ y, tinggi });
    y += tinggi + jarak;
  });
  return { pita, titik, sel, sempit, tinggi: y };
};

const SeratusWarga = ({ dimensi, totalAnggota }) => {
  const [kode, setKode] = useState(dimensi[0].kode);
  const [sorot, setSorot] = useState(null);
  const [tur, setTur] = useState(true);
  const [lebar, setLebar] = useState(0);
  const wadah = useRef(null);
  const terlihat = useInView(wadah, { amount: 0.4 });
  const kurangiGerak = useReducedMotion();

  useEffect(() => {
    const amati = new ResizeObserver(([e]) => setLebar(Math.floor(e.contentRect.width)));
    amati.observe(wadah.current);
    return () => amati.disconnect();
  }, []);

  const indeks = Math.max(0, dimensi.findIndex((d) => d.kode === kode));
  const aktif = dimensi[indeks];

  // Tur pembuka: sekali putaran lalu berhenti. Berhenti juga begitu disentuh.
  useEffect(() => {
    if (!tur || !terlihat || kurangiGerak || dimensi.length < 2) return undefined;
    const t = setTimeout(() => {
      const berikut = (indeks + 1) % dimensi.length;
      setKode(dimensi[berikut].kode);
      if (berikut === 0) setTur(false);
    }, JEDA_TUR);
    return () => clearTimeout(t);
  }, [tur, terlihat, kurangiGerak, dimensi, indeks]);

  const jumlah = useMemo(() => bagiSeratus(aktif.kelompok.map((k) => k.total)), [aktif]);
  // Tinggi terbesar dari semua sudut pandang, supaya halaman tidak melompat.
  const tinggi = useMemo(
    () => Math.max(...dimensi.map((d) => tataLetak(bagiSeratus(d.kelompok.map((k) => k.total)), lebar).tinggi)),
    [dimensi, lebar]
  );
  const letak = useMemo(() => tataLetak(jumlah, lebar, tinggi), [jumlah, lebar, tinggi]);

  const terbesar = jumlah.indexOf(Math.max(...jumlah));
  const puncak = aktif.kelompok[terbesar];
  const warnaKe = (g) => (aktif.kelompok[g]?.sisa ? WARNA_SISA : WARNA[g] || WARNA_SISA);

  return (
    <div className="min-w-0" onPointerEnter={() => setTur(false)} onFocus={() => setTur(false)}>
      <div className="-mx-1 flex gap-1 overflow-x-auto px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="group" aria-label="Sudut pandang">
        {dimensi.map((d) => (
          <button
            key={d.kode}
            type="button"
            aria-pressed={d.kode === aktif.kode}
            onClick={() => {
              setTur(false);
              setSorot(null);
              setKode(d.kode);
            }}
            className={`relative flex-shrink-0 rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
              d.kode === aktif.kode ? 'text-slate-950' : 'text-slate-400 hover:text-white'
            }`}
          >
            {d.kode === aktif.kode && (
              <motion.span
                layoutId="pil-sudut-pandang"
                className="absolute inset-0 rounded-full bg-white"
                transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              />
            )}
            <span className="relative">{d.label}</span>
          </button>
        ))}
      </div>

      <div className="mt-5 min-h-[3.5rem]">
        <AnimatePresence mode="wait" initial={false}>
          <motion.p
            key={aktif.kode}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.25, ease: EASE }}
            className="max-w-xl text-lg leading-snug text-slate-300 sm:text-xl"
          >
            Dari 100 anggota keluarga,{' '}
            <span className="font-semibold text-white">
              {jumlah[terbesar]}{' '}
              {aktif.kode === 'pendidikan'
                ? `berpendidikan ${tulisLabel(puncak.label)}`
                : `di antaranya ${tulisLabel(puncak.label).toLowerCase()}`}
              {puncak.rentang ? ` (${puncak.rentang})` : ''}
            </span>
            .
          </motion.p>
        </AnimatePresence>
      </div>

      <div ref={wadah} className="relative mt-4" style={{ height: tinggi || 320 }} onPointerLeave={() => setSorot(null)}>
        {lebar > 0 && (
          <>
            <AnimatePresence initial={false}>
              {letak.pita.map((p, g) => {
                const k = aktif.kelompok[g];
                const nama = tulisLabel(k.label);
                return (
                  <motion.div
                    key={`${aktif.kode}-${g}`}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: sorot === null || sorot === g ? 1 : 0.35 }}
                    // Label lama lenyap dulu supaya tidak bertumpuk dengan yang baru.
                    exit={{ opacity: 0, transition: { duration: 0.08 } }}
                    transition={{ duration: 0.25, delay: sorot === null ? 0.12 : 0 }}
                    onPointerEnter={() => setSorot(g)}
                    title={`${nama}: ${angka(k.total)} orang`}
                    className="absolute inset-x-0"
                    style={{ top: p.y, height: p.tinggi }}
                  >
                    <div className={`flex items-start gap-2.5 ${letak.sempit ? 'h-[30px] items-center' : 'w-[160px]'}`}>
                      <span className="w-9 flex-shrink-0 text-2xl font-semibold leading-none tracking-tight tabular-nums text-white">
                        {jumlah[g] || '<1'}
                      </span>
                      <span className={`min-w-0 text-xs leading-tight ${letak.sempit ? 'flex flex-1 items-baseline justify-between gap-2' : ''}`}>
                        <span className={`font-medium text-slate-200 ${letak.sempit ? 'truncate' : 'line-clamp-2'}`}>{nama}</span>
                        <span className="block flex-shrink-0 text-slate-400 tabular-nums">
                          {sorot === g ? `${angka(k.total)} orang` : k.kab !== null ? `Kab. ${Math.round(k.kab)}` : ''}
                        </span>
                      </span>
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>

            <div aria-hidden="true" className="pointer-events-none absolute inset-0">
              {letak.titik.map((_, i) => {
                const t = letak.titik[(i * LANGKAH[indeks % LANGKAH.length]) % letak.titik.length];
                return (
                  <motion.svg
                    key={i}
                    viewBox="0 0 14 22"
                    width={letak.sel * 0.64}
                    height={letak.sel * 1.006}
                    className="absolute left-0 top-0"
                    initial={{ x: t.x, y: t.y - 90, opacity: 0 }}
                    animate={{ x: t.x, y: t.y, opacity: sorot === null || sorot === t.g ? 1 : 0.16 }}
                    transition={{
                      type: 'spring',
                      stiffness: 95,
                      damping: 15,
                      delay: (i % 25) * 0.014,
                      opacity: { duration: 0.25 }
                    }}
                  >
                    <g style={{ fill: warnaKe(t.g), transition: 'fill 500ms' }}>
                      <circle cx="7" cy="4.2" r="3.7" />
                      <path d="M1 20.5v-5.3a6 6 0 0 1 12 0v5.3a1 1 0 0 1-1 1H2a1 1 0 0 1-1-1z" />
                    </g>
                  </motion.svg>
                );
              })}
            </div>
          </>
        )}
      </div>

      <p className="text-xs leading-relaxed text-slate-400">
        Dihitung dari {angka(totalAnggota)} anggota keluarga, di luar kepala keluarga. &quot;Kab.&quot; = angka yang sama untuk
        Kabupaten Bogor.
      </p>
    </div>
  );
};

export default SeratusWarga;
