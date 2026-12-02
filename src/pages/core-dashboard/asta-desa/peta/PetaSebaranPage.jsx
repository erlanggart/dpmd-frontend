/**
 * Peta Sebaran ASTA DESA — replika panel super admin, di dalam Core Dashboard.
 *
 * MENGAPA HALAMAN PENUH, BUKAN TAB. Tab "Peta Sebaran" di halaman Asta Desa
 * menjawab pertanyaan perencana: wilayah mana yang tertinggal, dibaca sebagai
 * gelembung agregat dan tabel peringkat. Halaman ini menjawab pertanyaan yang
 * lain — "apa isi titik ini, layer apa yang berlaku di atasnya, bagaimana
 * cetakannya" — dan itu butuh panel selebar 384 px, empat tumpukan kontrol
 * mengapung, serta peta sebesar layar. Dipaksakan ke dalam kotak tab setinggi
 * 560 px, panelnya saja sudah menutupi sepertiga petanya. Keduanya disimpan;
 * yang ringkas tetap jadi pintu masuk, yang penuh dibuka dari sana.
 *
 * MENGAPA OPENLAYERS, BUKAN LEAFLET YANG SUDAH ADA DI PROYEK INI. Tugasnya bukan
 * "menggambar peta" melainkan "menggambar peta yang sama": cluster beranimasi dan
 * pembukaan cluster berbentuk spiral datang dari ol-ext, legenda dan identifikasi
 * fitur datang dari WMS GeoServer lewat `getFeatureInfoUrl`, dan panel asalnya
 * memakai OpenLayers 8.2.0. Menyusun ulang semuanya di atas Leaflet berarti
 * menebak-nebak sampai mirip, bukan memastikan sama. Leaflet tetap dipakai tab
 * ringkas dan halaman lain — keduanya hidup berdampingan tanpa berebut.
 *
 * PERBEDAAN YANG SUDAH DIKETAHUI dengan panel super admin didaftar di
 * docs/PETA_SEBARAN_ASTA_DESA.md bagian "Batas paritas". Yang terpenting: titik
 * di sini memakai koordinat `lokasi_*`, sedangkan panel memakai `rumah_*`.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
// Dinamai ulang: `Map` dari OpenLayers akan menutupi `Map` bawaan JavaScript di
// seluruh berkas ini, dan berkas sepanjang ini pasti suatu saat butuh yang bawaan.
import OlMap from 'ol/Map';
import View from 'ol/View';
import TileLayer from 'ol/layer/Tile';
import VectorLayer from 'ol/layer/Vector';
import VectorSource from 'ol/source/Vector';
import Feature from 'ol/Feature';
import Point from 'ol/geom/Point';
import Geometry from 'ol/geom/Geometry';
import GeoJSON from 'ol/format/GeoJSON';
import MultiPolygon from 'ol/geom/MultiPolygon';
import { fromLonLat, toLonLat } from 'ol/proj';
import { containsCoordinate } from 'ol/extent';
import SelectCluster from 'ol-ext/interaction/SelectCluster';
import 'ol/ol.css';
import 'ol-ext/dist/ol-ext.css';
import {
  ArrowLeft,
  Crosshair,
  Layers as LayersIcon,
  Loader2,
  MapPin,
  Menu,
  Minus,
  Plus,
  Printer,
  Search,
  User
} from 'lucide-react';
import { Galat, Memuat } from '../ui';
// Panel detail 104 kolom + daftar anggota keluarga sudah ada dan sudah teruji di
// tab Data Sensus. Dipakai ulang di sini, bukan ditulis kembali: tombol "Detail
// Aset" di panel super admin pun hanya membuka halaman detail sensus.
import { PanelDetail } from '../SensusTab';
import PanelPeta from './PanelPeta';
import PilihBanyak from './PilihBanyak';
import { useGeoWilayah } from '../../../../components/landingpage/petaWilayah';
import { ClusterHemat, LayerClusterHemat } from './klasterHemat';
import {
  BASEMAP,
  DURASI_ANIMASI_CLUSTER,
  GRUP_LAYER,
  ID_LAYER_TITIK,
  JARAK_CLUSTER,
  NAMA_LAYER_TITIK,
  NAMA_LAYER_WILAYAH,
  PUSAT,
  ZOOM_AWAL,
  ZOOM_HOME,
  ZOOM_TITIK,
  ambangKuantil,
  atributTitik,
  buatLayer,
  fotoRumah,
  gayaCluster,
  gayaGps,
  gayaHaloGps,
  gayaTitikTerpilih,
  hitungSkala,
  kelasDari,
  layerPenandaKlik,
  layerSorot,
  layerWilayah,
  sumberBasemap,
  urlLegenda
} from './konfigPeta';
import {
  ambilCuaca,
  ambilDesa,
  ambilDetailSensus,
  ambilGeometriWilayah,
  cariKeluarga,
  kunciWilayah,
  useDataPeta
} from './usePetaSebaran';

/**
 * Gaya yang tidak bisa ditulis sebagai kelas Tailwind.
 *
 * Dua hal yang memang butuh CSS sungguhan: aturan @media print (Tailwind tidak
 * bisa menata ulang tata letak cetak selembar A3 dari kelas utilitas) dan bentuk
 * thumb/track slider bawaan peramban. Disuntikkan dari komponen, bukan ditaruh di
 * index.css global, supaya seluruh peta ini tetap satu berkas yang bisa dicabut
 * tanpa meninggalkan sisa.
 */
const GAYA_PETA = `
#peta-sebaran-asta .custom-scrollbar::-webkit-scrollbar { width: 3px; }
#peta-sebaran-asta .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
#peta-sebaran-asta .custom-scrollbar::-webkit-scrollbar-thumb { background: #e2e8f0; border-radius: 10px; }
#peta-sebaran-asta .ol-control { display: none; }
#peta-sebaran-asta input[type=range] { -webkit-appearance: none; background: transparent; }
#peta-sebaran-asta input[type=range]::-webkit-slider-runnable-track {
  width: 100%; height: 6px; cursor: pointer; background: #f1f5f9; border-radius: 10px;
}
#peta-sebaran-asta input[type=range]::-webkit-slider-thumb {
  height: 18px; width: 18px; border-radius: 50%; background: #64748b; cursor: pointer;
  -webkit-appearance: none; margin-top: -6px; border: 2px solid white;
  box-shadow: 0 4px 10px rgba(100, 116, 139, 0.4); transition: all .2s;
}
#peta-sebaran-asta input[type=range]::-webkit-slider-thumb:hover { transform: scale(1.1); }
#peta-sebaran-asta input[type=range]:focus { outline: none; }

@media print {
  @page { size: A3 landscape; margin: 0; }
  body, html {
    width: 420mm !important; height: 297mm !important; background: #fff !important;
    margin: 0 !important; padding: 0 !important; overflow: hidden !important;
  }
  * { transition: none !important; animation: none !important; }

  /* Menyembunyikan sisa aplikasi lewat VISIBILITY, bukan lewat display pada
     anak-anak body. Peta ini bersarang jauh di dalam pohon React (#root > …
     > main > peta), jadi aturan seperti "body > *:not(#peta)" justru akan
     menyembunyikan #root beserta petanya sendiri. Visibility bisa dinyalakan
     kembali pada keturunan, sehingga satu pasang aturan ini cukup tanpa perlu
     tahu bentuk pohonnya — dan tetap benar bila layoutnya suatu saat berubah. */
  body * { visibility: hidden !important; }
  #peta-sebaran-asta, #peta-sebaran-asta * { visibility: visible !important; }

  /* position: fixed melepaskannya dari tata letak induk. Tidak terpotong oleh
     "overflow: hidden" milik CoreDashboardLayout karena elemen fixed hanya
     terpotong oleh leluhur yang ber-transform/filter — dan di jalur ini tidak
     ada. */
  #peta-sebaran-asta {
    position: fixed !important; inset: 0 !important;
    width: 420mm !important; height: 297mm !important;
    background: #fff !important; z-index: 2147483647 !important; overflow: hidden !important;
  }
  #peta-sebaran-asta .sembunyi-cetak,
  #peta-sebaran-asta .sembunyi-cetak * { display: none !important; visibility: hidden !important; }
  #peta-sebaran-asta #peta-kanvas {
    position: absolute !important; top: 2% !important; left: 2% !important;
    width: 73% !important; height: 96% !important;
    border: 2px solid #000 !important; box-sizing: border-box !important;
    z-index: 0 !important; border-radius: 0 !important; overflow: hidden !important;
  }
  #peta-sebaran-asta .ol-viewport, #peta-sebaran-asta .ol-layers,
  #peta-sebaran-asta .ol-layer, #peta-sebaran-asta .ol-layer canvas {
    width: 100% !important; height: 100% !important;
  }
  #peta-sebaran-asta .ol-layer canvas { object-fit: cover !important; object-position: center !important; }
  #peta-sebaran-asta #kertas-cetak {
    display: flex !important; position: absolute !important;
    top: 2% !important; right: 2% !important; width: 21% !important; height: 96% !important;
    background: #fff !important; z-index: 9999 !important; padding: 10px !important;
    box-sizing: border-box !important; border: 2px solid #000 !important; flex-direction: column !important;
  }
}
`;

/**
 * Satu tile contoh sebagai pratinjau basemap.
 *
 * Tile z=10 di atas Kabupaten Bogor (x=822, y=526 pada skema XYZ). Dipakai karena
 * DPMD tidak punya berkas thumbnail seperti ASTA DESA — dan memakai tile sungguhan
 * justru membuat pratinjaunya selalu cocok dengan basemap yang benar-benar tampil,
 * termasuk bila URL sumbernya suatu saat diganti.
 */
const pratinjauBasemap = (id) => {
  switch (id) {
    case 'satellite':
      return 'https://mt1.google.com/vt/lyrs=s&x=822&y=526&z=10';
    case 'hybrid':
      return 'https://mt1.google.com/vt/lyrs=y&x=822&y=526&z=10';
    case 'esri':
      return 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/10/526/822';
    default:
      return 'https://tile.openstreetmap.org/10/822/526.png';
  }
};

/** Tombol bundar mengapung — satu bentuk untuk seluruh kontrol kanan bawah. */
const TombolKontrol = ({ judul, onClick, children, memuat = false }) => (
  <button
    type="button"
    onClick={onClick}
    title={judul}
    aria-label={judul}
    className="relative flex h-14 w-14 items-center justify-center rounded-3xl border border-white bg-white/90 text-slate-600 shadow-2xl backdrop-blur-xl transition-all hover:scale-110 hover:text-slate-900 active:scale-90"
  >
    {memuat && <span className="absolute inset-0 animate-ping rounded-3xl bg-slate-500/20" />}
    {children}
  </button>
);

/** Kunci satu desa: nama desa bisa kembar antar-kecamatan. */
const kunciDesa = (kec, nama) => `${kunciWilayah(kec)}|${kunciWilayah(nama)}`;

/** kunci kecamatan -> Set kunci desa yang dipilih di kecamatan itu. */
const desaPerKecamatan = (desa) => {
  const m = new Map();
  desa.forEach((d) => {
    const k = kunciWilayah(d.kec);
    if (!m.has(k)) m.set(k, new Set());
    m.get(k).add(kunciWilayah(d.nama));
  });
  return m;
};

/** Nama dari `daftar` yang kuncinya sama dengan `nama`, atau `nama` itu sendiri. */
const cocokNama = (daftar, nama) => daftar.find((d) => kunciWilayah(d) === kunciWilayah(nama)) || nama;

const PetaSebaranPage = ({ basePath = '/core-dashboard/asta-desa' }) => {
  // Filter. `search` dipisah dari `filter` supaya ketikan tidak memicu
  // penghitungan ulang ribuan titik pada setiap huruf — nilainya disalin ke
  // `filter.search` setelah 500 ms, persis seperti debounce di panel.
  const [ketikan, setKetikan] = useState('');
  // kecamatan: daftar nama; desa: daftar { kec, nama }. Keduanya boleh banyak.
  const [filter, setFilter] = useState({ search: '', kecamatan: [], desa: [], user: '' });
  const [fokusCari, setFokusCari] = useState(false);

  // Titik hanya dimuat untuk kecamatan yang dibuka (cara Peta Sebaran ASTA
  // DESA); tanpa pilihan, peta hanya menggambar choropleth per kecamatan.
  const { titik, rekapSebaran, layer, kecamatan, memuat, memuatTitik, galat, ambil, ambilSebaranDiam } =
    useDataPeta(filter.kecamatan);

  /**
   * Server belum selesai menyusun titiknya.
   *
   * Penyusuran ±958 halaman berjalan di latar dan memakan belasan menit; selama
   * itu `/sebaran-peta` membalas 200 dengan `titik: []` dan `rincian_siap:
   * false`. Dulu keadaan ini tidak dibedakan dari "sudah selesai, memang tidak
   * ada titik": penanda muat hanya tampil selama `memuat`, dan begitu
   * permintaannya SUKSES dengan nol titik, penanda itu hilang dan yang tersisa
   * peta berisi batas wilayah tanpa satu pun titik — tampak seperti data yang
   * hilang, padahal hanya belum terbaca. Terjadi setiap kali backend di-restart,
   * termasuk pada tiap deploy.
   */
  const belumSiap = Boolean(rekapSebaran && rekapSebaran.rincian_siap === false);

  /**
   * Selama belum siap, coba lagi sendiri tiap menit.
   *
   * Aman dari sisi beban: `ambilSemua` di backend memakai satu penyusuran per
   * kunci (`inflight`) bahkan saat dipaksa, jadi permintaan berulang dijawab
   * seketika dengan "belum siap" dan TIDAK memulai penyusuran kedua. Tanpa ini,
   * pesan "halaman akan terisi sendiri" tidak benar — pengguna harus menunggu
   * belasan menit lalu ingat untuk memuat ulang sendiri.
   */
  // Fungsi dari useDataPeta dirakit ulang pada SETIAP render, jadi ia tidak
  // boleh menjadi dependensi efek di bawah: intervalnya akan dibuang dan
  // dipasang ulang tiap render, dan tidak pernah sempat berbunyi.
  const tanyaLagiRef = useRef(ambilSebaranDiam);
  tanyaLagiRef.current = ambilSebaranDiam;

  // Kemajuan penyusuran yang sedang berjalan. Selama ada, titik yang sudah
  // terbaca SUDAH ikut tergambar (bertahap), jadi jedanya dipendekkan ke 20
  // detik supaya peta terlihat terisi — server menjawab dari baris yang sudah
  // terbaca tanpa memulai penyusuran baru.
  const progresPeta = rekapSebaran?.rincian_progres || null;

  useEffect(() => {
    if (!belumSiap) return undefined;
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') tanyaLagiRef.current();
    }, 20 * 1000);
    return () => clearInterval(t);
  }, [belumSiap]);

  // ── State tampilan ─────────────────────────────────────────────────────────
  // Tertutup saat dibuka: panel menutupi sepertiga peta. Terbuka sendiri saat
  // titik diklik (tab Info), atau lewat tombol menu.
  const [panelTerbuka, setPanelTerbuka] = useState(false);
  const [tab, setTab] = useState('layer');
  const [basemapAktif, setBasemapAktif] = useState('osm');
  const [menuBasemap, setMenuBasemap] = useState(false);
  const koordinatRef = useRef(null);
  const [mencariGps, setMencariGps] = useState(false);

  const [daftarDesa, setDaftarDesa] = useState([]);
  const [idsSpasial, setIdsSpasial] = useState(null);

  // Panel info
  const [fiturTerpilih, setFiturTerpilih] = useState([]);
  const [memuatInfo, setMemuatInfo] = useState(false);
  const [cuaca, setCuaca] = useState(null);
  const [idDetail, setIdDetail] = useState(null);

  // Layer: salinan yang bisa diubah (visible/opacity) + layer semu titik.
  const [layerUi, setLayerUi] = useState([]);

  // ── Rujukan OpenLayers ─────────────────────────────────────────────────────
  const wadahRef = useRef(null);
  const mapRef = useRef(null);
  const baseRef = useRef(null);
  const sumberTitikRef = useRef(null);
  const sumberSorotRef = useRef(null);
  const sumberKecamatanRef = useRef(null);
  const sumberDesaRef = useRef(null);
  const lapisWilayahRef = useRef([]);
  const basemapRef = useRef('osm');
  const labelWilayahRef = useRef(null);
  const sumberPenandaRef = useRef(null);
  const sumberGpsRef = useRef(null);
  const petaLayerRef = useRef({}); // id layer -> layer OL
  const skalaRef = useRef(null);
  const legendaCetakRef = useRef(null);

  // Nilai terbaru yang dibaca di dalam penangan OpenLayers. Penangan dipasang
  // SEKALI saat peta dibuat; tanpa ref, ia akan selamanya membaca state dari
  // render pertama — daftar layer kosong dan titik kosong.
  const layerUiRef = useRef([]);
  layerUiRef.current = layerUi;

  // ── Titik setelah disaring ─────────────────────────────────────────────────
  const daftarEnumerator = useMemo(
    () =>
      Array.from(new Set(titik.map((t) => t.petugas).filter(Boolean))).sort((a, b) =>
        a.localeCompare(b, 'id')
      ),
    [titik]
  );

  const titikTersaring = useMemo(() => {
    const cari = filter.search.toLowerCase().trim();
    const user = filter.user.trim();
    const desaPer = desaPerKecamatan(filter.desa);

    // Kecamatan tidak perlu disaring di sini: `titik` memang hanya berisi
    // kecamatan terpilih. Desa: bila di sebuah kecamatan ada desa yang dipilih,
    // hanya desa itu; bila tidak, seluruh kecamatannya.
    return titik.filter((t) => {
      if (user && t.petugas !== user) return false;
      if (idsSpasial !== null && !idsSpasial.has(t.id)) return false;
      const desaKec = desaPer.get(kunciWilayah(t.kecamatan));
      if (desaKec && !desaKec.has(kunciWilayah(t.desa))) return false;
      // Cari apa pun: nama KK, NIK (tersamar), petugas, desa, kecamatan,
      // tanggal, atau nomor kuesioner.
      return (
        !cari ||
        [t.kk_nama, t.nik, t.petugas, t.desa, t.kecamatan, t.tanggal, t.id].some(
          (v) => v != null && String(v).toLowerCase().includes(cari)
        )
      );
    });
  }, [titik, filter, idsSpasial]);

  const grupLayer = useMemo(
    () =>
      GRUP_LAYER.map((g) => ({ ...g, layers: layerUi.filter((l) => l.grup === g.nama) })).filter(
        (g) => g.layers.length > 0
      ),
    [layerUi]
  );

  // ── Debounce kotak pencarian ───────────────────────────────────────────────
  useEffect(() => {
    const jam = setTimeout(() => setFilter((f) => (f.search === ketikan ? f : { ...f, search: ketikan })), 500);
    return () => clearTimeout(jam);
  }, [ketikan]);

  // ── Susun daftar layer begitu datanya tiba ─────────────────────────────────
  useEffect(() => {
    setLayerUi([
      ...layer.map((l) => ({ ...l, opacity: 1 })),
      // Layer semu berisi titik kuesioner, persis seperti yang disisipkan panel.
      {
        id: ID_LAYER_TITIK,
        nama: NAMA_LAYER_TITIK,
        grup: 'tematik',
        tipe: 'geojson',
        visible: true,
        opacity: 1
      }
    ]);
  }, [layer]);

  // ── Pilihan wilayah (bisa lebih dari satu) ─────────────────────────────────
  const toggleKecamatan = (nama) =>
    setFilter((f) => {
      const k = kunciWilayah(nama);
      if (!f.kecamatan.some((x) => kunciWilayah(x) === k)) return { ...f, kecamatan: [...f.kecamatan, nama] };
      return {
        ...f,
        kecamatan: f.kecamatan.filter((x) => kunciWilayah(x) !== k),
        // Desa milik kecamatan yang dilepas ikut dilepas.
        desa: f.desa.filter((d) => kunciWilayah(d.kec) !== k)
      };
    });

  // `hanyaTambah`: dari saran pencarian — memilih yang sudah terpilih tidak melepasnya.
  const toggleDesa = (d, hanyaTambah = false) =>
    setFilter((f) => {
      const kunci = kunciDesa(d.kec, d.nama);
      const ada = f.desa.some((x) => kunciDesa(x.kec, x.nama) === kunci);
      if (ada && hanyaTambah) return f;
      const kecAda = f.kecamatan.some((x) => kunciWilayah(x) === kunciWilayah(d.kec));
      return {
        ...f,
        kecamatan: kecAda ? f.kecamatan : [...f.kecamatan, d.kec],
        desa: ada ? f.desa.filter((x) => kunciDesa(x.kec, x.nama) !== kunci) : [...f.desa, d]
      };
    });

  // Klik choropleth → pilih wilayah. Klik biasa memilih HANYA wilayah itu;
  // Ctrl/Shift+klik menambah atau melepasnya. Dipasang ulang tiap render karena
  // penangan klik OpenLayers dipasang sekali. Mengembalikan false bila klik itu
  // tidak mengubah apa pun, supaya diperlakukan seperti biasa (info titik/WMS).
  const pilihWilayahRef = useRef(() => false);
  pilihWilayahRef.current = (fitur, tambah) => {
    const nama = fitur.get('nama');
    if (fitur.get('tingkat') === 'desa') {
      const kec = cocokNama(filter.kecamatan, fitur.get('kecamatan'));
      const desaKec = daftarDesa.filter((x) => kunciWilayah(x.kec) === kunciWilayah(kec)).map((x) => x.nama);
      const d = { kec, nama: cocokNama(desaKec, nama) };
      if (tambah) {
        toggleDesa(d);
        return true;
      }
      if (filter.desa.length === 1 && kunciDesa(filter.desa[0].kec, filter.desa[0].nama) === kunciDesa(d.kec, d.nama)) return false;
      setFilter((f) => ({ ...f, desa: [d] }));
      return true;
    }
    const namaKec = cocokNama(kecamatan, nama);
    if (tambah) {
      toggleKecamatan(namaKec);
      return true;
    }
    if (filter.kecamatan.length === 1 && kunciWilayah(filter.kecamatan[0]) === kunciWilayah(namaKec)) return false;
    setFilter((f) => ({ ...f, kecamatan: [namaKec], desa: [] }));
    return true;
  };

  // ── Penangan klik peta ─────────────────────────────────────────────────────
  /**
   * Satu klik mengerjakan lima hal, dalam urutan yang sama dengan panel:
   * menentukan koordinat penanda (menempel ke fitur bila ada), menaruh pin,
   * mengambil cuaca, mengumpulkan atribut fitur vektor, lalu mengidentifikasi
   * layer WMS yang aktif.
   */
  // Atribut lengkap + foto satu titik di panel Info, menyusul dari endpoint detail.
  const lengkapiDetail = (data) =>
    ambilDetailSensus(data.id)
      .then((detail) => {
        const sensus = detail?.sensus || null;
        setFiturTerpilih((lama) =>
          lama.map((f) =>
            f.id === data.id
              ? {
                  ...f,
                  atribut: atributTitik(data, sensus),
                  // DI SINILAH foto datang. `/admin/sensuses/{id}` sendiri
                  // tidak pernah membawa URL media; backend DPMD yang
                  // melampirkannya dari penyusuran yang sudah tersimpan
                  // (lihat denganFotoTersimpan). `|| f.foto` tetap ada
                  // untuk menjaga foto yang sudah tampil pada klik ulang.
                  foto: fotoRumah(sensus) || f.foto,
                  memuat: false
                }
              : f
          )
        );
      })
      .catch(() => {
        // Detail gagal diambil: atribut ringkas yang sudah tampil tetap
        // berguna, jadi hanya penanda "memuat" yang dimatikan.
        setFiturTerpilih((lama) => lama.map((f) => (f.id === data.id ? { ...f, memuat: false } : f)));
      });

  const tanganiKlik = useCallback((evt) => {
    const map = mapRef.current;
    if (!map) return;

    // 0. Klik pada choropleth (bukan pada titik) memilih wilayahnya: kecamatan,
    //    atau desa bila kecamatannya sedang dibuka (layer desa di atas).
    let wilayah = null;
    let kenaTitik = false;
    map.forEachFeatureAtPixel(evt.pixel, (feature, lyr) => {
      if (lyr && lyr.get('name') === NAMA_LAYER_WILAYAH) {
        if (!wilayah) wilayah = feature;
        return false;
      }
      if (feature.get('features')?.length || feature.get('data')) kenaTitik = true;
      return kenaTitik;
    });
    const tambah = Boolean(evt.originalEvent?.ctrlKey || evt.originalEvent?.shiftKey || evt.originalEvent?.metaKey);
    if (wilayah && !kenaTitik && pilihWilayahRef.current(wilayah, tambah)) return;

    // 1. Koordinat penanda — menempel ke fitur terdekat, bukan titik klik mentah.
    let koordPenanda = evt.coordinate;
    map.forEachFeatureAtPixel(evt.pixel, (feature) => {
      const anggota = feature.get('features');
      if (anggota && anggota.length > 0) {
        koordPenanda = anggota[0].getGeometry().getCoordinates();
        return true;
      }
      const geom = feature.getGeometry();
      if (geom && geom.getType() === 'Point') {
        koordPenanda = geom.getCoordinates();
        return true;
      }
      return false;
    });

    const [lon, lat] = toLonLat(koordPenanda);

    // 2. Pin merah.
    sumberPenandaRef.current.clear();
    sumberPenandaRef.current.addFeature(new Feature({ geometry: new Point(koordPenanda) }));

    // 3. Cuaca. Tidak ditunggu — panel atribut tidak boleh menunggu BMKG.
    setCuaca(null);
    ambilCuaca(lat, lon).then(setCuaca);

    setFiturTerpilih([]);
    setMemuatInfo(true);
    setTab('info');
    setPanelTerbuka(true);

    // 4. Fitur vektor di bawah kursor. Cluster dibongkar jadi beberapa entri.
    const kumpulan = [];
    map.forEachFeatureAtPixel(evt.pixel, (feature, lyr) => {
      // Poligon choropleth bukan atribut yang perlu dibaca di panel info.
      if (lyr && lyr.get('name') === NAMA_LAYER_WILAYAH) return;
      const anggota = feature.get('features');
      const namaLayer = (lyr && lyr.get('name')) || 'Fitur Spasial';

      if (anggota && anggota.length > 0) {
        anggota.forEach((f) => {
          const data = f.get('data');
          if (data) kumpulan.push({ jenis: 'titik', namaLayer: NAMA_LAYER_TITIK, data });
        });
        return;
      }

      const data = feature.get('data');
      if (data) {
        kumpulan.push({ jenis: 'titik', namaLayer: NAMA_LAYER_TITIK, data });
        return;
      }

      // Fitur GeoJSON biasa: propertinya dibersihkan dari geometri dan nilai
      // kosong, seperti di panel.
      const props = feature.getProperties();
      const atribut = Object.entries(props).filter(
        ([k, v]) =>
          !['bbox', 'geometry'].includes(k.toLowerCase()) &&
          v !== null &&
          v !== undefined &&
          typeof v !== 'function' &&
          !(v instanceof Geometry)
      );
      if (atribut.length) kumpulan.push({ jenis: 'vektor', namaLayer, atribut });
    });

    // Titik kuesioner: atribut ringkas tampil lebih dulu, versi lengkapnya
    // menyusul dari endpoint detail. Panel menampilkan semuanya seketika karena
    // seluruh kolom sudah di-render server-side; di sini tidak ada gunanya
    // menahan seluruh daftar demi satu baris yang sedang diambil.
    const awal = kumpulan.map((k) =>
      k.jenis === 'titik'
        ? {
            namaLayer: k.namaLayer,
            id: k.data.id,
            atribut: atributTitik(k.data, null),
            // Foto menunggu detail. Dulu URL-nya ikut di setiap titik supaya
            // tampil seketika, tetapi untuk 191 ribu titik itu ±5 MB
            // terkompresi yang diunduh setiap pembukaan halaman demi satu foto
            // — sekarang ikut pada /asta-desa/sensus/:id di bawah, yang memang
            // sudah dipanggil pada klik yang sama.
            foto: null,
            memuat: true
          }
        : { namaLayer: k.namaLayer, atribut: k.atribut, foto: null, memuat: false }
    );
    setFiturTerpilih(awal);

    kumpulan
      .filter((k) => k.jenis === 'titik' && k.data.id)
      .forEach((k) => lengkapiDetail(k.data));

    // 5. Identifikasi layer WMS yang sedang tampil.
    const view = map.getView();
    const resolusi = view.getResolution();
    const proyeksi = view.getProjection();
    const wms = layerUiRef.current.filter(
      (l) => (l.tipe === 'geoserver' || l.tipe === 'wms') && l.visible
    );

    if (!wms.length) {
      setMemuatInfo(false);
      return;
    }

    Promise.all(
      wms.map((l) => {
        const olLayer = petaLayerRef.current[l.id];
        if (!olLayer) return Promise.resolve([]);
        const url = olLayer
          .getSource()
          .getFeatureInfoUrl(evt.coordinate, resolusi, proyeksi, { INFO_FORMAT: 'application/json' });
        if (!url) return Promise.resolve([]);

        return fetch(url)
          .then((r) => r.json())
          .then((body) => {
            const fitur = Array.isArray(body?.features)
              ? body.features
              : Array.isArray(body?.results)
                ? body.results
                : Array.isArray(body)
                  ? body
                  : [];
            return fitur
              .map((f) => {
                const mentah = f.properties || f.attributes || f;
                if (!mentah || typeof mentah !== 'object') return null;
                const atribut = Object.entries(mentah).filter(
                  ([k, v]) =>
                    !['bbox', 'geometry', 'id', 'type', 'properties', 'attributes'].includes(
                      k.toLowerCase()
                    ) &&
                    v !== null &&
                    typeof v !== 'object' &&
                    typeof v !== 'function'
                );
                return atribut.length ? { namaLayer: l.nama, atribut, foto: null, memuat: false } : null;
              })
              .filter(Boolean);
          })
          // GetFeatureInfo lintas-origin: GeoServer yang tidak mengirim header
          // CORS membuat fetch ini gagal. Layer itu dilewati, bukan menjatuhkan
          // seluruh panel — atribut titik kuesioner tetap terbaca.
          .catch(() => []);
      })
    )
      .then((hasil) => setFiturTerpilih((lama) => [...lama, ...hasil.flat()]))
      .finally(() => setMemuatInfo(false));
  }, []);

  // ── Bangun peta, sekali ────────────────────────────────────────────────────
  useEffect(() => {
    if (!wadahRef.current || mapRef.current) return;

    const base = new TileLayer({ source: sumberBasemap('osm') });
    baseRef.current = base;

    const map = new OlMap({
      target: wadahRef.current,
      layers: [base],
      view: new View({ center: fromLonLat(PUSAT), zoom: ZOOM_AWAL })
    });
    mapRef.current = map;

    // Choropleth: kecamatan di bawah sorot, desa di atasnya (masih di bawah titik).
    sumberKecamatanRef.current = new VectorSource();
    sumberDesaRef.current = new VectorSource();
    lapisWilayahRef.current = [
      layerWilayah(sumberKecamatanRef.current, basemapRef, 4),
      layerWilayah(sumberDesaRef.current, basemapRef, 11)
    ];
    lapisWilayahRef.current.forEach((l) => map.addLayer(l));

    sumberSorotRef.current = new VectorSource();
    map.addLayer(layerSorot(sumberSorotRef.current));

    sumberPenandaRef.current = new VectorSource();
    map.addLayer(layerPenandaKlik(sumberPenandaRef.current));

    sumberGpsRef.current = new VectorSource();
    map.addLayer(new VectorLayer({ source: sumberGpsRef.current, zIndex: 1000 }));

    // Cluster titik kuesioner.
    sumberTitikRef.current = new VectorSource();
    const simpananGaya = {};
    const layerCluster = new LayerClusterHemat({
      name: NAMA_LAYER_TITIK,
      source: new ClusterHemat({ distance: JARAK_CLUSTER, source: sumberTitikRef.current, wrapX: false }),
      animationDuration: DURASI_ANIMASI_CLUSTER,
      zIndex: 100,
      style: gayaCluster(simpananGaya)
    });
    map.addLayer(layerCluster);
    petaLayerRef.current[ID_LAYER_TITIK] = layerCluster;

    // `style` — BUKAN `featureStyle`. Di ol-ext keduanya berbeda: `featureStyle`
    // menata fitur yang tersingkap saat cluster dibuka, sedangkan `style`
    // diteruskan ke interaksi Select di bawahnya. Panel super admin memakai
    // `style`, sehingga kaki-kaki spiralnya memakai gaya bawaan ol-ext. Disalin
    // apa adanya supaya tampilannya sama — jangan dipindahkan ke `featureStyle`
    // tanpa mengubah panel asalnya juga.
    const pilihCluster = new SelectCluster({
      pointRadius: 15,
      animate: true,
      limit: 10,
      spiral: true,
      circleMaxObjects: 10,
      autoCompute: true,
      style: gayaTitikTerpilih
    });
    map.addInteraction(pilihCluster);

    map.on('pointermove', (e) => {
      const c = toLonLat(e.coordinate);
      if (koordinatRef.current) koordinatRef.current.textContent = `${c[1].toFixed(4)}, ${c[0].toFixed(4)}`;
      const piksel = map.getEventPixel(e.originalEvent);
      const kena = map.hasFeatureAtPixel(piksel);
      map.getTargetElement().style.cursor = kena ? 'pointer' : '';

      // Nama + jumlah wilayah di bawah kursor; ditulis langsung ke DOM, bukan
      // lewat state, agar gerakan tetikus tidak merender ulang halaman.
      const label = labelWilayahRef.current;
      if (!label) return;
      let teks = '';
      map.forEachFeatureAtPixel(
        piksel,
        (f) => {
          teks = `${f.get('nama')} · ${Number(f.get('jumlah') || 0).toLocaleString('id-ID')} titik`;
          return true;
        },
        { layerFilter: (l) => l.get('name') === NAMA_LAYER_WILAYAH }
      );
      label.textContent = teks;
      label.style.display = teks ? 'block' : 'none';
      if (teks) {
        label.style.left = `${piksel[0]}px`;
        label.style.top = `${piksel[1] - 14}px`;
      }
    });
    map.getViewport().addEventListener('mouseleave', () => {
      if (labelWilayahRef.current) labelWilayahRef.current.style.display = 'none';
    });

    map.on('singleclick', tanganiKlik);

    // OpenLayers harus diukur ulang tepat sebelum dialog cetak membaca tata
    // letaknya; tanpa renderSync, kanvas yang dicetak masih berukuran layar dan
    // petanya tampil terpotong di kertas.
    const sebelumCetak = () => {
      map.updateSize();
      map.renderSync();
    };
    const setelahCetak = () => setTimeout(() => map.updateSize(), 100);
    window.addEventListener('beforeprint', sebelumCetak);
    window.addEventListener('afterprint', setelahCetak);

    return () => {
      window.removeEventListener('beforeprint', sebelumCetak);
      window.removeEventListener('afterprint', setelahCetak);
      map.setTarget(undefined);
      mapRef.current = null;
      petaLayerRef.current = {};
    };
  }, [tanganiKlik]);

  // ── Pasang layer WMS/GeoJSON ───────────────────────────────────────────────
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    layerUi.forEach((l) => {
      if (l.id === ID_LAYER_TITIK || petaLayerRef.current[l.id]) return;
      const olLayer = buatLayer(l);
      if (!olLayer) return;
      map.addLayer(olLayer);
      petaLayerRef.current[l.id] = olLayer;
    });
  }, [layerUi]);

  // ── Gambar ulang titik setiap kali penyaringnya berubah ────────────────────
  //
  // Saat titik dimuat bertahap, server hanya MENAMBAH baris di ekor daftar,
  // jadi daftar baru diawali persis oleh daftar lama. Dalam keadaan itu hanya
  // ekornya yang ditambahkan — membangun ulang ratusan ribu fitur tiap 20
  // detik akan membuat peta tersendat tepat saat orang mulai memakainya.
  // Begitu bentuknya berbeda (penyaring berubah, data utuh menggantikan yang
  // sementara), seluruhnya dibangun ulang seperti biasa.
  const tergambarRef = useRef([]);
  // Fitur per titik, dipakai ulang antar-penyaring. Membangun ratusan ribu Feature
  // adalah bagian terbesar dari jeda saat penyaring diganti atau dibersihkan, dan
  // titiknya sendiri tidak berubah. WeakMap: terbuang sendiri bersama titiknya.
  const fiturRef = useRef(new WeakMap());
  useEffect(() => {
    const sumber = sumberTitikRef.current;
    if (!sumber) return;
    const keFitur = (t) => {
      let fitur = fiturRef.current.get(t);
      if (!fitur) {
        fitur = new Feature({
          geometry: new Point(fromLonLat([Number(t.lng), Number(t.lat)])),
          data: t
        });
        fiturRef.current.set(t, fitur);
      }
      return fitur;
    };
    const lama = tergambarRef.current;
    const n = lama.length;
    const lanjutan =
      n > 0 &&
      titikTersaring.length > n &&
      titikTersaring[0]?.id === lama[0]?.id &&
      titikTersaring[n - 1]?.id === lama[n - 1]?.id;
    if (lanjutan) {
      sumber.addFeatures(titikTersaring.slice(n).map(keFitur));
    } else {
      sumber.clear(true);
      sumber.addFeatures(titikTersaring.map(keFitur));
    }
    tergambarRef.current = titikTersaring;
  }, [titikTersaring]);

  // ── Daftar desa mengikuti kecamatan terpilih ───────────────────────────────
  // Berpasangan { kec, nama }: nama desa bisa kembar antar-kecamatan.
  useEffect(() => {
    if (!filter.kecamatan.length) {
      setDaftarDesa([]);
      return undefined;
    }
    let aktif = true;
    Promise.all(
      filter.kecamatan.map((k) =>
        ambilDesa(k)
          .then((d) => d.map((nama) => ({ kec: k, nama })))
          .catch(() => [])
      )
    ).then((h) => {
      if (aktif) setDaftarDesa(h.flat());
    });
    return () => {
      aktif = false;
    };
  }, [filter.kecamatan]);

  // ── Sorot batas wilayah + filter spasial ───────────────────────────────────
  //
  // Yang disorot: desa yang dipilih, atau kecamatan utuh bila tak satu pun
  // desanya dipilih. Titik disaring titik-dalam-poligon pada EPSG:3857, sama
  // dengan panel; hanya titik yang namanya memang wilayah itu yang diuji, dan
  // kotak batas lebih dulu, supaya uji poligon ber-ribuan simpul tetap sedikit.
  // Wilayah yang geometrinya tidak ada di ASTA DESA disaring menurut nama saja.
  const kunciPilihan = JSON.stringify([
    filter.kecamatan.map(kunciWilayah).sort(),
    filter.desa.map((d) => kunciDesa(d.kec, d.nama)).sort()
  ]);
  const pilihanTerpasRef = useRef('');
  // Koordinat rumah yang dipilih dari pencarian nama: pas-kan peta ke titik
  // ini, bukan ke batas wilayah yang baru terpilih.
  const fokusRef = useRef(null);
  useEffect(() => {
    const map = mapRef.current;
    const sumber = sumberSorotRef.current;
    if (!map || !sumber) return undefined;

    if (!filter.kecamatan.length) {
      sumber.clear();
      setIdsSpasial(null);
      pilihanTerpasRef.current = '';
      return undefined;
    }

    const wilayah = filter.kecamatan.flatMap((k) => {
      const dipilih = filter.desa.filter((d) => kunciWilayah(d.kec) === kunciWilayah(k));
      return dipilih.length ? dipilih.map((d) => ({ kec: k, desa: d.nama })) : [{ kec: k, desa: null }];
    });

    let aktif = true;
    // Ditunda 500 ms seperti debounce di panel: mencentang beberapa wilayah
    // berturut-turut tidak perlu jadi permintaan geometri per centangan.
    const jam = setTimeout(() => {
      Promise.all(
        wilayah.map((w) =>
          ambilGeometriWilayah(w.kec, w.desa)
            .then((geo) => ({ ...w, geo }))
            .catch(() => ({ ...w, geo: null }))
        )
      ).then((daftar) => {
        if (!aktif) return;
        sumber.clear();
        const uji = new Map(); // kunci kecamatan -> [{ desa: kunci|null, geom, kotak }]
        daftar.forEach((w) => {
          const k = kunciWilayah(w.kec);
          if (!uji.has(k)) uji.set(k, []);
          const desa = w.desa ? kunciWilayah(w.desa) : null;
          if (!w.geo) {
            uji.get(k).push({ desa, geom: null });
            return;
          }
          const fitur = new GeoJSON().readFeature(w.geo, {
            dataProjection: 'EPSG:4326',
            featureProjection: 'EPSG:3857'
          });
          sumber.addFeature(fitur);
          const geom = fitur.getGeometry();
          uji.get(k).push({ desa, geom, kotak: geom.getExtent() });
        });

        const ids = new Set();
        titik.forEach((t) => {
          const daftarUji = uji.get(kunciWilayah(t.kecamatan));
          if (!daftarUji) return;
          const kd = kunciWilayah(t.desa);
          let koord = null;
          for (const u of daftarUji) {
            if (u.desa && u.desa !== kd) continue;
            if (!u.geom) {
              ids.add(t.id);
              return;
            }
            koord = koord || fromLonLat([Number(t.lng), Number(t.lat)]);
            if (containsCoordinate(u.kotak, koord) && u.geom.intersectsCoordinate(koord)) {
              ids.add(t.id);
              return;
            }
          }
        });
        setIdsSpasial(ids);

        // Pas-kan peta hanya saat pilihan berubah, bukan tiap titik bertambah.
        if (pilihanTerpasRef.current !== kunciPilihan) {
          if (fokusRef.current) {
            map.getView().animate({ center: fokusRef.current, zoom: ZOOM_TITIK, duration: 1000 });
          } else if (sumber.getFeatures().length) {
            map.getView().fit(sumber.getExtent(), { padding: [50, 50, 50, 50], duration: 1000 });
          }
        }
        fokusRef.current = null;
        pilihanTerpasRef.current = kunciPilihan;
      });
    }, 500);

    return () => {
      aktif = false;
      clearTimeout(jam);
    };
  }, [kunciPilihan, filter.kecamatan, filter.desa, titik]);

  // ── Choropleth kecamatan → desa ────────────────────────────────────────────
  //
  // Cara Peta Sebaran ASTA DESA: pembukaan halaman hanya menggambar 40
  // kecamatan berwarna menurut jumlah titiknya. Desa (dan titiknya) baru muncul
  // setelah kecamatannya diklik. Geometri dari public/geo/wilayah-bogor.json
  // (batas adm_desa ASTA DESA yang sama, ±130 KB gzip) dan diproyeksikan sekali.
  const geo = useGeoWilayah();
  const fiturWilayah = useMemo(() => {
    if (!geo) return null;
    const buat = (w, tingkat) => {
      const f = new Feature({ geometry: new MultiPolygon(w.poli).transform('EPSG:4326', 'EPSG:3857') });
      f.setProperties({ tingkat, nama: w.nama, kecamatan: w.kec || w.nama });
      return f;
    };
    const desaPerKecamatan = new Map();
    geo.desa.forEach((d) => {
      const k = kunciWilayah(d.kec);
      if (!desaPerKecamatan.has(k)) desaPerKecamatan.set(k, []);
      desaPerKecamatan.get(k).push(buat(d, 'desa'));
    });
    return { kecamatan: geo.kecamatan.map((k) => buat(k, 'kecamatan')), desaPerKecamatan };
  }, [geo]);

  // Kunci kecamatan terakhir yang digambar; null = belum pernah (pas-kan peta).
  const tingkatTerakhirRef = useRef(null);
  useEffect(() => {
    const sKec = sumberKecamatanRef.current;
    const sDesa = sumberDesaRef.current;
    const map = mapRef.current;
    if (!sKec || !sDesa || !fiturWilayah) return;

    const jumlahKec = new Map();
    const jumlahDesa = new Map();
    (rekapSebaran?.per_kecamatan || []).forEach((k) => {
      const kk = kunciWilayah(k.kecamatan);
      jumlahKec.set(kk, (jumlahKec.get(kk) || 0) + k.total);
      (k.desa || []).forEach((d) => {
        const kunci = `${kk}|${kunciWilayah(d.desa)}`;
        jumlahDesa.set(kunci, (jumlahDesa.get(kunci) || 0) + d.total);
      });
    });

    const kecDipilih = new Set(filter.kecamatan.map(kunciWilayah));
    const desaPer = desaPerKecamatan(filter.desa);

    const ambangKec = ambangKuantil([...jumlahKec.values()]);
    fiturWilayah.kecamatan.forEach((f) => {
      const k = kunciWilayah(f.get('nama'));
      const n = jumlahKec.get(k) || 0;
      f.setProperties({ jumlah: n, kelas: kelasDari(n, ambangKec), terpilih: kecDipilih.has(k) });
    });
    if (!sKec.getFeatures().length) sKec.addFeatures(fiturWilayah.kecamatan);

    // Ambang desa dihitung sekabupaten, bukan per kecamatan yang dibuka, supaya
    // warna yang sama selalu berarti jumlah yang sama.
    const ambangDesa = ambangKuantil([...jumlahDesa.values()]);
    const desa = [...kecDipilih].flatMap((kk) => fiturWilayah.desaPerKecamatan.get(kk) || []);
    desa.forEach((f) => {
      const kk = kunciWilayah(f.get('kecamatan'));
      const k = kunciWilayah(f.get('nama'));
      const n = jumlahDesa.get(`${kk}|${k}`) || 0;
      f.setProperties({ jumlah: n, kelas: kelasDari(n, ambangDesa), terpilih: Boolean(desaPer.get(kk)?.has(k)) });
    });
    sDesa.clear(true);
    sDesa.addFeatures(desa);

    // Tampilan sekabupaten saat pertama dibuka dan tiap seluruh pilihan
    // kecamatan dilepas — bukan tiap rekap diperbarui, supaya peta tidak
    // melompat saat pengguna sedang menggeser. Memperbesar diurus efek sorot.
    const tingkat = kecDipilih.size ? 'kecamatan' : '';
    if (!tingkat && tingkatTerakhirRef.current !== '' && map) {
      map.getView().fit(sKec.getExtent(), { padding: [60, 60, 60, 60] });
    }
    tingkatTerakhirRef.current = tingkat;
  }, [fiturWilayah, rekapSebaran, filter.kecamatan, filter.desa]);

  // Saran wilayah di kotak cari: mengetik nama kecamatan/desa langsung bisa
  // memfilternya, meski titiknya belum dimuat.
  const saranWilayah = useMemo(() => {
    const q = kunciWilayah(ketikan);
    if (q.length < 2) return [];
    const kec = kecamatan
      .filter((k) => kunciWilayah(k).includes(q))
      .slice(0, 5)
      .map((k) => ({ jenis: 'kecamatan', nama: k, kunci: `k:${kunciWilayah(k)}` }));
    const desa = (geo?.desa || [])
      .filter((d) => kunciWilayah(d.nama).includes(q))
      .slice(0, 8)
      .map((d) => {
        const kec = cocokNama(kecamatan, d.kec);
        return { jenis: 'desa', nama: d.nama, kec, kunci: `d:${kunciDesa(kec, d.nama)}` };
      });
    return [...kec, ...desa];
  }, [ketikan, kecamatan, geo]);

  const pilihSaran = (s) => {
    if (s.jenis === 'kecamatan') {
      if (!filter.kecamatan.some((k) => kunciWilayah(k) === kunciWilayah(s.nama))) toggleKecamatan(s.nama);
    } else {
      toggleDesa({ kec: s.kec, nama: s.nama }, true);
    }
    setKetikan('');
    setFilter((f) => ({ ...f, search: '' }));
  };

  // Saran keluarga dicari se-kabupaten di server, dijeda 400 ms per ketikan.
  const [saranOrang, setSaranOrang] = useState([]);
  useEffect(() => {
    const q = ketikan.trim();
    if (q.length < 3) {
      setSaranOrang([]);
      return undefined;
    }
    let aktif = true;
    const jam = setTimeout(() => {
      cariKeluarga(q)
        .then((d) => aktif && setSaranOrang(d))
        .catch(() => aktif && setSaranOrang([]));
    }, 400);
    return () => {
      aktif = false;
      clearTimeout(jam);
    };
  }, [ketikan]);

  /**
   * Pilih keluarga dari saran: buka desanya (agar titiknya dimuat), terbang ke
   * rumahnya, pasang pin, dan tampilkan atributnya di panel Info seperti klik titik.
   */
  const pilihOrang = (o) => {
    setKetikan('');
    setFilter((f) => ({ ...f, search: '' }));
    const adaKoord = o.lat != null && o.lng != null;
    const koord = adaKoord ? fromLonLat([Number(o.lng), Number(o.lat)]) : null;

    const TAK_DIKETAHUI = 'Tidak diketahui'; // isian normalSensus di backend
    if (o.kecamatan && o.kecamatan !== TAK_DIKETAHUI) {
      const kec = cocokNama(kecamatan, o.kecamatan);
      const desaDikenal = o.desa && o.desa !== TAK_DIKETAHUI;
      const desa = desaDikenal ? cocokNama((geo?.desa || []).map((d) => d.nama), o.desa) : null;
      const berubah = desaDikenal
        ? !filter.desa.some((x) => kunciDesa(x.kec, x.nama) === kunciDesa(kec, desa))
        : !filter.kecamatan.some((k) => kunciWilayah(k) === kunciWilayah(kec));
      // Efek sorot wilayah akan terbang ke rumah ini, bukan memas-kan batas desa.
      if (berubah) fokusRef.current = koord;
      if (desaDikenal) toggleDesa({ kec, nama: desa }, true);
      else if (berubah) toggleKecamatan(kec);
    }
    if (!adaKoord) return;

    mapRef.current?.getView().animate({ center: koord, zoom: ZOOM_TITIK, duration: 1500 });
    sumberPenandaRef.current?.clear();
    sumberPenandaRef.current?.addFeature(new Feature({ geometry: new Point(koord) }));
    setCuaca(null);
    ambilCuaca(Number(o.lat), Number(o.lng)).then(setCuaca);

    // NIK utuh dari tabel sensus tidak dibawa; panel menampilkan versi tersamar dari detail.
    const data = { id: o.id, kk_nama: o.kk_nama, kecamatan: o.kecamatan, desa: o.desa, tanggal: o.tanggal, petugas: o.petugas, lat: o.lat, lng: o.lng };
    setFiturTerpilih([{ namaLayer: NAMA_LAYER_TITIK, id: o.id, atribut: atributTitik(data, null), foto: null, memuat: true }]);
    setMemuatInfo(false);
    setTab('info');
    setPanelTerbuka(true);
    if (o.id) lengkapiDetail(data);
  };

  // Opsi dropdown bilah atas.
  const opsiKecamatan = useMemo(() => {
    const jumlah = new Map((rekapSebaran?.per_kecamatan || []).map((k) => [kunciWilayah(k.kecamatan), k.total]));
    return kecamatan.map((k) => {
      const n = jumlah.get(kunciWilayah(k));
      return { kunci: kunciWilayah(k), label: k, nilai: k, sub: n ? `${n.toLocaleString('id-ID')} titik` : '' };
    });
  }, [kecamatan, rekapSebaran]);
  const opsiDesa = useMemo(
    () =>
      daftarDesa.map((d) => ({
        kunci: kunciDesa(d.kec, d.nama),
        label: d.nama,
        nilai: d,
        sub: filter.kecamatan.length > 1 ? d.kec : ''
      })),
    [daftarDesa, filter.kecamatan.length]
  );
  const kecTerpilihSet = useMemo(() => new Set(filter.kecamatan.map(kunciWilayah)), [filter.kecamatan]);
  const desaTerpilihSet = useMemo(() => new Set(filter.desa.map((d) => kunciDesa(d.kec, d.nama))), [filter.desa]);
  const labelPilihan =
    filter.kecamatan.length > 2 ? `${filter.kecamatan.length} kecamatan` : `Kecamatan ${filter.kecamatan.join(' & ')}`;

  // ── Aksi kontrol ───────────────────────────────────────────────────────────
  const gantiBasemap = (id) => {
    setBasemapAktif(id);
    setMenuBasemap(false);
    if (baseRef.current) baseRef.current.setSource(sumberBasemap(id));
    basemapRef.current = id;
    lapisWilayahRef.current.forEach((l) => l.changed());
  };

  const zoom = (delta) => {
    const view = mapRef.current?.getView();
    if (view) view.setZoom(view.getZoom() + delta);
  };

  const keRumah = () => {
    const view = mapRef.current?.getView();
    if (!view) return;
    view.setCenter(fromLonLat(PUSAT));
    view.setZoom(ZOOM_HOME);
  };

  const toggleLayer = (l) => {
    const olLayer = petaLayerRef.current[l.id];
    if (olLayer) olLayer.setVisible(!l.visible);
    setLayerUi((lama) => lama.map((x) => (x.id === l.id ? { ...x, visible: !x.visible } : x)));
  };

  const aturOpacity = (l, nilai) => {
    const olLayer = petaLayerRef.current[l.id];
    if (olLayer) olLayer.setOpacity(nilai);
    setLayerUi((lama) => lama.map((x) => (x.id === l.id ? { ...x, opacity: nilai } : x)));
  };

  /** Temukan lokasi pengguna: titik biru berhalo, lalu zoom 16. */
  const cariLokasiSaya = () => {
    if (!navigator.geolocation) {
      window.alert('Browser Anda tidak mendukung layanan lokasi GPS.');
      return;
    }
    setMencariGps(true);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude: lat, longitude: lon } = pos.coords;
        const koord = fromLonLat([lon, lat]);
        const sumber = sumberGpsRef.current;
        sumber.clear();

        // Halo ditambahkan LEBIH DULU agar titik pekatnya tergambar di atasnya.
        const halo = new Feature({ geometry: new Point(koord) });
        halo.setStyle(gayaHaloGps());
        const inti = new Feature({ geometry: new Point(koord) });
        inti.setStyle(gayaGps());
        sumber.addFeature(halo);
        sumber.addFeature(inti);

        mapRef.current?.getView().animate({ center: koord, zoom: ZOOM_TITIK, duration: 1500 });
        ambilCuaca(lat, lon).then(setCuaca);
        setMencariGps(false);
      },
      (err) => {
        let pesan = 'Tidak dapat mengakses GPS Anda.';
        if (err.code === err.PERMISSION_DENIED) pesan = 'Izin akses lokasi ditolak oleh pengguna/browser.';
        else if (err.code === err.POSITION_UNAVAILABLE) pesan = 'Informasi lokasi tidak tersedia.';
        else if (err.code === err.TIMEOUT) pesan = 'Waktu permintaan lokasi habis.';
        window.alert(pesan);
        setMencariGps(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  /**
   * Siapkan cetakan lalu buka dialog cetak.
   *
   * Skala dan legenda ditulis ke DOM secara imperatif, bukan lewat state: cetak
   * harus dipanggil pada DOM yang SUDAH diperbarui, dan `setState` tidak
   * menjamin itu sebelum `window.print()` berjalan. Jeda 500 ms memberi
   * OpenLayers waktu menggambar ulang kanvas pada ukuran kertas.
   */
  const siapkanCetak = () => {
    const map = mapRef.current;
    if (!map) return;

    const view = map.getView();
    const skala = hitungSkala(view.getResolution(), view.getProjection().getMetersPerUnit());
    if (skalaRef.current) skalaRef.current.textContent = `1 : ${skala.toLocaleString('id-ID')}`;

    const wadah = legendaCetakRef.current;
    if (wadah) {
      wadah.innerHTML = '';

      const basemap = document.createElement('div');
      basemap.className = 'mb-2 break-inside-avoid';
      basemap.innerHTML =
        '<h5 class="font-bold text-[7px] mb-1">Basemap</h5>' +
        '<div class="flex items-center gap-1.5"><div class="w-3 h-3 bg-blue-100 border border-slate-300"></div>' +
        `<span>${BASEMAP.find((b) => b.id === basemapAktif)?.nama || 'Basemap'}</span></div>`;
      wadah.appendChild(basemap);

      layerUi
        .filter((l) => l.visible)
        .forEach((l) => {
          const div = document.createElement('div');
          div.className = 'mb-2 break-inside-avoid w-full';
          const judul = `<h5 class="font-bold text-[7px] mb-1 truncate">${l.nama}</h5>`;

          if (l.tipe === 'geojson') {
            div.innerHTML =
              judul +
              '<div class="flex items-center gap-1.5"><div class="w-3 h-3 rounded-full bg-slate-500 border border-slate-700 flex-shrink-0"></div>' +
              '<span class="truncate">Data Vektor</span></div>';
          } else if (l.tipe === 'geoserver' || l.tipe === 'wms') {
            const src = urlLegenda(l, { lebar: 15, tinggi: 15, warnaFont: '0x000000' });
            div.innerHTML = `${judul}<img src="${src}" class="max-w-full" onerror="this.style.display='none'">`;
          }
          wadah.appendChild(div);
        });
    }

    setTimeout(() => window.print(), 500);
  };

  const bersihkanFilter = () => {
    setKetikan('');
    setFilter({ search: '', kecamatan: [], desa: [], user: '' });
  };

  // ── Keadaan muat & galat ───────────────────────────────────────────────────
  if (galat) {
    return (
      <div className="p-6">
        <Galat pesan={galat} onUlang={ambil} />
      </div>
    );
  }

  return (
    <>
      <style>{GAYA_PETA}</style>

      <div id="peta-sebaran-asta" className="relative h-full w-full overflow-hidden bg-slate-50">
        {/* Peta */}
        <div id="peta-kanvas" ref={wadahRef} className="absolute inset-0 z-0 bg-slate-100 shadow-inner" />
        <div
          ref={labelWilayahRef}
          style={{ display: 'none' }}
          className="sembunyi-cetak pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg bg-slate-900/90 px-2.5 py-1 text-[11px] font-semibold text-white shadow-lg"
        />

        {/* Bilah atas: kembali, toggle panel, pencarian */}
        <header className="sembunyi-cetak pointer-events-none absolute left-6 right-24 top-6 z-40 flex flex-wrap items-center gap-3 lg:right-28">
          <Link
            to={basePath}
            title="Kembali ke halaman Asta Desa"
            className="pointer-events-auto flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-2xl border border-white bg-white text-slate-600 shadow-2xl transition-all hover:text-slate-900 active:scale-95"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>

          <button
            type="button"
            onClick={() => setPanelTerbuka((v) => !v)}
            aria-label="Buka atau tutup panel"
            className="pointer-events-auto flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-2xl border border-white bg-white text-slate-600 shadow-2xl transition-all hover:text-slate-900 active:scale-95"
          >
            <Menu className="h-6 w-6" />
          </button>

          <div className="pointer-events-auto relative flex h-12 min-w-[12rem] max-w-sm flex-1 items-center gap-3 rounded-2xl border border-white bg-white px-5 shadow-2xl transition-all focus-within:ring-2 focus-within:ring-slate-500/20">
            <Search className="h-4 w-4 flex-shrink-0 text-slate-400" />
            <input
              type="text"
              value={ketikan}
              onChange={(e) => setKetikan(e.target.value)}
              onFocus={() => setFokusCari(true)}
              onBlur={() => setFokusCari(false)}
              placeholder="Cari nama, NIK, petugas, desa, kecamatan…"
              aria-label="Cari nama KK, NIK, petugas, desa, atau kecamatan"
              className="w-full border-none bg-transparent text-sm text-slate-700 outline-none placeholder:text-slate-400"
            />
            {fokusCari && (saranWilayah.length > 0 || saranOrang.length > 0) && (
              <ul className="absolute left-0 right-0 top-14 z-50 max-h-80 overflow-y-auto rounded-2xl border border-slate-200 bg-white py-1 shadow-2xl">
                {saranOrang.length > 0 && (
                  <li className="px-4 pb-1 pt-2 text-[10px] font-black uppercase tracking-widest text-slate-400">
                    Keluarga
                  </li>
                )}
                {saranOrang.map((o) => (
                  <li key={`o:${o.id}`}>
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        pilihOrang(o);
                      }}
                      className="flex w-full items-center gap-3 px-4 py-2 text-left text-sm hover:bg-slate-50"
                    >
                      <User className="h-3.5 w-3.5 flex-shrink-0 text-emerald-500" />
                      <span className="min-w-0 flex-1 truncate text-slate-700">{o.kk_nama || 'Tanpa nama'}</span>
                      <span className="flex-shrink-0 text-[11px] text-slate-400">
                        {o.lat == null || o.lng == null ? 'Tanpa titik · ' : ''}
                        {o.desa} · {o.kecamatan}
                      </span>
                    </button>
                  </li>
                ))}
                {saranWilayah.length > 0 && (
                  <li className="px-4 pb-1 pt-2 text-[10px] font-black uppercase tracking-widest text-slate-400">
                    Wilayah
                  </li>
                )}
                {saranWilayah.map((s) => (
                  <li key={s.kunci}>
                    {/* onMouseDown, bukan onClick: klik dijalankan sebelum input kehilangan fokus. */}
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        pilihSaran(s);
                      }}
                      className="flex w-full items-center gap-3 px-4 py-2 text-left text-sm hover:bg-slate-50"
                    >
                      <MapPin className="h-3.5 w-3.5 flex-shrink-0 text-sky-500" />
                      <span className="min-w-0 flex-1 truncate text-slate-700">{s.nama}</span>
                      <span className="flex-shrink-0 text-[11px] text-slate-400">
                        {s.jenis === 'kecamatan' ? 'Kecamatan' : `Desa · ${s.kec}`}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <PilihBanyak
            label="Kecamatan"
            opsi={opsiKecamatan}
            terpilih={kecTerpilihSet}
            onToggle={(o) => toggleKecamatan(o.nilai)}
            onBersihkan={() => setFilter((f) => ({ ...f, kecamatan: [], desa: [] }))}
          />
          <PilihBanyak
            label="Desa"
            opsi={opsiDesa}
            terpilih={desaTerpilihSet}
            onToggle={(o) => toggleDesa(o.nilai)}
            onBersihkan={() => setFilter((f) => ({ ...f, desa: [] }))}
            nonaktif={!filter.kecamatan.length}
            kosong="Memuat daftar desa…"
          />

          {filter.kecamatan.length > 0 && (
            <button
              type="button"
              onClick={bersihkanFilter}
              className="pointer-events-auto flex h-12 flex-shrink-0 items-center gap-2 rounded-2xl border border-white bg-white px-4 text-xs font-bold text-slate-700 shadow-2xl transition-all hover:text-slate-900 active:scale-95"
            >
              <ArrowLeft className="h-4 w-4" />
              Semua kecamatan
            </button>
          )}

          {/* Jumlah titik yang sedang tergambar. Tidak ada di panel, tetapi
              halaman ini menyaring di sisi klien dan pembaca berhak tahu berapa
              dari keseluruhan yang sedang ia lihat. */}
          <span className="pointer-events-auto hidden flex-shrink-0 items-center gap-1.5 rounded-2xl border border-white bg-white/90 px-4 py-3 text-[10px] font-black uppercase tracking-widest text-slate-500 shadow-2xl backdrop-blur lg:flex">
            {(memuat || memuatTitik) && <Loader2 className="h-3 w-3 animate-spin" />}
            {filter.kecamatan.length
              ? `${titikTersaring.length.toLocaleString('id-ID')} / ${titik.length.toLocaleString('id-ID')} titik`
              : `${(rekapSebaran?.total_titik || 0).toLocaleString('id-ID')} titik · pilih kecamatan`}
          </span>
        </header>

        {/* Panel */}
        <div className="sembunyi-cetak">
          <PanelPeta
            terbuka={panelTerbuka}
            onTutup={() => setPanelTerbuka(false)}
            tab={tab}
            setTab={setTab}
            grupLayer={grupLayer}
            onToggleLayer={toggleLayer}
            onOpacity={aturOpacity}
            fiturTerpilih={fiturTerpilih}
            memuatInfo={memuatInfo}
            cuaca={cuaca}
            filter={filter}
            setFilter={setFilter}
            daftarEnumerator={daftarEnumerator}
            koordinatRef={koordinatRef}
            onBersihkanFilter={bersihkanFilter}
            onBukaDetail={setIdDetail}
          />
        </div>

        {/* Pemilih basemap */}
        <div className="sembunyi-cetak absolute right-4 top-6 z-40 lg:right-8">
          <button
            type="button"
            onClick={() => setMenuBasemap((v) => !v)}
            aria-label="Ganti peta dasar"
            className="flex h-14 w-14 items-center justify-center rounded-3xl border border-white bg-white/95 text-slate-600 shadow-2xl backdrop-blur-xl transition-all hover:text-slate-900 active:scale-95"
          >
            <LayersIcon className="h-6 w-6" />
          </button>

          {menuBasemap && (
            <div className="absolute right-0 top-[4.5rem] grid w-[85vw] grid-cols-2 gap-4 rounded-3xl border border-white bg-white/95 p-6 shadow-[0_20px_70px_rgba(0,0,0,0.15)] backdrop-blur-3xl sm:w-[420px] sm:grid-cols-3 sm:gap-5">
              {BASEMAP.map((bm) => (
                <button
                  key={bm.id}
                  type="button"
                  onClick={() => gantiBasemap(bm.id)}
                  className="group/bm flex flex-col items-center gap-2.5"
                >
                  <span
                    className={`relative block aspect-[4/3] w-full overflow-hidden rounded-xl border-2 transition-all group-hover/bm:-translate-y-1 group-hover/bm:scale-105 group-hover/bm:shadow-xl ${
                      basemapAktif === bm.id ? 'border-blue-500' : 'border-transparent'
                    }`}
                  >
                    {/* Pratinjau digambar dari tile asli basemap-nya, bukan dari
                        berkas thumbnail: DPMD tidak punya berkas itu, dan satu
                        tile sudah cukup mewakili tampilannya. */}
                    <img
                      src={pratinjauBasemap(bm.id)}
                      alt=""
                      className="h-full w-full bg-slate-200 object-cover"
                      loading="lazy"
                    />
                    {basemapAktif === bm.id && (
                      <span className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-slate-600 text-[10px] font-black text-white shadow-lg">
                        ✓
                      </span>
                    )}
                  </span>
                  <span
                    className={`text-[10px] font-black uppercase tracking-widest transition-colors ${
                      basemapAktif === bm.id ? 'text-blue-500' : 'text-slate-500'
                    }`}
                  >
                    {bm.nama}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Kontrol kanan bawah */}
        <div className="sembunyi-cetak absolute bottom-8 right-4 z-40 flex flex-col gap-4 lg:right-8">
          <div className="flex flex-col overflow-hidden rounded-3xl border border-white bg-white/90 shadow-[0_20px_50px_rgba(0,0,0,0.1)] backdrop-blur-xl">
            <button
              type="button"
              onClick={() => zoom(1)}
              aria-label="Perbesar"
              className="flex h-14 w-14 items-center justify-center border-b border-slate-100 text-slate-600 transition-all hover:bg-slate-600 hover:text-white active:scale-90"
            >
              <Plus className="h-5 w-5" strokeWidth={2.5} />
            </button>
            <button
              type="button"
              onClick={() => zoom(-1)}
              aria-label="Perkecil"
              className="flex h-14 w-14 items-center justify-center text-slate-600 transition-all hover:bg-slate-600 hover:text-white active:scale-90"
            >
              <Minus className="h-5 w-5" strokeWidth={2.5} />
            </button>
          </div>

          <TombolKontrol judul="Kembali ke tampilan awal" onClick={keRumah}>
            <MapPin className="h-6 w-6" />
          </TombolKontrol>

          <TombolKontrol judul="Temukan Lokasi Saya (GPS)" onClick={cariLokasiSaya} memuat={mencariGps}>
            {mencariGps ? <Loader2 className="h-6 w-6 animate-spin" /> : <Crosshair className="h-6 w-6" />}
          </TombolKontrol>

          <TombolKontrol judul="Cetak Peta (A3)" onClick={siapkanCetak}>
            <Printer className="h-6 w-6" />
          </TombolKontrol>
        </div>

        {/* Kejujuran data: berapa baris yang tidak tergambar, dan berapa titik
            yang koordinatnya bukan koordinat rumah. Keduanya penjelasan atas
            selisih angka bila halaman ini disandingkan dengan panel super
            admin — tanpa itu, selisihnya hanya bisa ditebak.

            Posisinya menghindari panel, bukan bersembunyi darinya. Saat panel
            terbuka kartu ini bergeser ke kanan panel dan hanya muncul bila
            layarnya cukup lebar; saat panel tertutup ia kembali ke sudut kiri
            dan tampil di semua ukuran. Penanda kejujuran data tidak boleh jadi
            sesuatu yang hanya terlihat di layar besar — dulu ia spanduk selebar
            halaman di tab peta ringkas yang kini sudah dihapus. */}
        {rekapSebaran &&
          (rekapSebaran.tanpa_koordinat > 0 ||
            rekapSebaran.di_luar_wilayah > 0 ||
            rekapSebaran.pakai_koordinat_lokasi > 0) && (
            <div
              className={`sembunyi-cetak absolute bottom-8 z-20 max-w-md space-y-1.5 rounded-2xl border border-white bg-white/90 px-4 py-3 text-[10px] leading-relaxed text-slate-500 shadow-lg backdrop-blur ${
                panelTerbuka ? 'hidden xl:left-[27rem] xl:block' : 'left-4 block lg:left-8'
              }`}
            >
              {rekapSebaran.tanpa_koordinat > 0 && (
                <p>
                  <span className="font-semibold text-slate-700">
                    {rekapSebaran.tanpa_koordinat.toLocaleString('id-ID')} dari{' '}
                    {(rekapSebaran.total_baris || 0).toLocaleString('id-ID')} baris sensus
                  </span>{' '}
                  belum punya koordinat yang bisa dipetakan, jadi tidak muncul di peta ini. Angka pada tab
                  Ringkasan tetap menghitungnya utuh — ini soal kelengkapan koordinat, bukan soal keluarganya
                  belum terdata.
                </p>
              )}
              {rekapSebaran.di_luar_wilayah > 0 && (
                <p>
                  <span className="font-semibold text-slate-700">
                    {rekapSebaran.di_luar_wilayah.toLocaleString('id-ID')} baris berkoordinat di luar Kabupaten
                    Bogor
                  </span>{' '}
                  tidak digambar — koordinatnya kemungkinan salah isi atau sisa data uji coba. Barisnya tetap
                  muncul di tab Data Sensus, jadi masih bisa ditelusuri dan dibetulkan di ASTA DESA.
                </p>
              )}
              {rekapSebaran.pakai_koordinat_lokasi > 0 && (
                <p>
                  {rekapSebaran.pakai_koordinat_lokasi.toLocaleString('id-ID')} titik memakai koordinat lokasi
                  pendataan karena koordinat rumahnya kosong — posisinya bisa sedikit berbeda dari panel ASTA
                  DESA.
                </p>
              )}
            </div>
          )}

        {/* Lembar keterangan cetak — tersembunyi di layar, muncul saat dicetak. */}
        <div id="kertas-cetak" className="hidden flex-col font-sans text-black">
          <div className="mb-2 flex flex-col items-center border-b border-black pb-2">
            <img
              src="/logo.png"
              alt=""
              className="mb-1 h-12 w-12 object-contain"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
            />
            <h1 className="text-center text-[10px] font-black uppercase tracking-tight">
              Pemerintah Kabupaten Bogor
            </h1>
            <h2 className="text-center text-[8px] font-bold uppercase tracking-tighter">
              Dinas Pemberdayaan Masyarakat dan Desa
            </h2>
            <h3 className="mt-1 w-full border-t border-black pt-1 text-center text-[9px] font-black uppercase tracking-tight">
              Peta Sebaran Data Kuesioner Sensus Desa Presisi
            </h3>
          </div>

          <div className="mb-2 flex flex-col items-center border-b border-black pb-2">
            <div className="relative flex h-8 w-6 flex-col items-center justify-center">
              <svg viewBox="0 0 24 24" fill="black" className="h-6 w-6">
                <path d="M12 2L20 22L12 17L4 22L12 2Z" />
              </svg>
              <span className="absolute top-[4px] text-[10px] font-black text-white">U</span>
            </div>
            <h4 className="mt-1 text-[9px] font-bold uppercase">Skala</h4>
            <p className="text-sm font-black" ref={skalaRef}>
              1 : -
            </p>
          </div>

          <div className="mb-2 space-y-0.5 border-b border-black pb-2 text-[7px] leading-tight">
            <p>
              <strong>Proyeksi:</strong> EPSG:4326
            </p>
            <p>
              <strong>Ellipsoid Reference:</strong> WGS 84
            </p>
            <p>
              <strong>Sistem Grid:</strong> Geografi
            </p>
            <p>
              <strong>Sources:</strong> OSM, ASTA DESA
            </p>
            <p>
              <strong>Year:</strong> {new Date().getFullYear()}
            </p>
          </div>

          <div className="mb-2 flex min-h-[150px] flex-1 flex-col overflow-hidden border-b border-black pb-2">
            <h4 className="mb-1 text-[8px] font-bold uppercase">Keterangan:</h4>
            <div ref={legendaCetakRef} className="flex w-full flex-col gap-1 overflow-y-auto text-[7px]" />
          </div>

          <div className="text-[7px]">
            <h4 className="mb-0.5 font-bold uppercase">Sumber Data:</h4>
            <ol className="m-0 list-decimal pl-3">
              <li>Sensus Desa Presisi — ASTA DESA, Kabupaten Bogor</li>
              <li>OpenStreetMap</li>
            </ol>
          </div>
        </div>

        {/* Penanda muat pertama, di atas peta yang masih kosong. */}
        {memuat && !rekapSebaran && (
          <div className="sembunyi-cetak absolute inset-0 z-20 flex items-center justify-center bg-slate-50/70 backdrop-blur-sm">
            <div className="rounded-2xl border border-slate-200 bg-white px-6 py-5 shadow-xl">
              <Memuat pesan="Memuat peta sebaran…" tinggi="py-2" />
            </div>
          </div>
        )}

        {/* Petunjuk tahap: kecamatan dulu, baru desa dan titiknya. */}
        {rekapSebaran && !belumSiap && (!filter.kecamatan.length || (memuatTitik && titik.length === 0)) && (
          <div className="sembunyi-cetak pointer-events-none absolute inset-x-0 bottom-4 z-20 flex justify-center px-4">
            <div
              role="status"
              className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white/95 px-4 py-3 text-xs font-semibold text-slate-700 shadow-lg backdrop-blur"
            >
              {filter.kecamatan.length ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 flex-shrink-0 animate-spin text-sky-500" />
                  Memuat desa dan titik {labelPilihan}…
                </>
              ) : (
                <>
                  <MapPin className="h-3.5 w-3.5 flex-shrink-0 text-sky-500" />
                  Klik kecamatan di peta (Ctrl+klik untuk lebih dari satu), atau pilih di bilah atas
                </>
              )}
            </div>
          </div>
        )}

        {/* Titik sedang dimuat bertahap: yang sudah terbaca sudah tergambar,
            sisanya menyusul. Pita kecil di bawah, bukan lapisan penuh — peta
            sudah bisa dipakai. */}
        {belumSiap && progresPeta && rekapSebaran?.total_titik > 0 && (
          <div className="sembunyi-cetak pointer-events-none absolute inset-x-0 bottom-4 z-20 flex justify-center px-4">
            <div
              role="status"
              className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white/95 px-4 py-3 shadow-lg backdrop-blur"
            >
              <div className="flex items-center gap-2 text-xs text-slate-700">
                <Loader2 className="h-3.5 w-3.5 flex-shrink-0 animate-spin text-sky-500" />
                <span>
                  <span className="font-semibold text-slate-900">Memuat titik bertahap — {progresPeta.persen}%</span>
                  {progresPeta.total
                    ? ` (${progresPeta.terbaca.toLocaleString('id-ID')} dari ${progresPeta.total.toLocaleString('id-ID')})`
                    : ''}
                </span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-sky-500 transition-[width] duration-700"
                  style={{ width: `${Math.max(2, progresPeta.persen)}%` }}
                />
              </div>
            </div>
          </div>
        )}

        {/* Permintaannya SUDAH selesai, tapi servernya belum punya titiknya.
            Dibedakan dari penanda muat di atas: yang ini menjelaskan sebabnya
            dan berapa lama, karena menunggu belasan menit tanpa keterangan
            persis yang membuat peta ini terbaca sebagai rusak. */}
        {!memuat && belumSiap && !rekapSebaran?.total_titik && (
          <div className="sembunyi-cetak absolute inset-0 z-20 flex items-center justify-center bg-slate-50/70 p-4 backdrop-blur-sm">
            <div className="max-w-md rounded-2xl border border-slate-200 bg-white px-6 py-5 text-center shadow-xl">
              <Loader2 className="mx-auto h-6 w-6 animate-spin text-slate-400" />
              <p className="mt-3 text-sm font-semibold text-slate-900">Titik sebaran sedang disiapkan server</p>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                Server mulai membaca data sensus dari ASTA DESA. Titik akan muncul bertahap dalam beberapa
                detik dan terus bertambah — biarkan halaman ini terbuka.
              </p>
              <p className="mt-2.5 text-[11px] leading-relaxed text-slate-400">
                Hanya terjadi bila server belum pernah menyimpan hasil pembacaan sebelumnya. Bukan tanda data
                hilang.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Detail lengkap satu keluarga — komponen yang sama dengan tab Data Sensus. */}
      {idDetail && <PanelDetail id={idDetail} onTutup={() => setIdDetail(null)} />}
    </>
  );
};

export default PetaSebaranPage;
