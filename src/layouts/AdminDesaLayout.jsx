import TombolSuara from "../components/ui/TombolSuara";
import Sidebar from "../components/Sidebar";
import React, { useState } from "react";
import { Outlet, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useUserProfile } from "../hooks/useUserProfile";
import { FiLogOut } from "react-icons/fi";
import AnimatedIcon from "../components/AnimatedIcon";

// Admin Desa hanya mengelola akun — tidak ada menu operasional desa di sini.
const menuItems = [
	{ id: "akun", label: "Manajemen Akun", path: "/admin-desa/akun", icon: "users" },
	{ id: "pesan", label: "Pesan", path: "/admin-desa/pesan", icon: "chatbot" },
	{ id: "settings", label: "Pengaturan", path: "/admin-desa/settings", icon: "settings" },
];

const useIsDesktop = () => {
	const [isDesktop, setIsDesktop] = useState(window.innerWidth >= 1024);
	React.useEffect(() => {
		const onResize = () => setIsDesktop(window.innerWidth >= 1024);
		window.addEventListener("resize", onResize);
		return () => window.removeEventListener("resize", onResize);
	}, []);
	return isDesktop;
};

const AdminDesaLayout = () => {
	const { logout } = useAuth();
	const user = useUserProfile();
	const navigate = useNavigate();
	const location = useLocation();
	const isDesktop = useIsDesktop();

	const handleLogout = () => {
		logout();
		window.location.href = "/";
	};

	const desaLabel = user?.desa?.status_pemerintahan === "desa" ? "Desa" : "Kelurahan";

	return (
		<div className="min-h-screen bg-slate-50">
			{isDesktop && (
				<Sidebar
					keterangan="Admin Desa"
					grup={[{ items: menuItems }]}
					pengguna={{ nama: user?.name, keterangan: `Admin ${desaLabel} ${user?.desa?.nama || ""}` }}
					onKeluar={handleLogout}
				>
					Akun ini khusus mengelola akun desa, bukan fitur operasional.
				</Sidebar>
			)}

			<main
				className={`sb-isi min-h-screen ${isDesktop ? "" : "pb-24"}`}
			>
				<div className="p-4">
					<Outlet />
				</div>
			</main>

			{!isDesktop && (
				<nav className="fixed bottom-0 left-0 right-0 bg-slate-900 border-t border-slate-800 shadow-lg z-50">
					<div className="max-w-lg mx-auto px-2 py-2 flex items-center justify-around gap-1">
						{menuItems.map((item) => {
							const isActive =
								location.pathname === item.path ||
								location.pathname.startsWith(item.path + "/");
							return (
								<button
									key={item.id}
									onClick={() => navigate(item.path)}
									className={`flex flex-col items-center px-3 py-1 rounded-xl ${
										isActive ? "text-white" : "text-slate-400"
									}`}
								>
									<AnimatedIcon type={item.icon} isActive={isActive} className="w-6 h-6" />
									<span className="text-[11px] mt-1 font-medium">{item.label}</span>
								</button>
							);
						})}
							<TombolSuara varian="ikon" className="text-slate-400 hover:bg-white/10" />
						<button
							onClick={handleLogout}
							className="flex flex-col items-center px-3 py-1 rounded-xl text-red-300"
						>
							<FiLogOut className="w-6 h-6" />
							<span className="text-[11px] mt-1 font-medium">Keluar</span>
						</button>
					</div>
				</nav>
			)}
		</div>
	);
};

export default AdminDesaLayout;
