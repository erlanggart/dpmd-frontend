// src/components/AttendanceLeaderboardModal.jsx
// Peringkat presensi (hanya baca). Dipakai pegawai DPMD (GET /absensi/leaderboard) dan
// perangkat desa (GET /absensi-perangkat[/admin]/leaderboard: cakupan wilayah + antar desa).
// Tampil sebagai lembar modal, atau sebaris (`inline`) di halaman admin.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { motion as Motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { createPortal } from "react-dom";
import { FiX, FiSearch, FiChevronLeft, FiChevronRight, FiHelpCircle } from "react-icons/fi";
import { LuTrophy, LuFileText, LuLocateFixed } from "react-icons/lu";
import toast from "react-hot-toast";
import api from "../api";
import { getAvatarUrl } from "../utils/avatarUtils";

const BULAN = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];
const BULAN_PENDEK = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const PERIODE = [
  { key: "minggu", label: "Minggu" },
  { key: "bulan", label: "Bulan" },
  { key: "tahun", label: "Tahun" },
];
const MODE = [
  { key: "orang", label: "Perorangan" },
  { key: "desa", label: "Antar Desa" },
];
const EASE = [0.22, 1, 0.36, 1];
const BAYANGAN = "shadow-[0_1px_2px_rgba(15,23,42,0.04),0_12px_32px_-16px_rgba(15,23,42,0.10)]";

// Warna logam juara (emas, perak, perunggu): satu-satunya warna hias di papan ini.
const MEDALI = {
  1: { warna: "#c9a227", avatar: "h-16 w-16 sm:h-[72px] sm:w-[72px]", tiang: "h-20 sm:h-24" },
  2: { warna: "#8e9aab", avatar: "h-14 w-14 sm:h-16 sm:w-16", tiang: "h-14 sm:h-16" },
  3: { warna: "#b8763e", avatar: "h-14 w-14 sm:h-16 sm:w-16", tiang: "h-10 sm:h-12" },
};

const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const senin = (d) => {
  const s = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  s.setDate(s.getDate() - ((s.getDay() + 6) % 7));
  return s;
};
/** Awal periode yang memuat `acuan`. */
const awalPeriode = (periode, acuan) =>
  periode === "minggu" ? senin(acuan)
    : periode === "bulan" ? new Date(acuan.getFullYear(), acuan.getMonth(), 1)
      : new Date(acuan.getFullYear(), 0, 1);
const geserPeriode = (periode, acuan, arah) => {
  const d = awalPeriode(periode, acuan);
  if (periode === "minggu") d.setDate(d.getDate() + 7 * arah);
  else if (periode === "bulan") d.setMonth(d.getMonth() + arah);
  else d.setFullYear(d.getFullYear() + arah);
  return d;
};
const labelPeriode = (periode, acuan) => {
  if (periode === "tahun") return String(acuan.getFullYear());
  if (periode === "bulan") return `${BULAN[acuan.getMonth()]} ${acuan.getFullYear()}`;
  const a = senin(acuan);
  const b = new Date(a);
  b.setDate(a.getDate() + 6);
  const kiri = a.getMonth() === b.getMonth()
    ? a.getDate()
    : `${a.getDate()} ${BULAN_PENDEK[a.getMonth()]}${a.getFullYear() !== b.getFullYear() ? ` ${a.getFullYear()}` : ""}`;
  return `${kiri}–${b.getDate()} ${BULAN_PENDEK[b.getMonth()]} ${b.getFullYear()}`;
};

const inisial = (nama) => {
  const kata = (nama || "?").split(/\s+/).filter(Boolean);
  if (kata.length === 1) return kata[0].slice(0, 2).replace(/^./, (h) => h.toUpperCase()); // "Cibodas" → "Ci"
  return kata.slice(0, 2).map((k) => k[0]).join("").toUpperCase();
};

const Avatar = ({ nama, avatar, kotak, className = "", style }) => (
  <div style={style}
    className={`relative shrink-0 overflow-hidden bg-slate-100 font-semibold text-slate-500 ${kotak ? "rounded-xl" : "rounded-full"} ${className}`}>
    <span className="flex h-full w-full items-center justify-center">{inisial(nama)}</span>
    {avatar && (
      <img src={getAvatarUrl(avatar)} alt="" loading="lazy"
        className="absolute inset-0 h-full w-full object-cover"
        onError={(e) => { e.currentTarget.style.display = "none"; }} />
    )}
  </div>
);

/** Kontrol bersegmen di atas latar gelap. */
const Segmen = ({ pilihan, nilai, onPilih, label }) => (
  <div role="group" aria-label={label} className="flex rounded-xl bg-white/[0.07] p-1 ring-1 ring-inset ring-white/10">
    {pilihan.map((p) => (
      <button key={p.key} type="button" aria-pressed={nilai === p.key} onClick={() => onPilih(p.key)}
        className={`flex-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors sm:px-3 ${
          nilai === p.key ? "bg-white text-slate-900 shadow-sm" : "text-white/60 hover:text-white"
        }`}>
        {p.label}
      </button>
    ))}
  </div>
);

const LencanaAnda = ({ teks = "Anda" }) => (
  <span className="shrink-0 rounded-full bg-brand-600 px-1.5 py-px text-[10px] font-semibold text-white">{teks}</span>
);

const Podium = ({ juara, kotak, adalahSaya, labelSaya }) => {
  const kurangiGerak = useReducedMotion();
  const urutan = [juara[1], juara[0], juara[2]].filter(Boolean); // 2 - 1 - 3
  return (
    <div className={`relative overflow-hidden rounded-[20px] border border-slate-200/70 bg-white px-3 pt-6 sm:px-5 ${BAYANGAN}`}>
      <div className="pointer-events-none absolute inset-x-0 top-0 h-36 bg-gradient-to-b from-[#c9a227]/[0.08] to-transparent" />
      <div className="relative flex items-end justify-center gap-2 sm:gap-4">
        {urutan.map((w) => {
          const m = MEDALI[w.rank];
          const saya = adalahSaya(w);
          return (
            <div key={String(w.user_id)} className="flex min-w-0 max-w-[160px] flex-1 flex-col items-center">
              <div className="relative">
                <Avatar nama={w.name} avatar={w.avatar} kotak={kotak}
                  className={`${m.avatar} ${w.rank === 1 ? "text-lg" : "text-base"}`}
                  style={{ boxShadow: `0 0 0 2px #fff, 0 0 0 4px ${m.warna}` }} />
                <span className="absolute -bottom-2.5 left-1/2 grid h-6 w-6 -translate-x-1/2 place-items-center rounded-full text-[11px] font-bold text-white ring-2 ring-white"
                  style={{ background: m.warna }}>
                  {w.rank}
                </span>
              </div>
              <p className="mt-5 line-clamp-2 min-h-[2.5em] text-center text-[13px] font-semibold leading-tight text-slate-900">
                {w.name}
              </p>
              {saya && <span className="mt-1"><LencanaAnda teks={labelSaya} /></span>}
              <p className="mt-1 text-lg font-semibold leading-none tabular-nums text-slate-900">
                {w.score}<span className="ml-1 text-[11px] font-medium text-slate-400">poin</span>
              </p>
              <Motion.div
                initial={kurangiGerak ? false : { scaleY: 0 }}
                animate={{ scaleY: 1 }}
                transition={{ duration: 0.7, ease: EASE, delay: kurangiGerak ? 0 : 0.08 * w.rank }}
                className={`mt-3 w-full origin-bottom rounded-t-2xl ${m.tiang}`}
                style={{ background: `linear-gradient(to bottom, ${m.warna}38, ${m.warna}0d)` }}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
};

const Kerangka = () => (
  <div className="space-y-4" aria-busy="true" aria-label="Memuat peringkat">
    <div className="h-56 animate-pulse rounded-[20px] bg-slate-200/60" />
    <div className="space-y-2">
      {[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="h-14 animate-pulse rounded-2xl bg-slate-200/50" />)}
    </div>
  </div>
);

// Tombol "?" + popup: dari mana peringkat dihitung dan arti jam "datang".
// Lewat portal ke body: induk modal ber-transform membuat `fixed` terkurung di dalam kartunya.
const RINCIAN_SKOR = [
  ["+10", "tiap hari absen lengkap (masuk & pulang)"],
  ["+6", "tiap hari absen masuk tepat waktu"],
  ["+4", "tiap hari hadir"],
  ["−5", "tiap hari terlambat"],
  ["+0,6", "per menit rata-rata datang sebelum jam masuk"],
];
const PenjelasanPeringkat = ({ gelap = true }) => {
  const [buka, setBuka] = useState(false);
  useEffect(() => {
    if (!buka) return undefined;
    // Fase tangkap + stopImmediatePropagation: Escape hanya menutup popup ini, bukan modal peringkat.
    const tutup = (e) => { if (e.key === "Escape") { e.stopImmediatePropagation(); setBuka(false); } };
    window.addEventListener("keydown", tutup, true);
    return () => window.removeEventListener("keydown", tutup, true);
  }, [buka]);
  return (
    <>
      <button type="button" onClick={() => setBuka(true)} aria-label="Cara peringkat dihitung" title="Cara peringkat dihitung"
        className={`inline-grid h-6 w-6 shrink-0 place-items-center rounded-full transition ${gelap ? "text-white/60 hover:bg-white/10 hover:text-white" : "text-slate-400 hover:bg-slate-100 hover:text-slate-700"}`}>
        <FiHelpCircle className="h-4 w-4" />
      </button>
      {buka && createPortal(
        <div className="fixed inset-0 z-[140] flex items-end justify-center bg-slate-950/60 p-3 backdrop-blur-[2px] sm:items-center"
          onClick={(e) => { e.stopPropagation(); setBuka(false); }}>
          <div role="dialog" aria-modal="true" aria-label="Cara peringkat dihitung" onClick={(e) => e.stopPropagation()}
            className="max-h-[88dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-[26px] bg-white shadow-2xl">
            <div className="relative overflow-hidden bg-gradient-to-br from-slate-950 via-[#112642] to-slate-900 px-5 pb-4 pt-5 text-white">
              <div className="pointer-events-none absolute -right-12 -top-16 h-40 w-40 rounded-full bg-amber-400/15 blur-3xl" />
              <div className="relative flex items-start justify-between gap-3">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/50">Penjelasan</p>
                  <h3 className="text-lg font-semibold tracking-tight">Dari mana peringkat ini?</h3>
                </div>
                <button type="button" onClick={() => setBuka(false)} aria-label="Tutup"
                  className="-mr-1 grid h-8 w-8 place-items-center rounded-xl text-white/70 transition hover:bg-white/10 hover:text-white">
                  <FiX className="h-5 w-5" />
                </button>
              </div>
            </div>
            <div className="space-y-4 p-5 text-[13px] leading-relaxed text-slate-600">
              <section>
                <h4 className="mb-1 text-xs font-bold uppercase tracking-[0.12em] text-slate-400">Sumber data</h4>
                <p>Catatan presensi (absen masuk & pulang) pada <b className="text-slate-800">periode yang sedang dipilih</b> — minggu, bulan, atau tahun. Yang dihitung hanya hari berstatus Hadir, Dinas Luar, WFH, atau WFA yang punya jam absen masuk. Izin, sakit, dan cuti tidak ikut.</p>
              </section>
              <section className="rounded-2xl bg-amber-50 p-3.5 ring-1 ring-amber-200/70">
                <h4 className="mb-1 text-xs font-bold uppercase tracking-[0.12em] text-amber-700">Arti jam “datang”</h4>
                <p className="text-slate-700">Jam itu adalah <b>rata-rata jam absen masuk</b> dari semua hari hadir di periode tersebut, bukan jam hari ini. Hari dengan absen masuk siang (mis. dinas luar, atau baru absen setelah keperluan pagi) ikut dihitung dan menarik rata-rata ke atas.</p>
                <p className="mt-2 rounded-xl bg-white/80 px-3 py-2 text-xs text-slate-600">Contoh: 4 hari datang 07.00 + 1 hari absen masuk 15.20 → rata-rata <b className="tabular-nums text-slate-900">08.40</b>.</p>
              </section>
              <section>
                <h4 className="mb-1.5 text-xs font-bold uppercase tracking-[0.12em] text-slate-400">Cara skor dihitung</h4>
                <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl ring-1 ring-slate-200/80">
                  {RINCIAN_SKOR.map(([nilai, ket]) => (
                    <li key={ket} className="flex items-center gap-3 px-3 py-2">
                      <span className={`w-12 shrink-0 text-right text-sm font-semibold tabular-nums ${nilai.startsWith("−") ? "text-rose-600" : "text-slate-900"}`}>{nilai}</span>
                      <span className="text-xs text-slate-600">{ket}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-xs text-slate-500">Skor sama? Yang lebih banyak hari lengkap, lalu yang rata-rata datangnya lebih awal, ditaruh di atas. Peringkat antar desa memakai rata-rata skor seluruh perangkat desa itu.</p>
              </section>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
};

const Kosong = ({ judul, pesan, onUlang }) => (
  <div className="flex flex-col items-center gap-3 py-16 text-center">
    <div className="grid h-12 w-12 place-items-center rounded-2xl bg-white text-slate-400 ring-1 ring-slate-200">
      <LuTrophy className="h-5 w-5" />
    </div>
    <div>
      <p className="text-sm font-semibold text-slate-700">{judul}</p>
      <p className="mx-auto mt-1 max-w-xs text-xs text-slate-500">{pesan}</p>
    </div>
    {onUlang && (
      <button type="button" onClick={onUlang}
        className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800">
        Coba lagi
      </button>
    )}
  </div>
);

// halaman: layar penuh PWA perangkat desa (hero gelap, chip cakupan, tanpa Unduh PDF).
const AttendanceLeaderboardModal = ({
  open, onClose, highlightUserId,
  base = "/absensi", query = "", inline = false, halaman = false, judul = "Peringkat Absen Terbaik",
}) => {
  const [periode, setPeriode] = useState("bulan");
  const [acuan, setAcuan] = useState(() => new Date());
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [galat, setGalat] = useState(false);
  const [katIndex, setKatIndex] = useState(0);
  const [search, setSearch] = useState("");
  const [mode, setMode] = useState("orang");
  const permintaan = useRef(0);
  const aktif = open || inline || halaman;

  const fetchData = useCallback(async () => {
    const id = ++permintaan.current; // abaikan jawaban lama bila periode cepat diganti
    try {
      setLoading(true);
      setGalat(false);
      let url = `${base}/leaderboard?periode=${periode}`;
      if (periode === "minggu") url += `&tanggal=${ymd(senin(acuan))}`;
      else if (periode === "bulan") url += `&bulan=${acuan.getMonth() + 1}&tahun=${acuan.getFullYear()}`;
      else url += `&tahun=${acuan.getFullYear()}`;
      const res = await api.get(url + query);
      if (id !== permintaan.current) return;
      setData(res.data?.data || null);
      setKatIndex(0);
    } catch {
      if (id !== permintaan.current) return;
      setData(null);
      setGalat(true);
    } finally {
      if (id === permintaan.current) setLoading(false);
    }
  }, [periode, acuan, base, query]);

  useEffect(() => {
    if (aktif) fetchData();
  }, [aktif, fetchData]);

  useEffect(() => {
    if (!open || inline) return undefined;
    const tutup = (e) => { if (e.key === "Escape") onClose?.(); };
    window.addEventListener("keydown", tutup);
    return () => window.removeEventListener("keydown", tutup);
  }, [open, inline, onClose]);

  if (!aktif) return null;

  const adaDesa = (data?.desa_categories?.length || 0) > 0;
  const modeDesa = mode === "desa" && adaDesa; // kembali ke perorangan bila data desa kosong
  const categories = (modeDesa ? data?.desa_categories : data?.categories) || [];
  const current = categories[katIndex] || null;
  const ranking = current?.ranking || [];
  const podium = current?.winners || [];
  const kataKunci = search.trim().toLowerCase();
  const filtered = kataKunci
    ? ranking.filter((r) => `${r.name || ""} ${r.keterangan || ""}`.toLowerCase().includes(kataKunci))
    : ranking;
  const skorMaks = Math.max(1, ...ranking.map((r) => r.score || 0));
  const meId = highlightUserId ?? data?.saya?.user_id;
  const adalahSaya = (r) => (modeDesa
    ? !!data?.saya?.desa_id && String(r.desa_id) === String(data.saya.desa_id)
    : meId != null && String(r.user_id) === String(meId));
  const saya = ranking.find(adalahSaya);
  const labelSaya = modeDesa ? "Desa Anda" : "Anda";
  const satuan = modeDesa ? "desa" : "orang";
  const bisaMaju = geserPeriode(periode, acuan, 1) <= new Date();

  const gantiMode = (m) => { setMode(m); setKatIndex(0); setSearch(""); };
  const lompatKe = (r) => {
    setSearch("");
    requestAnimationFrame(() => {
      document.getElementById(`peringkat-${r.user_id}`)?.scrollIntoView({ block: "center", behavior: "smooth" });
    });
  };

  const handlePDF = async () => {
    try {
      const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
        import("jspdf"),
        import("jspdf-autotable"),
      ]);
      const doc = new jsPDF("p", "mm", "a4");
      doc.setFontSize(14);
      doc.text(`${judul} — ${current.label}`, 12, 15);
      doc.setFontSize(10);
      doc.text(`Periode: ${labelPeriode(periode, acuan)}`, 12, 21);
      autoTable(doc, {
        startY: 26,
        head: [["#", modeDesa ? "Desa" : "Nama", "Keterangan", "Skor"]],
        body: filtered.map((r) => [
          r.rank,
          r.name,
          [r.keterangan || `${r.attendance_days} hari hadir, datang ${r.average_arrival}`, r.persen_hadir != null && `${r.persen_hadir}% hadir`].filter(Boolean).join(" • "),
          r.score,
        ]),
        headStyles: { fillColor: [17, 38, 66] },
        styles: { fontSize: 9 },
      });
      doc.save(`peringkat-${current.key}-${data.periode_start}.pdf`);
    } catch (err) {
      console.error("Unduh PDF peringkat error:", err);
      toast.error("Gagal membuat PDF");
    }
  };

  const kontrol = (
    <>
      {adaDesa && <Segmen label="Jenis peringkat" pilihan={MODE} nilai={modeDesa ? "desa" : "orang"} onPilih={gantiMode} />}
      <div className="grid gap-2 sm:flex">
        <div className="sm:shrink-0">
          <Segmen label="Periode" pilihan={PERIODE} nilai={periode} onPilih={(p) => { setPeriode(p); setAcuan(new Date()); }} />
        </div>
        <div className="flex min-w-0 flex-1 items-center justify-between rounded-xl bg-white/[0.07] p-1 ring-1 ring-inset ring-white/10">
          <button type="button" aria-label="Periode sebelumnya" onClick={() => setAcuan(geserPeriode(periode, acuan, -1))}
            className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-white/70 transition hover:bg-white/10 hover:text-white">
            <FiChevronLeft className="h-4 w-4" />
          </button>
          <span className="truncate px-1 text-xs font-semibold tabular-nums">{labelPeriode(periode, acuan)}</span>
          <button type="button" aria-label="Periode berikutnya" disabled={!bisaMaju} onClick={() => setAcuan(geserPeriode(periode, acuan, 1))}
            className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-white/70 transition hover:bg-white/10 hover:text-white disabled:pointer-events-none disabled:opacity-30">
            <FiChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </>
  );

  const header = (
    <div className={`relative shrink-0 overflow-hidden bg-gradient-to-br from-slate-950 via-[#112642] to-slate-900 text-white ${
      inline ? "px-5 py-5 sm:px-6" : "px-5 pb-4 pt-3"
    }`}>
      <div className="pointer-events-none absolute -right-16 -top-24 h-56 w-56 rounded-full bg-brand-600/20 blur-3xl" />
      {!inline && <div className="relative mx-auto mb-3 h-1 w-10 rounded-full bg-white/20 sm:hidden" />}
      <div className={`relative ${inline ? "lg:flex lg:items-end lg:justify-between lg:gap-8" : ""}`}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold tracking-tight sm:text-xl">{judul}</h2>
            <div className="mt-0.5 flex min-w-0 items-center gap-1">
              <p className="truncate text-xs text-white/55">Skor: lengkap, tepat waktu, hadir, datang awal</p>
              <PenjelasanPeringkat />
            </div>
          </div>
          {!inline && (
            <button type="button" onClick={onClose} aria-label="Tutup"
              className="-mr-1 grid h-9 w-9 shrink-0 place-items-center rounded-xl text-white/70 transition hover:bg-white/10 hover:text-white">
              <FiX className="h-5 w-5" />
            </button>
          )}
        </div>
        <div className={`mt-3.5 space-y-2 ${inline ? "lg:mt-0 lg:w-[460px] lg:shrink-0" : ""}`}>
          {kontrol}
        </div>
      </div>
    </div>
  );

  const isi = loading ? <Kerangka /> : galat ? (
    <Kosong judul="Peringkat gagal dimuat" pesan="Periksa sambungan internet lalu coba lagi." onUlang={fetchData} />
  ) : !current || ranking.length === 0 ? (
    <Kosong judul="Belum ada data peringkat" pesan="Belum ada presensi tercatat pada periode ini. Coba periode sebelumnya." />
  ) : (
    // grid-cols-1 = minmax(0,1fr): tanpa itu kolom HP melebar mengikuti teks terpanjang dan isi terpotong.
    <div className={inline ? "grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start" : "space-y-4"}>
      <div className={`space-y-3 ${inline ? "lg:sticky lg:top-4" : ""}`}>
        {podium.length > 0 && <Podium juara={podium} kotak={modeDesa} adalahSaya={adalahSaya} labelSaya={labelSaya} />}
        {saya && !halaman && (
          <button type="button" onClick={() => lompatKe(saya)}
            className={`flex w-full items-center gap-3 rounded-[20px] border border-slate-200/70 bg-white p-3 text-left transition hover:border-slate-300 ${BAYANGAN}`}>
            <div className="grid h-12 min-w-12 shrink-0 place-items-center rounded-2xl bg-slate-950 px-2 text-white">
              <span className="text-base font-semibold tabular-nums">#{saya.rank}</span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">Posisi {labelSaya}</p>
              <p className="truncate text-sm font-semibold text-slate-900">
                dari {ranking.length} {satuan} <span className="font-normal text-slate-400">· {saya.score} poin</span>
              </p>
            </div>
            <LuLocateFixed className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
          </button>
        )}
        {modeDesa && (
          <p className="px-1 text-[11px] leading-relaxed text-slate-500">
            Skor desa = rata-rata skor seluruh perangkat yang berhak presensi; yang belum aktivasi atau tidak absen dihitung 0. Desa tanpa titik kantor belum diperingkat.
          </p>
        )}
      </div>

      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <FiSearch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input type="search" value={search} onChange={(e) => setSearch(e.target.value)}
              placeholder={modeDesa ? "Cari desa atau kecamatan" : "Cari nama"}
              aria-label={modeDesa ? "Cari desa" : "Cari nama"}
              className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:outline-none focus:ring-4 focus:ring-slate-900/5" />
          </div>
          <span className="shrink-0 text-xs tabular-nums text-slate-400">{filtered.length} {satuan}</span>
        </div>
        {filtered.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-400">Tidak ada yang cocok dengan “{search}”.</p>
        ) : (
          <ul className={`divide-y divide-slate-100 overflow-hidden rounded-[20px] border border-slate-200/70 bg-white ${BAYANGAN}`}>
            {filtered.map((r) => {
              const milikSaya = adalahSaya(r);
              const medali = MEDALI[r.rank];
              return (
                <li key={String(r.user_id)} id={`peringkat-${r.user_id}`}
                  className={`flex items-center gap-3 px-3 py-2.5 sm:px-4 ${milikSaya ? "bg-brand-50/70" : ""}`}>
                  <span className="w-7 shrink-0 text-center text-[13px] font-semibold tabular-nums text-slate-400"
                    style={medali ? { color: medali.warna } : undefined}>
                    {r.rank}
                  </span>
                  <Avatar nama={r.name} avatar={r.avatar} kotak={modeDesa} className="h-10 w-10 text-xs" />
                  <div className="min-w-0 flex-1">
                    <p className="flex min-w-0 items-center gap-1.5 text-sm font-medium text-slate-900">
                      <span className="truncate">{r.name}</span>
                      {milikSaya && <LencanaAnda teks={labelSaya} />}
                    </p>
                    {halaman ? (
                      // Layar HP sempit: keterangan dipecah jadi chip yang boleh turun baris, bukan dipotong.
                      <div className="mt-1 flex flex-wrap gap-1">
                        {(r.keterangan || `${r.attendance_days} hari hadir • datang ${r.average_arrival}`).split(" • ").map((k) => (
                          <span key={k} className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium leading-none text-slate-500">{k}</span>
                        ))}
                      </div>
                    ) : (
                      <p className="line-clamp-2 text-xs leading-snug text-slate-500">
                        {r.keterangan || `${r.attendance_days} hari hadir · datang ${r.average_arrival}`}
                      </p>
                    )}
                  </div>
                  <div className="w-14 shrink-0 text-right sm:w-20">
                    <p className="text-sm font-semibold tabular-nums text-slate-900">{r.score}</p>
                    <div className="mt-1 h-1 overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full rounded-full bg-[#112642]/70"
                        style={{ width: `${Math.max(0, Math.min(100, ((r.score || 0) / skorMaks) * 100))}%` }} />
                    </div>
                    {r.persen_hadir != null && (
                      <p className="mt-1 whitespace-nowrap text-[10px] tabular-nums text-slate-400">{r.persen_hadir}% hadir</p>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );

  const badan = (
    <div className={`flex-1 space-y-4 bg-slate-50 ${inline ? "p-4 sm:p-6" : "overflow-y-auto overscroll-contain p-4 sm:p-5"}`}>
      {categories.length > 1 && (
        <div role="tablist" aria-label="Cakupan peringkat"
          className="grid auto-cols-fr grid-flow-col gap-1 rounded-2xl bg-slate-200/50 p-1">
          {categories.map((c, i) => (
            <button key={c.key} type="button" role="tab" aria-selected={i === katIndex}
              onClick={() => { setKatIndex(i); setSearch(""); }}
              title={c.label}
              className={`min-w-0 rounded-xl px-2 py-1.5 text-center transition-colors ${
                i === katIndex ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"
              }`}>
              <span className="block truncate text-xs font-semibold">{c.label}</span>
              <span className="block text-[10px] font-medium tabular-nums text-slate-400">{c.total} {satuan}</span>
            </button>
          ))}
        </div>
      )}
      {(inline || (categories.length === 1 && current)) && (
        <div className="flex items-center justify-between gap-3 px-1">
          <p className="truncate text-xs font-semibold text-slate-500">{categories.length === 1 ? current?.label : ""}</p>
          {inline && (
            <button type="button" onClick={handlePDF} disabled={!current || ranking.length === 0}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-50 hover:text-slate-900 disabled:pointer-events-none disabled:opacity-40">
              <LuFileText className="h-4 w-4" /> Unduh PDF
            </button>
          )}
        </div>
      )}
      {isi}
    </div>
  );

  if (halaman) {
    return (
      <div className="fixed inset-0 z-[70] overflow-y-auto overscroll-contain bg-slate-50 pt-[env(safe-area-inset-top)]">
        <div className="mx-auto max-w-lg space-y-4 px-4 pt-4 pb-[calc(6rem+env(safe-area-inset-bottom))]">
          <section className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-slate-950 via-[#112642] to-slate-900 p-5 text-white shadow-xl shadow-slate-900/25">
            <div className="pointer-events-none absolute -right-14 -top-16 h-52 w-52 rounded-full bg-amber-400/15 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-20 -left-16 h-52 w-52 rounded-full bg-sky-500/15 blur-3xl" />
            <div className="relative">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/60">{judul}</p>
                  <h1 className="text-[22px] font-black leading-tight">{modeDesa ? "Juara Antar Desa" : "Papan Juara"}</h1>
                  <p className="mt-1 text-xs leading-relaxed text-white/55">
                    Skor dari kelengkapan, ketepatan waktu, kehadiran, dan datang awal. <PenjelasanPeringkat />
                  </p>
                </div>
                <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-amber-400/15 ring-1 ring-amber-300/30">
                  <LuTrophy className="h-6 w-6 text-amber-300" />
                </div>
              </div>
              <div className="mt-4 space-y-2">{kontrol}</div>
              {saya && !loading && (
                <button type="button" onClick={() => lompatKe(saya)}
                  className="mt-3 flex w-full items-center gap-3 rounded-2xl bg-white/10 p-3 text-left ring-1 ring-white/15 backdrop-blur transition active:scale-[0.99]">
                  <span className="min-w-[3.25rem] text-center text-[28px] font-black leading-none tabular-nums text-amber-300">#{saya.rank}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[10px] font-bold uppercase tracking-[0.14em] text-white/55">Posisi {labelSaya}</span>
                    <span className="block truncate text-sm font-bold">
                      dari {ranking.length} {satuan} <span className="font-medium text-white/55">· {saya.score} poin</span>
                    </span>
                  </span>
                  <LuLocateFixed className="h-4 w-4 shrink-0 text-white/60" aria-hidden />
                </button>
              )}
            </div>
          </section>

          {categories.length > 1 && (
            <div role="tablist" aria-label="Cakupan peringkat" className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {categories.map((c, i) => (
                <button key={c.key} type="button" role="tab" aria-selected={i === katIndex}
                  onClick={() => { setKatIndex(i); setSearch(""); }}
                  className={`flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold transition active:scale-95 ${
                    i === katIndex ? "bg-slate-900 text-white shadow-md shadow-slate-900/20" : "bg-white text-slate-600 ring-1 ring-slate-200"
                  }`}>
                  {c.label}
                  <span className={`rounded-full px-1.5 py-px text-[10px] tabular-nums ${i === katIndex ? "bg-white/15 text-white/80" : "bg-slate-100 text-slate-500"}`}>{c.total}</span>
                </button>
              ))}
            </div>
          )}

          {isi}
        </div>
      </div>
    );
  }

  if (inline) {
    return (
      <section className={`overflow-hidden rounded-[20px] border border-slate-200/70 bg-slate-50 ${BAYANGAN}`}>
        {header}
        {badan}
      </section>
    );
  }

  return (
    <AnimatePresence>
      <Motion.div
        className="fixed inset-0 z-[120] flex items-end justify-center bg-slate-950/60 backdrop-blur-[2px] sm:items-center sm:p-4"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
      >
        <Motion.div
          role="dialog" aria-modal="true" aria-label={judul}
          initial={{ y: 48, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 32, opacity: 0 }}
          transition={{ duration: 0.35, ease: EASE }}
          onClick={(e) => e.stopPropagation()}
          className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-[28px] bg-slate-50 shadow-2xl sm:rounded-[28px]"
        >
          {header}
          {badan}
        </Motion.div>
      </Motion.div>
    </AnimatePresence>
  );
};

export default AttendanceLeaderboardModal;
