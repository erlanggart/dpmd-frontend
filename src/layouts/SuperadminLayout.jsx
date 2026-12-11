import TombolSuara from "../components/ui/TombolSuara";
import Sidebar from "../components/Sidebar";
import React from "react";
import { Outlet, Navigate, useNavigate, useLocation } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
	FiActivity,
	FiLifeBuoy,
	FiBarChart2,
	FiBell,
	FiBriefcase,
	FiChevronRight,
	FiDownloadCloud,
	FiFileText,
	FiGrid,
	FiHome,
	FiImage,
	FiLayers,
	FiLogOut,
	FiSettings,
	FiShield,
	FiServer,
	FiMessageCircle,
	FiUser,
	FiUsers,
	FiX,
	FiVideo,
	FiCompass,
} from "react-icons/fi";
import toast from "react-hot-toast";
import api from "../api";
import { ambilToken } from "../utils/tokenSesi";
import { useAuth } from "../context/AuthContext";
import { useConfirm } from "../hooks/useConfirm.jsx";
import { getAvatarUrl } from "../utils/avatarUtils";
import { ArrowLeft, AlertTriangle, History, PlayCircle, BarChart3, Camera, Cctv, Users, ShieldCheck } from "lucide-react";
import { useCctvAlerts } from "../hooks/useCctvAlerts";
import { performFullLogout } from "../utils/sessionPersistence";
import MessageLottieIcon from "../components/MessageLottieIcon";

const useResponsive = () => {
	const [isDesktop, setIsDesktop] = React.useState(window.innerWidth >= 1024);

	React.useEffect(() => {
		const handleResize = () => setIsDesktop(window.innerWidth >= 1024);
		window.addEventListener("resize", handleResize);
		return () => window.removeEventListener("resize", handleResize);
	}, []);

	return { isDesktop };
};

const MENU_GROUPS = [
	{
		title: "Utama",
		items: [
			{ path: "/superadmin/dashboard", label: "Dashboard", icon: FiHome },
			{ path: "/core-dashboard", label: "Core Dashboard", icon: FiBarChart2 },
		],
	},
	{
		title: "Manajemen",
		items: [
			{ path: "/superadmin/users", label: "User Management", icon: FiUsers },
			{ path: "/superadmin/kepegawaian", label: "Kepegawaian", icon: FiBriefcase },
			{ path: "/superadmin/bidang", label: "Bidang & Program", icon: FiLayers },
		],
	},
	{
		title: "Konten",
		items: [
			{ path: "/superadmin/berita", label: "Berita", icon: FiFileText },
			{ path: "/superadmin/hero-gallery", label: "Hero Gallery", icon: FiImage },
		],
	},
	{
		title: "Pengawasan",
		items: [
			{ path: "/superadmin/cctv", label: "Smart CCTV", icon: FiVideo },
			// Tur 3D kantor (halaman publik /jelajah)
			{ path: "/jelajah", label: "Jelajahi Kantor", icon: FiCompass },
		],
	},
	{
		title: "Sistem",
		items: [
			{ path: "/superadmin/server", label: "Manajemen Server", icon: FiServer },
			// Hanya akun pengelola WA (borgxy); penjaga sebenarnya di backend.
			{ path: "/superadmin/whatsapp-ai", label: "WhatsApp AI", icon: FiMessageCircle, pengelola: true },
			{ path: "/superadmin/activity-logs", label: "Activity Logs", icon: FiActivity },
			{ path: "/superadmin/backup", label: "Backup Sistem", icon: FiDownloadCloud },
			{ path: "/superadmin/pesan", label: "Pesan", icon: MessageLottieIcon },
			{ path: "/superadmin/helpdesk", label: "Helpdesk", icon: FiLifeBuoy },
			{ path: "/superadmin/settings", label: "Settings", icon: FiSettings },
		],
	},
];

// Menu sidebar saat mode Smart CCTV — pola dashboard Laravel: seluruh fitur
// pengawasan (live, peringatan, riwayat, kamera, wajah, playback, analitik)
// dipindai dari rail kiri, bukan tab bar di atas konten.
const buildCctvGroups = (badgePeringatan) => [
	{
		title: "Smart CCTV",
		items: [
			{ path: "/superadmin/cctv", label: "Live Monitoring", icon: Camera, exact: true },
			{ path: "/superadmin/cctv/peringatan", label: "Peringatan", icon: AlertTriangle, badge: badgePeringatan },
			{ path: "/superadmin/cctv/riwayat", label: "Riwayat", icon: History },
			{ path: "/superadmin/cctv/kamera", label: "Kamera", icon: Cctv },
			{ path: "/superadmin/cctv/wajah", label: "Wajah", icon: Users },
			{ path: "/superadmin/cctv/playback", label: "Playback", icon: PlayCircle },
			{ path: "/superadmin/cctv/analitik", label: "Analitik", icon: BarChart3 },
			{ path: "/superadmin/cctv/akses", label: "Akses Pengguna", icon: ShieldCheck },
			{ path: "/superadmin/cctv/kamera-publik", label: "Kamera Publik", icon: Cctv },
		],
	},
	{
		title: "Menu Lain",
		items: [{ path: "/superadmin/dashboard", label: "Kembali ke Menu", icon: ArrowLeft }],
	},
];

const isMenuItemActive = (pathname, path) =>
	pathname === path || pathname.startsWith(`${path}/`);

const getNotificationTarget = (notification) => {
	if (notification?.data?.url) {
		return notification.data.url;
	}

	const notificationType = notification?.data?.type || notification?.type;
	if (notificationType === "today_schedule" || notificationType === "tomorrow_schedule" || notificationType === "kegiatan") {
		return "/superadmin/bidang/sekretariat/jadwal-kegiatan";
	}

	if (notificationType === "disposisi") {
		return "/superadmin/bidang/sekretariat/disposisi";
	}

	return null;
};

const getNotificationTime = (notification) =>
	notification.time || notification.created_at || notification.timestamp || "Baru saja";

const SuperadminLayout = () => {
	const { user: authUser, isCheckingSession } = useAuth();
	const [showMenu, setShowMenu] = React.useState(false);
	const [showNotifications, setShowNotifications] = React.useState(false);
	const [notifications, setNotifications] = React.useState([]);
	const [unreadCount, setUnreadCount] = React.useState(0);
	const [user, setUser] = React.useState(() => JSON.parse(localStorage.getItem("user") || "{}"));
	const navigate = useNavigate();
	const location = useLocation();
	const isCctvMode =
		location.pathname === "/superadmin/cctv" || location.pathname.startsWith("/superadmin/cctv/");
	const { jumlahBelumDibaca: cctvBelumDibaca } = useCctvAlerts();
	const pengelolaWa = String(user?.name || "").trim().toLowerCase() === "borgxy";
	const menuGroups = isCctvMode
		? buildCctvGroups(cctvBelumDibaca)
		: MENU_GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => !i.pengelola || pengelolaWa) }));

	const { confirmDialog, showConfirm } = useConfirm();
	const { isDesktop } = useResponsive();

	const token = ambilToken();
	const avatarUrl = getAvatarUrl(user.avatar || user.avatar_url);

	React.useEffect(() => {
		const syncUser = () => {
			const storedUser = JSON.parse(localStorage.getItem("user") || "{}");
			setUser(storedUser);
		};

		window.addEventListener("storage", syncUser);
		window.addEventListener("userProfileUpdated", syncUser);

		return () => {
			window.removeEventListener("storage", syncUser);
			window.removeEventListener("userProfileUpdated", syncUser);
		};
	}, []);

	React.useEffect(() => {
		if (authUser) {
			setUser((prev) => ({ ...prev, ...authUser }));
		}
	}, [authUser]);

	const fetchNotifications = React.useCallback(async () => {
		try {
			const response = await api.get("/push-notification/notifications?limit=20");
			if (response.data.success) {
				setNotifications(response.data.data || []);
				setUnreadCount(response.data.unreadCount || 0);
			}
		} catch (error) {
			console.error("Error fetching notifications:", error);
			setNotifications([]);
			setUnreadCount(0);
		}
	}, []);

	React.useEffect(() => {
		fetchNotifications();
		const interval = setInterval(fetchNotifications, 30000);

		const handleNewNotification = () => fetchNotifications();
		window.addEventListener("newNotification", handleNewNotification);

		return () => {
			clearInterval(interval);
			window.removeEventListener("newNotification", handleNewNotification);
		};
	}, [fetchNotifications]);

	React.useEffect(() => {
		setShowMenu(false);
		setShowNotifications(false);
	}, [location.pathname]);

	if (isCheckingSession) {
		return (
			<div className="flex min-h-screen items-center justify-center bg-slate-900">
				<div className="text-center">
					<div className="mx-auto mb-4 h-12 w-12 animate-spin rounded-full border-4 border-white/30 border-t-white"></div>
					<p className="text-sm font-medium text-white/85">Memuat...</p>
				</div>
			</div>
		);
	}

	const effectiveRole = authUser?.role || user?.role;
	if (!token || effectiveRole !== "superadmin") {
		return <Navigate to="/" replace />;
	}

	const handleLogout = async () => {
		const confirmed = await showConfirm({
			title: "Keluar dari Superadmin",
			message: "Apakah Anda yakin ingin keluar dari sistem?",
			type: "warning",
			confirmText: "Ya, Keluar",
			cancelText: "Batal",
		});

		if (confirmed) {
			await performFullLogout();
			toast.success("Berhasil logout");
			window.location.href = "/";
		}
	};

	const openNotifications = async () => {
		setShowMenu(false);
		setShowNotifications(true);

		if (unreadCount > 0) {
			try {
				await api.post("/push-notification/notifications/mark-read", { all: true });
				setNotifications((prev) => prev.map((notification) => ({ ...notification, read: true })));
				setUnreadCount(0);
			} catch (error) {
				console.error("Error marking notifications as read:", error);
			}
		}
	};

	const handleNotificationItemClick = async (notification) => {
		if (!notification.read) {
			try {
				await api.post("/push-notification/notifications/mark-read", { ids: [notification.id] });
				setNotifications((prev) =>
					prev.map((item) =>
						item.id === notification.id ? { ...item, read: true } : item,
					),
				);
				setUnreadCount((prev) => Math.max(0, prev - 1));
			} catch (error) {
				console.error("Error marking notification as read:", error);
			}
		}

		const targetPath = getNotificationTarget(notification);
		setShowNotifications(false);
		if (targetPath) {
			navigate(targetPath);
		}
	};

	const mobileNavItems = [
		{ label: "Home", icon: FiHome, path: "/superadmin/dashboard" },
		{ label: "Menu", icon: FiGrid, isMain: true },
		{ label: "Profil", icon: FiUser, path: "/superadmin/profile" },
	];

	// Halaman Manajemen Server bertema terminal: sidebar ikut memakai variabel
	// warnanya (.kali-shell di pages/superadmin/server/kali.css) supaya serasi.
	return (
		<div className={`min-h-screen bg-slate-100 ${location.pathname.startsWith("/superadmin/server") ? "kali-shell" : ""}`}>
			{confirmDialog}

			{isDesktop && (
				<Sidebar
					keterangan={isCctvMode ? "Smart CCTV" : "Control Panel"}
					grup={menuGroups}
					pengguna={{
						nama: user.nama || user.name || "Superadmin",
						keterangan: "Super Admin",
						foto: avatarUrl,
						ke: "/superadmin/profile",
					}}
					aksi={[{ ikon: FiBell, label: "Notifikasi", onClick: openNotifications, badge: unreadCount }]}
					onKeluar={handleLogout}
				/>
			)}

			<AnimatePresence>
				{showNotifications && (
					<>
						<motion.div
							initial={{ opacity: 0 }}
							animate={{ opacity: 1 }}
							exit={{ opacity: 0 }}
							className="fixed inset-0 z-40 bg-black/45 backdrop-blur-sm"
							onClick={() => setShowNotifications(false)}
						/>
						<motion.div
							initial={{ opacity: 0, y: -16, scale: 0.98 }}
							animate={{ opacity: 1, y: 0, scale: 1 }}
							exit={{ opacity: 0, y: -16, scale: 0.98 }}
							transition={{ duration: 0.2 }}
							className={`fixed z-50 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl ${
								isDesktop ? "right-6 top-6 w-[26rem]" : "left-4 right-4 top-4"
							}`}
						>
							<div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
								<div>
									<p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">Inbox</p>
									<h3 className="text-base font-semibold text-slate-900">Notifikasi</h3>
								</div>
								<button
									onClick={() => setShowNotifications(false)}
									className="rounded-lg border border-slate-200 p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
								>
									<FiX className="h-5 w-5" />
								</button>
							</div>
							<div className="max-h-[32rem] overflow-y-auto divide-y divide-slate-100">
								{notifications.length === 0 ? (
									<div className="px-6 py-12 text-center text-slate-500">
										<div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
											<FiBell className="h-7 w-7" />
										</div>
										<p className="text-sm font-medium">Belum ada notifikasi</p>
										<p className="mt-1 text-xs text-slate-400">Update sistem akan tampil di sini.</p>
									</div>
								) : (
									notifications.map((notification) => {
										const targetPath = getNotificationTarget(notification);

										return (
											<button
												key={notification.id}
												onClick={() => handleNotificationItemClick(notification)}
												className={`w-full px-5 py-4 text-left transition-colors hover:bg-slate-50 ${
													notification.read ? "" : "bg-slate-50"
												}`}
											>
												<div className="flex items-start gap-3">
													<div className={`mt-0.5 flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-2xl ${
														notification.read ? "bg-slate-100 text-slate-400" : "bg-slate-900 text-white"
													}`}>
														<FiBell className="h-5 w-5" />
													</div>
													<div className="min-w-0 flex-1">
														<div className="flex items-center gap-2">
															<p className="truncate text-sm font-semibold text-slate-800">{notification.title}</p>
															{!notification.read && <span className="h-1.5 w-1.5 flex-shrink-0 rounded-full bg-slate-900"></span>}
														</div>
														<p className="mt-1 line-clamp-2 text-sm text-slate-600">{notification.message}</p>
														<div className="mt-2 flex items-center justify-between gap-3">
															<span className="text-xs text-slate-400">{getNotificationTime(notification)}</span>
															{targetPath && <span className="text-xs font-medium text-slate-500">Buka</span>}
														</div>
													</div>
												</div>
											</button>
										);
									})
								)}
							</div>
						</motion.div>
					</>
				)}
			</AnimatePresence>

			<main
				className={`sb-isi min-h-screen ${isDesktop ? "" : "pb-24"}`}
			>
				<div className="">
					<div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
						<Outlet />
					</div>
				</div>
			</main>

			{!isDesktop && (
				<nav className="fixed bottom-4 left-5 right-5 z-40">
					<div className="rounded-full border border-slate-100 bg-white shadow-[0_2px_20px_rgba(15,23,42,0.08)]">
						<div className="mx-auto max-w-lg px-1">
							<div className="flex h-[56px] items-center justify-around">
								{mobileNavItems.map((item) => {
									const Icon = item.icon;
									const isActive = item.path ? isMenuItemActive(location.pathname, item.path) : false;

									if (item.isMain) {
										return (
											<button
												key={item.label}
												onClick={() => setShowMenu(true)}
												className="relative flex flex-col items-center"
											>
												<div className="relative -mt-8 mb-0.5">
													<div className="relative flex h-[52px] w-[52px] items-center justify-center rounded-full bg-slate-900 text-white shadow-lg ring-[5px] ring-white transition-transform duration-300 hover:scale-110">
														<Icon className="h-6 w-6" />
														{unreadCount > 0 && (
															<span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
																{unreadCount > 9 ? "9+" : unreadCount}
															</span>
														)}
													</div>
												</div>
												<span className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
													{item.label}
												</span>
											</button>
										);
									}

									return (
										<button
											key={item.path}
											onClick={() => navigate(item.path)}
											className="relative flex flex-col items-center justify-center py-1 group"
										>
											{isActive && (
												<motion.div
													layoutId="superadminNavDot"
													className="absolute -top-0.5 h-1 w-5 rounded-full bg-slate-900"
													transition={{ type: "spring", stiffness: 500, damping: 30 }}
												/>
											)}
											<Icon className={`h-[22px] w-[22px] transition-all duration-200 ${
												isActive ? "scale-110 text-slate-900" : "text-slate-400 group-hover:text-slate-600"
											}`} />
											<span className={`mt-1 text-[9px] font-bold uppercase tracking-wider ${
												isActive ? "text-slate-900" : "text-slate-400"
											}`}>
												{item.label}
											</span>
										</button>
									);
								})}
							</div>
						</div>
					</div>
				</nav>
			)}

			<AnimatePresence>
				{showMenu && !isDesktop && (
					<>
						<motion.div
							initial={{ opacity: 0 }}
							animate={{ opacity: 1 }}
							exit={{ opacity: 0 }}
							className="fixed inset-0 z-50 bg-black/70"
							onClick={() => setShowMenu(false)}
						/>
						<motion.div
							initial={{ y: "100%" }}
							animate={{ y: 0 }}
							exit={{ y: "100%" }}
							transition={{ type: "spring", stiffness: 320, damping: 28 }}
							className="fixed bottom-0 left-0 right-0 z-50 rounded-t-[2rem] bg-white shadow-2xl"
						>
							<div className="mx-auto max-w-lg">
								<div className="flex justify-center pb-2 pt-3">
									<div className="h-1.5 w-12 rounded-full bg-slate-300"></div>
								</div>

								<div className="border-b border-slate-100 bg-slate-50 px-6 py-5">
									<div className="flex items-start gap-4">
										{avatarUrl ? (
											<img
												src={avatarUrl}
												alt={user.nama || user.name || "Superadmin"}
												className="h-14 w-14 rounded-2xl object-cover shadow-md"
											/>
										) : (
											<div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-900 text-white">
												<FiShield className="h-6 w-6" />
											</div>
										)}
										<div className="min-w-0 flex-1">
											<p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">Control Center</p>
											<h3 className="truncate text-lg font-bold text-slate-900">
												{user.nama || user.name || "Superadmin"}
											</h3>
											<p className="truncate text-sm text-slate-500">{user.email || "superadmin@dpmd"}</p>
											<span className="mt-2 inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600">
												Super Admin
											</span>
										</div>
										<button
											onClick={() => setShowMenu(false)}
											className="rounded-2xl bg-white p-2 text-slate-500 shadow-sm transition-colors hover:bg-slate-100"
										>
											<FiX className="h-5 w-5" />
										</button>
									</div>

									<div className="mt-4 grid grid-cols-2 gap-3">
										<button
											onClick={openNotifications}
											className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-left shadow-sm"
										>
											<div className="relative flex h-10 w-10 items-center justify-center rounded-2xl bg-slate-100 text-slate-700">
												<FiBell className="h-5 w-5" />
												{unreadCount > 0 && (
													<span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
														{unreadCount > 9 ? "9+" : unreadCount}
													</span>
												)}
											</div>
											<div>
												<p className="text-sm font-semibold text-slate-800">Notifikasi</p>
												<p className="text-xs text-slate-400">Lihat update sistem</p>
											</div>
										</button>

										<button
											onClick={() => {
												setShowMenu(false);
												navigate("/superadmin/profile");
											}}
											className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-left shadow-sm"
										>
											<div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-slate-100 text-slate-700">
												<FiUser className="h-5 w-5" />
											</div>
											<div>
												<p className="text-sm font-semibold text-slate-800">Profil</p>
												<p className="text-xs text-slate-400">Kelola akun superadmin</p>
											</div>
										</button>
									</div>
								</div>

								<div className="max-h-[50vh] overflow-y-auto px-6 py-4">
									{menuGroups.map((group) => (
										<div key={group.title} className="mb-4 last:mb-0">
											<p className="mb-1.5 px-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">
												{group.title}
											</p>
											<div className="space-y-1">
												{group.items.map((item) => {
													const Icon = item.icon;
													const isActive = item.exact
														? location.pathname === item.path
														: isMenuItemActive(location.pathname, item.path);

													return (
														<button
															key={item.path}
															onClick={() => {
																setShowMenu(false);
																navigate(item.path);
															}}
															className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors duration-150 ${
																isActive
																	? "bg-slate-900 text-white"
																	: "text-slate-700 hover:bg-slate-100"
															}`}
														>
															<Icon className="h-5 w-5 flex-shrink-0" />
															<span className="min-w-0 flex-1 truncate text-sm font-medium">
																{item.label}
															</span>
															<FiChevronRight
																className={`h-4 w-4 ${isActive ? "text-white/70" : "text-slate-300"}`}
															/>
														</button>
													);
												})}
											</div>
										</div>
									))}
								</div>

								<div className="border-t border-slate-100 px-6 py-4">
										<TombolSuara varian="baris" className="mb-2 text-slate-700 hover:bg-slate-100" />
									<button
										onClick={handleLogout}
										className="flex w-full items-center gap-4 rounded-2xl bg-red-50 px-4 py-3 text-left text-red-600 border border-red-200"
									>
										<div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-red-500 shadow-sm">
											<FiLogOut className="h-5 w-5" />
										</div>
										<div>
											<p className="text-sm font-semibold">Keluar</p>
											<p className="text-xs text-red-400">Logout dari control panel</p>
										</div>
									</button>
								</div>
							</div>
						</motion.div>
					</>
				)}
			</AnimatePresence>
		</div>
	);
};

export default SuperadminLayout;
