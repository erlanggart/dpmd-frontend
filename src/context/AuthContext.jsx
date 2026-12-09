// src/context/AuthContext.jsx
import React, { createContext, useContext, useState, useEffect, useRef } from "react";
import { clearAllSessionData, backupSessionToIndexedDB, restoreSessionFromIndexedDB, performFullLogout, clearLogoutFlag, clearApiResponseCache } from "../utils/sessionPersistence";
import { resetDesaPermissionRefresh } from "../hooks/useDesaPermissions";
import { resetKecamatanPermissionRefresh } from "../hooks/useKecamatanPermissions";
import { setTokenMemori } from "../utils/tokenSesi";
import { resetSegarkanProfilPegawai } from "../hooks/useSegarkanProfilPegawai";

// 1. Membuat Context
const AuthContext = createContext(null);

// Session configuration - NO EXPIRY!
const SESSION_CONFIG = {
	ACTIVITY_CHECK_INTERVAL: 5 * 60 * 1000, // Check every 5 minutes (just for tracking, no expiry)
};

// Helper function to save session
// ASYNC to wait for IndexedDB backup to complete
// NO EXPIRY - session lasts forever until manual logout
const saveSession = async (user, token) => {
	const sessionData = {
		user,
		token,
		lastActivity: Date.now(),
		// NO expiresAt - session never expires!
	};
	
	console.log('[Auth] 💾 Saving PERMANENT session (no expiry)...');
	localStorage.setItem("authSession", JSON.stringify(sessionData));
	localStorage.setItem("user", JSON.stringify(user));
	localStorage.setItem("expressToken", token);
	
	// WAIT for IndexedDB backup to complete before returning
	console.log('[Auth] 💾 Backing up to IndexedDB...');
	const success = await backupSessionToIndexedDB();
	if (success) {
		console.log('[Auth] ✅ Session saved and BACKED UP to IndexedDB (PERMANENT)');
	} else {
		console.log('[Auth] ⚠️ Session saved but IndexedDB backup failed');
	}
	
	return success;
};

// Helper function to load session
// NO EXPIRY CHECK - session is valid forever until logout
const loadSession = () => {
	try {
		const sessionStr = localStorage.getItem("authSession");
		if (!sessionStr) {
			// Fallback to old storage format
			const user = localStorage.getItem("user");
			const token = localStorage.getItem("expressToken");
			if (user && token) {
				return {
					user: JSON.parse(user),
					token,
					lastActivity: Date.now(),
					// NO expiresAt
				};
			}
			return null;
		}
		
		const session = JSON.parse(sessionStr);
		
		// NO EXPIRY CHECK - session is always valid!
		// Just update last activity timestamp
		session.lastActivity = Date.now();
		localStorage.setItem("authSession", JSON.stringify(session));
		
		// console.log('[Auth] ✅ Session loaded (no expiry check)');
		return session;
	} catch (error) {
		console.error('[Auth] Error loading session:', error);
		return null;
	}
};

// Helper function to clear session
const clearSession = () => {
	localStorage.removeItem("authSession");
	localStorage.removeItem("user");
	localStorage.removeItem("expressToken");
};

// Helper function to update activity timestamp
const updateActivity = () => {
	try {
		const sessionStr = localStorage.getItem("authSession");
		if (sessionStr) {
			const session = JSON.parse(sessionStr);
			session.lastActivity = Date.now();
			// NO expiry extension - session is permanent!
			
			localStorage.setItem("authSession", JSON.stringify(session));
			
			// Backup to IndexedDB after activity update
			backupSessionToIndexedDB();
		}
	} catch (error) {
		console.error('[Auth] Error updating activity:', error);
	}
};

// 2. Membuat Provider (Penyedia Data)
export const AuthProvider = ({ children }) => {
	// NEW STRATEGY: Start with null, then check both localStorage and IndexedDB
	const [user, setUser] = useState(null);
	const [expressToken, setExpressToken] = useState(null);
	const [isCheckingSession, setIsCheckingSession] = useState(true);
	// Disalin saat render (bukan di efek) supaya layout anak yang dirender pada
	// putaran yang sama sudah melihat token ini lewat ambilToken().
	setTokenMemori(expressToken);

	// PROACTIVE SESSION CHECK - Runs once on mount
	// Use ref to ensure this only runs once
	const sessionCheckedRef = useRef(false);

	useEffect(() => {
		if (sessionCheckedRef.current) return; // Prevent duplicate execution
		sessionCheckedRef.current = true;

		async function checkAndRestoreSession() {
			// console.log('[Auth] 🔍 Checking for existing session...');
			
			try {
				// Step 1: Check localStorage first
				let session = loadSession();
				
				if (session) {
					// console.log('[Auth] ✅ Session found in localStorage');
					setUser(session.user);
					setExpressToken(session.token);
					setIsCheckingSession(false);
					return;
				}
				
				console.log('[Auth] 📦 localStorage empty, checking IndexedDB...');
				
				// Step 2: Try to restore from IndexedDB
				const restored = await restoreSessionFromIndexedDB();
				
				if (restored) {
					// Step 3: After restore, load from localStorage again
					session = loadSession();
					
					if (session) {
						console.log('[Auth] ✅ Session restored from IndexedDB and loaded to state');
						setUser(session.user);
						setExpressToken(session.token);
					} else {
						console.log('[Auth] ⚠️ Restore successful but session invalid/expired');
					}
				} else {
					console.log('[Auth] ℹ️ No session to restore from IndexedDB');
				}
			} catch (error) {
				console.error('[Auth] ❌ Error checking session:', error);
			} finally {
				setIsCheckingSession(false);
				// console.log('[Auth] ✅ Session check complete');
			}
		}
		
		checkAndRestoreSession();
	}, []); // Run only once on mount

	// Ikuti token yang diperpanjang server (lihat utils/tokenRenewal.js). Tanpa
	// ini, state di sini memegang token lama sampai halaman dimuat ulang — dan
	// token lama itu mati beberapa hari kemudian, sementara yang di localStorage
	// sudah segar. Event yang sama juga dipancarkan saat sesi berubah di tab lain.
	useEffect(() => {
		const ikutiTokenBaru = (event) => {
			const tokenBaru = event.detail?.token;
			if (tokenBaru) setExpressToken(tokenBaru);
		};

		window.addEventListener('sessionUpdated', ikutiTokenBaru);
		return () => window.removeEventListener('sessionUpdated', ikutiTokenBaru);
	}, []);

	// Logout bisa dimulai dari mana saja (layout memanggil performFullLogout
	// langsung). performFullLogout memancarkan "sesiBerakhir" sebelum menunggu
	// apa pun; sesi di memori dikosongkan saat itu juga supaya rute "/" dan
	// layout sepakat bahwa user sudah keluar.
	useEffect(() => {
		const kosongkan = () => {
			setTokenMemori(null);
			setUser(null);
			setExpressToken(null);
		};
		window.addEventListener('sesiBerakhir', kosongkan);
		return () => window.removeEventListener('sesiBerakhir', kosongkan);
	}, []);

	// Activity monitoring - just for tracking, NO EXPIRY CHECK
	// BACKUP on EVERY user interaction for maximum reliability
	useEffect(() => {
		if (!user || !expressToken) return;

		// Update activity on user interaction (no backup, just activity update)
		const updateOnActivity = () => {
			updateActivity();
			// Backup is handled by periodic interval only
		};

		// Listen to user activity events
		const events = ['mousedown', 'keydown', 'scroll', 'touchstart'];
		events.forEach(event => {
			window.addEventListener(event, updateOnActivity, { passive: true });
		});

		// Periodic backup (every 5 minutes - reduced from 30 seconds)
		const backupInterval = setInterval(() => {
			backupSessionToIndexedDB();
		}, 5 * 60 * 1000); // 5 minutes

		return () => {
			events.forEach(event => {
				window.removeEventListener(event, updateOnActivity);
			});
			clearInterval(backupInterval);
		};
	}, [user, expressToken]);

	// Update activity on visibility change (when user returns to app)
	// This serves as a fallback to check session when app becomes visible again
	useEffect(() => {
		if (!user || !expressToken) return; // Only run if logged in
		
		const handleVisibilityChange = async () => {
			if (document.visibilityState !== 'visible') return;

			console.log('[Auth] 👁️ App became visible, verifying session...');

			// Check localStorage first
			let session = loadSession();

			if (session) {
				updateActivity();
				console.log('[Auth] ✅ Session verified, activity updated');
				return;
			}

			// localStorage kosong — coba pulihkan dari IndexedDB.
			console.log('[Auth] 📦 Session missing, attempting restore from IndexedDB...');
			const restored = await restoreSessionFromIndexedDB();

			if (restored) {
				session = loadSession();
				if (session) {
					setUser(session.user);
					setExpressToken(session.token);
					console.log('[Auth] ✅ Session restored on visibility change');
					return;
				}
			}

			// Kedua penyimpanan kosong. DULU di sini user langsung dikeluarkan — dan
			// itulah yang membuat PWA terasa "keluar sendiri": browser boleh membuang
			// localStorage kapan saja saat ruang menipis, tanpa user melakukan apa pun.
			// Sekarang sesi yang masih dipegang di memori dipakai untuk menulis ulang
			// penyimpanan, jadi aplikasi berperilaku seperti aplikasi mobile: sekali
			// masuk, tetap masuk sampai user sendiri menekan keluar.
			console.warn('[Auth] ⚠️ Penyimpanan sesi terhapus browser — menulis ulang dari memori');
			if (user && expressToken) {
				localStorage.setItem('user', JSON.stringify(user));
				localStorage.setItem('expressToken', expressToken);
				localStorage.setItem(
					'authSession',
					JSON.stringify({ user, token: expressToken, lastActivity: Date.now() }),
				);
				backupSessionToIndexedDB();
			}
		};

		document.addEventListener('visibilitychange', handleVisibilityChange);
		return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
	}, [user, expressToken]);

	// Fungsi untuk menyimpan data saat login (Express-only)
	// ASYNC to wait for session backup to complete
	// NO EXPIRY - session is permanent until manual logout
	const login = async (userData, _deprecated = null, expressAuthToken = null) => {
		console.log('[Auth] 🔐 Logging in user...');

		// Tanda logout hanya dibersihkan saat sesi dipulihkan dari IndexedDB, dan
		// pemulihan itu cuma jalan kalau localStorage kosong. Logout yang tidak
		// diikuti pemuatan ulang halaman karenanya meninggalkan tanda menyala
		// sampai entah kapan — dan sesi baru ini akan ditolak dipulihkan nanti.
		clearLogoutFlag();

		// Cache response /api milik akun sebelumnya di perangkat yang sama tidak
		// boleh terbawa ke sesi ini: kuncinya hanya URL, sehingga profil akun lama
		// bisa tersaji sebagai profil akun ini.
		clearApiResponseCache();

		// Set state first for immediate UI update
		setUser(userData);
		setExpressToken(expressAuthToken);

		// WAIT for session to be saved AND backed up to IndexedDB
		const backed = await saveSession(userData, expressAuthToken);
		
		if (backed) {
			console.log('[Auth] ✅ User logged in successfully, session backed up (PERMANENT - no expiry)');
			
			// EXTRA DELAY to ensure IndexedDB transaction fully committed
			await new Promise(resolve => setTimeout(resolve, 500));
			console.log('[Auth] 🔒 Backup guaranteed committed');
			
			// FORCE another backup as safety measure
			await backupSessionToIndexedDB();
			console.log('[Auth] 🔒 Safety backup completed');
		} else {
			console.log('[Auth] ⚠️ User logged in but backup failed - session may not persist!');
		}
	};

	// Memperbarui sebagian data user (mis. setelah ganti password default) +
	// menyimpannya kembali ke sesi agar tetap konsisten setelah refresh.
	const updateUser = (partial) => {
		setUser((prev) => {
			const next = { ...(prev || {}), ...partial };
			try {
				const sessionStr = localStorage.getItem("authSession");
				if (sessionStr) {
					const session = JSON.parse(sessionStr);
					session.user = next;
					localStorage.setItem("authSession", JSON.stringify(session));
				}
				localStorage.setItem("user", JSON.stringify(next));
				backupSessionToIndexedDB();
			} catch (err) {
				console.error('[Auth] Error updating user:', err);
			}
			return next;
		});
	};

	// Fungsi untuk menghapus data saat logout
	const logout = async () => {
		// Use performFullLogout to clear everything including IndexedDB + set logout flag
		// performFullLogout langsung mengosongkan state lewat event "sesiBerakhir".
		await performFullLogout();
		resetDesaPermissionRefresh();
		resetKecamatanPermissionRefresh();
		resetSegarkanProfilPegawai();
		console.log('[Auth] User logged out, all session data cleared');
	};

	// Role helper functions
	// Memeriksa apakah user adalah superadmin
	const isSuperAdmin = () => {
		return user?.role === "superadmin";
	};

	// Bendahara hanya dihitung staf bidang PMD bila ditempatkan di bidang
	// Pemberdayaan Masyarakat (bidang_id = 5)
	const isBendaharaPMD = () => {
		return user?.role === "bendahara" && user?.bidang_id === 5;
	};

	// Memeriksa apakah user adalah admin bidang pemberdayaan masyarakat
	// (kepala_bidang, pegawai, atau bendahara dengan bidang_id === 5)
	const isAdminBidangPMD = () => {
		if (!user) return false;

		// Bidang Pemberdayaan Masyarakat memiliki bidang_id = 5
		const isPMDBidang = user.bidang_id === 5;

		return (
			(user.role === "kepala_bidang" && isPMDBidang) ||
			(user.role === "pegawai" && isPMDBidang) ||
			isBendaharaPMD()
		);
	};

	// Memeriksa apakah user adalah user desa
	const isUserDesa = () => {
		return user?.role === "desa";
	};

	// Memeriksa apakah user adalah kecamatan
	const isKecamatan = () => {
		return user?.role === "kecamatan";
	};

	// Memeriksa apakah user memiliki akses admin untuk kelembagaan
	// (superadmin, admin bidang PMD, atau internal DPMD staff lainnya)
	const isKelembagaanAdmin = () => {
		if (!user) return false;
		const nonAdminRoles = ['desa', 'admin_desa', 'kecamatan', 'dinas_terkait', 'verifikator_dinas', 'bpjs', 'tenaga_ahli', 'sekda', 'perangkat_desa'];
		return !nonAdminRoles.includes(user.role);
	};

	// Memeriksa apakah user dapat memverifikasi kelembagaan & pengurus
	// (superadmin, admin bidang PMD, atau kecamatan)
	const canVerifyKelembagaan = () => {
		return isSuperAdmin() || isAdminBidangPMD() || isKecamatan();
	};

	// Memeriksa apakah user dapat mengelola kelembagaan
	// (superadmin, admin bidang PMD, atau user desa)
	const canManageKelembagaan = () => {
		return isSuperAdmin() || isAdminBidangPMD() || isUserDesa();
	};

	// Staf bidang PMD yang boleh menyunting data lembaga & pengurus —
	// tidak terikat kunci "sudah terverifikasi" seperti akun desa.
	const canEditKelembagaan = () => {
		return isSuperAdmin() || isAdminBidangPMD();
	};

	// Nilai yang akan dibagikan ke semua komponen
	const value = {
		user,
		token: expressToken, // Alias for compatibility
		expressToken,
		login,
		logout,
		updateUser, // Update sebagian data user + persist (mis. must_change_password)
		updateActivity, // Expose for manual updates if needed
		isCheckingSession, // Expose loading state
		// Role helpers
		isSuperAdmin,
		isAdminBidangPMD,
		isBendaharaPMD,
		isUserDesa,
		isKecamatan,
		isKelembagaanAdmin,
		canVerifyKelembagaan,
		canManageKelembagaan,
		canEditKelembagaan,
	};

	return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

// 3. Membuat Custom Hook (useAuth)
// Ini adalah "jalan pintas" untuk menggunakan context
export const useAuth = () => {
	return useContext(AuthContext);
};
