import TombolSuara from "../components/ui/TombolSuara";
import Sidebar from "../components/Sidebar";
import React, { useState } from "react";
import { Outlet, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useUserProfile } from "../hooks/useUserProfile";
import { FiLogOut, FiSettings } from "react-icons/fi";

import AnimatedIcon from "../components/AnimatedIcon";
import { useUnreadMessages } from "../hooks/useUnreadMessages";
import { useDesaPermissions } from "../hooks/useDesaPermissions";
import { isOperatorBumdes } from "../constants/desaPermissions";

// Menu items configuration.
// `permission` = key hak akses yang diberikan Admin Desa; menu tanpa `permission`
// selalu tampil (Dashboard & Pengaturan).
// `section` dipakai untuk mengelompokkan item di sidebar desktop.
const menuItems = [
  {
    id: "dashboard",
    section: "Utama",
    label: "Dashboard",
    path: "/desa/dashboard",
    icon: "dashboard",
  },
  {
    id: "profil-desa",
    section: "Data Desa",
    permission: "profil-desa",
    label: "Profil Desa",
    path: "/desa/profil-desa",
    icon: "image",
  },
  {
    id: "produk-hukum",
    section: "Data Desa",
    permission: "produk-hukum",
    label: "Produk Hukum",
    path: "/desa/produk-hukum",
    icon: "file",
  },
  {
    id: "aparatur-desa",
    section: "Data Desa",
    permission: "aparatur-desa",
    label: "Aparatur Desa",
    path: "/desa/aparatur-desa",
    icon: "users",
  },
  {
    id: "presensi-perangkat",
    section: "Data Desa",
    permission: "aparatur-desa",
    label: "Presensi Perangkat",
    path: "/desa/presensi-perangkat",
    icon: "schedule",
  },
  {
    id: "lhkp-perangkat",
    section: "Data Desa",
    permission: "aparatur-desa",
    label: "LHKP Perangkat",
    path: "/desa/lhkp-perangkat",
    icon: "file",
  },
  {
    id: "asta-desa",
    section: "Data Desa",
    permission: "asta-desa",
    label: "Asta Desa",
    path: "/desa/asta-desa",
    icon: "chart",
  },
  {
    id: "kelembagaan",
    section: "Data Desa",
    permission: "kelembagaan",
    label: "Kelembagaan",
    path: "/desa/kelembagaan",
    icon: "landmark",
  },
  {
    id: "bumdes",
    section: "Data Desa",
    permission: "bumdes",
    label: "BUMDES",
    path: "/desa/bumdes",
    icon: "store",
  },
  {
    // Etalase produk seluruh BUM Desa (tanpa transaksi). Untuk operator yang
    // hanya memegang BUMDes, katalog ini sekaligus menjadi Dashboard-nya.
    id: "katalog-bumdes",
    section: "Data Desa",
    permission: "bumdes",
    label: "Katalog Produk BUMDes",
    path: "/desa/katalog-bumdes",
    icon: "shopping",
  },
  {
    id: "kerjasama",
    section: "Data Desa",
    permission: "kerjasama-desa",
    label: "Kerja Sama Desa",
    path: "/desa/kerjasama",
    icon: "briefcase",
  },
  {
    id: "bankeu",
    section: "Bantuan Keuangan",
    permission: ["bankeu", "bankeu-perubahan"],
    label: "Bantuan Keuangan",
    path: "/desa/bankeu",
    icon: "banknote",
  },
  {
    id: "bantuan-provinsi-lpj",
    section: "Bantuan Keuangan",
    permission: "bantuan-provinsi-lpj",
    label: "LPJ Bantuan Provinsi",
    path: "/desa/bantuan-provinsi-lpj",
    icon: "wallet",
  },
  {
    id: "pesan",
    section: "Lainnya",
    permission: "pesan",
    label: "Pesan",
    path: "/desa/pesan",
    icon: "chatbot",
  },
  {
    // Tur 3D kantor (halaman publik /jelajah), sama seperti di layout pegawai.
    id: "jelajah",
    section: "Lainnya",
    label: "Jelajah 3D",
    path: "/jelajah",
    icon: "building",
  },
];

// Responsive hook
const useResponsive = () => {
  const [isDesktop, setIsDesktop] = useState(window.innerWidth >= 1024);

  React.useEffect(() => {
    const handleResize = () => setIsDesktop(window.innerWidth >= 1024);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  return { isDesktop };
};

const DesaLayout = () => {
  // Pakai user dari AuthContext (sama dengan DesaBerandaPage) supaya keputusan
  // "katalog = dashboard" di menu dan di halaman selalu sepakat.
  const { logout, user: authUser } = useAuth();
  const user = useUserProfile();
  const navigate = useNavigate();
  const location = useLocation();
  const { isDesktop } = useResponsive();
  const [showMenu, setShowMenu] = useState(false);
  const { hasPermission } = useDesaPermissions();
  const { unreadMessages } = useUnreadMessages('/desa/pesan', hasPermission('pesan'));

  // Operator yang hanya memegang BUMDes sudah melihat katalog sebagai
  // Dashboard-nya (DesaBerandaPage), jadi menu katalog terpisah itu dobel.
  const katalogJadiDashboard = isOperatorBumdes(authUser);

  // Menu yang tidak diizinkan Admin Desa tidak ditampilkan sama sekali.
  const visibleMenuItems = menuItems.filter(
    (item) =>
      (!item.permission || [].concat(item.permission).some((key) => hasPermission(key))) &&
      !(item.id === "katalog-bumdes" && katalogJadiDashboard)
  );

  const handleLogout = () => {
    logout();
    window.location.href = "/";
  };

  const handleSettings = () => {
    navigate("/desa/settings");
  };

  // Bottom nav items for mobile
  const bottomNavItems = [
    { label: "Menu", icon: "menu", action: "menu" },
    { path: "/desa/dashboard", label: "Dashboard", icon: "dashboard", isMain: true },
    { path: "/desa/settings", label: "Pengaturan", icon: "settings" },
  ];

  // Sidebar items = menu + settings + profile
  const sidebarNavItems = [
    ...visibleMenuItems,
    { id: "settings", section: "Lainnya", label: "Pengaturan", path: "/desa/settings", icon: "settings" },
  ];

  // Kelompokkan per section sambil mempertahankan urutan kemunculan.
  const sidebarSections = sidebarNavItems.reduce((sections, item) => {
    const name = item.section || "Lainnya";
    const menu = item.id === "pesan" ? { ...item, badge: unreadMessages } : item;
    const existing = sections.find((section) => section.title === name);

    if (existing) {
      existing.items.push(menu);
    } else {
      sections.push({ title: name, items: [menu] });
    }

    return sections;
  }, []);

  const desaLabel = user?.desa?.status_pemerintahan === "desa" ? "Desa" : "Kelurahan";

  return (
    <div className="min-h-screen bg-slate-100">
      {/* Desktop Sidebar */}
      {isDesktop && (
        <Sidebar
          grup={sidebarSections}
          pengguna={{ nama: user?.name, keterangan: `${desaLabel} ${user?.desa?.nama || ""}` }}
          onKeluar={handleLogout}
        />
      )}

      {/* Main Content */}
      <main
        className={`sb-isi min-h-screen ${isDesktop ? '' : 'pb-20'}`}
      >
        <div className={`mx-auto w-full p-4 sm:p-6 ${['/desa/produk-hukum', '/desa/kelembagaan'].includes(location.pathname) ? '' : 'max-w-[1600px]'}`}>
          <Outlet />
        </div>
      </main>

      {/* Bottom Navigation - Mobile Only */}
      {!isDesktop && (
        <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 shadow-lg z-50">
          <div className="max-w-lg mx-auto px-4">
            <div className="flex items-end justify-around py-2">
              {bottomNavItems.map((item, index) => {
                const isActive = location.pathname === item.path || location.pathname.startsWith(item.path + '/');

                if (item.isMain) {
                  return (
                    <button
                      key={index}
                      onClick={() => navigate(item.path)}
                      className="relative flex flex-col items-center -mt-5"
                    >
                      <div className={`flex items-center justify-center h-14 w-14 rounded-full bg-slate-900 text-white shadow-lg transition-transform duration-200 ${
                        isActive ? 'scale-110' : 'hover:scale-105'
                      }`}>
                        <AnimatedIcon type={item.icon} isActive={isActive} className="w-7 h-7" />
                      </div>
                      <span className={`text-[11px] mt-1 font-semibold ${
                        isActive ? 'text-slate-900' : 'text-slate-500'
                      }`}>{item.label}</span>
                    </button>
                  );
                }

                return (
                  <button
                    key={index}
                    onClick={() => {
                      if (item.action === "menu") {
                        setShowMenu(true);
                      } else {
                        navigate(item.path);
                      }
                    }}
                    className={`relative flex flex-col items-center justify-center px-4 py-1 rounded-xl transition-all duration-200 ${
                      isActive
                        ? 'text-slate-900'
                        : 'text-slate-400 hover:text-slate-600'
                    }`}
                  >
                      <div className="relative">
                        <AnimatedIcon type={item.icon} isActive={isActive} className="w-6 h-6" />
                        {item.action === 'menu' && unreadMessages > 0 && (
                          <span className="absolute -right-2 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-0.5 text-[9px] font-bold text-white leading-none">
                            {unreadMessages > 9 ? '9+' : unreadMessages}
                          </span>
                        )}
                      </div>
                    <span className={`text-[11px] mt-1 font-medium ${
                      isActive ? 'text-slate-900' : 'text-slate-400'
                    }`}>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </nav>
      )}

      {/* Menu Modal - Mobile Only */}
      {showMenu && !isDesktop && (
        <>
          <div
            className="fixed inset-0 bg-black/75 z-50 animate-fadeIn"
            onClick={() => setShowMenu(false)}
          ></div>
          <div className="fixed bottom-0 left-0 right-0 bg-white rounded-t-3xl shadow-2xl z-50 animate-slideUp">
            <div className="max-w-lg mx-auto">
              {/* Handle Bar */}
              <div className="flex justify-center pt-3 pb-2">
                <div className="w-12 h-1.5 bg-slate-200 rounded-full"></div>
              </div>

              {/* Menu Header */}
              <div className="px-5 py-4 border-b border-slate-100">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-900">
                    <span className="text-lg font-semibold text-white">
                      {user?.name?.charAt(0)?.toUpperCase() || "U"}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-base font-semibold text-slate-900">{user?.name}</h3>
                    <p className="truncate text-sm text-slate-500">{user?.email}</p>
                    <span className="mt-1 inline-block rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                      {desaLabel} {user?.desa?.nama}
                    </span>
                  </div>
                </div>
              </div>

              {/* Menu Items */}
              <div className="max-h-96 space-y-1 overflow-y-auto px-5 py-4">
                {visibleMenuItems.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => {
                      setShowMenu(false);
                      navigate(item.path);
                    }}
                    className="flex w-full items-center gap-3 rounded-lg p-3 text-left transition-colors hover:bg-slate-50"
                  >
                    <div className="relative flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                      <AnimatedIcon type={item.icon} isActive={false} className="w-5 h-5" />
                      {item.id === 'pesan' && unreadMessages > 0 && (
                        <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                          {unreadMessages > 9 ? '9+' : unreadMessages}
                        </span>
                      )}
                    </div>
                    <div className="flex-1">
                      <h4 className="text-sm font-medium text-slate-900">{item.label}</h4>
                    </div>
                    {item.id === 'pesan' && unreadMessages > 0 && (
                      <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1.5 text-[11px] font-bold text-white">
                        {unreadMessages > 9 ? '9+' : unreadMessages}
                      </span>
                    )}
                  </button>
                ))}

                <button
                  onClick={() => {
                    setShowMenu(false);
                    handleSettings();
                  }}
                  className="flex w-full items-center gap-3 rounded-lg p-3 text-left transition-colors hover:bg-slate-50"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                    <FiSettings className="h-5 w-5" />
                  </div>
                  <h4 className="text-sm font-medium text-slate-900">Pengaturan</h4>
                </button>

                <div className="my-2 border-t border-slate-100"></div>

                <TombolSuara varian="baris" className="mb-1 text-slate-700 hover:bg-slate-50" />
                <button
                  onClick={handleLogout}
                  className="flex w-full items-center gap-3 rounded-lg p-3 text-left transition-colors hover:bg-rose-50"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-rose-50 text-rose-600">
                    <FiLogOut className="h-5 w-5" />
                  </div>
                  <div>
                    <h4 className="text-sm font-medium text-rose-600">Keluar</h4>
                    <p className="text-xs text-slate-500">Logout dari sistem</p>
                  </div>
                </button>
              </div>

              {/* Close Button */}
              <div className="border-t border-slate-100 px-5 py-4">
                <button
                  onClick={() => setShowMenu(false)}
                  className="w-full rounded-lg bg-slate-100 py-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-200"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes slideUp {
          from { transform: translateY(100%); }
          to { transform: translateY(0); }
        }
        .animate-fadeIn {
          animation: fadeIn 0.3s ease-out;
        }
        .animate-slideUp {
          animation: slideUp 0.3s cubic-bezier(0.4, 0, 0.2, 1);
        }
      `}</style>
    </div>
  );
};

export default DesaLayout;
