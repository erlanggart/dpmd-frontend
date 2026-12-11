import TombolSuara from "../components/ui/TombolSuara";
import Sidebar from "../components/Sidebar";
import React, { useState, useRef, useEffect } from "react";
import { Outlet, useNavigate } from "react-router-dom";
import {
  FiLogOut,
  FiChevronDown,
  FiMenu,
} from "react-icons/fi";
import {
  LuLayoutDashboard,
  LuGitCompare,
  LuShieldCheck,
} from "react-icons/lu";
import { useAuth } from "../context/AuthContext";

const menuItems = [
  {
    id: "dashboard",
    label: "Dashboard",
    path: "/bpjs/dashboard",
    icon: LuLayoutDashboard,
  },
  {
    id: "rtrw",
    label: "RT/RW Comparison",
    path: "/bpjs/rtrw-comparison",
    icon: LuGitCompare,
  },
];

const BpjsLayout = () => {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false); // laci di layar kecil
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef(null);

  const user = JSON.parse(localStorage.getItem("user") || "{}");

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleLogout = () => {
    logout();
    navigate("/", { replace: true });
  };

  return (
    <div className="flex h-screen bg-slate-100">
      {/* Mobile top bar */}
      <div className="fixed top-0 left-0 right-0 h-16 bg-white border-b border-slate-200 lg:hidden z-30 flex items-center justify-between px-4 shadow-sm">
        <button
          onClick={() => setSidebarOpen(true)}
          className="p-2 text-slate-600 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors"
          aria-label="Buka menu"
        >
          <FiMenu className="text-2xl" />
        </button>
        <div className="flex items-center gap-2">
          <div className="w-9 h-9 bg-gradient-to-br from-emerald-500 to-teal-600 rounded-lg flex items-center justify-center shadow-sm">
            <LuShieldCheck className="w-5 h-5 text-white" />
          </div>
          <span className="font-bold text-slate-800">BPJS Portal</span>
        </div>
        <div className="w-10" />
      </div>

      {/* Sidebar */}
      <Sidebar
        judul="BPJS Portal"
        keterangan="DPMD Kab. Bogor"
        aksen="#0f8a62"
        grup={[{ items: menuItems }]}
        terbuka={sidebarOpen}
        onTutup={() => setSidebarOpen(false)}
        pengguna={{ nama: user?.name || "BPJS", keterangan: "BPJS Ketenagakerjaan" }}
        onKeluar={handleLogout}
      />

      {/* Main area */}
      <div
        className="sb-isi flex-1 min-w-0 flex flex-col mt-16 lg:mt-0"
      >
        {/* Desktop top bar with user dropdown */}
        <header className="hidden lg:flex items-center justify-between px-6 py-3 bg-white border-b border-slate-200">
          <div className="flex items-center gap-2">
            <span className="text-sm text-slate-500">Portal BPJS</span>
          </div>

          <div className="relative" ref={dropdownRef}>
            <button
              onClick={() => setDropdownOpen(!dropdownOpen)}
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg hover:bg-slate-50 transition-colors"
            >
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 text-white text-sm font-bold flex items-center justify-center">
                {(user?.name || "B").charAt(0).toUpperCase()}
              </div>
              <span className="text-sm font-medium text-slate-700 max-w-[160px] truncate">
                {user?.name || "BPJS"}
              </span>
              <FiChevronDown
                className={`text-slate-400 transition-transform ${
                  dropdownOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {dropdownOpen && (
              <div className="absolute right-0 mt-2 w-56 bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden z-50">
                <div className="px-4 py-3 bg-gradient-to-br from-emerald-50 to-teal-50 border-b border-slate-100">
                  <p className="text-sm font-semibold text-slate-800 truncate">
                    {user?.name || "BPJS"}
                  </p>
                  <p className="text-xs text-slate-500 truncate">
                    {user?.email || "bpjs@dpmd.bogorkab.go.id"}
                  </p>
                </div>
                <TombolSuara varian="baris" className="text-slate-600 hover:bg-slate-50" />
                <button
                  onClick={handleLogout}
                  className="w-full flex items-center gap-3 px-4 py-3 text-sm text-slate-600 hover:bg-red-50 hover:text-red-600 transition-colors"
                >
                  <FiLogOut className="text-base" />
                  Keluar
                </button>
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 overflow-y-auto">
          <div className="p-3 sm:p-4 md:p-6">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
};

export default BpjsLayout;
