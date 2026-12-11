import TombolSuara from "../components/ui/TombolSuara";
import Sidebar from "../components/Sidebar";
import React, { useState, useRef, useEffect, useMemo } from "react";
import { Outlet, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useUserProfile } from "../hooks/useUserProfile";
import { useKecamatanPermissions } from "../hooks/useKecamatanPermissions";
import WajibOperatorKecamatan from "../components/kecamatan/WajibOperatorKecamatan";
import {
  LifeBuoy,
  LayoutDashboard,
  Banknote,
  Coins,
  Building2,
  Store,
  Users,
  MessageCircle,
  Settings,
  Lock,
  LogOut,
  Search,
  Menu,
  MapPin,
  ChevronDown,
  CornerDownLeft,
  UserCog,
} from "lucide-react";

// Menu dikelompokkan menurut sifat pekerjaannya: yang harus diputuskan
// kecamatan (verifikasi) dipisah dari yang hanya dipantau (BUMDes).
const menuGroups = [
  {
    title: "Utama",
    items: [
      { id: "dashboard", label: "Dashboard", path: "/kecamatan/dashboard", icon: LayoutDashboard },
    ],
  },
  {
    title: "Verifikasi",
    items: [
      { id: "bankeu", label: "Bantuan Keuangan", path: "/kecamatan/bankeu", icon: Banknote, izin: "bankeu" },
      { id: "bankeu-perubahan", label: "Bankeu Perubahan", path: "/kecamatan/bankeu-perubahan", icon: Coins, izin: "bankeu-perubahan" },
      { id: "kelembagaan", label: "Kelembagaan", path: "/kecamatan/kelembagaan", icon: Building2, izin: "kelembagaan" },
    ],
  },
  {
    title: "Pemantauan",
    items: [
      { id: "aparatur-desa", label: "Aparatur Desa", path: "/kecamatan/aparatur-desa", icon: Users, tag: "Lihat", izin: "aparatur-desa" },
      { id: "bumdes", label: "BUMDes", path: "/kecamatan/bumdes", icon: Store, tag: "Lihat", izin: "bumdes" },
    ],
  },
  {
    title: "Komunikasi",
    items: [
      { id: "pesan", label: "Pesan", path: "/kecamatan/pesan", icon: MessageCircle, izin: "pesan" },
      // Tiket Helpdesk dari desa & masyarakat di wilayah kecamatan ini — untuk semua akun kecamatan.
      { id: "helpdesk", label: "Helpdesk", path: "/kecamatan/helpdesk", icon: LifeBuoy },
    ],
  },
  {
    title: "Akun",
    items: [
      // Hanya akun utama: operator tidak membuat atau mengatur operator lain.
      { id: "akun-operator", label: "Akun Operator", path: "/kecamatan/akun-operator", icon: UserCog, khususUtama: true },
      { id: "settings", label: "Pengaturan", path: "/kecamatan/settings", icon: Settings },
      { id: "change-password", label: "Ganti Password", path: "/kecamatan/change-password", icon: Lock },
    ],
  },
];


const KecamatanLayout = () => {
  const { logout } = useAuth();
  const user = useUserProfile();
  const { isOperator, hasPermission } = useKecamatanPermissions();

  // Operator hanya melihat menu fitur yang diberikan akun utama kepadanya.
  const grupTampil = useMemo(
    () =>
      menuGroups
        .map((g) => ({
          ...g,
          items: g.items.filter((item) => (item.khususUtama ? !isOperator : hasPermission(item.izin))),
        }))
        .filter((g) => g.items.length > 0),
    [isOperator, hasPermission]
  );
  const menuItems = useMemo(
    () => grupTampil.flatMap((g) => g.items.map((item) => ({ ...item, group: g.title }))),
    [grupTampil]
  );
  const navigate = useNavigate();
  const location = useLocation();

  // Seluler: laci yang tertutup secara bawaan.
  const [laciTerbuka, setLaciTerbuka] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [showSearchResults, setShowSearchResults] = useState(false);
  const [sorotan, setSorotan] = useState(0);
  const dropdownRef = useRef(null);
  const searchRef = useRef(null);
  const searchInputRef = useRef(null);

  const namaKecamatan = user?.kecamatan_name || user?.kecamatan?.nama || "Kecamatan";
  const namaUser = user?.name || "Admin Kecamatan";
  const inisial = namaKecamatan.charAt(0).toUpperCase();

  const halamanAktif = useMemo(
    () => menuItems.find((m) => location.pathname.startsWith(m.path)),
    [location.pathname, menuItems]
  );

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return menuItems.filter(
      (item) => item.label.toLowerCase().includes(q) || item.group.toLowerCase().includes(q)
    );
  }, [searchQuery, menuItems]);

  const handleLogout = () => {
    logout();
    window.location.href = "/";
  };

  const bukaHasil = (path) => {
    navigate(path);
    setSearchQuery("");
    setShowSearchResults(false);
    searchInputRef.current?.blur();
  };

  const onKeySearch = (e) => {
    if (!searchResults.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSorotan((i) => (i + 1) % searchResults.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSorotan((i) => (i - 1 + searchResults.length) % searchResults.length);
    } else if (e.key === "Enter") {
      bukaHasil(searchResults[sorotan]?.path || searchResults[0].path);
    } else if (e.key === "Escape") {
      setShowSearchResults(false);
      searchInputRef.current?.blur();
    }
  };

  // Laci seluler ditutup setiap pindah halaman.
  useEffect(() => {
    setLaciTerbuka(false);
    setDropdownOpen(false);
  }, [location.pathname]);

  // Ctrl/⌘ + K membuka pencarian menu.
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setDropdownOpen(false);
      }
      if (searchRef.current && !searchRef.current.contains(event.target)) {
        setShowSearchResults(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <div className="flex h-screen bg-slate-50">
      <WajibOperatorKecamatan />
      {/* ------------------------------------------------------- sidebar -- */}
      <Sidebar
        judul="DPMD Kab. Bogor"
        keterangan="Akun Kecamatan"
        grup={grupTampil}
        terbuka={laciTerbuka}
        onTutup={() => setLaciTerbuka(false)}
        pengguna={{ nama: namaKecamatan, keterangan: "Wilayah kecamatan" }}
        onKeluar={handleLogout}
      />

      {/* --------------------------------------------------------- konten -- */}
      <div
        className="sb-isi flex min-w-0 flex-1 flex-col"
      >
        {/* Bilah atas */}
        <header className="sticky top-0 z-30 flex h-16 flex-shrink-0 items-center gap-3 border-b border-slate-200/80 bg-white/80 px-4 backdrop-blur-xl sm:px-6">
          <button
            onClick={() => setLaciTerbuka(true)}
            className="-ml-1 rounded-lg p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 lg:hidden"
            aria-label="Buka menu"
          >
            <Menu className="h-5 w-5" />
          </button>

          {/* Remah roti */}
          <div className="min-w-0 flex-1">
            <p className="hidden text-[11px] font-medium text-slate-400 sm:block">
              Kecamatan {namaKecamatan}
              {halamanAktif && <span className="text-slate-300"> / {halamanAktif.group}</span>}
            </p>
            <h1 className="truncate text-[15px] font-semibold tracking-tight text-slate-900">
              {halamanAktif?.label || "Kecamatan"}
            </h1>
          </div>

          {/* Pencarian menu */}
          <div ref={searchRef} className="relative hidden md:block">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSorotan(0);
                setShowSearchResults(true);
              }}
              onFocus={() => setShowSearchResults(true)}
              onKeyDown={onKeySearch}
              placeholder="Cari menu…"
              className="w-60 rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-14 text-sm text-slate-800 outline-none transition-all placeholder:text-slate-400 focus:w-72 focus:border-slate-300 focus:bg-white focus:ring-4 focus:ring-slate-900/5"
            />
            <kbd className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded border border-slate-200 bg-white px-1.5 py-0.5 font-sans text-[10px] font-medium text-slate-400">
              Ctrl K
            </kbd>

            {showSearchResults && searchQuery.trim() && (
              <div className="absolute right-0 mt-2 w-80 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl shadow-slate-900/10">
                {searchResults.length ? (
                  <ul className="max-h-80 overflow-y-auto p-1.5">
                    {searchResults.map((item, i) => {
                      const Icon = item.icon;
                      return (
                        <li key={item.id}>
                          <button
                            onMouseEnter={() => setSorotan(i)}
                            onClick={() => bukaHasil(item.path)}
                            className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm ${
                              i === sorotan ? "bg-slate-100 text-slate-900" : "text-slate-600"
                            }`}
                          >
                            <Icon className="h-4 w-4 text-slate-400" />
                            <span className="flex-1">{item.label}</span>
                            <span className="text-[11px] text-slate-400">{item.group}</span>
                            {i === sorotan && <CornerDownLeft className="h-3.5 w-3.5 text-slate-400" />}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="px-4 py-6 text-center text-sm text-slate-500">Menu tidak ditemukan</p>
                )}
              </div>
            )}
          </div>

          {/* Profil */}
          <div ref={dropdownRef} className="relative">
            <button
              onClick={() => setDropdownOpen((v) => !v)}
              className="flex items-center gap-2.5 rounded-xl py-1.5 pl-1.5 pr-2 transition-colors hover:bg-slate-100"
              aria-expanded={dropdownOpen}
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-xs font-semibold text-white">
                {inisial}
              </span>
              <span className="hidden text-left sm:block">
                <span className="block max-w-[10rem] truncate text-[13px] font-semibold leading-tight text-slate-900">
                  {namaUser}
                </span>
                <span className="block text-[11px] leading-tight text-slate-500">
                  {isOperator ? "Operator Kecamatan" : "Admin Kecamatan"}
                </span>
              </span>
              <ChevronDown
                className={`hidden h-4 w-4 text-slate-400 transition-transform sm:block ${dropdownOpen ? "rotate-180" : ""}`}
              />
            </button>

            {dropdownOpen && (
              <div className="absolute right-0 mt-2 w-64 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl shadow-slate-900/10">
                <div className="border-b border-slate-100 px-4 py-3">
                  <p className="truncate text-sm font-semibold text-slate-900">{namaUser}</p>
                  <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-slate-500">
                    <MapPin className="h-3 w-3" />
                    Kecamatan {namaKecamatan}
                  </p>
                </div>
                <div className="p-1.5">
                  <button
                    onClick={() => navigate("/kecamatan/settings")}
                    className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
                  >
                    <Settings className="h-4 w-4 text-slate-400" />
                    Pengaturan
                  </button>
                  <button
                    onClick={() => navigate("/kecamatan/change-password")}
                    className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
                  >
                    <Lock className="h-4 w-4 text-slate-400" />
                    Ganti Password
                  </button>
                </div>
                <div className="border-t border-slate-100 p-1.5">
                  <TombolSuara varian="baris" className="text-slate-600 hover:bg-slate-50 hover:text-slate-900" />
                  <button
                    onClick={handleLogout}
                    className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-rose-600 transition-colors hover:bg-rose-50"
                  >
                    <LogOut className="h-4 w-4" />
                    Keluar
                  </button>
                </div>
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-[96rem] p-4 sm:p-6 lg:p-8">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
};

export default KecamatanLayout;
