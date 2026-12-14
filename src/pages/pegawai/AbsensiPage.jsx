// src/pages/pegawai/AbsensiPage.jsx
// ═══════════════════════════════════════════════════════════════
// Simple & Clean Attendance — minimal, UX-friendly, Lottie icons
// ═══════════════════════════════════════════════════════════════
import React, { useState, useEffect, useCallback, useRef } from "react";
import { useSearchParams, useOutletContext } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
	FiCheckCircle, FiXCircle, FiCalendar,
	FiChevronLeft, FiChevronRight, FiAlertCircle, FiMapPin,
	FiCamera, FiSmartphone, FiClock, FiPaperclip, FiX, FiUpload,
} from "react-icons/fi";
import {
	LuClipboardList, LuFileText, LuHeartPulse, LuCalendarOff,
	LuCircleCheckBig, LuShieldCheck, LuTrophy,
} from "react-icons/lu";
import Lottie from "lottie-react";
import manWaitingCarAnim from "../../assets/lottie/man-waiting-car.json";
import workFromHomeAnim from "../../assets/lottie/work-from-home.json";
import workFromAnywhereAnim from "../../assets/lottie/work-from-anywhere.json";
import bellAnim from "../../assets/lottie/bell.json";
import api from "../../api";
import { getAvatarUrl } from "../../utils/avatarUtils";
import { pressAnimation, slideUp } from "../../utils/animations";
import AbsensiSuccessPopup from "../../components/AbsensiSuccessPopup";
import AttendanceLeaderboardModal from "../../components/AttendanceLeaderboardModal";
import { showAlert } from "../../components/AlertPopup";
import { suara } from "../../utils/suaraUi";
import ContohGaya from "./gaya-foto/ContohGaya";
import { templateDari, cocokkanGaya, EMOJI_TANGAN, LABEL_WAJAH } from "./gaya-foto/katalog";
import { muatPendeteksi, deteksi } from "./gaya-foto/pendeteksi";
import { gambarBingkai } from "./gaya-foto/bingkai";

// ─── Constants ───────────────────────────────────────────────
const STATUS_COLORS = {
	hadir:      { bg: "bg-emerald-50", text: "text-emerald-600", dot: "bg-emerald-500" },
	izin:       { bg: "bg-amber-50",   text: "text-amber-600",   dot: "bg-amber-500" },
	sakit:      { bg: "bg-rose-50",    text: "text-rose-600",    dot: "bg-rose-500" },
	alpha:      { bg: "bg-slate-100",  text: "text-slate-500",   dot: "bg-slate-400" },
	cuti:       { bg: "bg-sky-50",     text: "text-sky-600",     dot: "bg-sky-500" },
	dinas_luar: { bg: "bg-violet-50",  text: "text-violet-600",  dot: "bg-violet-500" },
	wfh:        { bg: "bg-teal-50",    text: "text-teal-600",    dot: "bg-teal-500" },
	wfa:        { bg: "bg-indigo-50",  text: "text-indigo-600",  dot: "bg-indigo-500" },
};

const STATUS_LABELS = {
	hadir: "Hadir", izin: "Izin", sakit: "Sakit", alpha: "Alpha", cuti: "Cuti",
	dinas_luar: "Dinas Luar", wfh: "WFH", wfa: "WFA",
};

const URUTAN_STATUS = ["hadir", "dinas_luar", "wfh", "wfa", "izin", "sakit", "cuti", "alpha"];
// Akhiran tipe popup khusus per hari (masuk_senin, pulang_jumat, ...), urut getUTCDay.
const HARI_POPUP = ["minggu", "senin", "selasa", "rabu", "kamis", "jumat", "sabtu"];

/** "8 j 21 m" dari jam masuk & keluar (kolom Time); shift lewat tengah malam ditambah 24 jam. */
// lintasHari: shift 24 jam keamanan yang pulang besoknya (jam pulang bisa ≥ jam masuk).
const durasiKerja = (masuk, keluar, lintasHari = false) => {
	if (!masuk || !keluar) return null;
	let menit = Math.round((new Date(keluar) - new Date(masuk)) / 60000);
	if (Number.isNaN(menit)) return null;
	if (menit < 0 || lintasHari) menit += 24 * 60;
	return `${Math.floor(menit / 60)} j ${menit % 60} m`;
};

const CincinPersen = ({ persen }) => {
	const r = 30, k = 2 * Math.PI * r;
	return (
		<div className="relative h-[76px] w-[76px] shrink-0">
			<svg viewBox="0 0 76 76" className="h-full w-full -rotate-90">
				<circle cx="38" cy="38" r={r} fill="none" stroke="currentColor" strokeWidth="7" className="text-white/15" />
				<motion.circle cx="38" cy="38" r={r} fill="none" stroke="currentColor" strokeWidth="7" strokeLinecap="round"
					className="text-white" strokeDasharray={k} initial={{ strokeDashoffset: k }}
					animate={{ strokeDashoffset: k * (1 - persen / 100) }} transition={{ duration: 0.8, ease: "easeOut" }} />
			</svg>
			<span className="absolute inset-0 flex items-center justify-center text-lg font-black">{persen}%</span>
		</div>
	);
};

const MENIT_SEHARI = 24 * 60;

// "HH:MM" -> menit sejak tengah malam.
const toMenit = (hhmm) => {
	const m = typeof hhmm === "string" ? hhmm.trim().match(/^(\d{1,2}):(\d{2})$/) : null;
	return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

// Jam WIB apa pun zona waktu perangkat, supaya acuannya sama dengan server.
const menitWIBSekarang = () => {
	const d = new Date();
	const wib = new Date(d.getTime() + (d.getTimezoneOffset() + 420) * 60000);
	return wib.getHours() * 60 + wib.getMinutes();
};

// Kolom Time disimpan sebagai jam WIB di tanggal 1970 (UTC+7).
const keMenit = (t) => { const d = new Date(t); return (d.getUTCHours() * 60 + d.getUTCMinutes() + 420) % MENIT_SEHARI; };

// "1.234 menit" dan "20 j 34 m" untuk total menit kerja.
const formatMenit = (n) => `${(n || 0).toLocaleString("id-ID")} menit`;
const formatJamMenit = (n) => `${Math.floor((n || 0) / 60)} j ${(n || 0) % 60} m`;

const lama = (m) => (m >= 60 ? `${Math.floor(m / 60)} j ${m % 60} m` : `${m} m`);

const KANTOR_BELUM_JUDUL = "Lokasi Kantor Desa Belum Diatur";
const KANTOR_BELUM_TEKS = "Minta operator Aparatur Desa di desa Anda mengatur lokasi kantor desa terlebih dahulu. Presensi baru bisa dilakukan setelah lokasinya diatur.";
const SURAT_MAKS_BYTE = 3 * 1024 * 1024;

// Baca berkas surat jadi data URL. Gambar dikompres (sisi terpanjang 1600 px, JPEG 0.8)
// agar muat batas 3 MB; PDF dikirim apa adanya. Menolak (throw) bila terlalu besar/tidak terbaca.
const bacaBerkasSurat = (file) => new Promise((resolve, reject) => {
	if (!file) return reject(new Error("Berkas tidak ada"));
	const baca = (blob) => new Promise((ok, gagal) => {
		const fr = new FileReader();
		fr.onload = () => ok(fr.result);
		fr.onerror = () => gagal(new Error("Gagal membaca berkas"));
		fr.readAsDataURL(blob);
	});
	if (file.type === "application/pdf") {
		if (file.size > SURAT_MAKS_BYTE) return reject(new Error("Ukuran PDF maksimal 3 MB"));
		return baca(file).then(resolve, reject);
	}
	if (!file.type.startsWith("image/")) return reject(new Error("Berkas harus berupa foto atau PDF"));
	baca(file).then((url) => {
		const img = new Image();
		img.onload = () => {
			const skala = Math.min(1, 1600 / Math.max(img.width, img.height));
			const kanvas = document.createElement("canvas");
			kanvas.width = Math.round(img.width * skala);
			kanvas.height = Math.round(img.height * skala);
			kanvas.getContext("2d").drawImage(img, 0, 0, kanvas.width, kanvas.height);
			resolve(kanvas.toDataURL("image/jpeg", 0.8));
		};
		img.onerror = () => reject(new Error("Foto tidak bisa dibaca"));
		img.src = url;
	}, reject);
});

const fmt = (t) => {
	if (!t) return "--:--";
	const d = new Date(t);
	return d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
};


const getDeviceId = () => {
	let id = localStorage.getItem("dpmd_device_id");
	if (!id) {
		id = crypto.randomUUID ? crypto.randomUUID() : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
			const r = (Math.random() * 16) | 0;
			return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
		});
		localStorage.setItem("dpmd_device_id", id);
	}
	return id;
};

const getDeviceType = () => {
	const ua = navigator.userAgent;
	if (/iPhone/i.test(ua)) return "iPhone";
	if (/iPad/i.test(ua)) return "iPad";
	if (/Android/i.test(ua)) {
		const match = ua.match(/;\s*([^;)]+)\s*Build/);
		return match ? match[1].trim() : "Android";
	}
	if (/Windows/i.test(ua)) return "Windows PC";
	if (/Mac/i.test(ua)) return "Mac";
	return "Unknown Device";
};

// ═══════════════════════════════════════════════════════════════
// kelompok: 'pegawai' (PPPK/TAD DPMD, /absensi) atau 'perangkat_desa' (/absensi-perangkat).
const AbsensiPage = ({ kelompok = "pegawai", setHideBottomNav: sembunyikanBarProp }) => {
	const perangkat = kelompok === "perangkat_desa";
	const base = perangkat ? "/absensi-perangkat" : "/absensi";
	const [searchParams, setSearchParams] = useSearchParams();
	const [user] = useState(JSON.parse(localStorage.getItem("user") || "{}"));
	const [todayData, setTodayData] = useState(null);
	const [absensiSettings, setAbsensiSettings] = useState({});
	const [telatMasukMenit, setTelatMasukMenit] = useState(0);
	const [pulangLebiahAwalMenit, setPulangLebihAwalMenit] = useState(0);
	const [history, setHistory] = useState({ records: [], summary: {} });
	const [fotoRiwayat, setFotoRiwayat] = useState(null);
	const [loading, setLoading] = useState(true);
	const [clockLoading, setClockLoading] = useState(false);
	const [eligible, setEligible] = useState(null);
	const [currentTime, setCurrentTime] = useState(new Date());
	const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth() + 1);
	const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
	const [showIzinModal, setShowIzinModal] = useState(false);
	const [showCameraModal, setShowCameraModal] = useState(null);
	const [showDinasLuarModal, setShowDinasLuarModal] = useState(false);
	const [absensiMode, setAbsensiMode] = useState("hadir");
	const [tujuanDinas, setTujuanDinas] = useState("");
	const [activeTab, setActiveTab] = useState(searchParams.get("tab") || "presensi");
	// Pra-muat pendeteksi gaya saat idle supaya siap sebelum Absen ditekan (galat ditelan; kamera mencoba lagi).
	const gayaAktif = [eligible?.gaya_foto, eligible?.gaya_foto_pulang].some((d) => Array.isArray(d) && d.length > 0);
	useEffect(() => {
		if (!gayaAktif) return;
		const muat = () => { muatPendeteksi().catch(() => {}); };
		if ("requestIdleCallback" in window) { const id = requestIdleCallback(muat, { timeout: 5000 }); return () => cancelIdleCallback(id); }
		const t = setTimeout(muat, 1500);
		return () => clearTimeout(t);
	}, [gayaAktif]);

	// Perangkat desa: pas foto dari data Aparatur Desa.
	const avatarUrl = getAvatarUrl((perangkat && eligible?.foto) || user.avatar);
	const deviceId = useRef(getDeviceId()).current;
	const [successMessages, setSuccessMessages] = useState({});
	const [successPopup, setSuccessPopup] = useState({ show: false, data: null });
	const [showLeaderboard, setShowLeaderboard] = useState(false);
	const [showMonthPicker, setShowMonthPicker] = useState(false);
	const [menitKerja, setMenitKerja] = useState(null);

	// Bilah navigasi mengambang milik layout disingkirkan selama ada lembar yang
	// terbuka. Menaikkan z-index lembarnya saja pernah dilakukan dan benar, tapi
	// itu menyisakan adu lapisan yang gampang terulang — dan tombol yang kalah
	// selalu tombol simpan, karena letaknya persis di zona pil navigasi. Selama
	// lembar terbuka bilah itu memang tidak ada gunanya.
	const konteks = useOutletContext() || {};
	const setHideBottomNav = sembunyikanBarProp || konteks.setHideBottomNav;
	const adaLembarTerbuka = showIzinModal || showDinasLuarModal || Boolean(showCameraModal) || successPopup.show || Boolean(fotoRiwayat);

	useEffect(() => {
		if (!setHideBottomNav) return undefined;
		setHideBottomNav(adaLembarTerbuka);
		return () => setHideBottomNav(false);
	}, [adaLembarTerbuka, setHideBottomNav]);

	useEffect(() => { const t = setInterval(() => setCurrentTime(new Date()), 1000); return () => clearInterval(t); }, []);

	useEffect(() => {
		const tab = searchParams.get("tab");
		if (tab === "riwayat") setActiveTab("riwayat");
		else setActiveTab("presensi");
	}, [searchParams]);

	const muatEligible = useCallback(async () => {
		// Cache-bust agar service worker tidak serve response lama
		const res = await api.get(`${base}/check-eligible?_t=${Date.now()}`);
		setEligible(res.data.data);
		return res.data.data;
	}, [base]);

	useEffect(() => {
		const check = async () => {
			try {
				const data = await muatEligible();
				// Perangkat desa: HP yang dipakai sekarang selalu jadi HP terdaftar (menimpa yang lama).
				// Superadmin yang "Masuk Sebagai" tidak boleh menimpa HP terdaftar pemilik akun.
				const menyamar = localStorage.getItem("isImpersonating") === "true";
				if (data?.eligible && deviceId && !menyamar && (perangkat || !data?.device_registered)) {
					try {
						await api.post(`${base}/register-device`, { device_id: deviceId, device_type: getDeviceType() });
						await muatEligible();
					} catch (err) {
						console.error("Auto device registration failed:", err);
					}
				}
			} catch { setEligible({ eligible: false }); }
		};
		check();
	}, [deviceId, base, perangkat, muatEligible]);

	// Popup titik kantor desa belum diatur: sekali saat halaman dimuat.
	const popupKantorTampil = useRef(false);
	useEffect(() => {
		if (perangkat && eligible?.eligible && eligible.kantor_berkoordinat === false && !popupKantorTampil.current) {
			popupKantorTampil.current = true;
			showAlert({ icon: "warning", title: KANTOR_BELUM_JUDUL, text: KANTOR_BELUM_TEKS });
		}
	}, [perangkat, eligible]);

	// Total menit kerja hari/minggu/bulan/tahun; galat didiamkan (kartu tidak tampil).
	const muatMenitKerja = useCallback(async () => {
		try {
			const res = await api.get(`${base}/menit-kerja`);
			setMenitKerja(res.data.data || null);
		} catch { /* diamkan */ }
	}, [base]);

	const fetchToday = useCallback(async () => {
		muatMenitKerja();
		try {
			const res = await api.get(`${base}/today`);
			setTodayData(res.data.data);
			if (res.data.settings) setAbsensiSettings(res.data.settings);
			setTelatMasukMenit(res.data.telat_masuk_menit || 0);
			setPulangLebihAwalMenit(res.data.pulang_lebih_awal_menit || 0);
		} catch (err) { console.error("Error fetching today:", err); }
	}, [base, muatMenitKerja]);

	const fetchHistory = useCallback(async () => {
		try {
			const res = await api.get(`${base}/history?bulan=${selectedMonth}&tahun=${selectedYear}`);
			setHistory(res.data.data || { records: [], summary: {} });
		} catch (err) { console.error("Error fetching history:", err); }
	}, [base, selectedMonth, selectedYear]);

	useEffect(() => {
		const init = async () => { setLoading(true); await Promise.all([fetchToday(), fetchHistory()]); setLoading(false); };
		init();
	}, [fetchToday, fetchHistory]);

	useEffect(() => {
		const fetchSuccessMessages = async () => {
			try { const res = await api.get(`${base}/success-messages`); setSuccessMessages(res.data.data || {}); }
			catch (err) { console.error("Error fetching success messages:", err); }
		};
		fetchSuccessMessages();
	}, [base]);

	const checkDevice = () => {
		if (perangkat && eligible?.kantor_berkoordinat === false) {
			showAlert({ icon: "warning", title: KANTOR_BELUM_JUDUL, text: KANTOR_BELUM_TEKS });
			return false;
		}
		if (!eligible?.device_registered) {
			showAlert({ icon: "warning", title: "Perangkat Belum Terdaftar", text: "Silakan refresh halaman untuk mendaftarkan perangkat secara otomatis." });
			return false;
		}
		return true;
	};

	const handleRemoveDevice = async () => {
		// Perangkat desa tidak boleh melepas HP sendiri; reset lewat Bidang Pemdes.
		if (perangkat) return;
		const confirm = await showAlert({
			icon: "warning",
			title: "Hapus Perangkat Lama?",
			text: "Perangkat lama akan dihapus dan perangkat ini akan didaftarkan sebagai perangkat baru.",
			showCancel: true,
			confirmText: "Ya, Hapus & Daftarkan",
			cancelText: "Batal",
		});
		if (!confirm?.isConfirmed) return;
		try {
			await api.delete("/absensi/remove-device");
			await api.post("/absensi/register-device", { device_id: deviceId, device_type: getDeviceType() });
			const res = await api.get("/absensi/check-eligible");
			setEligible(res.data.data);
			showAlert({ icon: "success", title: "Berhasil!", text: "Perangkat baru berhasil didaftarkan. Silakan coba absen kembali.", timer: 2500 });
		} catch (err) {
			showAlert({ icon: "error", title: "Gagal", text: err.response?.data?.message || "Gagal menghapus perangkat" });
		}
	};

	const isAbsensiOpen = () => {
		const jamBuka = absensiSettings?.jam_buka_absen || "06:00";
		const jamTutup = absensiSettings?.jam_tutup_absen || "17:00";
		const now = new Date();
		const currentMinutes = now.getHours() * 60 + now.getMinutes();
		const [bH, bM] = jamBuka.split(":").map(Number);
		const [tH, tM] = jamTutup.split(":").map(Number);
		const bukaMinutes = bH * 60 + bM;
		const tutupMinutes = tH * 60 + tM;
		if (currentMinutes < bukaMinutes) {
			return { open: false, message: `Absensi belum dibuka. Jam buka: ${jamBuka} WIB` };
		}
		if (currentMinutes > tutupMinutes) {
			return { open: false, message: `Absensi sudah ditutup. Jam tutup: ${jamTutup} WIB` };
		}
		return { open: true };
	};

	const checkAbsensiTime = () => {
		const status = isAbsensiOpen();
		if (!status.open) {
			showAlert({ icon: "warning", title: "Absensi Belum Dibuka", text: status.message });
			return false;
		}
		return true;
	};

	const startHadir = () => { if (!checkDevice() || !checkAbsensiTime()) return; setAbsensiMode("hadir"); setTujuanDinas(""); setShowCameraModal("masuk"); };
	const startWFH = () => { if (!checkDevice() || !checkAbsensiTime()) return; setAbsensiMode("wfh"); setTujuanDinas(""); setShowCameraModal("masuk"); };
	const startWFA = () => { if (!checkDevice() || !checkAbsensiTime()) return; setAbsensiMode("wfa"); setTujuanDinas(""); setShowCameraModal("masuk"); };
	const startDinasLuar = () => { if (!checkDevice() || !checkAbsensiTime()) return; setShowDinasLuarModal(true); };
	const handleDinasLuarConfirm = (tujuan) => { setAbsensiMode("dinas_luar"); setTujuanDinas(tujuan); setShowDinasLuarModal(false); setShowCameraModal("masuk"); };
	const startPulang = () => { if (!checkDevice()) return; setShowCameraModal("keluar"); };

	const handleAbsensiSubmit = async (type, foto, coords, sudahUlang = false) => {
		setShowCameraModal(null);
		setClockLoading(true);
		try {
			const endpoint = type === "masuk" ? `${base}/clock-in` : `${base}/clock-out`;
			const body = { foto, latitude: coords.latitude, longitude: coords.longitude, akurasi: coords.accuracy, device_id: deviceId };
			if (type === "masuk") {
				body.mode = absensiMode;
				if (absensiMode === "dinas_luar") body.tujuan_dinas = tujuanDinas;
			}
			const res = await api.post(endpoint, body);
			suara.kring();
			await fetchToday();
			await fetchHistory();
			const modeLabels = { hadir: "Masuk", dinas_luar: "Dinas Luar", wfh: "WFH", wfa: "WFA" };
			const popupType = type === "masuk" ? (absensiMode === "hadir" ? "masuk" : absensiMode) : "pulang";
			const msgData = successMessages[popupType];
			// Isian khusus hari ini (hari WIB) menimpa bawaan dan tetap tampil walau bawaan Off; bagian yang kosong pakai bawaan.
			const khusus = successMessages[`${popupType}_${HARI_POPUP[new Date(Date.now() + 7 * 3600e3).getUTCDay()]}`];
			const judulBawaan = type === "masuk" ? `Absen ${modeLabels[absensiMode] || "Masuk"} Berhasil!` : "Absen Pulang Berhasil!";
			if (msgData || khusus) {
				setSuccessPopup({ show: true, data: { title: khusus?.title || msgData?.title || judulBawaan, message: khusus?.message || msgData?.message, image_path: khusus?.image_path || msgData?.image_path } });
			} else {
				showAlert({ icon: "success", title: judulBawaan, text: res.data.message, timer: 2500 });
			}
			setAbsensiMode("hadir");
			setTujuanDinas("");
		} catch (err) {
			const errMsg = err.response?.data?.message || "Gagal absensi";
			const errCode = err.response?.data?.code;
			const isJarak = errMsg.toLowerCase().includes("meter");
			if (perangkat && errCode === "DEVICE_MISMATCH" && !sudahUlang && localStorage.getItem("isImpersonating") !== "true") {
				// Perangkat desa: HP ini otomatis didaftarkan, lalu coba ulang sekali tanpa popup.
				try {
					await api.post(`${base}/register-device`, { device_id: deviceId, device_type: getDeviceType() });
				} catch (e) {
					showAlert({ icon: "error", title: "Gagal", text: e.response?.data?.message || "Gagal mendaftarkan perangkat" });
					return;
				}
				// Ditunggu supaya finally di bawah tidak mematikan indikator memuat sebelum percobaan ulang selesai.
				await handleAbsensiSubmit(type, foto, coords, true);
				return;
			} else if (errCode === "DEVICE_MISMATCH") {
				const registeredDevice = err.response?.data?.registered_device || "Tidak dikenal";
				const confirm = await showAlert({
					icon: "error",
					title: "Perangkat Berbeda",
					text: `Perangkat terdaftar: ${registeredDevice}.\n\nHapus perangkat lama dan daftarkan perangkat ini?`,
					showCancel: true,
					confirmText: "Hapus & Daftarkan",
					cancelText: "Batal",
				});
				if (confirm?.isConfirmed) {
					await handleRemoveDevice();
				}
			} else {
				showAlert({
					icon: "error",
					title: isJarak ? "Kejauhan Cuy! 🏃‍♂️💨" : "Absensi Gagal",
					// Pesan jarak memakai teks dari server: pegawai dengan titik lokasi
					// khusus tidak selalu harus mendekat ke kantor, dan radiusnya bisa
					// berbeda per titik — teks hardcoded akan menyesatkan mereka.
					text: isJarak ? `😅 ${errMsg}\n\n🦶 Coba deketin dulu baru absen lagi~ 🫡` : errMsg,
				});
			}
		} finally { setClockLoading(false); }
	};

	const handleSubmitIzin = async (status, keterangan, surat) => {
		try {
			// Tanggal lokal, bukan toISOString (UTC): lewat tengah malam WIB bisa mundur sehari.
			const d = new Date();
			const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
			const body = { tanggal: today, status, keterangan };
			if (surat) body.surat = surat;
			const res = await api.post(`${base}/izin`, body);
			await fetchToday(); await fetchHistory(); setShowIzinModal(false);
			if (perangkat) muatEligible().catch(() => {});
			const msgData = successMessages[status];
			if (res.data?.data?.status === "alpha") {
				showAlert({ icon: "warning", title: "Tercatat Alfa", text: res.data.message });
			} else if (msgData) {
				setSuccessPopup({ show: true, data: { title: msgData.title, message: msgData.message, image_path: msgData.image_path } });
			} else {
				showAlert({ icon: "success", title: "Berhasil!", text: `${STATUS_LABELS[status]} berhasil disubmit`, timer: 2000 });
			}
		} catch (err) { showAlert({ icon: "error", title: "Gagal", text: err.response?.data?.message || "Gagal submit" }); }
	};

	// Perangkat: cuti berupa pengajuan berentang tanggal yang menunggu persetujuan operator.
	const handleAjukanCuti = async (body) => {
		try {
			const res = await api.post(`${base}/cuti`, body);
			setShowIzinModal(false);
			showAlert({ icon: "success", title: "Pengajuan Terkirim", text: res.data.message });
		} catch (err) { showAlert({ icon: "error", title: "Gagal", text: err.response?.data?.message || "Gagal mengajukan cuti" }); }
	};

	// Unggah surat belakangan untuk izin/sakit yang belum bersurat (riwayat).
	const unggahSuratRiwayat = async (r, file) => {
		try {
			const surat = await bacaBerkasSurat(file);
			const res = await api.post("/absensi-perangkat/surat", { tanggal: String(r.tanggal).slice(0, 10), surat });
			showAlert({ icon: "success", title: "Berhasil!", text: res.data.message, timer: 2500 });
			await Promise.all([fetchHistory(), fetchToday(), muatEligible().catch(() => {})]);
		} catch (err) {
			showAlert({ icon: "error", title: "Gagal", text: err.response?.data?.message || err.message || "Gagal mengunggah surat" });
		}
	};

	const monthNames = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

	// Bulan depan tidak pernah punya data — dibatasi agar pengguna tidak
	// menyusuri halaman kosong dan mengira riwayatnya hilang.
	const today = new Date();
	const isAtCurrentMonth = selectedYear === today.getFullYear() && selectedMonth === today.getMonth() + 1;
	const isFutureMonth = (year, monthIdx) =>
		year > today.getFullYear() || (year === today.getFullYear() && monthIdx > today.getMonth());

	const ringkasRiwayat = (() => {
		const sm = history.summary || {};
		const total = sm.total || 0;
		const kerja = ["hadir", "dinas_luar", "wfh", "wfa"].reduce((n, k) => n + (sm[k] || 0), 0);
		return {
			total, kerja,
			izinSakit: (sm.izin || 0) + (sm.sakit || 0) + (sm.cuti || 0),
			persen: total ? Math.round((kerja / total) * 100) : 0,
		};
	})();
	// Perangkat desa tidak punya WFH/WFA/Dinas Luar.
	const statusTampil = URUTAN_STATUS.filter((k) => !perangkat || !["wfh", "wfa", "dinas_luar"].includes(k));

	const prevMonth = () => { if (selectedMonth === 1) { setSelectedMonth(12); setSelectedYear(y => y - 1); } else setSelectedMonth(m => m - 1); };
	const nextMonth = () => {
		if (isAtCurrentMonth) return;
		if (selectedMonth === 12) { setSelectedMonth(1); setSelectedYear(y => y + 1); } else setSelectedMonth(m => m + 1);
	};

	// Tab disetir lewat query string supaya tombol "kembali" browser berfungsi
	// dan tautan ?tab=riwayat yang sudah dipakai di menu lain tetap sah.
	const toggleRiwayat = () => {
		setShowMonthPicker(false);
		// Perangkat: tanpa tab berarti Home, jadi kembali dari Riwayat harus ke tab presensi.
		setSearchParams(activeTab === "riwayat" ? (perangkat ? { tab: "presensi" } : {}) : { tab: "riwayat" });
	};

	// ─── Loading ─────────────────────────────────────────────
	if (loading) {
		return (
			<div className="h-[100dvh] bg-white flex items-center justify-center pb-20">
				<div className="flex flex-col items-center gap-3">
					<div className="w-10 h-10 border-[3px] border-slate-200 border-t-slate-900 rounded-full animate-spin" />
					<p className="text-xs text-slate-400">Memuat data...</p>
				</div>
			</div>
		);
	}

	// ─── Not Eligible ────────────────────────────────────────
	if (eligible && !eligible.eligible) {
		return (
			<div className="h-[100dvh] bg-white flex items-center justify-center p-6 pb-20">
				<div className="text-center max-w-xs">
					<FiAlertCircle className="h-12 w-12 mx-auto text-slate-200 mb-3" />
					<h2 className="text-lg font-bold text-slate-800 mb-1">Tidak Tersedia</h2>
					<p className="text-slate-400 text-xs leading-relaxed">
						{perangkat
							? (eligible.alasan || "Akun ini belum dapat melakukan presensi.")
							: "Fitur presensi hanya untuk PPPK Paruh Waktu, Tenaga Alih Daya, Tenaga Keamanan, atau Tenaga Kebersihan."}
					</p>
				</div>
			</div>
		);
	}

	// ─── Holiday / Weekend ────────────────────────────────────
	if (eligible?.is_holiday && activeTab !== "riwayat") {
		const isWeekend = eligible.holiday_reason === "Hari Minggu" || eligible.holiday_reason === "Hari Sabtu";
		return (
			<div className="h-[100dvh] bg-gradient-to-b from-cyan-50 via-white to-teal-50 flex flex-col overflow-hidden pb-20">
				{/* Floating decorations */}
				<div className="absolute inset-0 overflow-hidden pointer-events-none">
					{[...Array(20)].map((_, i) => (
						<motion.div
							key={i}
							className="absolute rounded-full"
							style={{
								width: Math.random() * 60 + 20,
								height: Math.random() * 60 + 20,
								background: `radial-gradient(circle, ${['rgba(6,182,212,0.1)', 'rgba(20,184,166,0.1)', 'rgba(34,211,238,0.08)', 'rgba(45,212,191,0.08)'][i % 4]} 0%, transparent 70%)`,
								left: `${Math.random() * 100}%`,
								top: `${Math.random() * 100}%`,
							}}
							animate={{
								y: [0, -30, 0],
								x: [0, Math.random() * 20 - 10, 0],
								scale: [1, 1.1, 1],
							}}
							transition={{
								duration: 5 + Math.random() * 3,
								repeat: Infinity,
								delay: Math.random() * 2,
								ease: "easeInOut",
							}}
						/>
					))}
				</div>

				<div className="flex-1 flex flex-col items-center justify-center px-6 relative z-10">
					{/* Main illustration container */}
					<motion.div
						initial={{ scale: 0.8, opacity: 0 }}
						animate={{ scale: 1, opacity: 1 }}
						transition={{ type: "spring", stiffness: 200, damping: 20 }}
						className="relative mb-6"
					>
						{/* Outer glow ring */}
						<div className="absolute -inset-4 bg-gradient-to-r from-cyan-400/20 via-teal-400/20 to-emerald-400/20 rounded-full blur-2xl animate-pulse" />
						
						{/* Main circle with icon */}
						<div className="relative w-32 h-32 rounded-full bg-gradient-to-br from-cyan-100 via-teal-50 to-emerald-100 flex items-center justify-center shadow-xl shadow-cyan-200/30">
							{/* Inner decorative ring */}
							<div className="absolute inset-2 rounded-full border-2 border-dashed border-cyan-200/50 animate-[spin_20s_linear_infinite]" />
							
							{/* Lottie or Icon */}
							{isWeekend ? (
								<Lottie 
									animationData={workFromHomeAnim} 
									loop 
									autoplay 
									style={{ width: 90, height: 90 }} 
								/>
							) : (
								<motion.div
									animate={{ y: [0, -5, 0] }}
									transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
								>
									<LuCalendarOff className="w-14 h-14 text-cyan-500" />
								</motion.div>
							)}
						</div>

						{/* Floating mini icons */}
						{[
							{ Icon: FiCalendar, color: "text-teal-400", pos: "-top-2 -right-2", delay: 0 },
							{ Icon: LuHeartPulse, color: "text-rose-400", pos: "-bottom-1 -left-3", delay: 0.5 },
							{ Icon: LuCircleCheckBig, color: "text-emerald-400", pos: "top-1/2 -right-4", delay: 1 },
						].map(({ Icon, color, pos, delay }, idx) => (
							<motion.div
								key={idx}
								className={`absolute ${pos} w-8 h-8 rounded-full bg-white shadow-lg flex items-center justify-center`}
								initial={{ scale: 0 }}
								animate={{ scale: 1, y: [0, -4, 0] }}
								transition={{ 
									scale: { delay: 0.3 + delay, type: "spring" },
									y: { duration: 2, repeat: Infinity, delay }
								}}
							>
								<Icon className={`w-4 h-4 ${color}`} />
							</motion.div>
						))}
					</motion.div>

					{/* Text content */}
					<motion.div
						initial={{ opacity: 0, y: 20 }}
						animate={{ opacity: 1, y: 0 }}
						transition={{ delay: 0.3 }}
						className="text-center max-w-xs"
					>
						{/* Badge */}
						<motion.div
							initial={{ scale: 0 }}
							animate={{ scale: 1 }}
							transition={{ delay: 0.4, type: "spring" }}
							className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-gradient-to-r from-cyan-500 to-teal-500 text-white text-xs font-bold mb-4 shadow-lg shadow-cyan-500/30"
						>
							<span className="w-2 h-2 rounded-full bg-white animate-pulse" />
							{isWeekend ? "AKHIR PEKAN" : "HARI LIBUR"}
						</motion.div>

						{/* Holiday name */}
						<h1 className="text-2xl font-black text-slate-800 mb-2">
							{eligible.holiday_reason}
						</h1>

						{/* Description */}
						<p className="text-sm text-slate-500 leading-relaxed mb-6">
							{isWeekend 
								? "Waktunya istirahat dan menghabiskan waktu bersama keluarga. Sampai jumpa di hari kerja!"
								: "Selamat menikmati hari libur! Tidak ada jadwal presensi untuk hari ini."
							}
						</p>

						{/* Date card */}
						<motion.div
							initial={{ opacity: 0, y: 10 }}
							animate={{ opacity: 1, y: 0 }}
							transition={{ delay: 0.5 }}
							className="inline-flex items-center gap-3 px-5 py-3 rounded-2xl bg-white/80 backdrop-blur-sm border border-cyan-100 shadow-lg"
						>
							<div className="w-12 h-12 rounded-xl bg-gradient-to-br from-cyan-400 to-teal-500 flex flex-col items-center justify-center text-white shadow-md shadow-cyan-500/30">
								<span className="text-[10px] font-bold uppercase leading-none">
									{currentTime.toLocaleDateString("id-ID", { month: "short" })}
								</span>
								<span className="text-lg font-black leading-none">
									{currentTime.getDate()}
								</span>
							</div>
							<div className="text-left">
								<p className="text-sm font-bold text-slate-800">
									{currentTime.toLocaleDateString("id-ID", { weekday: "long" })}
								</p>
								<p className="text-xs text-slate-400">
									{currentTime.toLocaleDateString("id-ID", { year: "numeric", month: "long" })}
								</p>
							</div>
						</motion.div>
					</motion.div>

					{/* Bottom wave decoration */}
					<motion.div
						initial={{ opacity: 0 }}
						animate={{ opacity: 1 }}
						transition={{ delay: 0.6 }}
						className="absolute bottom-0 left-0 right-0 h-32 pointer-events-none"
					>
						<svg viewBox="0 0 1440 120" className="absolute bottom-0 w-full h-full" preserveAspectRatio="none">
							<path
								fill="url(#waveGradient)"
								d="M0,60 C360,100 720,20 1080,60 C1260,80 1350,40 1440,60 L1440,120 L0,120 Z"
							>
								<animate
									attributeName="d"
									dur="10s"
									repeatCount="indefinite"
									values="
										M0,60 C360,100 720,20 1080,60 C1260,80 1350,40 1440,60 L1440,120 L0,120 Z;
										M0,80 C360,40 720,100 1080,40 C1260,60 1350,80 1440,40 L1440,120 L0,120 Z;
										M0,60 C360,100 720,20 1080,60 C1260,80 1350,40 1440,60 L1440,120 L0,120 Z
									"
								/>
							</path>
							<defs>
								<linearGradient id="waveGradient" x1="0%" y1="0%" x2="100%" y2="0%">
									<stop offset="0%" stopColor="rgba(6,182,212,0.1)" />
									<stop offset="50%" stopColor="rgba(20,184,166,0.15)" />
									<stop offset="100%" stopColor="rgba(52,211,153,0.1)" />
								</linearGradient>
							</defs>
						</svg>
					</motion.div>
				</div>
			</div>
		);
	}

	const hasIn = !!todayData?.jam_masuk;
	const hasOut = !!todayData?.jam_keluar;
	const todayStatus = todayData?.status || null;
	const isNonHadir = todayStatus && ["izin", "sakit", "cuti"].includes(todayStatus) && !hasIn;
	const isDinasMode = todayStatus && ["dinas_luar", "wfh", "wfa"].includes(todayStatus);
	const isLateToday = telatMasukMenit > 0;

	// Can clock out?
	const canClockOut = (() => {
		if (!hasIn || hasOut) return false;
		const jp = absensiSettings?.jam_pulang || "16:00";
		const jm = absensiSettings?.jam_masuk || "08:00";
		const [hp, mp] = jp.split(":").map(Number);
		const [hm, mm] = jm.split(":").map(Number);
		const now = currentTime.getHours() * 60 + currentTime.getMinutes();
		const pm = hp * 60 + mp;
		const masukM = hm * 60 + mm;
		if (pm <= masukM) return now < masukM && now >= pm;
		return now >= pm;
	})();

	return (
		<div className={`fixed inset-0 bg-slate-50 flex flex-col ${perangkat ? "pb-[calc(4rem+env(safe-area-inset-bottom))]" : "pb-20"}`}>

			{/* ══ Header + Clock ═══════════════════════════════ */}
			{/* Blob dibungkus sendiri (overflow-hidden) supaya pemilih bulan di bawahnya tidak terpotong. */}
			<div className="relative z-20 flex-shrink-0 px-5 pt-[calc(env(safe-area-inset-top,8px)+10px)] pb-5 rounded-b-[32px] bg-gradient-to-br from-slate-950 via-[#112642] to-slate-900 text-white shadow-xl shadow-slate-900/25">
				<div className="pointer-events-none absolute inset-0 overflow-hidden rounded-b-[32px]">
					<div className="absolute -right-16 -top-20 h-52 w-52 rounded-full bg-brand-600/25 blur-3xl" />
					<div className="absolute -bottom-24 -left-10 h-48 w-48 rounded-full bg-white/10 blur-3xl" />
				</div>
				<div className="relative max-w-lg mx-auto flex items-center justify-between mb-3">
					<div className="flex items-center gap-2.5 min-w-0">
						<div className="w-10 h-10 rounded-2xl overflow-hidden bg-white/15 ring-2 ring-white/25 flex-shrink-0">
							{avatarUrl ? (
								<img src={avatarUrl} alt="" className="w-full h-full object-cover" />
							) : (
								<div className="w-full h-full flex items-center justify-center">
									<span className="text-white font-black text-sm">{user.name?.charAt(0) || "U"}</span>
								</div>
							)}
						</div>
						<div className="min-w-0">
							<p className="text-sm font-extrabold truncate leading-tight">{eligible?.nama || user.name}</p>
							<p className="text-[11px] text-white/65 truncate">{eligible?.jabatan || eligible?.status_kepegawaian?.replace(/_/g, " ")}</p>
							{perangkat && (eligible?.desa || eligible?.nipd) && (
								<p className="text-[10px] text-white/55 truncate">
									{[eligible.desa && `Desa ${eligible.desa.nama}, Kec. ${eligible.desa.kecamatan?.nama || eligible.desa.kecamatan || "-"}`, eligible.nipd && `NIPD ${eligible.nipd}`].filter(Boolean).join(" · ")}
								</p>
							)}
						</div>
					</div>
					{eligible?.device_registered ? (
						<span className="flex items-center gap-1 px-2.5 py-1 bg-emerald-400/20 ring-1 ring-emerald-200/30 rounded-full text-[10px] font-bold text-emerald-50 flex-shrink-0">
							<LuShieldCheck className="h-3.5 w-3.5" /> Terdaftar
						</span>
					) : (
						<span className="flex items-center gap-1 px-2.5 py-1 bg-red-500/80 rounded-full text-[10px] font-bold text-white flex-shrink-0">
							<FiAlertCircle className="h-3.5 w-3.5" /> Belum
						</span>
					)}
				</div>
				{(
					<div className="relative max-w-lg mx-auto flex items-center gap-2 mb-4">
						{/* Riwayat dulu hanya bisa dicapai lewat URL ?tab=riwayat — tanpa
						    tombol ini tidak ada jalan masuk dari dalam halaman. */}
						<button onClick={toggleRiwayat}
							className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2 text-[11px] font-bold ring-1 transition active:scale-95 cursor-pointer ${
								activeTab === "riwayat" ? "bg-white text-slate-900 ring-white" : "bg-white/10 text-white ring-white/15"
							}`}
							title={activeTab === "riwayat" ? "Kembali ke presensi" : "Lihat riwayat absensi"}>
							{activeTab === "riwayat"
								? <><FiClock className="h-3.5 w-3.5" /> Presensi</>
								: <><FiCalendar className="h-3.5 w-3.5" /> Riwayat</>}
						</button>
						{!perangkat && <button onClick={() => setShowLeaderboard(true)}
							className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-white/10 py-2 text-[11px] font-bold text-white ring-1 ring-white/15 transition active:scale-95 cursor-pointer"
							title="Peringkat Absen Terbaik">
							<LuTrophy className="h-3.5 w-3.5 text-amber-300" /> Peringkat
						</button>}
					</div>
				)}
				{activeTab === "riwayat" ? (
				<div className="relative">
					{/* Panah untuk geser satu-satu, label untuk lompat ke bulan mana pun lewat pemilih. */}
					<div className="relative">
						<div className="flex items-center justify-between rounded-2xl bg-white/10 p-1 ring-1 ring-white/15 backdrop-blur">
							<button onClick={prevMonth} aria-label="Bulan sebelumnya" title="Bulan sebelumnya" className="flex h-9 w-9 items-center justify-center rounded-xl transition hover:bg-white/15 cursor-pointer">
								<FiChevronLeft className="h-5 w-5" />
							</button>
							<button onClick={() => setShowMonthPicker(v => !v)} title="Pilih bulan"
								className="flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2 transition hover:bg-white/10 active:scale-95 cursor-pointer">
								<FiCalendar className="h-4 w-4 text-white/70" />
								<span className="text-[15px] font-extrabold">{monthNames[selectedMonth - 1]} {selectedYear}</span>
							</button>
							<button onClick={nextMonth} disabled={isAtCurrentMonth} aria-label="Bulan berikutnya"
								title={isAtCurrentMonth ? "Sudah di bulan berjalan" : "Bulan berikutnya"}
								className="flex h-9 w-9 items-center justify-center rounded-xl transition hover:bg-white/15 cursor-pointer disabled:opacity-25 disabled:cursor-not-allowed disabled:hover:bg-transparent">
								<FiChevronRight className="h-5 w-5" />
							</button>
						</div>

						<AnimatePresence>
							{showMonthPicker && (
								<>
									<div className="fixed inset-0 z-20" onClick={() => setShowMonthPicker(false)} />
									<motion.div
										initial={{ opacity: 0, y: -6, scale: 0.98 }}
										animate={{ opacity: 1, y: 0, scale: 1 }}
										exit={{ opacity: 0, y: -6, scale: 0.98 }}
										transition={{ duration: 0.15 }}
										className="absolute left-0 right-0 top-full mt-1.5 z-30 p-3 rounded-2xl bg-white text-slate-700 border border-slate-100 shadow-xl shadow-slate-900/30"
									>
										<div className="flex items-center justify-between mb-2.5">
											<button onClick={() => setSelectedYear(y => y - 1)}
												className="p-1 rounded-lg hover:bg-slate-50 active:scale-95 transition cursor-pointer">
												<FiChevronLeft className="h-3.5 w-3.5 text-slate-400" />
											</button>
											<span className="text-xs font-black text-slate-700 tabular-nums">{selectedYear}</span>
											<button onClick={() => setSelectedYear(y => y + 1)}
												disabled={selectedYear >= today.getFullYear()}
												className="p-1 rounded-lg hover:bg-slate-50 active:scale-95 transition cursor-pointer disabled:opacity-25 disabled:cursor-not-allowed">
												<FiChevronRight className="h-3.5 w-3.5 text-slate-400" />
											</button>
										</div>

										<div className="grid grid-cols-3 gap-1">
											{monthNames.map((nama, i) => {
												const nonaktif = isFutureMonth(selectedYear, i);
												const aktif = selectedMonth === i + 1;
												return (
													<button key={nama} disabled={nonaktif}
														onClick={() => { setSelectedMonth(i + 1); setShowMonthPicker(false); }}
														className={`py-1.5 rounded-lg text-[10px] font-bold transition cursor-pointer disabled:opacity-25 disabled:cursor-not-allowed ${
															aktif
																? "bg-slate-900 text-white shadow-sm shadow-slate-900/30"
																: "text-slate-600 hover:bg-slate-50"
														}`}>
														{nama.slice(0, 3)}
													</button>
												);
											})}
										</div>
									</motion.div>
								</>
							)}
						</AnimatePresence>
					</div>
					<div className="mt-4 flex items-center gap-4">
						<CincinPersen persen={ringkasRiwayat.persen} />
						<div className="min-w-0">
							<p className="text-[11px] font-semibold uppercase tracking-wide text-white/60">Kehadiran</p>
							<p className="text-xl font-black leading-tight">{ringkasRiwayat.kerja} hari kerja</p>
							<p className="text-[11px] text-white/70">dari {ringkasRiwayat.total} hari tercatat</p>
							<div className="mt-1.5 flex flex-wrap gap-1.5">
								<span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-bold text-white/80">
									{ringkasRiwayat.izinSakit} izin/sakit/cuti
								</span>
								<span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-bold text-white/80">
									Total {formatMenit(history.summary?.menit_kerja)}
									{history.summary?.menit_tanpa_pulang > 0 && <span className="text-red-200"> · {formatMenit(history.summary.menit_tanpa_pulang)} tanpa absen pulang</span>}
								</span>
							</div>
						</div>
					</div>
				</div>
				) : (
				<div className="relative text-center">
					<p className="text-[11px] text-white/70 font-semibold tracking-wide">
						{currentTime.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
					</p>
					<div className="flex items-end justify-center gap-1.5 mt-1.5">
						<span className="text-[54px] font-black tabular-nums tracking-tight leading-none">
							{String(currentTime.getHours()).padStart(2, "0")}
						</span>
						<motion.span
							animate={{ opacity: [1, 0.25, 1] }}
							transition={{ repeat: Infinity, duration: 1 }}
							className="text-[46px] font-black leading-none text-white/70 pb-1"
						>
							:
						</motion.span>
						<span className="text-[54px] font-black tabular-nums tracking-tight leading-none">
							{String(currentTime.getMinutes()).padStart(2, "0")}
						</span>
						<span className="ml-1 mb-1.5 rounded-lg bg-white px-1.5 py-0.5 text-sm font-black tabular-nums leading-none text-brand-700 shadow-md shadow-black/20">
							{String(currentTime.getSeconds()).padStart(2, "0")}
						</span>
					</div>
					{absensiSettings?.jam_masuk && (
						<p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold text-white/80 ring-1 ring-white/15">
							<FiClock className="h-3 w-3" /> Jam kerja {absensiSettings.jam_masuk} – {absensiSettings.jam_pulang} WIB
						</p>
					)}
				</div>
				)}
			</div>

			{/* ══ Content ═════════════════════════════════════ */}
			<div className="flex-1 overflow-hidden px-5 pt-3">
				<div className="max-w-lg mx-auto h-full flex flex-col">

					{/* ── Device Warning ── */}
					{eligible && !eligible.device_registered && (
						<div className="bg-amber-50 rounded-xl p-2.5 mb-2 flex items-center gap-2 flex-shrink-0">
							<FiSmartphone className="h-3.5 w-3.5 text-amber-500 flex-shrink-0" />
							<p className="text-[10px] text-amber-700 font-medium">
								Device belum terdaftar — logout lalu login kembali
							</p>
						</div>
					)}
					{/* Presensi perangkat desa butuh titik kantor desa dari Profil Desa */}
					{perangkat && eligible?.eligible && eligible.kantor_berkoordinat === false && (
						<div className="bg-red-50 rounded-xl p-2.5 mb-2 flex items-start gap-2 flex-shrink-0">
							<FiAlertCircle className="h-3.5 w-3.5 text-red-500 flex-shrink-0 mt-0.5" />
							<p className="text-[10px] text-red-700 font-medium">Presensi belum bisa dilakukan: lokasi kantor desa belum diatur. Minta operator Aparatur Desa di desa Anda mengaturnya terlebih dahulu.</p>
						</div>
					)}
					{/* ══════════════════════════════════════════ */}
					{/* ══ PRESENSI ═════════════════════════════ */}
					{/* ══════════════════════════════════════════ */}
					{activeTab === "presensi" && (
						<div className="flex-1 flex flex-col min-h-0 overflow-y-auto scrollbar-none">
							{isNonHadir ? (
								/* ── Already Izin/Sakit/Cuti ── */
								<div className="flex-1 flex flex-col items-center justify-center px-6">
									<div className="w-16 h-16 rounded-full bg-emerald-50 flex items-center justify-center mb-3">
										<LuCircleCheckBig className="w-8 h-8 text-emerald-500" />
									</div>
									<span className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold mb-1 ${STATUS_COLORS[todayStatus]?.bg} ${STATUS_COLORS[todayStatus]?.text}`}>
										<span className={`w-1.5 h-1.5 rounded-full ${STATUS_COLORS[todayStatus]?.dot}`} />
										{STATUS_LABELS[todayStatus]}
									</span>
									<p className="text-sm font-bold text-slate-700">Tercatat hari ini</p>
									{todayData?.keterangan && <p className="text-[11px] text-slate-400 mt-0.5 text-center">{todayData.keterangan}</p>}
								</div>
							) : hasOut ? (
								/* ── Presensi selesai: gaya tiket ── */
								(() => {
									const durasi = durasiKerja(todayData?.jam_masuk, todayData?.jam_keluar, todayData?.keluar_hari_berikutnya);
									const masuk = keMenit(todayData.jam_masuk);
									const pulang = keMenit(todayData.jam_keluar);
									const jadwalMasuk = toMenit(absensiSettings?.jam_masuk || "08:00");
									const jadwalPulang = toMenit(absensiSettings?.jam_pulang || "16:00");
									// Timeline hanya untuk hari kerja yang tidak melewati tengah malam.
									const adaTimeline = pulang >= masuk && !todayData.keluar_hari_berikutnya && jadwalMasuk !== null && jadwalPulang !== null && jadwalPulang > jadwalMasuk;
									const awal = Math.floor((Math.min(jadwalMasuk ?? 0, masuk) - 60) / 60) * 60;
									const akhir = Math.ceil((Math.max(jadwalPulang ?? 0, pulang) + 60) / 60) * 60;
									const pos = (m) => `${((m - awal) / (akhir - awal)) * 100}%`;
									const lebar = (a, b) => `${(Math.max(0, b - a) / (akhir - awal)) * 100}%`;
									const jamLabel = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}.${String(m % 60).padStart(2, "0")}`;

									return (
										<div className="flex-1 flex flex-col justify-center py-2">
											<motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: "easeOut" }}
												className="drop-shadow-[0_10px_24px_rgba(15,23,42,0.10)]">
												{/* Atas: hijau */}
												<div className="relative overflow-hidden rounded-t-3xl bg-gradient-to-br from-emerald-400 via-emerald-500 to-teal-600 px-5 pb-7 pt-6 text-center text-white">
													<div className="pointer-events-none absolute -right-12 -top-14 h-40 w-40 rounded-full bg-white/15 blur-2xl" />
													<div className="pointer-events-none absolute -bottom-16 -left-10 h-36 w-36 rounded-full bg-teal-200/25 blur-2xl" />
													<div className="relative mx-auto h-16 w-16">
														{/* Ledakan titik, sekali saat muncul */}
														{Array.from({ length: 10 }, (_, i) => {
															const sudut = (i / 10) * Math.PI * 2;
															return (
																<motion.span key={i} className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -ml-[3px] -mt-[3px] rounded-full bg-white"
																	initial={{ x: 0, y: 0, opacity: 0, scale: 0 }}
																	animate={{ x: Math.cos(sudut) * 44, y: Math.sin(sudut) * 44, opacity: [0, 1, 0], scale: [0, 1, 0.6] }}
																	transition={{ duration: 0.9, delay: 0.75, ease: "easeOut" }} />
															);
														})}
														<motion.span initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 260, damping: 16 }}
															className="absolute inset-0 flex items-center justify-center rounded-full bg-white/20 ring-1 ring-white/40">
															<svg viewBox="0 0 40 40" className="h-10 w-10" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
																<motion.circle cx="20" cy="20" r="16" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.5, delay: 0.15 }} />
																<motion.path d="M13 20.5l5 5 9-10" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.35, delay: 0.55 }} />
															</svg>
														</motion.span>
													</div>
													<p className="relative mt-3 text-xl font-black tracking-tight">Presensi selesai</p>
													<p className="relative mt-0.5 text-xs text-white/85">
														{currentTime.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long" })}
													</p>
												</div>

												{/* Sobekan tiket */}
												<div className="relative h-0">
													<span className="absolute -left-3 -top-3 z-10 h-6 w-6 rounded-full bg-slate-50" />
													<span className="absolute -right-3 -top-3 z-10 h-6 w-6 rounded-full bg-slate-50" />
												</div>

												{/* Bawah: putih */}
												<div className="rounded-b-3xl border-t-2 border-dashed border-slate-200 bg-white px-5 pb-5 pt-5">
													<div className="flex items-end gap-3">
														<div>
															<p className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">Masuk</p>
															<p className={`text-[28px] font-black leading-none tabular-nums ${isLateToday ? "text-red-600" : "text-slate-900"}`}>{fmt(todayData?.jam_masuk)}</p>
														</div>
														<div className="mb-2.5 flex flex-1 items-center">
															<span className="h-px flex-1 border-t-2 border-dotted border-slate-200" />
															<span className="mx-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-black text-emerald-600 tabular-nums">{durasi || "-"}</span>
															<span className="h-px flex-1 border-t-2 border-dotted border-slate-200" />
														</div>
														<div className="text-right">
															<p className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">Pulang</p>
															<p className="text-[28px] font-black leading-none tabular-nums text-slate-900">{fmt(todayData?.jam_keluar)}</p>
														</div>
													</div>

													{adaTimeline && (
														<div className="mt-6">
															<div className="relative h-3 overflow-hidden rounded-full bg-slate-100">
																<span className="absolute inset-y-0 bg-slate-200" style={{ left: pos(jadwalMasuk), width: lebar(jadwalMasuk, jadwalPulang) }} />
																{isLateToday && (
																	<motion.span className="absolute inset-y-0 bg-red-400" style={{ left: pos(jadwalMasuk) }}
																		initial={{ width: 0 }} animate={{ width: lebar(jadwalMasuk, masuk) }} transition={{ duration: 0.6, delay: 0.3 }} />
																)}
																<motion.span className="absolute inset-y-0 rounded-full bg-emerald-500" style={{ left: pos(masuk) }}
																	initial={{ width: 0 }} animate={{ width: lebar(masuk, Math.max(pulang, masuk + 3)) }} transition={{ duration: 0.7, delay: 0.5 }} />
															</div>
															<div className="relative mt-1.5 h-3 text-[9px] font-semibold text-slate-400 tabular-nums">
																<span className="absolute -translate-x-1/2" style={{ left: pos(jadwalMasuk) }}>{jamLabel(jadwalMasuk)}</span>
																<span className="absolute -translate-x-1/2" style={{ left: pos(jadwalPulang) }}>{jamLabel(jadwalPulang)}</span>
															</div>
															<div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] font-semibold text-slate-500">
																<span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-slate-200" /> Jam kerja</span>
																<span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-emerald-500" /> Kehadiran</span>
																{isLateToday && <span className="flex items-center gap-1 text-red-500"><span className="h-2 w-2 rounded-sm bg-red-400" /> Telat {lama(telatMasukMenit)}</span>}
															</div>
														</div>
													)}

													{(pulangLebiahAwalMenit > 0 || isDinasMode || (isLateToday && !adaTimeline)) && (
														<div className="mt-4 flex flex-wrap gap-1.5">
															{isDinasMode && (
																<span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${STATUS_COLORS[todayStatus]?.bg} ${STATUS_COLORS[todayStatus]?.text}`}>{STATUS_LABELS[todayStatus]}</span>
															)}
															{isLateToday && !adaTimeline && (
																<span className="rounded-full bg-red-50 px-2.5 py-1 text-[11px] font-bold text-red-600">Telat {lama(telatMasukMenit)}</span>
															)}
															{pulangLebiahAwalMenit > 0 && (
																<span className="rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-700">Pulang {lama(pulangLebiahAwalMenit)} lebih awal</span>
															)}
														</div>
													)}
												</div>
											</motion.div>
										</div>
									);
								})()
							) : hasIn ? (
								/* ── Sedang bekerja / Absen Pulang ── */
								(() => {
									const masukMenit = keMenit(todayData.jam_masuk);
									const targetStr = absensiSettings?.jam_pulang || "16:00";
									const target = toMenit(targetStr);
									const berjalan = (menitWIBSekarang() - masukMenit + MENIT_SEHARI) % MENIT_SEHARI;
									const rentang = target === null ? null : ((target - masukMenit + MENIT_SEHARI) % MENIT_SEHARI) || MENIT_SEHARI;
									const persen = canClockOut ? 100 : rentang ? Math.min(100, Math.round((berjalan / rentang) * 100)) : 0;
									const sisa = target === null ? null : target - menitWIBSekarang();

									return (
										<div className="flex-1 flex flex-col justify-center gap-3 py-2">
											{/* Kartu status kerja */}
											<motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}
												className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
												<div className="flex items-center justify-between gap-2">
													<p className="flex items-center gap-2 text-sm font-bold text-slate-800">
														<span className="relative flex h-2.5 w-2.5">
															<span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
															<span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
														</span>
														{canClockOut ? "Waktunya pulang" : "Sedang bekerja"}
													</p>
													{isDinasMode && (
														<span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${STATUS_COLORS[todayStatus]?.bg} ${STATUS_COLORS[todayStatus]?.text}`}>
															{STATUS_LABELS[todayStatus]}
														</span>
													)}
												</div>

												<p className="mt-4 text-[40px] font-black leading-none tracking-tight tabular-nums text-slate-900">{lama(berjalan)}</p>
												<p className="mt-1 text-xs text-slate-400">durasi kerja hari ini</p>

												<div className="mt-5 h-2 overflow-hidden rounded-full bg-slate-100">
													<motion.div className="h-full rounded-full bg-gradient-to-r from-slate-700 to-slate-950"
														initial={{ width: 0 }} animate={{ width: `${persen}%` }} transition={{ duration: 0.8, ease: "easeOut" }} />
												</div>
												<div className="mt-2.5 flex items-start justify-between">
													<div>
														<p className="text-[11px] font-medium text-slate-400">Masuk</p>
														<p className={`text-base font-black tabular-nums ${isLateToday ? "text-red-600" : "text-slate-800"}`}>{fmt(todayData?.jam_masuk)}</p>
														{isLateToday && <p className="text-[10px] font-bold text-red-500">Telat {lama(telatMasukMenit)}</p>}
													</div>
													<div className="text-right">
														<p className="text-[11px] font-medium text-slate-400">Pulang</p>
														<p className="text-base font-black tabular-nums text-slate-800">{targetStr.replace(":", ".")}</p>
													</div>
												</div>
											</motion.div>

											{/* Aksi */}
											{canClockOut ? (
												<motion.button
													{...pressAnimation}
													onClick={startPulang}
													disabled={clockLoading}
													initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: 0.08 }}
													className="flex w-full items-center gap-4 rounded-3xl bg-gradient-to-br from-slate-950 via-[#112642] to-slate-900 p-4 text-left text-white shadow-xl shadow-slate-900/30 disabled:opacity-60 cursor-pointer"
												>
													<span className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-white/15 ring-1 ring-white/20">
														{clockLoading ? (
															<span className="h-7 w-7 rounded-full border-[3px] border-white/30 border-t-white animate-spin" />
														) : (
															<Lottie animationData={bellAnim} loop autoplay style={{ width: 76, height: 76 }} />
														)}
													</span>
													<span className="min-w-0 flex-1">
														<span className="block text-lg font-black">Absen Pulang</span>
														<span className="block text-xs text-white/70">Ambil foto & lokasi untuk menutup presensi hari ini</span>
													</span>
													<FiChevronRight className="h-6 w-6 shrink-0 text-white/70" />
												</motion.button>
											) : (
												<div className="flex items-center gap-4 rounded-3xl bg-white p-4 ring-1 ring-slate-100">
													<span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
														<FiClock className="h-6 w-6" />
													</span>
													<div>
														<p className="text-sm font-bold text-slate-700">Absen pulang dibuka pukul {targetStr.replace(":", ".")}</p>
														{sisa > 0 && <p className="text-xs text-slate-400">{lama(sisa)} lagi</p>}
													</div>
												</div>
											)}
										</div>
									);
								})()
							) : (
								/* ── Belum Absen — Action Buttons ── */
								<div className="flex-1 flex flex-col items-center justify-center gap-3">
									{/* Info: Absensi belum/sudah dibuka */}
									{!isAbsensiOpen().open && (
										<div className="w-full px-4 py-3 rounded-2xl bg-amber-50 border border-amber-200 text-center">
											<p className="text-xs font-bold text-amber-700">{isAbsensiOpen().message}</p>
										</div>
									)}
									{/* Main: Absen Masuk — Big Bell */}
									<div className="w-full flex justify-center bg-white rounded-3xl shadow-[0_2px_16px_rgba(0,0,0,0.07)] p-4">
									<motion.button
										{...pressAnimation}
										onClick={startHadir}
										disabled={clockLoading}
										className="flex flex-col items-center cursor-pointer disabled:opacity-50"
									>
										<div className="relative w-40 h-40 flex items-center justify-center">
											<div className="absolute inset-0 rounded-full bg-gradient-to-br from-slate-100 via-white to-slate-100 shadow-[0_0_25px_rgba(15,23,42,0.10)]" />
											<div className="absolute inset-1 rounded-full border-2 border-dashed border-slate-300/70 animate-[spin_20s_linear_infinite]" />
											{clockLoading && absensiMode === "hadir" ? (
												<div className="w-12 h-12 border-[3px] border-slate-200 border-t-slate-900 rounded-full animate-spin" />
											) : (
												<Lottie animationData={bellAnim} loop autoplay className="relative z-10" style={{ height: 120, width: 120 }} />
											)}
										</div>
										<p className="text-base font-bold text-slate-900 mt-2">Absen Masuk</p>
									</motion.button>
									</div>

									{/* Mode buttons (perangkat desa hanya Hadir) */}
									{!perangkat && (
									<div className="w-full bg-white rounded-2xl shadow-[0_2px_16px_rgba(0,0,0,0.07)] p-3">
									<div className="grid grid-cols-3 gap-2">
										<motion.button
											{...pressAnimation}
											onClick={startDinasLuar}
											disabled={clockLoading}
											className="flex flex-col items-center gap-1 py-2.5 bg-violet-50/50 border border-violet-100 rounded-xl disabled:opacity-50 cursor-pointer"
										>
											<Lottie animationData={manWaitingCarAnim} loop autoplay className="h-7 w-7" />
											<span className="text-[9px] font-bold text-violet-600">Dinas Luar</span>
										</motion.button>
										<motion.button
											{...pressAnimation}
											onClick={startWFH}
											disabled={clockLoading}
											className="flex flex-col items-center gap-1 py-2.5 bg-teal-50/50 border border-teal-100 rounded-xl disabled:opacity-50 cursor-pointer"
										>
											<Lottie animationData={workFromHomeAnim} loop autoplay className="h-7 w-7" />
											<span className="text-[9px] font-bold text-teal-600">WFH</span>
										</motion.button>
										<motion.button
											{...pressAnimation}
											onClick={startWFA}
											disabled={clockLoading}
											className="flex flex-col items-center gap-1 py-2.5 bg-indigo-50/50 border border-indigo-100 rounded-xl disabled:opacity-50 cursor-pointer"
										>
											<Lottie animationData={workFromAnywhereAnim} loop autoplay className="h-7 w-7" />
											<span className="text-[9px] font-bold text-indigo-600">WFA</span>
										</motion.button>
									</div>
									</div>
									)}

									{/* Izin / Sakit / Cuti */}
									<div className="w-full bg-white rounded-2xl shadow-[0_2px_16px_rgba(0,0,0,0.07)]">
									<button
										onClick={() => setShowIzinModal(true)}
										className="w-full flex items-center justify-center gap-1.5 py-2.5 bg-slate-50 text-slate-500 rounded-2xl font-bold text-[11px] active:bg-slate-100 cursor-pointer"
									>
										<LuClipboardList className="h-3.5 w-3.5" /> Izin / Sakit / Cuti
									</button>
									</div>
								</div>
							)}

							{/* Cuti direncanakan di hari mana pun, jadi tidak ikut hilang setelah absen masuk */}
							{perangkat && (
								<div className="my-3 w-full flex-shrink-0 rounded-2xl bg-white shadow-[0_2px_16px_rgba(0,0,0,0.07)]">
									<button type="button" onClick={() => setShowIzinModal("cuti")}
										className="flex w-full items-center justify-center gap-1.5 rounded-2xl bg-sky-50/60 py-2.5 text-[11px] font-bold text-sky-700 active:bg-sky-100 cursor-pointer">
										<LuCalendarOff className="h-3.5 w-3.5" /> Ajukan / Lihat Cuti
									</button>
								</div>
							)}

							{/* Total menit kerja (jam masuk → jam pulang) */}
							{menitKerja && (
								<motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: 0.12 }}
									className="mb-3 flex-shrink-0 rounded-3xl bg-white p-4 ring-1 ring-slate-100">
									<p className="mb-2.5 text-[11px] font-bold uppercase tracking-wide text-slate-400">Menit kerja</p>
									<div className="grid grid-cols-2 gap-x-4 gap-y-3">
										{[["hari", "Hari ini"], ["minggu", "Minggu ini"], ["bulan", "Bulan ini"], ["tahun", "Tahun ini"]].map(([k, label]) => {
											const d = menitKerja[k] || {};
											return (
												<div key={k} className="min-w-0">
													<p className="text-[11px] font-medium text-slate-400">{label}</p>
													<p className="text-lg font-black leading-tight tabular-nums text-slate-900">{formatMenit(d.menit)}</p>
													<p className="text-[10px] tabular-nums text-slate-400">≈ {formatJamMenit(d.menit)}</p>
													{d.menit_tanpa_pulang > 0 && (
														<p className="text-[10px] font-semibold leading-3 text-red-500">termasuk {formatMenit(d.menit_tanpa_pulang)} tanpa absen pulang</p>
													)}
												</div>
											);
										})}
									</div>
								</motion.div>
							)}
						</div>
					)}

					{/* ══════════════════════════════════════════ */}
					{/* ══ RIWAYAT TAB ═════════════════════════= */}
					{/* ══════════════════════════════════════════ */}
					{activeTab === "riwayat" && (
						<motion.div
							key="riwayat"
							initial={{ opacity: 0, x: 10 }}
							animate={{ opacity: 1, x: 0 }}
							className="flex-1 flex flex-col min-h-0"
						>
							{/* Komposisi status bulan ini */}
							<div className="mb-3 flex-shrink-0 rounded-2xl bg-white p-3 shadow-sm ring-1 ring-slate-100">
								<div className="flex h-2 overflow-hidden rounded-full bg-slate-100">
									{ringkasRiwayat.total > 0 && statusTampil.map((k) => (history.summary?.[k] ? (
										<motion.div key={k} className={STATUS_COLORS[k].dot} initial={{ width: 0 }}
											animate={{ width: `${(history.summary[k] / ringkasRiwayat.total) * 100}%` }} transition={{ duration: 0.7, ease: "easeOut" }} />
									) : null))}
								</div>
								<div className="mt-2.5 grid grid-cols-4 gap-x-2 gap-y-1.5">
									{statusTampil.map((k) => (
										<div key={k} className="flex items-center gap-1.5 min-w-0">
											<span className={`h-2 w-2 shrink-0 rounded-full ${STATUS_COLORS[k].dot}`} />
											<span className="text-xs font-black text-slate-800 tabular-nums">{history.summary?.[k] || 0}</span>
											<span className="truncate text-[10px] font-semibold text-slate-400">{STATUS_LABELS[k]}</span>
										</div>
									))}
								</div>
							</div>

							{/* List: satu kartu, baris dipisah garis tipis */}
							<div className="flex-1 overflow-y-auto min-h-0 scrollbar-none pb-3">
								{history.records?.length === 0 ? (
									<div className="flex flex-col items-center justify-center py-14 text-center">
										<FiCalendar className="mb-2 h-7 w-7 text-slate-300" />
										<p className="text-sm font-bold text-slate-600">Belum ada presensi</p>
										<p className="text-xs text-slate-400">Riwayat bulan ini akan muncul di sini.</p>
									</div>
								) : (
									<motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}
										className="divide-y divide-slate-100 overflow-hidden rounded-2xl bg-white ring-1 ring-slate-100">
										{history.records?.map((r) => {
											const sc = STATUS_COLORS[r.status] || STATUS_COLORS.alpha;
											const tgl = new Date(r.tanggal);
											const hariIniRow = tgl.toDateString() === new Date().toDateString();
											const telat = r.telat_masuk_menit > 0;
											const durasi = durasiKerja(r.jam_masuk, r.jam_keluar, r.keluar_hari_berikutnya);
											// [teks, warna]
											const keterangan = [
												durasi && [durasi, ""],
												r.jarak_masuk != null && [`${r.jarak_masuk} m dari kantor`, ""],
												r.menit_kerja != null && [formatMenit(r.menit_kerja), ""],
												r.tanpa_pulang && ["Lupa absen pulang · tidak terdeteksi di kantor", "font-semibold text-red-500"],
												r.menit_berjalan && ["sedang berjalan", "font-semibold text-emerald-600"],
												r.tujuan_dinas && [r.tujuan_dinas, "text-violet-500"],
												r.keterangan && [r.keterangan, ""],
											].filter(Boolean);
											return (
												<div key={r.id} className="flex items-center gap-3 px-4 py-3">
													<div className="w-9 shrink-0 text-center">
														<p className={`text-lg font-bold leading-none tabular-nums ${hariIniRow ? "text-brand-600" : "text-slate-900"}`}>{tgl.getDate()}</p>
														<p className="mt-1 text-[10px] font-medium text-slate-400">{tgl.toLocaleDateString("id-ID", { weekday: "short" })}</p>
													</div>

													<div className="min-w-0 flex-1">
														<p className="flex items-center gap-1.5 text-[13px] font-semibold text-slate-800">
															<span className={`h-1.5 w-1.5 shrink-0 rounded-full ${sc.dot}`} />
															{perangkat && r.status === "alpha" && r.status_pengajuan
																? `Alfa (${STATUS_LABELS[r.status_pengajuan]} tanpa surat)`
																: STATUS_LABELS[r.status]}
															{hariIniRow && <span className="font-medium text-slate-400">· hari ini</span>}
														</p>
														{keterangan.length > 0 && (
															<p className="mt-0.5 text-xs text-slate-400">
																{keterangan.map(([teks, warna], i) => (
																	<span key={i} className={warna}>{i > 0 && " · "}{teks}</span>
																))}
															</p>
														)}
														{perangkat && r.surat_izin && (
															<a href={getAvatarUrl(`/storage/${r.surat_izin}`)} target="_blank" rel="noopener noreferrer" className="mt-0.5 inline-flex items-center gap-0.5 text-[11px] text-sky-600 font-bold">
																<FiPaperclip className="h-3 w-3" /> Surat
															</a>
														)}
														{perangkat && !r.surat_izin && (["izin", "sakit"].includes(r.status) || (r.status === "alpha" && r.status_pengajuan)) && (
															<label className="mt-0.5 inline-flex items-center gap-0.5 text-[11px] text-brand-600 font-bold cursor-pointer">
																<FiUpload className="h-3 w-3" /> Unggah surat
																<input type="file" accept="image/*,application/pdf" className="hidden"
																	onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) unggahSuratRiwayat(r, f); }} />
															</label>
														)}
													</div>

													{r.jam_masuk && (
														<div className="flex shrink-0 items-center gap-3">
															{(r.foto_masuk || r.foto_keluar) && (
																<button type="button" onClick={() => setFotoRiwayat(r)} aria-label="Lihat foto presensi"
																	className="flex cursor-pointer items-center rounded-xl transition-transform active:scale-95">
																	<FotoAbsen path={r.foto_masuk} className="h-9 w-9 rounded-xl shadow-sm ring-2 ring-white" />
																	{r.foto_keluar && <FotoAbsen path={r.foto_keluar} className="-ml-3 h-9 w-9 rounded-xl shadow-sm ring-2 ring-white" />}
																</button>
															)}
															<div className="text-right text-[13px] font-semibold leading-5 tabular-nums">
																<p className={telat ? "text-red-600" : "text-slate-800"}>{fmt(r.jam_masuk)}</p>
																<p className={r.jam_keluar ? "text-slate-500" : "text-slate-300"}>{r.jam_keluar ? fmt(r.jam_keluar) : "–"}</p>
															</div>
														</div>
													)}
												</div>
											);
										})}
									</motion.div>
								)}
							</div>
						</motion.div>
					)}
				</div>
			</div>

			{/* ══ Modals ══════════════════════════════════════ */}
			<AnimatePresence>
				{showDinasLuarModal && <DinasLuarModal onClose={() => setShowDinasLuarModal(false)} onConfirm={handleDinasLuarConfirm} />}
			</AnimatePresence>
			<AnimatePresence>
				{showCameraModal && <CameraGPSModal gayaFoto={showCameraModal === "masuk" ? eligible?.gaya_foto : eligible?.gaya_foto_pulang} type={showCameraModal} cekLokasi={showCameraModal === "masuk" ? absensiMode === "hadir" : todayStatus === "hadir"} onClose={() => setShowCameraModal(null)} onSubmit={handleAbsensiSubmit} />}
			</AnimatePresence>
			<AnimatePresence>
				{fotoRiwayat && <LembarFotoAbsen record={fotoRiwayat} onClose={() => setFotoRiwayat(null)} />}
			</AnimatePresence>
			<AnimatePresence>
				{showIzinModal &&<IzinModal onClose={() => setShowIzinModal(false)} onSubmit={handleSubmitIzin} onAjukanCuti={handleAjukanCuti} statusAwal={showIzinModal === "cuti" ? "cuti" : ""} perangkat={perangkat} peringatanAlfa={!!eligible?.izin_tanpa_surat_jadi_alfa} />}
			</AnimatePresence>

			<AbsensiSuccessPopup show={successPopup.show} data={successPopup.data} onClose={() => setSuccessPopup({ show: false, data: null })} />

			<AttendanceLeaderboardModal open={showLeaderboard} onClose={() => setShowLeaderboard(false)} highlightUserId={user?.id}
				base={perangkat ? "/absensi-perangkat" : "/absensi"} judul={perangkat ? "Peringkat Presensi" : undefined} />

			<style>{`.scrollbar-none::-webkit-scrollbar{display:none}.scrollbar-none{-ms-overflow-style:none;scrollbar-width:none}`}</style>

		</div>
	);
};

// Selfie presensi. Berkasnya bisa sudah terhapus: gambar disembunyikan, tersisa latar + ikon kamera.
const FotoAbsen = ({ path, className = "" }) => (
	<span className={`relative grid shrink-0 place-items-center overflow-hidden bg-slate-100 ${className}`}>
		<FiCamera className="absolute h-1/3 w-1/3 text-slate-300" />
		{path && (
			<img src={getAvatarUrl(`/storage/${path}`)} alt="" loading="lazy" decoding="async"
				onError={(e) => { e.currentTarget.style.display = "none"; }}
				className="relative h-full w-full object-cover" />
		)}
	</span>
);

// Lembar foto presensi satu hari: selfie masuk & pulang berdampingan.
const LembarFotoAbsen = ({ record, onClose }) => {
	const sisi = [
		{ label: "Masuk", jam: record.jam_masuk, foto: record.foto_masuk },
		{ label: "Pulang", jam: record.jam_keluar, foto: record.foto_keluar },
	];
	return (
		<>
			<motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[60] bg-slate-950/50 backdrop-blur-sm" onClick={onClose} />
			<motion.div {...slideUp} className="fixed inset-x-0 bottom-0 z-[70]">
				<div className="mx-auto max-w-lg rounded-t-[28px] bg-white px-5 pt-3 pb-[calc(1.5rem+env(safe-area-inset-bottom))] shadow-2xl">
					<div className="mx-auto mb-4 h-1 w-10 rounded-full bg-slate-200" />
					<div className="mb-4 flex items-start justify-between gap-3">
						<div className="min-w-0">
							<p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">Foto presensi</p>
							<h3 className="mt-0.5 truncate text-base font-bold text-slate-900">
								{new Date(record.tanggal).toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
							</h3>
						</div>
						<button type="button" onClick={onClose} aria-label="Tutup"
							className="grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-full bg-slate-100 text-slate-500 transition-colors hover:bg-slate-200">
							<FiX className="h-4 w-4" />
						</button>
					</div>
					<div className="grid grid-cols-2 gap-3">
						{sisi.map((s) => (
							<figure key={s.label} className="min-w-0">
								{s.foto ? (
									<FotoAbsen path={s.foto} className="aspect-[3/4] w-full rounded-2xl" />
								) : (
									<div className="grid aspect-[3/4] place-items-center rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-3 text-center text-xs font-medium text-slate-400">
										{s.jam ? "Tanpa foto" : "Belum absen pulang"}
									</div>
								)}
								<figcaption className="mt-2 flex items-baseline justify-between px-0.5">
									<span className="text-xs font-semibold text-slate-500">{s.label}</span>
									<span className="text-sm font-bold tabular-nums text-slate-900">{s.jam ? fmt(s.jam) : "–"}</span>
								</figcaption>
							</figure>
						))}
					</div>
				</div>
			</motion.div>
		</>
	);
};

// ═══════════════════════════════════════════════════════════════
// ─── Dinas Luar Modal ─────────────────────────────────────────
// ═══════════════════════════════════════════════════════════════
const DinasLuarModal = ({ onClose, onConfirm }) => {
	const [tujuan, setTujuan] = useState("");
	const submit = () => {
		if (!tujuan.trim()) { showAlert({ icon: "warning", title: "Tujuan Wajib", text: "Isi tujuan dinas luar terlebih dahulu." }); return; }
		onConfirm(tujuan.trim());
	};

	return (
		<>
			<motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 bg-black/30 backdrop-blur-sm z-[60]" onClick={onClose} />
			<motion.div {...slideUp} className="fixed bottom-0 left-0 right-0 z-[70]">
				<div className="bg-white rounded-t-3xl shadow-xl" style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}>
					{/* pb-8, bukan pb-28: sejak lembar ini naik ke atas bilah navigasi,
					    ruang kosong setinggi bilah itu tidak lagi diperlukan. */}
					<div className="max-w-lg mx-auto p-5 pb-8">
						<div className="w-10 h-1 bg-slate-200 rounded-full mx-auto mb-5" />
						<div className="flex items-center gap-3 mb-4">
							<div className="w-10 h-10 bg-violet-50 rounded-xl flex items-center justify-center overflow-hidden">
								<Lottie animationData={manWaitingCarAnim} loop autoplay className="h-12 w-12" />
							</div>
							<div>
								<h3 className="font-bold text-slate-800">Dinas Luar</h3>
								<p className="text-[10px] text-slate-400">Isi tujuan lalu lanjut ke kamera</p>
							</div>
						</div>
						<input
							type="text" value={tujuan} onChange={(e) => setTujuan(e.target.value)}
							onKeyDown={(e) => { if (e.key === "Enter") submit(); }}
							placeholder="Contoh: Rapat di Kecamatan Cibinong"
							className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-700 placeholder-slate-300 focus:border-violet-400 focus:outline-none focus:ring-2 focus:ring-violet-100 mb-4"
							autoFocus
						/>
						<div className="flex gap-2">
							<button onClick={onClose} className="flex-1 py-3 bg-slate-50 text-slate-500 rounded-xl font-bold text-sm active:bg-slate-100 cursor-pointer">Batal</button>
							<button onClick={submit} className="flex-1 py-3 bg-violet-500 text-white rounded-xl font-bold text-sm active:bg-violet-600 cursor-pointer">Lanjut</button>
						</div>
					</div>
				</div>
			</motion.div>
		</>
	);
};

// Akurasi GPS (meter). Izin "Lokasi Perkiraan" Android memberi ±2000 m dan
// membuat absen ditolak "kejauhan" padahal sudah di kantor.
const AKURASI_KURANG = 100;
const AKURASI_TOLAK = 500;

// Pesan kamera per penyebab (nama galat getUserMedia), supaya pengguna tahu apa yang harus dibenahi.
const IZIN_KAMERA_DITOLAK = "Izin kamera ditolak. Izinkan kamera untuk aplikasi ini di setelan browser/HP, lalu ketuk Coba lagi.";
const PESAN_KAMERA = {
	NotAllowedError: IZIN_KAMERA_DITOLAK,
	SecurityError: IZIN_KAMERA_DITOLAK,
	NotReadableError: "Kamera sedang dipakai aplikasi lain. Tutup aplikasi itu lalu ketuk Coba lagi.",
	AbortError: "Kamera sedang dipakai aplikasi lain. Tutup aplikasi itu lalu ketuk Coba lagi.",
	NotFoundError: "Kamera tidak ditemukan di perangkat ini.",
	TidakDidukung: "Browser ini tidak mendukung kamera. Buka lewat Chrome/Safari terbaru.",
};
const pesanKamera = (e) => PESAN_KAMERA[e?.name] || "Kamera tidak dapat diakses. Ketuk Coba lagi.";

// Sebagian HP Android menolak batasan resolusi; selain izin ditolak, coba ulang dengan pengaturan bawaan.
const mintaKamera = async () => {
	if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error("tidak didukung"), { name: "TidakDidukung" });
	try {
		return await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
	} catch (e) {
		if (e?.name === "NotAllowedError" || e?.name === "SecurityError") throw e;
		return navigator.mediaDevices.getUserMedia({ video: true, audio: false });
	}
};

// ═══════════════════════════════════════════════════════════════
// ─── Camera + GPS Modal ───────────────────────────────────────
// ═══════════════════════════════════════════════════════════════
const LABEL_TANGAN = { Thumb_Up: "Acungkan jempol", Victory: "Tanda peace", Open_Palm: "Telapak terbuka", Closed_Fist: "Kepalkan tangan", ILoveYou: "Salam metal", Pointing_Up: "Telunjuk ke atas" };

const CameraGPSModal = ({ type, cekLokasi, gayaFoto, onClose, onSubmit }) => {
	const videoRef = useRef(null);
	const canvasRef = useRef(null);
	const streamRef = useRef(null);
	const [photo, setPhoto] = useState(null);
	const [gps, setGps] = useState(null);
	const [gpsLoading, setGpsLoading] = useState(true);
	const [gpsError, setGpsError] = useState(null);
	const [camError, setCamError] = useState(null);
	const [submitting, setSubmitting] = useState(false);
	const [jam, setJam] = useState(() => new Date());

	// Mode bergaya: satu template acak per sesi (tetap sama setelah "Ulangi"); id tak dikenal diabaikan.
	const [template] = useState(() => {
		const daftar = templateDari(gayaFoto);
		return daftar.length ? daftar[Math.floor(Math.random() * daftar.length)] : null;
	});
	const [pend, setPend] = useState(null);
	const [pendGalat, setPendGalat] = useState(false);
	const [pendUlang, setPendUlang] = useState(0);
	const [cek, setCek] = useState(null);
	const [hitung, setHitung] = useState(null);
	const [pesanLepas, setPesanLepas] = useState(false);
	const ambilRef = useRef(null);

	// Giliran permintaan kamera: hanya permintaan terakhir yang dipakai, yang lain dimatikan
	// (mencegah kamera tertinggal menyala saat Coba lagi diketuk beruntun / modal ditutup).
	const giliranRef = useRef(0);
	// camError dikosongkan dulu agar <video> sudah terpasang saat stream tiba.
	const nyalakanKamera = async () => {
		const giliran = ++giliranRef.current;
		setCamError(null);
		try {
			const stream = await mintaKamera();
			if (giliran !== giliranRef.current) { stream.getTracks().forEach(t => t.stop()); return; }
			streamRef.current?.getTracks().forEach(t => t.stop());
			streamRef.current = stream;
			// Izin dicabut / kamera terputus: tampilkan galat dengan tombol Coba lagi.
			stream.getVideoTracks()[0]?.addEventListener("ended", () => { if (giliran === giliranRef.current) setCamError("Kamera terputus. Ketuk Coba lagi."); });
			if (videoRef.current) videoRef.current.srcObject = stream;
		} catch (e) {
			console.warn("[Absensi] Kamera gagal:", e?.name, e?.message);
			if (giliran === giliranRef.current) setCamError(pesanKamera(e));
		}
	};

	useEffect(() => {
		nyalakanKamera();
		return () => { giliranRef.current += 1; streamRef.current?.getTracks().forEach(t => t.stop()); };
	}, []);

	useEffect(() => {
		const t = setInterval(() => setJam(new Date()), 1000);
		return () => clearInterval(t);
	}, []);

	useEffect(() => {
		if (!navigator.geolocation) { setGpsError("GPS tidak tersedia"); setGpsLoading(false); return; }
		const wid = navigator.geolocation.watchPosition(
			(pos) => { setGps({ latitude: pos.coords.latitude, longitude: pos.coords.longitude, accuracy: pos.coords.accuracy }); setGpsLoading(false); setGpsError(null); },
			(err) => { setGpsError(err.code === 1 ? "Izin lokasi ditolak" : "GPS gagal"); setGpsLoading(false); },
			{ enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
		);
		return () => navigator.geolocation.clearWatch(wid);
	}, []);

	// Muat pendeteksi pose (di-cache di modul, jadi pembukaan berikutnya langsung siap).
	useEffect(() => {
		if (!template) return;
		let batal = false;
		setPendGalat(false);
		muatPendeteksi()
			.then((p) => { if (!batal) setPend(p); })
			.catch((e) => { console.warn("[Absensi] Pendeteksi gaya gagal:", e?.message); if (!batal) setPendGalat(true); });
		return () => { batal = true; };
	}, [template, pendUlang]);

	const judul = type === "masuk" ? "Absen Masuk" : "Absen Pulang";

	const capture = () => {
		const v = videoRef.current, c = canvasRef.current;
		if (!v || !c) return;
		c.width = v.videoWidth; c.height = v.videoHeight;
		const ctx = c.getContext("2d");
		ctx.translate(c.width, 0); ctx.scale(-1, 1);
		ctx.drawImage(v, 0, 0);
		if (template) {
			const d = new Date();
			const waktu = `${d.toLocaleDateString("id-ID", { weekday: "short", day: "numeric", month: "short", year: "numeric" })} · ${d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}`;
			setPhoto(gambarBingkai(c, { template, judul, waktu }));
		} else {
			setPhoto(c.toDataURL("image/jpeg", 0.7));
		}
		streamRef.current?.getTracks().forEach(t => t.stop());
	};
	ambilRef.current = capture;

	// Loop deteksi (satu frame dalam perjalanan, ≤8x/detik, deteksi di worker). Sinyal dihaluskan
	// (benar di ≥3 dari 4 deteksi terakhir); pose cocok 700 ms → hitung mundur 3-2-1 → jepret otomatis.
	useEffect(() => {
		if (!template || !pend || photo || camError) return;
		const nKunci = 1 + template.tangan.length;
		const riwayat = Array.from({ length: nKunci }, () => []);
		let halus = Array(nKunci).fill(false), kunciLama = "";
		let raf, terakhir = 0, sibuk = false, berhenti = false, cocokSejak = 0, hitungMulai = 0, angka = null;
		const resetPose = () => {
			if (hitungMulai) { angka = null; setHitung(null); setPesanLepas(true); setTimeout(() => setPesanLepas(false), 1500); }
			cocokSejak = 0; hitungMulai = 0;
		};
		const proses = (hasil) => {
			const c = cocokkanGaya(template, hasil);
			[c.wajah, ...c.tangan].forEach((nilai, i) => {
				const r = riwayat[i]; r.push(nilai); if (r.length > 4) r.shift();
				const benar = r.filter(Boolean).length, salah = r.length - benar;
				if (benar >= 3) halus[i] = true; else if (salah >= 3) halus[i] = false;
			});
			const semua = halus.every(Boolean);
			const kunci = halus.map(Number).join("");
			if (kunci !== kunciLama) {
				kunciLama = kunci;
				setCek({ wajah: halus[0], tangan: halus.slice(1), semua });
			}
			const now = performance.now();
			if (semua) {
				if (!cocokSejak) cocokSejak = now;
				if (!hitungMulai && now - cocokSejak >= 700) hitungMulai = now;
			} else resetPose();
			if (hitungMulai) {
				const sisa = 3 - Math.floor((now - hitungMulai) / 1000);
				if (sisa <= 0) {
					berhenti = true; cancelAnimationFrame(raf);
					setHitung(null);
					suara.buka();
					ambilRef.current();
				} else if (sisa !== angka) { angka = sisa; setHitung(sisa); suara.klik(); }
			}
		};
		const loop = () => {
			raf = requestAnimationFrame(loop);
			if (document.hidden) { resetPose(); return; } // tab tersembunyi: jeda, hitung mundur dibatalkan
			if (sibuk || berhenti) return;
			const now = performance.now();
			if (now - terakhir < 120) return;
			const v = videoRef.current;
			if (!v || v.readyState < 2 || !v.videoWidth) return;
			terakhir = now; sibuk = true;
			deteksi(pend, v)
				.then((hasil) => { if (hasil && !berhenti) proses(hasil); })
				.catch((e) => {
					if (pend.mati) { berhenti = true; cancelAnimationFrame(raf); setPend(null); setPendGalat(true); }
					else console.warn("[Absensi] deteksi gagal:", e?.message);
				})
				.finally(() => { sibuk = false; });
		};
		raf = requestAnimationFrame(loop);
		return () => { berhenti = true; cancelAnimationFrame(raf); };
	}, [template, pend, photo, camError]);

	const retake = () => {
		setPhoto(null);
		setCek(null); setHitung(null);
		nyalakanKamera();
	};

	const handleSubmit = async () => {
		if (!photo || !gps || ditahan) return;
		setSubmitting(true);
		await onSubmit(type, photo, gps);
		setSubmitting(false);
	};

	const close = () => { streamRef.current?.getTracks().forEach(t => t.stop()); onClose(); };
	const isMasuk = type === "masuk";
	const akurasiBuruk = gps && gps.accuracy > AKURASI_TOLAK;
	const akurasiKurang = gps && gps.accuracy > AKURASI_KURANG;
	const ditahan = cekLokasi && akurasiBuruk;

	const syarat = template ? [
		{ ok: !!cek?.wajah, label: LABEL_WAJAH[template.wajah] },
		...template.tangan.map((t, i) => ({ ok: !!cek?.tangan?.[i], label: `${EMOJI_TANGAN[t]} ${LABEL_TANGAN[t]}` })),
	] : [];

	return (
		<motion.div
			initial={{ opacity: 0, y: 40 }}
			animate={{ opacity: 1, y: 0 }}
			exit={{ opacity: 0, y: 40 }}
			transition={{ type: "spring", stiffness: 300, damping: 28 }}
			className="fixed inset-0 z-[70] bg-black text-white overflow-hidden"
		>
			{/* Kamera / hasil foto */}
			{camError ? null : photo ? (
				<img
					src={photo}
					alt=""
					className={`absolute inset-0 w-full h-full ${template ? "object-contain" : "object-cover"}`}
					style={template ? { padding: "calc(env(safe-area-inset-top) + 4rem) 0.75rem calc(env(safe-area-inset-bottom) + 8.5rem)" } : undefined}
				/>
			) : (
				<video ref={videoRef} autoPlay playsInline muted className="absolute inset-0 w-full h-full object-cover" style={{ transform: "scaleX(-1)" }} />
			)}
			<canvas ref={canvasRef} className="hidden" />

			{/* Galat kamera */}
			{camError && (
				<div className="absolute inset-0 flex items-center justify-center px-8">
					<div className="text-center">
						<FiCamera className="h-10 w-10 mx-auto text-white/30 mb-2" />
						<p className="text-sm leading-snug text-white/70">{camError}</p>
						<button onClick={nyalakanKamera} className="mt-4 px-5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-sm font-bold cursor-pointer">
							Coba lagi
						</button>
					</div>
				</div>
			)}

			{/* Bar atas */}
			<div className="absolute top-0 inset-x-0 flex items-center justify-between gap-3 px-3 pb-8 bg-gradient-to-b from-black/70 to-transparent" style={{ paddingTop: "calc(env(safe-area-inset-top) + 0.75rem)" }}>
				<button onClick={close} aria-label="Tutup" className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer">
					<FiX className="h-5 w-5" />
				</button>
				<h3 className="font-bold text-base">{judul}</h3>
				<span className="text-xs font-semibold tabular-nums text-white/80 w-16 text-right">{jam.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</span>
			</div>

			{/* Hitung mundur & pesan pose lepas */}
			<AnimatePresence>
				{hitung != null && !photo && (
					<motion.div
						key={hitung}
						initial={{ scale: 2, opacity: 0 }}
						animate={{ scale: 1, opacity: 1 }}
						exit={{ opacity: 0 }}
						transition={{ duration: 0.35 }}
						className="absolute inset-0 flex items-center justify-center pointer-events-none"
					>
						<span className="text-[10rem] font-black leading-none drop-shadow-[0_4px_24px_rgba(0,0,0,0.6)]" style={{ color: template?.warna }}>{hitung}</span>
					</motion.div>
				)}
			</AnimatePresence>
			{pesanLepas && hitung == null && !photo && (
				<div className="absolute inset-x-0 top-1/3 flex justify-center pointer-events-none">
					<span className="px-4 py-2 rounded-full bg-black/60 text-sm font-bold">Tahan posenya!</span>
				</div>
			)}

			{/* Panel bawah */}
			<div className="absolute bottom-0 inset-x-0 px-4 pt-12 space-y-3 bg-gradient-to-t from-black/85 via-black/55 to-transparent" style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 1rem)" }}>
				{/* Tantangan gaya */}
				{template && !photo && !camError && (
					<div className="rounded-2xl bg-black/45 backdrop-blur-md border border-white/15 p-3 flex items-center gap-3 max-w-md mx-auto">
						<ContohGaya template={template} ukuran={112} />
						<div className="min-w-0 flex-1">
							<p className="text-sm font-extrabold truncate" style={{ color: template.warna }}>{template.nama}</p>
							{pendGalat ? (
								<div className="mt-1">
									<p className="text-[11px] text-white/70 leading-snug">Gagal memuat pendeteksi gaya. Periksa koneksi lalu Coba lagi</p>
									<button onClick={() => setPendUlang(n => n + 1)} className="mt-1.5 px-3 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-bold cursor-pointer">Coba lagi</button>
								</div>
							) : !pend ? (
								<div className="mt-1.5 flex items-center gap-2 text-[11px] text-white/70">
									<div className="w-3.5 h-3.5 border-2 border-white/60 border-t-transparent rounded-full animate-spin" />
									Menyiapkan pendeteksi gaya…
								</div>
							) : (
								<ul className="mt-1 space-y-0.5">
									{syarat.map((s, i) => (
										<li key={i} className={`text-xs font-semibold flex items-center gap-1.5 ${s.ok ? "text-emerald-300" : "text-white/60"}`}>
											<span>{s.ok ? "✅" : "⬜"}</span>{s.label}
										</li>
									))}
								</ul>
							)}
						</div>
					</div>
				)}

				{/* GPS */}
				<div className="max-w-md mx-auto">
					<div className={`rounded-xl px-3 py-2 backdrop-blur-md ${gpsError ? "bg-red-500/30" : akurasiKurang ? "bg-amber-500/30" : gps ? "bg-emerald-500/25" : "bg-white/10"}`}>
						<div className="flex items-center gap-2">
							<FiMapPin className={`h-3.5 w-3.5 ${gpsError ? "text-red-300" : akurasiKurang ? "text-amber-300" : gps ? "text-emerald-300" : "text-white/40"}`} />
							{gpsLoading ? (
								<div className="flex items-center gap-1.5">
									<div className="w-3 h-3 border-2 border-white/50 border-t-transparent rounded-full animate-spin" />
									<span className="text-[11px] text-white/60">Mengambil lokasi...</span>
								</div>
							) : gpsError ? (
								<span className="text-[11px] text-red-200 font-medium">{gpsError}</span>
							) : akurasiKurang ? (
								<span className="text-[11px] text-amber-200 font-bold">Lokasi belum akurat (~{Math.round(gps.accuracy)}m)</span>
							) : (
								<span className="text-[11px] text-emerald-200 font-bold">Lokasi terdeteksi (~{Math.round(gps.accuracy)}m)</span>
							)}
						</div>
						{akurasiKurang && !gpsError && (
							<p className="text-[11px] text-amber-100 mt-1.5 leading-snug">
								{akurasiBuruk
									? "HP hanya memberi lokasi perkiraan. Buka Setelan HP → Aplikasi → Chrome → Izin → Lokasi, nyalakan \"Gunakan lokasi akurat\", dan pastikan GPS aktif."
									: "Sinyal GPS lemah. Tunggu sebentar atau pindah ke tempat terbuka sampai angkanya mengecil."}
							</p>
						)}
					</div>
				</div>

				{/* Rana / Ulangi + Kirim */}
				{!camError && (
					<div className="flex justify-center items-center gap-3 max-w-md mx-auto">
						{!photo ? (
							template ? (
								<span className="px-5 py-2.5 rounded-full bg-white/15 border-2 text-sm font-bold animate-pulse" style={{ borderColor: template.warna }}>Ikuti gaya di atas</span>
							) : (
								<button onClick={capture} aria-label="Ambil foto" className="w-[72px] h-[72px] rounded-full bg-white/20 border-4 border-white flex items-center justify-center cursor-pointer active:scale-95 transition-transform">
									<div className="w-14 h-14 rounded-full bg-white" />
								</button>
							)
						) : (
							<>
								<button onClick={retake} disabled={submitting} className="px-5 py-3 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-sm font-bold cursor-pointer disabled:opacity-40">Ulangi</button>
								<button
									onClick={handleSubmit}
									disabled={!photo || !gps || ditahan || submitting}
									className={`flex-1 py-3 rounded-xl font-bold text-white text-sm flex items-center justify-center gap-2 disabled:opacity-40 cursor-pointer ${
										isMasuk ? "bg-gradient-to-r from-emerald-600 to-emerald-500" : "bg-gradient-to-r from-sky-600 to-sky-500"
									}`}
								>
									{submitting ? (
										<div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
									) : (
										<><FiCheckCircle className="h-4 w-4" /> Kirim Presensi</>
									)}
								</button>
							</>
						)}
					</div>
				)}
			</div>
		</motion.div>
	);
};

// ═══════════════════════════════════════════════════════════════
// ─── Izin Modal ───────────────────────────────────────────────
// ═══════════════════════════════════════════════════════════════
const IzinModal = ({ onClose, onSubmit, onAjukanCuti, statusAwal = "", perangkat, peringatanAlfa }) => {
	const [status, setStatus] = useState(statusAwal);
	const [mulai, setMulai] = useState("");
	const [selesai, setSelesai] = useState("");
	const [pengajuan, setPengajuan] = useState([]);
	const [surat, setSurat] = useState(null); // { nama, data }
	const [keterangan, setKeterangan] = useState("");
	const [loading, setLoading] = useState(false);

	const semuaOpts = [
		{ value: "izin", label: "Izin", icon: LuFileText, active: "bg-amber-50 border-amber-300 text-amber-600", iconActive: "text-amber-500" },
		{ value: "sakit", label: "Sakit", icon: LuHeartPulse, active: "bg-rose-50 border-rose-300 text-rose-600", iconActive: "text-rose-500" },
		{ value: "cuti", label: "Cuti", icon: LuCalendarOff, active: "bg-sky-50 border-sky-300 text-sky-600", iconActive: "text-sky-500" },
		{ value: "wfh", label: "WFH", icon: LuCircleCheckBig, active: "bg-teal-50 border-teal-300 text-teal-600", iconActive: "text-teal-500" },
		{ value: "wfa", label: "WFA", icon: LuCircleCheckBig, active: "bg-indigo-50 border-indigo-300 text-indigo-600", iconActive: "text-indigo-500" },
	];

	// Perangkat desa tidak punya WFH/WFA.
	const opts = perangkat ? semuaOpts.slice(0, 3) : semuaOpts;
	const cutiRentang = perangkat && status === "cuti"; // perangkat: cuti berupa pengajuan berentang tanggal
	const bisaSurat = perangkat && (status === "izin" || status === "sakit" || status === "cuti");

	// Tanggal lokal (bukan toISOString/UTC) agar tidak mundur sehari lewat tengah malam WIB.
	const d0 = new Date();
	const hariIni = `${d0.getFullYear()}-${String(d0.getMonth() + 1).padStart(2, "0")}-${String(d0.getDate()).padStart(2, "0")}`;
	const fmtTgl = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
	const STATUS_CUTI = {
		menunggu: ["Menunggu", "bg-amber-50 text-amber-700"],
		disetujui: ["Disetujui", "bg-emerald-50 text-emerald-700"],
		ditolak: ["Ditolak", "bg-rose-50 text-rose-700"],
	};

	useEffect(() => {
		if (!cutiRentang) return;
		api.get("/absensi-perangkat/cuti").then((res) => setPengajuan(res.data?.data || [])).catch(() => {});
	}, [cutiRentang]);

	const pilihSurat = async (e) => {
		const file = e.target.files?.[0];
		e.target.value = "";
		if (!file) return;
		try {
			setSurat({ nama: file.name, data: await bacaBerkasSurat(file) });
		} catch (err) {
			showAlert({ icon: "warning", title: "Surat Tidak Bisa Dipakai", text: err.message });
		}
	};

	const submit = async () => {
		if (!status) return;
		if (cutiRentang) {
			if (!mulai || !selesai || !keterangan.trim()) {
				showAlert({ icon: "warning", title: "Data Belum Lengkap", text: "Isi tanggal mulai, tanggal selesai, dan alasan cuti." });
				return;
			}
			if (mulai < hariIni || selesai < mulai) {
				showAlert({ icon: "warning", title: "Tanggal Tidak Valid", text: "Tanggal mulai tidak boleh sebelum hari ini dan tanggal selesai tidak boleh sebelum tanggal mulai." });
				return;
			}
			setLoading(true);
			await onAjukanCuti({ tanggal_mulai: mulai, tanggal_selesai: selesai, alasan: keterangan.trim(), surat: surat?.data });
			setLoading(false);
			return;
		}
		// WFH/WFA need keterangan
		if ((status === 'wfh' || status === 'wfa') && !keterangan.trim()) {
			showAlert({ icon: "warning", title: "Keterangan Wajib", text: `Isi keterangan untuk ${status.toUpperCase()} (misal: lokasi/alasan)` });
			return;
		}
		setLoading(true);
		await onSubmit(status, keterangan, bisaSurat ? surat?.data : undefined);
		setLoading(false);
	};

	return (
		<>
			<motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 bg-black/30 backdrop-blur-sm z-[60]" onClick={onClose} />
			{/* z-[70] + jarak bawah: bilah navigasi mengambang duduk di z-50 pada
			    bottom-4, dan lembar yang juga z-50 kalah oleh urutan DOM — tombol
			    Submit-nya tertimpa lalu kliknya tertelan bilah itu. */}
			<motion.div {...slideUp} className="fixed bottom-0 left-0 right-0 z-[70]">
				<div className="bg-white rounded-t-3xl shadow-xl" style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}>
					{/* Dibatasi 85vh lalu digulir: pada ponsel pendek yang papan
					    ketiknya terbuka, deretan pilihan + keterangan bisa mendorong
					    tombolnya keluar layar. */}
					<div className="max-w-lg mx-auto max-h-[85vh] overflow-y-auto p-5 pb-8">
						<div className="w-10 h-1 bg-slate-200 rounded-full mx-auto mb-5" />
						<h3 className="font-bold text-slate-800 mb-3">{perangkat ? "Izin / Sakit / Cuti" : "Izin / Sakit / Cuti / WFH / WFA"}</h3>
						<div className={`grid ${perangkat ? "grid-cols-3" : "grid-cols-5"} gap-1.5 mb-3`}>
							{opts.map((o) => {
								const Icon = o.icon;
								const sel = status === o.value;
								return (
									<button
										key={o.value}
										onClick={() => setStatus(o.value)}
										className={`p-3 rounded-xl border-2 text-center transition-all cursor-pointer ${
											sel ? o.active : "border-slate-100 bg-slate-50 text-slate-400"
										}`}
									>
										<Icon className={`h-5 w-5 mx-auto mb-0.5 ${sel ? o.iconActive : "text-slate-300"}`} />
										<span className="text-xs font-bold">{o.label}</span>
									</button>
								);
							})}
						</div>
						{cutiRentang && (
							<div className="mb-3">
								<div className="grid grid-cols-2 gap-2 mb-2">
									<label className="text-xs font-medium text-slate-500">Dari tanggal
										<input type="date" value={mulai} min={hariIni}
											onChange={(e) => { setMulai(e.target.value); if (selesai && selesai < e.target.value) setSelesai(e.target.value); }}
											className="mt-1 w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-700 focus:border-slate-900 focus:outline-none" />
									</label>
									<label className="text-xs font-medium text-slate-500">Sampai tanggal
										<input type="date" value={selesai} min={mulai || hariIni} onChange={(e) => setSelesai(e.target.value)}
											className="mt-1 w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-700 focus:border-slate-900 focus:outline-none" />
									</label>
								</div>
								<p className="text-[11px] text-slate-400">Cuti menunggu persetujuan operator desa. Sampai disetujui, tetap lakukan presensi seperti biasa. Sabtu, Minggu, dan tanggal merah tidak dihitung.</p>
							</div>
						)}
						<textarea
							value={keterangan} onChange={(e) => setKeterangan(e.target.value)}
							placeholder={cutiRentang ? "Alasan cuti (wajib)..." : "Keterangan (opsional)..."} rows={2}
							className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-700 placeholder-slate-300 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10 resize-none mb-4"
						/>
						{bisaSurat && (
							<div className="mb-4">
								<label className="flex items-center gap-2 px-4 py-3 bg-slate-50 border border-dashed border-slate-300 rounded-xl text-sm text-slate-500 cursor-pointer">
									<FiPaperclip className="h-4 w-4 flex-shrink-0" />
									<span className="truncate flex-1">{surat ? surat.nama : "Lampirkan surat (foto/PDF, opsional)"}</span>
									<input type="file" accept="image/*,application/pdf" className="hidden" onChange={pilihSurat} />
									{surat && (
										<button type="button" aria-label="Hapus surat" onClick={(e) => { e.preventDefault(); setSurat(null); }} className="p-1 rounded-full text-slate-400 hover:bg-slate-200 cursor-pointer">
											<FiX className="h-3.5 w-3.5" />
										</button>
									)}
								</label>
								{peringatanAlfa && !surat && status !== "cuti" && (
									<div className="mt-2 bg-gradient-to-r from-amber-50 to-red-50 border border-red-200 rounded-xl p-2.5 flex items-start gap-2">
										<FiAlertCircle className="h-3.5 w-3.5 text-red-500 flex-shrink-0 mt-0.5" />
										<p className="text-[11px] text-red-700 font-medium">Hari ini akan tercatat ALFA karena sudah lebih dari 2 hari kerja berturut-turut izin/sakit tanpa surat. Lampirkan surat untuk menghindarinya.</p>
									</div>
								)}
							</div>
						)}
						{cutiRentang && pengajuan.length > 0 && (
							<div className="mb-4">
								<p className="text-xs font-bold text-slate-500 mb-2">Pengajuan cuti saya</p>
								<ul className="space-y-1.5 max-h-40 overflow-y-auto">
									{pengajuan.map((p) => {
										const [label, warna] = STATUS_CUTI[p.status] || STATUS_CUTI.menunggu;
										return (
											<li key={p.id} className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
												<div className="flex items-center justify-between gap-2">
													<span className="text-xs font-semibold text-slate-700">
														{p.tanggal_mulai === p.tanggal_selesai ? fmtTgl(p.tanggal_mulai) : `${fmtTgl(p.tanggal_mulai)} – ${fmtTgl(p.tanggal_selesai)}`}
														<span className="font-normal text-slate-400"> · {p.hari_kerja} hari kerja</span>
													</span>
													<span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${warna}`}>{label}</span>
												</div>
												{p.status === "ditolak" && p.alasan_tolak && <p className="text-[11px] text-rose-600 mt-1">{p.alasan_tolak}</p>}
											</li>
										);
									})}
								</ul>
							</div>
						)}
						<div className="flex gap-2">
							<button onClick={onClose} className="flex-1 py-3 bg-slate-50 text-slate-500 rounded-xl font-bold text-sm active:bg-slate-100 cursor-pointer">Batal</button>
							<button
								onClick={submit} disabled={!status || loading}
								className="flex-1 py-3 bg-slate-900 text-white rounded-xl font-bold text-sm disabled:opacity-40 flex items-center justify-center gap-2 active:bg-slate-800 cursor-pointer"
							>
								{loading ? <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> : "Submit"}
							</button>
						</div>
					</div>
				</div>
			</motion.div>
		</>
	);
};

export default AbsensiPage;
