import Sidebar from "../components/Sidebar";
import React, { useState, useRef, useEffect } from "react";
import { Outlet, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useUserProfile } from "../hooks/useUserProfile";
import api from "../services/api";
import {
  FiMenu,
  FiSettings,
  FiChevronDown,
  FiSearch,
} from "react-icons/fi";
import { 
  LuLayoutDashboard,
  LuClipboardCheck,
  LuFolderArchive,
  LuBuilding2,
  LuSettings,
  LuUsers,
  LuUser,
  LuKeyRound,
  LuSatellite,
} from "react-icons/lu";
import MessageLottieIcon from "../components/MessageLottieIcon";
import { isDinasPelihat, isDinasLihatSemuaPerubahan, canViewAstaDesa } from "../utils/dinasPelihat";

// Menu items configuration for Dinas
const menuItems = [
  {
    id: "dashboard",
    label: "Dashboard",
    path: "/dinas/dashboard",
    icon: LuLayoutDashboard,
  },
  {
    id: "bankeu",
    label: "Verifikasi Bankeu",
    path: "/dinas/bankeu",
    icon: LuClipboardCheck,
  },
  {
    id: "bankeu-perubahan",
    label: "Arsip Bankeu Perubahan",
    path: "/dinas/bankeu-perubahan",
    icon: LuFolderArchive,
  },
  {
    id: "bankeu-perubahan-pelihat",
    label: "Bantuan Keuangan Perubahan",
    path: "/dinas/pelihat/bankeu-perubahan",
    icon: LuFolderArchive,
    // Hanya untuk akun dinas pelihat (BPKAD/Inspektorat) & DLH (lihat semua)
    forPelihatOnly: true,
  },
  {
    id: "asta-desa",
    label: "Asta Desa",
    path: "/dinas/asta-desa",
    icon: LuSatellite,
    // Hanya untuk akun dinas di KODE_DINAS_LIHAT_ASTA_DESA (BAPPERIDA)
    forAstaDesaOnly: true,
  },
  {
    id: "profil",
    label: "Profil Saya",
    path: "/dinas/profil",
    icon: LuUser,
    // Only for verifikator_dinas role
    forVerifikatorOnly: true,
  },
  {
    id: "verifikator",
    label: "Kelola Verifikator",
    path: "/dinas/verifikator",
    icon: LuUsers,
  },
  {
    id: "pesan",
    label: "Pesan",
    path: "/dinas/pesan",
    icon: MessageLottieIcon,
  },
  {
    id: "konfigurasi",
    label: "Konfigurasi",
    path: "/dinas/konfigurasi",
    icon: LuSettings,
  },
  {
    id: "ganti-password",
    label: "Ganti Password",
    path: "/dinas/ganti-password",
    icon: LuKeyRound,
  },
];

const DinasLayout = () => {
  const { logout } = useAuth();
  const userFromHook = useUserProfile();
  const navigate = useNavigate();
  // Peta Sebaran Asta Desa mengisi seluruh area konten — tanpa padding, setinggi main.
  const halamanPenuh = useLocation().pathname.startsWith("/dinas/asta-desa/peta-sebaran");
  const [sidebarOpen, setSidebarOpen] = useState(false); // laci di layar kecil
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [showSearchResults, setShowSearchResults] = useState(false);
  const [dinasName, setDinasName] = useState(null);
  const dropdownRef = useRef(null);
  const searchRef = useRef(null);

  // Fallback to localStorage if hook hasn't loaded yet
  const user = userFromHook || JSON.parse(localStorage.getItem('user') || '{}');

  // Roles yang bisa mengelola verifikator dan konfigurasi
  const managerRoles = ['dinas_terkait', 'superadmin', 'kepala_dinas', 'sekretaris_dinas'];
  const isVerifikator = user?.role === 'verifikator_dinas';
  // Akun pelihat hanya berurusan dengan Bantuan Keuangan Perubahan (lihat & unduh).
  const isPelihat = isDinasPelihat(user);
  // DLH: menu dinas tetap lengkap, ditambah Bantuan Keuangan Perubahan (lihat
  // semua proposal, read-only) yang menggantikan menu Arsip Bankeu Perubahan.
  const isLihatSemuaPerubahan = isDinasLihatSemuaPerubahan(user);
  const PELIHAT_MENU_IDS = ['bankeu-perubahan-pelihat', 'ganti-password'];

  // Fetch dinas name for verifikator
  useEffect(() => {
    const fetchDinasName = async () => {
      if (isVerifikator && user.dinas_id && !user.dinas) {
        try {
          const response = await api.get('/verifikator/profile');
          if (response.data.success) {
            setDinasName(response.data.data.nama_dinas);
          }
        } catch (error) {
          // Ignore 403 errors - user may not have verifikator profile
          if (error.response?.status !== 403) {
            console.error('Error fetching dinas name:', error);
          }
        }
      }
    };
    fetchDinasName();
  }, [isVerifikator, user.dinas_id]);

  // Filter menu items based on user's role and dinas_id
  const filteredMenuItems = menuItems.filter(item => {
    // Pelihat: sidebar dipangkas ke Bantuan Keuangan Perubahan + ganti password
    if (isPelihat) return PELIHAT_MENU_IDS.includes(item.id);
    if (item.forPelihatOnly) return isLihatSemuaPerubahan;
    if (item.forAstaDesaOnly) return canViewAstaDesa(user);
    if (item.id === 'bankeu-perubahan' && isLihatSemuaPerubahan) return false;
    // Profil Saya hanya untuk verifikator_dinas
    if (item.forVerifikatorOnly) {
      return isVerifikator;
    }
    // Konfigurasi & Kelola Verifikator hanya untuk manager roles
    if (item.id === 'konfigurasi' || item.id === 'verifikator') {
      return user?.dinas_id != null && managerRoles.includes(user?.role);
    }
    return true;
  });

  const handleLogout = () => {
    logout();
    window.location.href = "/";
  };

  const handleSettings = () => {
    setDropdownOpen(false);
    navigate("/dinas/settings");
  };

  // Handle search
  const handleSearch = (e) => {
    const query = e.target.value;
    setSearchQuery(query);

    if (query.trim() === "") {
      setSearchResults([]);
      setShowSearchResults(false);
      return;
    }

    const results = filteredMenuItems.filter(
      (item) =>
        item.label.toLowerCase().includes(query.toLowerCase()) ||
        item.path.toLowerCase().includes(query.toLowerCase())
    );

    setSearchResults(results);
    setShowSearchResults(true);
  };

  const handleSearchResultClick = (path) => {
    navigate(path);
    setSearchQuery("");
    setShowSearchResults(false);
  };

  // Close dropdown when clicking outside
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
    <div className="flex h-screen bg-slate-100">
      {/* Mobile Header with Hamburger */}
      <div className="fixed top-0 left-0 right-0 h-16 bg-white border-b border-gray-200 lg:hidden z-30 flex items-center justify-between px-4 shadow-sm">
        <button
          onClick={() => setSidebarOpen(true)}
          className="p-2 text-gray-600 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-colors"
        >
          <FiMenu className="text-2xl" />
        </button>
        <img src="/logo-dpmd.png" alt="DPMD Logo" className="h-10" />
        <div className="w-10"></div>
      </div>

      {/* Sidebar - White - Responsive */}
      <Sidebar
        keterangan="Dinas Terkait"
        grup={[{ items: filteredMenuItems }]}
        terbuka={sidebarOpen}
        onTutup={() => setSidebarOpen(false)}
        pengguna={{
          nama: user.name,
          keterangan: isVerifikator
            ? dinasName || "Verifikator Dinas"
            : user.dinas?.nama_dinas || user.dinas?.singkatan || "Dinas Terkait",
        }}
        onKeluar={handleLogout}
      />

      {/* Main Content - Responsive */}
      <div
        className="sb-isi flex-1 min-w-0 flex flex-col mt-16 lg:mt-0"
      >
        {/* Page Content - Responsive */}
        <main className="flex-1 overflow-y-auto">
          <div className={halamanPenuh ? "h-full" : "p-3 sm:p-4 md:p-6"}>
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
};

export default DinasLayout;
