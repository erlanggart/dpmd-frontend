import React, { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";

import api from "../api";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { FiEye, FiEyeOff, FiLoader, FiAlertCircle, FiLock, FiClock, FiUser, FiArrowRight, FiArrowLeft, FiShield, FiBriefcase, FiHome, FiMap, FiLayers } from "react-icons/fi";
import PetaLogin from "../components/login/PetaLogin";
import LangkahDuaFaktor from "../components/login/LangkahDuaFaktor";
import { useAuth } from "../context/AuthContext";
import { AngkaBergerak } from "./core-dashboard/asta-desa/ui";
import { KECAMATAN_DATA } from "../components/landingpage/dataWilayah";
import { isPWA } from "../utils/pwaDetection";

// "Ingat saya" hanya berguna di browser biasa: cuma mengisi ulang kolom email,
// TIDAK menyimpan password (localStorage bukan tempat aman untuk itu — bisa
// dibaca skrip apa pun kalau ada celah XSS). Password tetap diisi otomatis
// lewat password manager bawaan browser, yang bekerja begitu field-nya diberi
// autoComplete yang benar. Di PWA yang sudah terpasang, sesi memang permanen
// (lihat AuthContext/sessionPersistence) sampai user menekan keluar sendiri —
// tidak perlu isi ulang form sama sekali, jadi checkbox ini disembunyikan.
const REMEMBERED_EMAIL_KEY = "dpmd_remembered_email";

// ID perangkat dibuat sekali lalu disimpan; dipakai login biasa dan langkah 2FA.
const ambilDeviceId = () => {
	let deviceId = localStorage.getItem('dpmd_device_id');
	if (!deviceId) {
		deviceId = crypto.randomUUID ? crypto.randomUUID() :
			'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
				const r = (Math.random() * 16) | 0;
				return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
			});
		localStorage.setItem('dpmd_device_id', deviceId);
	}
	return deviceId;
};

// Bahasa visual mengikuti Asta Desa/BankeuUI: eyebrow kapital berjarak, sudut 20px,
// bayangan berlapis halus, angka tabular count-up, satu pendar aksen per panel.
const EASE = [0.22, 1, 0.36, 1];
const muncul = {
	hidden: { opacity: 0, y: 10 },
	show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: EASE } },
};
const berurutan = (jeda = 0) => ({
	hidden: {},
	show: { transition: { staggerChildren: 0.06, delayChildren: jeda } },
});
const WILAYAH = [
	{ label: "Kecamatan", nilai: KECAMATAN_DATA.length },
	{ label: "Desa", nilai: KECAMATAN_DATA.reduce((t, k) => t + k.desa, 0) },
	{ label: "Kelurahan", nilai: KECAMATAN_DATA.reduce((t, k) => t + k.kelurahan, 0) },
];
const PERAN_MASUK = [
	{ ikon: FiBriefcase, label: "DPMD" },
	{ ikon: FiHome, label: "Desa" },
	{ ikon: FiMap, label: "Kecamatan" },
	{ ikon: FiLayers, label: "Dinas terkait" },
];
const kelasInput = (galat) =>
	`h-12 w-full rounded-xl border bg-white pl-11 text-[15px] text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.04)] outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:ring-4 disabled:cursor-not-allowed disabled:opacity-60 ${galat ? "border-red-300 focus:border-red-400 focus:ring-red-500/10" : "border-slate-200 focus:border-slate-400 focus:ring-slate-900/5"}`;

const GalatKolom = ({ pesan }) => (
	<AnimatePresence>
		{pesan && (
			<motion.p
				initial={{ opacity: 0, y: -4 }}
				animate={{ opacity: 1, y: 0 }}
				exit={{ opacity: 0, y: -4 }}
				className="mt-2 flex items-center gap-1.5 text-sm text-red-600"
			>
				<FiAlertCircle className="h-4 w-4 flex-shrink-0" />
				{pesan}
			</motion.p>
		)}
	</AnimatePresence>
);

const LoginPage = () => {
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [error, setError] = useState(null);
	// Pesan dari interceptor saat sesi dihentikan paksa (mis. role akun berubah).
	// Dibaca sekali lalu dibuang supaya tidak muncul lagi di kunjungan berikutnya.
	const [authNotice] = useState(() => {
		try {
			const notice = sessionStorage.getItem("authNotice");
			if (notice) sessionStorage.removeItem("authNotice");
			return notice;
		} catch {
			return null;
		}
	});
	const [emailError, setEmailError] = useState(null);
	const [passwordError, setPasswordError] = useState(null);
	const [loading, setLoading] = useState(false);
	const navigate = useNavigate();
	const [showPassword, setShowPassword] = useState(false);
	const { login } = useAuth();
	const [lockoutUntil, setLockoutUntil] = useState(null);
	const [lockoutRemaining, setLockoutRemaining] = useState(0);
	// Dihitung sekali: mode tampilan (browser/PWA) tidak berubah selama app dibuka.
	const [tampilkanIngatSaya] = useState(() => !isPWA());
	const [ingatSaya, setIngatSaya] = useState(false);
	// null, atau { jenis: 'pasang' | 'kode', tiket, email } saat login butuh 2FA (semua akun).
	const [tahap2fa, setTahap2fa] = useState(null);

	// Isi ulang email yang diingat (kalau ada) begitu halaman login dibuka di browser biasa.
	useEffect(() => {
		if (!tampilkanIngatSaya) return;
		try {
			const emailTersimpan = localStorage.getItem(REMEMBERED_EMAIL_KEY);
			if (emailTersimpan) {
				setEmail(emailTersimpan);
				setIngatSaya(true);
			}
		} catch {
			// localStorage bisa diblokir (mode privat); abaikan saja.
		}
	}, [tampilkanIngatSaya]);

	// Countdown timer for lockout
	useEffect(() => {
		if (!lockoutUntil) return;

		const tick = () => {
			const remaining = Math.max(0, lockoutUntil - Date.now());
			setLockoutRemaining(remaining);
			if (remaining <= 0) {
				setLockoutUntil(null);
				setLockoutRemaining(0);
				setError(null);
			}
		};

		tick();
		const interval = setInterval(tick, 1000);
		return () => clearInterval(interval);
	}, [lockoutUntil]);

	const isLockedOut = lockoutUntil && lockoutRemaining > 0;
	const lockoutMinutes = Math.floor(lockoutRemaining / 60000);
	const lockoutSeconds = Math.floor((lockoutRemaining % 60000) / 1000);

	const selesaikanMasuk = ({ token: expressToken, user: newUser }) => {
		// Reset lockout on successful login
		setLockoutUntil(null);
		setLockoutRemaining(0);

		// Simpan/hapus email yang diingat sesuai centang "Ingat saya" (browser biasa saja).
		if (tampilkanIngatSaya) {
			try {
				if (ingatSaya) {
					localStorage.setItem(REMEMBERED_EMAIL_KEY, email);
				} else {
					localStorage.removeItem(REMEMBERED_EMAIL_KEY);
				}
			} catch {
				// localStorage bisa diblokir (mode privat); tidak fatal untuk login.
			}
		}

		// Save token and user using context
		login(newUser, null, expressToken);

		// Navigate based on role
		if (newUser.role === "desa") {
			navigate("/desa/dashboard");
		} else if (newUser.role === "admin_desa") {
			navigate("/admin-desa/akun");
		} else if (newUser.role === "kecamatan") {
			navigate("/kecamatan/dashboard");
		} else if (newUser.role === "dinas_terkait" || newUser.role === "verifikator_dinas") {
			navigate("/dinas/dashboard");
		} else if (newUser.role === "bpjs") {
			navigate("/bpjs/dashboard");
		} else if (newUser.role === "tenaga_ahli") {
			navigate("/tenaga-ahli/ikhtisar");
		} else if (newUser.role === "perangkat_desa") {
			navigate("/presensi-desa");
		} else if (newUser.role === "superadmin") {
			navigate("/superadmin/dashboard");
		} else if (["pegawai", "ketua_tim", "kepala_bidang", "kepala_dinas", "sekretaris_dinas", "bendahara"].includes(newUser.role)) {
			// All DPMD internal staff go to unified /dpmd route
			navigate("/dpmd/dashboard");
		} else {
			navigate("/dashboard");
		}
	};

	const handleLogin = async (e) => {
		e.preventDefault();

		// Block login if currently locked out
		if (isLockedOut) {
			setError(`Terlalu banyak percobaan login. Coba lagi dalam ${lockoutMinutes}:${lockoutSeconds.toString().padStart(2, '0')}`);
			return;
		}

		setLoading(true);
		setError(null);
		setEmailError(null);
		setPasswordError(null);

		try {
			const deviceId = ambilDeviceId();

			// Login to Express backend
			const response = await api.post("/auth/login", {
				email,
				password,
				device_id: deviceId,
			});

			selesaikanMasuk(response.data.data);
		} catch (error) {
			console.error("Login gagal:", error.response?.data || error.message);
			
			// Sandi benar, tinggal 2FA (wajib untuk semua akun).
			const kode2fa = error.response?.data?.code;
			if (kode2fa === 'PERLU_PASANG_2FA' || kode2fa === 'PERLU_KODE_2FA') {
				const { tiket_2fa, email: emailAkun } = error.response.data.data || {};
				setTahap2fa({ jenis: kode2fa === 'PERLU_PASANG_2FA' ? 'pasang' : 'kode', tiket: tiket_2fa, email: emailAkun || email });
				return;
			}

			// Handle rate limit (429) response
			if (error.response?.status === 429) {
				const rateLimit = error.response.data?.rate_limit;
				if (rateLimit?.retry_after_ms) {
					setLockoutUntil(Date.now() + rateLimit.retry_after_ms);
				} else {
					setLockoutUntil(Date.now() + 5 * 60 * 1000);
				}
				setError(error.response.data?.message || 'Terlalu banyak percobaan login. Silakan coba lagi dalam 5 menit.');
			} else if (error.response?.data?.error_type === 'email_not_found') {
				setEmailError('Email salah atau tidak ditemukan');
			} else if (error.response?.data?.error_type === 'wrong_password') {
				setPasswordError('Password salah');
			} else {
				setError(error.response?.data?.message || "Login gagal. Silakan coba lagi.");
			}
		} finally {
			setLoading(false);
		}
	};

	return (
		<MotionConfig reducedMotion="user">
		<div className={`flex min-h-dvh flex-col text-slate-900 lg:flex-row ${tahap2fa ? "bg-slate-50" : "bg-white"}`}>
			{/* Panel identitas: pita ringkas di HP, dua kolom di tablet, kolom kiri penuh di desktop.
			    Saat 2FA disembunyikan supaya fokus ke satu kolom. */}
			{!tahap2fa && (
				<aside className="relative m-3 mb-0 grid gap-5 overflow-hidden rounded-[24px] border border-slate-200/70 bg-gradient-to-b from-slate-50 to-[#eef2f7] p-5 sm:grid-cols-[1fr_1.15fr] sm:items-center sm:gap-8 sm:p-8 lg:mb-3 lg:flex lg:w-[52%] lg:max-w-[880px] lg:shrink-0 lg:flex-col lg:items-stretch lg:gap-0 lg:p-10 xl:p-14">
					{/* Satu pendar emas di belakang peta: itu seluruh hiasannya. */}
					<span aria-hidden="true" className="pointer-events-none absolute right-[-10%] top-1/3 h-80 w-80 rounded-full bg-[rgb(var(--color-secondary)/0.14)] blur-3xl"></span>

					<motion.div variants={berurutan(0.15)} initial="hidden" animate="show" className="relative">
						<motion.div variants={muncul} className="mb-5 flex items-center gap-3 lg:hidden">
							<img src="/logo-bogor.png" alt="Logo Kabupaten Bogor" className="h-9 w-auto" />
							<div className="leading-tight">
								<p className="text-sm font-semibold text-slate-950">DPMD Kabupaten Bogor</p>
								<p className="text-xs text-slate-500">Sistem Informasi Terpadu</p>
							</div>
						</motion.div>
						<motion.p variants={muncul} className="hidden items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500 lg:flex">
							<span className="h-1.5 w-1.5 rounded-full bg-[rgb(var(--color-secondary))]"></span>
							Pemerintah Kabupaten Bogor
						</motion.p>
						<motion.h1 variants={muncul} className="max-w-xl text-2xl font-bold leading-[1.15] tracking-tight text-slate-950 sm:text-3xl lg:mt-4 lg:text-4xl lg:leading-[1.1] xl:text-[2.75rem]">
							Dinas Pemberdayaan Masyarakat dan Desa
						</motion.h1>
						<motion.p variants={muncul} className="mt-3 hidden max-w-md text-[15px] leading-7 text-slate-500 sm:block lg:mt-4">
							Sistem informasi terpadu untuk pemberdayaan masyarakat dan pemerintahan desa.
						</motion.p>
					</motion.div>

					<div className="relative flex items-center justify-center sm:col-start-2 sm:row-span-2 sm:row-start-1 lg:flex-1 lg:py-10">
						<div className="w-full max-w-[270px] sm:max-w-[460px] lg:max-w-[600px]">
							<PetaLogin />
						</div>
					</div>

					<motion.dl variants={berurutan(0.5)} initial="hidden" animate="show" className="relative hidden grid-cols-3 gap-2.5 sm:grid lg:gap-3">
						{WILAYAH.map((w) => (
							<motion.div
								key={w.label}
								variants={muncul}
								className="rounded-[16px] border border-slate-200/70 bg-white px-3.5 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_12px_32px_-16px_rgba(15,23,42,0.10)] lg:rounded-[20px] lg:px-5 lg:py-4"
							>
								<dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500 lg:text-[11px] lg:tracking-[0.14em]">{w.label}</dt>
								<dd className="mt-1 text-xl font-bold tabular-nums text-slate-950 lg:text-3xl">
									<AngkaBergerak nilai={w.nilai} />
								</dd>
							</motion.div>
						))}
					</motion.dl>
				</aside>
			)}

			<main className="flex min-w-0 flex-1 flex-col px-5 py-5 sm:px-10 lg:px-14">
				<header className={`items-center gap-3 ${tahap2fa ? "flex" : "hidden lg:flex"}`}>
					<img src="/logo-bogor.png" alt="Logo Kabupaten Bogor" className="h-10 w-auto" />
					<div className="leading-tight">
						<p className="text-sm font-semibold text-slate-950">DPMD Kabupaten Bogor</p>
						<p className="text-xs text-slate-500">Sistem Informasi Terpadu</p>
					</div>
					<Link to="/" className="ml-auto inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900">
						<FiArrowLeft className="h-4 w-4" />
						Beranda
					</Link>
				</header>

				<div className="flex flex-1 items-start justify-center pb-8 pt-6 sm:pt-10 lg:items-center lg:py-10">
					<div className={`w-full ${!tahap2fa ? "max-w-[400px] 2xl:max-w-[440px]" : `${tahap2fa.jenis === "pasang" ? "max-w-5xl" : "max-w-xl"} rounded-[20px] border border-slate-200/70 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_12px_32px_-16px_rgba(15,23,42,0.10)] sm:p-8`}`}>
						{authNotice && (
							<div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
								<p className="text-sm font-medium text-amber-900">{authNotice}</p>
							</div>
						)}

						{/* Izin lokasi & notifikasi tidak diminta di halaman login; langganan
						    push dibentuk setelah login oleh layout masing-masing peran. */}
						<AnimatePresence mode="wait" initial={false}>
						{tahap2fa ? (
							<motion.div
								key="dua-faktor"
								initial={{ opacity: 0, y: 10 }}
								animate={{ opacity: 1, y: 0 }}
								exit={{ opacity: 0, y: -8 }}
								transition={{ duration: 0.35, ease: EASE }}
							>
								<LangkahDuaFaktor
									tahap={tahap2fa}
									deviceId={ambilDeviceId()}
									onBerhasil={selesaikanMasuk}
									onBatal={(pesan) => { setTahap2fa(null); setPassword(''); setError(pesan || null); }}
								/>
							</motion.div>
						) : (
						<motion.div
							key="masuk"
							variants={berurutan(0.15)}
							initial="hidden"
							animate="show"
							exit={{ opacity: 0, y: -8, transition: { duration: 0.2 } }}
						>
							<motion.p variants={muncul} className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">Masuk akun</motion.p>
							<motion.h2 variants={muncul} className="mt-2 text-[1.75rem] font-bold tracking-tight text-slate-950 sm:text-3xl">Selamat datang kembali</motion.h2>
							<motion.p variants={muncul} className="mt-2 text-sm leading-6 text-slate-500">Satu pintu masuk untuk semua peran:</motion.p>
							<motion.ul variants={muncul} className="mt-3 flex flex-wrap gap-1.5">
								{PERAN_MASUK.map(({ ikon: Ikon, label }) => (
									<li key={label} className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600">
										<Ikon className="h-3.5 w-3.5 text-slate-400" />
										{label}
									</li>
								))}
							</motion.ul>

						<form onSubmit={handleLogin} className="mt-8 space-y-5">
							<motion.div variants={muncul}>
								<label htmlFor="email" className="mb-1.5 block text-sm font-medium text-slate-700">
									Email atau NIPD
								</label>
								<div className="group relative">
									<FiUser className={`pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 transition-colors ${emailError ? "text-red-400" : "text-slate-400 group-focus-within:text-slate-700"}`} />
									<input
										type="text"
										id="email"
										name="email"
										autoComplete="username"
										placeholder="Email atau NIPD"
										className={`${kelasInput(emailError)} pr-4`}
										value={email}
										onChange={(e) => { setEmail(e.target.value); setEmailError(null); }}
										required
									/>
								</div>
								<GalatKolom pesan={emailError} />
							</motion.div>
							<motion.div variants={muncul}>
								<label htmlFor="password" className="mb-1.5 block text-sm font-medium text-slate-700">
									Password
								</label>
								<div className="group relative">
									<FiLock className={`pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 transition-colors ${passwordError ? "text-red-400" : "text-slate-400 group-focus-within:text-slate-700"}`} />
									<input
										type={showPassword ? "text" : "password"}
										id="password"
										name="password"
										autoComplete="current-password"
										placeholder="Masukkan password"
										className={`${kelasInput(passwordError)} pr-12`}
										value={password}
										onChange={(e) => { setPassword(e.target.value); setPasswordError(null); }}
										required
									/>
									<button
										type="button"
										onClick={() => setShowPassword(!showPassword)}
										className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-xl text-slate-400 transition hover:text-slate-700 focus:outline-none focus-visible:text-slate-900"
										aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
									>
										{showPassword ? <FiEyeOff size={18} /> : <FiEye size={18} />}
									</button>
								</div>
								<GalatKolom pesan={passwordError} />
							</motion.div>
							{tampilkanIngatSaya && (
								<motion.label variants={muncul} htmlFor="ingat-saya" className="flex w-fit cursor-pointer select-none items-center gap-2.5 text-sm text-slate-600">
									<input
										type="checkbox"
										id="ingat-saya"
										checked={ingatSaya}
										onChange={(e) => setIngatSaya(e.target.checked)}
										className="h-4 w-4 rounded border-slate-300 text-[rgb(var(--color-primary))] focus:ring-2 focus:ring-slate-200"
									/>
									Ingat saya
								</motion.label>
							)}
							<motion.div variants={muncul} className="pt-1">
							<motion.button
								type="submit"
								disabled={loading || isLockedOut}
								whileTap={loading || isLockedOut ? undefined : { scale: 0.985 }}
								className={`group flex h-12 w-full items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold text-white transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-65 ${
									isLockedOut
										? 'bg-red-500 focus-visible:ring-red-500'
										: 'bg-[rgb(var(--color-primary))] shadow-[0_1px_2px_rgba(15,23,42,0.2),0_10px_24px_-10px_rgba(17,38,66,0.6)] hover:bg-slate-800 focus-visible:ring-slate-900'
								}`}
							>
								{loading ? (
									<FiLoader className="h-5 w-5 animate-spin" />
								) : isLockedOut ? (
									<>
										<FiLock className="h-4 w-4" />
										Dikunci {lockoutMinutes}:{lockoutSeconds.toString().padStart(2, '0')}
									</>
								) : (
									<>
										Masuk
										<FiArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5" />
									</>
								)}
							</motion.button>
							</motion.div>

							<AnimatePresence>
							{/* Lockout Warning Banner */}
							{isLockedOut && (
								<motion.div
									key="kunci"
									initial={{ opacity: 0, y: -6 }}
									animate={{ opacity: 1, y: 0 }}
									exit={{ opacity: 0, y: -6 }}
									className="rounded-[16px] border border-red-200 bg-red-50 p-4"
								>
									<div className="flex flex-col gap-3 sm:flex-row sm:items-center">
										<div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-red-100">
											<FiLock className="h-5 w-5 text-red-600" />
										</div>
										<div className="flex-1">
											<p className="text-sm font-semibold text-red-800">Akun dikunci sementara</p>
											<p className="mt-0.5 text-xs leading-5 text-red-600">Terlalu banyak percobaan login gagal.</p>
										</div>
										<div className="inline-flex w-fit flex-shrink-0 items-center gap-1.5 rounded-xl bg-red-100 px-3 py-2 sm:ml-auto">
											<FiClock className="h-4 w-4 text-red-600" />
											<span className="text-sm font-bold text-red-700 tabular-nums">
												{lockoutMinutes}:{lockoutSeconds.toString().padStart(2, '0')}
											</span>
										</div>
									</div>
								</motion.div>
							)}

							{error && !isLockedOut && (
								<motion.div
									key={error}
									role="alert"
									initial={{ opacity: 0, y: -6 }}
									animate={{ opacity: 1, y: 0, x: [0, -6, 6, -3, 3, 0] }}
									exit={{ opacity: 0, y: -6 }}
									transition={{ duration: 0.4 }}
									className="rounded-[16px] border border-red-200 bg-red-50 p-4"
								>
									<div className="flex items-start gap-3">
										<FiAlertCircle className="mt-0.5 h-5 w-5 flex-shrink-0 text-red-600" />
										<p className="text-sm leading-5 text-red-700">{error}</p>
									</div>
								</motion.div>
							)}
							</AnimatePresence>
						</form>

							<motion.div variants={muncul} className="mt-8 flex items-start gap-3 rounded-[16px] border border-slate-200/70 bg-slate-50/70 p-4">
								<span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-[rgb(var(--color-primary))] shadow-[0_1px_2px_rgba(15,23,42,0.06)] ring-1 ring-slate-200">
									<FiShield className="h-[18px] w-[18px]" />
								</span>
								<div>
									<p className="text-sm font-semibold text-slate-900">Dilindungi verifikasi dua langkah</p>
									<p className="mt-0.5 text-xs leading-5 text-slate-500">Setelah password, masukkan kode 6 digit dari aplikasi autentikator di ponsel Anda.</p>
								</div>
							</motion.div>
						</motion.div>
						)}
						</AnimatePresence>
					</div>
				</div>

				<footer className="text-xs text-slate-400">
					© {new Date().getFullYear()} Dinas Pemberdayaan Masyarakat dan Desa Kabupaten Bogor
				</footer>
			</main>
		</div>
		</MotionConfig>
	);
};

export default LoginPage;
