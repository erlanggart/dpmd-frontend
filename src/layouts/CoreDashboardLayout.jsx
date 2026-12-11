// src/layouts/CoreDashboardLayout.jsx
import Sidebar from "../components/Sidebar";
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Store,
  Landmark,
  MapPin,
  Scale,
  Users,
  Briefcase,
  HandCoins,
  Wallet,
  TrendingUp,
  Menu,
  ArrowLeft,
  AudioLines,
  Satellite,
  Handshake,
  FileText,
  ClipboardList,
  Cctv,
  Building2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const ROLE_BASE_PATH = {
  superadmin: '/superadmin/dashboard',
  admin: '/superadmin/dashboard',
  kepala_dinas: '/dpmd',
  sekretaris_dinas: '/dpmd',
  kepala_bidang: '/dpmd',
  ketua_tim: '/dpmd',
  pegawai: '/dpmd',
  sekda: '/core-dashboard/dashboard',
};

// Menu yang disembunyikan dari akun Sekda (keputusan user 9 Des 2026).
const DISEMBUNYIKAN_SEKDA = ['/core-dashboard/statistik-perjadin', '/core-dashboard/sipd-rka'];

const MENU_ITEMS = [
  { path: '/core-dashboard/dashboard', icon: LayoutDashboard, label: 'Dashboard', exact: true },
  { path: '/core-dashboard/rapor-wilayah', icon: FileText, label: 'Rapor Wilayah' },
  { path: '/core-dashboard/gema', icon: AudioLines, label: 'Gema' },
  { path: '/core-dashboard/asta-desa', icon: Satellite, label: 'Asta Desa' },
  { path: '/core-dashboard/statistik-bumdes', icon: Store, label: 'Statistik BUMDes' },
  { path: '/core-dashboard/kerjasama-desa', icon: Handshake, label: 'Kerja Sama Desa' },
  { path: '/core-dashboard/statistik-kelembagaan', icon: Landmark, label: 'Statistik Kelembagaan' },
  { path: '/core-dashboard/statistik-profil-desa', icon: MapPin, label: 'Statistik Profil Desa' },
  { path: '/core-dashboard/statistik-produk-hukum', icon: Scale, label: 'Produk Hukum' },
  { path: '/core-dashboard/statistik-aparatur-desa', icon: Users, label: 'Aparatur Desa' },
  { path: '/core-dashboard/statistik-perjadin', icon: Briefcase, label: 'Perjalanan Dinas' },
  { path: '/core-dashboard/statistik-bankeu', icon: HandCoins, label: 'Statistik Bankeu' },
  { path: '/core-dashboard/sipd-rka', icon: ClipboardList, label: 'RKA SIPD' },
  { path: '/core-dashboard/statistik-kkd', icon: Wallet, label: 'Keuangan Desa' },
  { path: '/core-dashboard/trends', icon: TrendingUp, label: 'Analisis Trend' },
  { path: '/core-dashboard/kamera-publik', icon: Cctv, label: 'Kamera Publik' },
  { path: '/jelajah', icon: Building2, label: 'Jelajah Kantor' },
];

const CoreDashboardLayout = () => {
  const [sidebarOpen, setSidebarOpen] = useState(false); // laci di layar kecil
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuth();
  const sekda = user?.role === 'sekda';

  const basePath = ROLE_BASE_PATH[user?.role] || '/dpmd';

  // Laci ditutup setiap kali pindah halaman
  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

  const toggleSidebar = useCallback(() => {
    setSidebarOpen((prev) => !prev);
  }, []);

  const menuItems = useMemo(
    () => (sekda ? MENU_ITEMS.filter((m) => !DISEMBUNYIKAN_SEKDA.includes(m.path)) : MENU_ITEMS),
    [sekda]
  );
  const keluar = async () => {
    await logout();
    navigate('/', { replace: true });
  };
  const roleLabel = user?.role === 'sekda' ? 'Sekretaris Daerah' : user?.role?.replace(/_/g, ' ') || 'Pengguna';

  return (
    <div className="flex h-screen overflow-hidden bg-slate-100 print:block print:h-auto print:overflow-visible">
      <Sidebar
        judul="Core Dashboard"
        keterangan="DPMD Kab. Bogor"
        grup={[
          // Sekda tidak punya beranda di luar Core Dashboard.
          ...(sekda ? [] : [{ items: [{ path: basePath, icon: ArrowLeft, label: 'Kembali ke beranda' }] }]),
          { title: 'Modul', items: menuItems },
        ]}
        terbuka={sidebarOpen}
        onTutup={toggleSidebar}
        pengguna={{ nama: user?.nama || user?.name || 'Pengguna', keterangan: roleLabel }}
        onKeluar={keluar}
      />

      {/* Konten */}
      <main className="sb-isi flex-1 overflow-y-auto print:overflow-visible">
        {/* Tombol menu mobile */}
        {!sidebarOpen && (
          <div className="fixed left-4 top-4 z-30 lg:hidden print:hidden">
            <button
              onClick={toggleSidebar}
              className="rounded-xl border border-slate-200 bg-white p-3 text-slate-700 shadow-lg shadow-slate-900/5 transition-colors hover:bg-slate-50"
              aria-label="Buka menu"
            >
              <Menu className="h-5 w-5" />
            </button>
          </div>
        )}

        <Outlet />
      </main>
    </div>
  );
};

export default CoreDashboardLayout;
