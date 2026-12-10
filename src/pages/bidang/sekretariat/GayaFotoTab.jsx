import React, { useEffect, useMemo, useState } from "react";
import { FiCamera, FiCheck, FiSearch, FiUsers, FiSave } from "react-icons/fi";
import api from "../../../api";
import { showAlert } from "../../../components/AlertPopup";
import ContohGaya from "../../pegawai/gaya-foto/ContohGaya";
import { TEMPLATE_GAYA } from "../../pegawai/gaya-foto/katalog";

const URL_GAYA = "/absensi/admin/gaya-foto";

// Superadmin memilih template gaya foto aktif dan pegawai yang wajib berpose saat presensi.
export default function GayaFotoTab({ pegawai, muatPegawai }) {
  const [templateMasuk, setTemplateMasuk] = useState(new Set());
  const [templatePulang, setTemplatePulang] = useState(new Set());
  const [jenis, setJenis] = useState("masuk");
  // Grid template menyunting daftar milik jenis absen yang sedang dipilih.
  const [templateAktif, setTemplateAktif] = jenis === "masuk" ? [templateMasuk, setTemplateMasuk] : [templatePulang, setTemplatePulang];
  const [pegawaiAktif, setPegawaiAktif] = useState(new Set());
  const [cari, setCari] = useState("");
  const [memuat, setMemuat] = useState(true);
  const [menyimpan, setMenyimpan] = useState(false);

  useEffect(() => {
    if (!pegawai?.length) muatPegawai?.();
    api.get(URL_GAYA)
      .then((r) => {
        setTemplateMasuk(new Set(r.data?.data?.template || []));
        setTemplatePulang(new Set(r.data?.data?.template_pulang || []));
        setPegawaiAktif(new Set((r.data?.data?.pegawai || []).map(String)));
      })
      .catch((e) => showAlert({ icon: "error", title: "Gagal", text: e.response?.data?.message || "Gagal memuat pengaturan gaya foto" }))
      .finally(() => setMemuat(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const nama = (p) => p.pegawai?.nama_pegawai || p.name || "";
  const tersaring = useMemo(() => {
    const q = cari.trim().toLowerCase();
    return (pegawai || []).filter((p) => !q || `${nama(p)} ${p.pegawai?.jabatan || ""}`.toLowerCase().includes(q));
  }, [pegawai, cari]);

  const ubah = (setter, kunci) => setter((lama) => {
    const baru = new Set(lama);
    baru.has(kunci) ? baru.delete(kunci) : baru.add(kunci);
    return baru;
  });
  const pilihHasil = () => setPegawaiAktif((lama) => new Set([...lama, ...tersaring.map((p) => String(p.id))]));

  const simpan = async () => {
    setMenyimpan(true);
    try {
      await api.put(URL_GAYA, { template: [...templateMasuk], template_pulang: [...templatePulang], pegawai: [...pegawaiAktif] });
      showAlert({ icon: "success", title: "Berhasil", text: "Pengaturan gaya foto disimpan", timer: 1500 });
    } catch (e) {
      showAlert({ icon: "error", title: "Gagal", text: e.response?.data?.message || "Gagal menyimpan pengaturan gaya foto" });
    } finally {
      setMenyimpan(false);
    }
  };

  if (memuat) {
    return (
      <div className="flex justify-center py-16">
        <div className="w-9 h-9 border-[3px] border-slate-200 border-t-[#112642] rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-gradient-to-r from-slate-900 to-[#112642] text-white p-5 flex items-start gap-3 shadow-sm">
        <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0"><FiCamera className="h-5 w-5" /></div>
        <div>
          <h3 className="font-bold">Gaya Foto Presensi</h3>
          <p className="text-xs text-white/70 mt-0.5 leading-relaxed">
            Pegawai terpilih wajib berpose sesuai salah satu template aktif (dipilih acak) saat foto presensi. Template absen masuk dan absen pulang diatur terpisah; bila salah satunya kosong, absen itu memakai foto biasa.
          </p>
        </div>
      </div>

      {/* Template */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex flex-wrap items-center gap-3">
            <h4 className="font-bold text-slate-800 text-sm">Template aktif</h4>
            <div className="inline-flex p-1 rounded-xl bg-slate-100">
              {[["masuk", "Absen Masuk", templateMasuk], ["pulang", "Absen Pulang", templatePulang]].map(([k, label, set]) => (
                <button key={k} onClick={() => setJenis(k)} className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${jenis === k ? "bg-white text-[#112642] shadow-sm" : "text-slate-500 hover:text-slate-700"}`}>
                  {label} <span className={jenis === k ? "text-slate-400" : "text-slate-400/80"}>({set.size}/{TEMPLATE_GAYA.length})</span>
                </button>
              ))}
            </div>
          </div>
          <div className="flex gap-2">
            <button onClick={() => setTemplateAktif(new Set(TEMPLATE_GAYA.map((t) => t.id)))} className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-600 cursor-pointer">Pilih semua</button>
            <button onClick={() => setTemplateAktif(new Set())} className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-600 cursor-pointer">Kosongkan</button>
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {TEMPLATE_GAYA.map((t) => {
            const aktif = templateAktif.has(t.id);
            return (
              <button
                key={t.id}
                onClick={() => ubah(setTemplateAktif, t.id)}
                className={`rounded-2xl border p-3 flex flex-col items-center gap-2 text-center transition cursor-pointer ${aktif ? "bg-white" : "bg-slate-50 border-slate-200 opacity-70 hover:opacity-100"}`}
                style={aktif ? { borderColor: t.warna, boxShadow: `0 0 0 3px ${t.warna}33` } : undefined}
              >
                <ContohGaya template={t} ukuran={96} />
                <span className="text-xs font-bold text-slate-700 leading-tight">{t.nama}</span>
                <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${aktif ? "text-white" : "bg-slate-200 text-slate-500"}`} style={aktif ? { background: t.warna } : undefined}>
                  {aktif && <FiCheck className="h-3 w-3" />}{aktif ? "Aktif" : "Pilih"}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Pegawai */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h4 className="font-bold text-slate-800 text-sm flex items-center gap-2"><FiUsers className="h-4 w-4 text-slate-400" />{pegawaiAktif.size} pegawai dipilih</h4>
          <div className="flex gap-2">
            <button onClick={pilihHasil} className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-600 cursor-pointer">Pilih semua hasil cari</button>
            <button onClick={() => setPegawaiAktif(new Set())} className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-600 cursor-pointer">Kosongkan</button>
          </div>
        </div>
        <div className="relative mb-3">
          <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input value={cari} onChange={(e) => setCari(e.target.value)} placeholder="Cari nama atau jabatan..." className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#112642]/20" />
        </div>
        <div className="max-h-[420px] overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-100">
          {tersaring.length === 0 ? (
            <p className="text-center text-xs text-slate-400 py-8">Tidak ada pegawai</p>
          ) : tersaring.map((p) => {
            const id = String(p.id), ya = pegawaiAktif.has(id);
            return (
              <label key={id} className={`flex items-center gap-3 px-3 py-2.5 cursor-pointer hover:bg-slate-50 ${ya ? "bg-slate-50" : ""}`}>
                <input type="checkbox" checked={ya} onChange={() => ubah(setPegawaiAktif, id)} className="h-4 w-4 accent-[#112642]" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-700 truncate">{nama(p)}</p>
                  {p.pegawai?.jabatan && <p className="text-[11px] text-slate-400 truncate">{p.pegawai.jabatan}</p>}
                </div>
              </label>
            );
          })}
        </div>
      </div>

      <div className="flex justify-end">
        <button onClick={simpan} disabled={menyimpan} className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-slate-900 to-[#112642] text-white text-sm font-bold flex items-center gap-2 disabled:opacity-50 cursor-pointer shadow-sm">
          {menyimpan ? <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> : <FiSave className="h-4 w-4" />}
          Simpan
        </button>
      </div>
    </div>
  );
}
