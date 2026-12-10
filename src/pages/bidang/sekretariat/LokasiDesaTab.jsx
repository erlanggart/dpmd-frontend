import React, { useState, useEffect, useCallback, useMemo } from "react";
import { MapContainer, Marker, Circle, TileLayer, useMapEvents, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { FiMapPin, FiX, FiSearch, FiCrosshair, FiSave, FiInfo } from "react-icons/fi";
import { LuRefreshCw } from "react-icons/lu";
import api from "../../../api";
import { showAlert } from "../../../components/AlertPopup";

// Marker default Leaflet tidak muncul tanpa ini (bundler tidak ikut membawa asetnya).
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: "https://unpkg.com/leaflet@1.7.1/dist/images/marker-icon-2x.png",
  iconUrl: "https://unpkg.com/leaflet@1.7.1/dist/images/marker-icon.png",
  shadowUrl: "https://unpkg.com/leaflet@1.7.1/dist/images/marker-shadow.png",
});

const CIBINONG = { lat: -6.4815, lng: 106.854 };

/** Klik peta untuk memindahkan titik. */
const PemilihTitik = ({ onPilih }) => {
  useMapEvents({
    click(e) {
      onPilih(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
};

/** Geser peta saat koordinat diubah lewat input teks. */
const PusatkanPeta = ({ lat, lng }) => {
  const map = useMap();
  useEffect(() => {
    if (Number.isFinite(lat) && Number.isFinite(lng)) map.setView([lat, lng], map.getZoom());
  }, [lat, lng, map]);
  return null;
};

const namaDesa = (d) => `${d.status_pemerintahan === "kelurahan" ? "Kel." : "Desa"} ${d.nama}`;

const LokasiDesaTab = ({ radius = 200 }) => {
  const [kecamatans, setKecamatans] = useState([]);
  const [kecId, setKecId] = useState("");
  const [desas, setDesas] = useState([]);
  const [loading, setLoading] = useState(false);
  const [q, setQ] = useState("");
  const [hanyaBelum, setHanyaBelum] = useState(false);

  const [target, setTarget] = useState(null); // desa yang sedang diatur
  const [form, setForm] = useState({ latitude: "", longitude: "" });
  const [pusatAwal, setPusatAwal] = useState({ lat: CIBINONG.lat, lng: CIBINONG.lng, zoom: 14 });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api
      .get("/kecamatans")
      .then((r) => setKecamatans(r.data?.data || []))
      .catch((error) => console.error("Error memuat kecamatan:", error));
  }, []);

  const fetchData = useCallback(async () => {
    if (!kecId) {
      setDesas([]);
      return;
    }
    try {
      setLoading(true);
      const res = await api.get("/absensi-perangkat/admin/lokasi-desa", { params: { kecamatan_id: kecId } });
      if (res.data.success) setDesas(res.data.data || []);
    } catch (error) {
      console.error("Error memuat lokasi desa:", error);
      showAlert({ icon: "error", title: "Gagal", text: error.response?.data?.message || "Tidak bisa memuat daftar desa" });
    } finally {
      setLoading(false);
    }
  }, [kecId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const bertitik = (d) => d.latitude !== null && d.longitude !== null;
  const jumlahBertitik = desas.filter(bertitik).length;

  const tampil = useMemo(() => {
    const kata = q.trim().toLowerCase();
    return desas.filter((d) => (!kata || d.nama.toLowerCase().includes(kata)) && (!hanyaBelum || !bertitik(d)));
  }, [desas, q, hanyaBelum]);

  const bukaAtur = (d) => {
    let pusat;
    if (bertitik(d)) {
      pusat = { lat: d.latitude, lng: d.longitude, zoom: 16 };
    } else {
      // Titik rata-rata desa lain di kecamatan ini, kalau tidak ada pakai Cibinong
      const lain = desas.filter(bertitik);
      pusat = lain.length
        ? {
            lat: lain.reduce((s, x) => s + x.latitude, 0) / lain.length,
            lng: lain.reduce((s, x) => s + x.longitude, 0) / lain.length,
            zoom: 14,
          }
        : { ...CIBINONG, zoom: 14 };
    }
    setPusatAwal(pusat);
    setForm({
      latitude: Number(pusat.lat.toFixed(7)),
      longitude: Number(pusat.lng.toFixed(7)),
    });
    setTarget(d);
  };

  const pilihTitik = (lat, lng) => {
    setForm({ latitude: Number(lat.toFixed(7)), longitude: Number(lng.toFixed(7)) });
  };

  const pakaiLokasiSaya = () => {
    if (!navigator.geolocation) {
      showAlert({ icon: "error", title: "Tidak didukung", text: "Perangkat ini tidak mendukung GPS" });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => pilihTitik(pos.coords.latitude, pos.coords.longitude),
      () => showAlert({ icon: "error", title: "Gagal", text: "Tidak bisa mengambil lokasi. Izinkan akses lokasi di browser." }),
      { enableHighAccuracy: true, timeout: 15000 }
    );
  };

  const simpan = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      const res = await api.put(`/absensi-perangkat/admin/lokasi-desa/${target.desa_id}`, {
        latitude: form.latitude,
        longitude: form.longitude,
      });
      if (res.data.success) {
        showAlert({ icon: "success", title: "Tersimpan", text: res.data.message, timer: 2200 });
        setTarget(null);
        fetchData();
      }
    } catch (error) {
      showAlert({
        icon: "error",
        title: "Gagal menyimpan",
        text: error.response?.data?.message || "Terjadi kesalahan",
      });
    } finally {
      setSaving(false);
    }
  };

  const lat = parseFloat(form.latitude);
  const lng = parseFloat(form.longitude);
  const titikValid = Number.isFinite(lat) && Number.isFinite(lng);

  const labelInput = "block text-xs font-semibold text-slate-600 mb-1.5";
  const gayaInput =
    "w-full px-3 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-cyan-500 focus:border-transparent text-sm";

  return (
    <div className="space-y-4">
      <div className="bg-cyan-50 border border-cyan-100 rounded-2xl p-4 flex gap-3">
        <FiInfo className="w-5 h-5 text-cyan-600 flex-shrink-0 mt-0.5" />
        <div className="text-sm text-slate-600 leading-relaxed">
          <p className="font-semibold text-slate-700 mb-1">Titik kantor desa</p>
          Perangkat desa hanya bisa presensi dalam radius <strong>{radius} m</strong> dari titik kantor desanya.
          Pilih kecamatan, lalu atur titik desa yang belum bertitik.
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <select
          value={kecId}
          onChange={(e) => setKecId(e.target.value)}
          className="px-3 py-2.5 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-cyan-500 min-w-[220px]"
        >
          <option value="">— Pilih Kecamatan —</option>
          {kecamatans.map((k) => (
            <option key={k.id} value={k.id}>
              {k.nama}
            </option>
          ))}
        </select>
        {kecId && (
          <>
            <div className="relative flex-1 min-w-[200px]">
              <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Cari nama desa..."
                className="w-full pl-10 pr-4 py-2.5 border border-slate-200 rounded-xl focus:ring-2 focus:ring-cyan-500 text-sm"
              />
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-600 cursor-pointer">
              <input type="checkbox" checked={hanyaBelum} onChange={(e) => setHanyaBelum(e.target.checked)} />
              Hanya yang belum bertitik
            </label>
            <button
              onClick={fetchData}
              className="p-2.5 border border-slate-200 rounded-xl hover:bg-slate-50 transition"
              title="Muat ulang"
            >
              <LuRefreshCw className={`w-4 h-4 text-slate-500 ${loading ? "animate-spin" : ""}`} />
            </button>
          </>
        )}
      </div>

      {!kecId ? (
        <div className="bg-white rounded-2xl border border-slate-100 text-center py-14 px-4">
          <FiMapPin className="w-12 h-12 text-slate-200 mx-auto mb-3" />
          <p className="font-semibold text-slate-700">Pilih kecamatan terlebih dahulu</p>
          <p className="text-sm text-slate-400 mt-1">Daftar desa dan titik kantornya akan tampil di sini.</p>
        </div>
      ) : loading ? (
        <div className="flex justify-center py-16">
          <div className="w-9 h-9 border-[3px] border-cyan-200 border-t-cyan-500 rounded-full animate-spin" />
        </div>
      ) : (
        <>
          <p className="text-sm text-slate-500">
            <strong className="text-slate-700">{jumlahBertitik}</strong> dari{" "}
            <strong className="text-slate-700">{desas.length}</strong> desa sudah bertitik
          </p>
          {tampil.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-100 text-center py-10 text-sm text-slate-400">
              Tidak ada desa yang cocok.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {tampil.map((d) => (
                <div key={d.desa_id} className="bg-white rounded-2xl border border-slate-100 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-bold text-slate-800 truncate">{namaDesa(d)}</p>
                      <p className="text-xs text-slate-400">{d.jumlah_perangkat} perangkat</p>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border flex-shrink-0 ${
                        bertitik(d)
                          ? "bg-emerald-50 text-emerald-600 border-emerald-200"
                          : "bg-amber-50 text-amber-600 border-amber-200"
                      }`}
                    >
                      {bertitik(d) ? "Bertitik" : "Belum ada titik"}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 mt-3 pt-3 border-t border-slate-100">
                    {bertitik(d) ? (
                      <span className="flex items-center gap-2 text-sm text-slate-700 font-mono min-w-0">
                        <FiMapPin className="w-4 h-4 text-cyan-500 flex-shrink-0" />
                        <span className="truncate">
                          {d.latitude.toFixed(6)}, {d.longitude.toFixed(6)}
                        </span>
                      </span>
                    ) : (
                      <span className="text-xs text-slate-400">Perangkat belum bisa presensi</span>
                    )}
                    <div className="flex-1" />
                    <button
                      onClick={() => bukaAtur(d)}
                      className="px-3 py-1.5 text-xs font-semibold text-cyan-600 border border-cyan-200 hover:bg-cyan-50 rounded-lg transition"
                    >
                      Atur titik
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {target && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-[1000]">
          <form
            onSubmit={simpan}
            className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[92vh] overflow-y-auto"
          >
            <div className="sticky top-0 bg-white flex items-center justify-between p-5 border-b border-slate-100 z-10">
              <h3 className="font-bold text-slate-800">Atur titik kantor — {namaDesa(target)}</h3>
              <button
                type="button"
                onClick={() => setTarget(null)}
                className="p-1.5 hover:bg-slate-100 rounded-lg transition"
              >
                <FiX className="w-5 h-5 text-slate-500" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className={`${labelInput} mb-0`}>Klik peta atau geser penanda</label>
                  <button
                    type="button"
                    onClick={pakaiLokasiSaya}
                    className="flex items-center gap-1.5 text-xs font-semibold text-cyan-600 hover:text-cyan-700"
                  >
                    <FiCrosshair className="w-3.5 h-3.5" />
                    Gunakan lokasi saya
                  </button>
                </div>
                <div className="h-80 rounded-xl overflow-hidden border border-slate-200">
                  <MapContainer center={[pusatAwal.lat, pusatAwal.lng]} zoom={pusatAwal.zoom} className="w-full h-full">
                    <TileLayer
                      url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                      attribution="&copy; OpenStreetMap"
                    />
                    {titikValid && (
                      <>
                        <Marker
                          position={[lat, lng]}
                          draggable
                          eventHandlers={{
                            dragend(e) {
                              const p = e.target.getLatLng();
                              pilihTitik(p.lat, p.lng);
                            },
                          }}
                        />
                        <Circle
                          center={[lat, lng]}
                          radius={Number(radius) || 200}
                          pathOptions={{ color: "#06b6d4", fillColor: "#06b6d4", fillOpacity: 0.15 }}
                        />
                        <PusatkanPeta lat={lat} lng={lng} />
                      </>
                    )}
                    <PemilihTitik onPilih={pilihTitik} />
                  </MapContainer>
                </div>
                <p className="text-[11px] text-slate-400 mt-1.5">
                  Lingkaran = radius presensi {radius} m dari titik ini
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelInput}>Latitude</label>
                  <input
                    type="number"
                    step="any"
                    value={form.latitude}
                    onChange={(e) => setForm((f) => ({ ...f, latitude: e.target.value }))}
                    className={`${gayaInput} font-mono`}
                  />
                </div>
                <div>
                  <label className={labelInput}>Longitude</label>
                  <input
                    type="number"
                    step="any"
                    value={form.longitude}
                    onChange={(e) => setForm((f) => ({ ...f, longitude: e.target.value }))}
                    className={`${gayaInput} font-mono`}
                  />
                </div>
              </div>
            </div>

            <div className="sticky bottom-0 bg-white flex items-center justify-end gap-3 p-5 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setTarget(null)}
                className="px-4 py-2 text-slate-500 hover:bg-slate-50 rounded-xl text-sm font-semibold transition"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving || !titikValid}
                className="flex items-center gap-2 px-5 py-2 bg-gradient-to-r from-cyan-500 to-teal-500 text-white rounded-xl text-sm font-bold shadow-lg shadow-cyan-500/25 disabled:opacity-60 transition"
              >
                <FiSave className="w-4 h-4" />
                {saving ? "Menyimpan..." : "Simpan"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default LokasiDesaTab;
