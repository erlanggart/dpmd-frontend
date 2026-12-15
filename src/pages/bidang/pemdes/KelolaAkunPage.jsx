// src/pages/bidang/pemdes/KelolaAkunPage.jsx
// Satu halaman "Kelola Akun" Bidang Pemdes: akun presensi perangkat desa dan
// akun operator desa. Tab operator memakai ulang ManajemenAkunDesaPage.
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import Swal from 'sweetalert2';
import toast from 'react-hot-toast';
import {
	KeyRound, Smartphone, UserCog, Info, Copy, Check, ChevronDown, Search, AlertTriangle,
	RefreshCw, ShieldCheck, ShieldOff, TabletSmartphone, Power, LockKeyhole, History,
} from 'lucide-react';
import api from '../../../api';
import escapeHtml from '../../../utils/escapeHtml';
import { bidangBySlug } from '../../../constants/bidang';
import { BidangHeader, TabBar, PanelMemuat, LogAktivitas } from '../../../components/bidang/BidangUI';

const ManajemenAkunDesaPage = lazy(() => import('../ManajemenAkunDesaPage'));

const AKSEN = bidangBySlug('pemdes').accent;
const PEGAS = { type: 'spring', stiffness: 420, damping: 32, mass: 0.8 };

const TABS = [
	{ id: 'perangkat', label: 'Akun Perangkat Desa', icon: Smartphone },
	{ id: 'operator', label: 'Akun Operator Desa', icon: UserCog },
	{ id: 'log', label: 'Log Aktivitas Operator', icon: History },
];

const OPSI_SUMBER = [
	{ value: '', label: 'Semua modul' },
	{ value: 'aparatur', label: 'Aparatur Desa' },
	{ value: 'profil_desa', label: 'Profil Desa' },
	{ value: 'produk_hukum', label: 'Produk Hukum' },
];

const pesanError = (error, cadangan) => error?.response?.data?.message || error?.message || cadangan;

const teksPetunjuk = (nipd) =>
	`Cara masuk Presensi Perangkat Desa:\n1. Buka ${window.location.origin}/login\n2. Isi NIPD Anda dan sandi awal: perangkatdesa\n3. Ganti sandi, lalu pasang Google Authenticator sesuai petunjuk di layar.` +
	(nipd ? `\n\nNIPD Anda: ${nipd}` : '');

const salin = async (teks, pesanSukses) => {
	try {
		await navigator.clipboard.writeText(teks);
		toast.success(pesanSukses);
	} catch {
		toast.error('Gagal menyalin');
	}
};

/** "baru saja", "x menit lalu", ... lalu tanggal. */
const waktuRelatif = (nilai) => {
	if (!nilai) return null;
	const t = new Date(nilai);
	if (Number.isNaN(t.getTime())) return null;
	const detik = Math.max(0, (Date.now() - t.getTime()) / 1000);
	if (detik < 60) return 'baru saja';
	if (detik < 3600) return `${Math.floor(detik / 60)} menit lalu`;
	if (detik < 86400) return `${Math.floor(detik / 3600)} jam lalu`;
	if (detik < 30 * 86400) return `${Math.floor(detik / 86400)} hari lalu`;
	return t.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
};

const inisial = (nama = '') =>
	nama.trim().split(/\s+/).slice(0, 2).map((k) => k[0]?.toUpperCase() || '').join('') || '?';

const LENCANA = {
	belum_aktivasi: { teks: 'Belum pernah login', kelas: 'bg-amber-50 text-amber-700 ring-amber-200' },
	belum_2fa: { teks: 'Belum pasang 2FA', kelas: 'bg-orange-50 text-orange-700 ring-orange-200' },
	aktif: { teks: 'Aktif', kelas: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
	nonaktif: { teks: 'Nonaktif', kelas: 'bg-rose-50 text-rose-700 ring-rose-200' },
};

const CHIP = [
	{ id: 'semua', label: 'Semua', kunci: 'total', aktif: 'bg-slate-900 text-white ring-slate-900', diam: 'bg-white text-slate-700 ring-slate-200 hover:bg-slate-50' },
	{ id: 'belum_aktivasi', label: 'Belum aktivasi', kunci: 'belum_aktivasi', aktif: 'bg-amber-500 text-white ring-amber-500', diam: 'bg-amber-50 text-amber-700 ring-amber-200 hover:bg-amber-100' },
	{ id: 'belum_2fa', label: 'Belum pasang 2FA', kunci: 'belum_2fa', aktif: 'bg-orange-500 text-white ring-orange-500', diam: 'bg-orange-50 text-orange-700 ring-orange-200 hover:bg-orange-100' },
	{ id: 'aktif', label: 'Aktif', kunci: 'aktif', aktif: 'bg-emerald-600 text-white ring-emerald-600', diam: 'bg-emerald-50 text-emerald-700 ring-emerald-200 hover:bg-emerald-100' },
	{ id: 'nonaktif', label: 'Nonaktif', kunci: 'nonaktif', aktif: 'bg-rose-600 text-white ring-rose-600', diam: 'bg-rose-50 text-rose-700 ring-rose-200 hover:bg-rose-100' },
];

const selectKelas =
	'w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 focus:border-slate-900 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400';

/** Menu "Kelola": tarik-turun, tertutup saat klik di luar atau Escape. */
const MenuKelola = ({ perangkat, onAksi }) => {
	const [buka, setBuka] = useState(false);
	const ref = useRef(null);

	useEffect(() => {
		if (!buka) return undefined;
		const tutupLuar = (e) => { if (ref.current && !ref.current.contains(e.target)) setBuka(false); };
		const tutupEsc = (e) => { if (e.key === 'Escape') setBuka(false); };
		document.addEventListener('mousedown', tutupLuar);
		document.addEventListener('keydown', tutupEsc);
		return () => {
			document.removeEventListener('mousedown', tutupLuar);
			document.removeEventListener('keydown', tutupEsc);
		};
	}, [buka]);

	const aktif = perangkat.akun.is_active;
	const pilihan = [
		{ id: 'sandi', ikon: LockKeyhole, judul: 'Lupa kata sandi', ket: 'Sandi kembali ke perangkatdesa' },
		{ id: 'hp', ikon: TabletSmartphone, judul: 'Ganti atau kehilangan HP', ket: 'Lepas HP & pasang ulang Google Authenticator' },
		{ id: 'semua', ikon: RefreshCw, judul: 'Reset semuanya', ket: 'Sandi, HP, dan 2FA' },
		{ id: 'status', ikon: Power, judul: aktif ? 'Nonaktifkan akun' : 'Aktifkan akun', ket: null, bahaya: aktif },
	];

	return (
		<div ref={ref} className="relative">
			<button
				type="button"
				onClick={() => setBuka((b) => !b)}
				aria-haspopup="menu"
				aria-expanded={buka}
				className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-slate-700"
			>
				Kelola
				<ChevronDown className={`h-3.5 w-3.5 transition-transform ${buka ? 'rotate-180' : ''}`} />
			</button>
			{buka && (
				<div
					role="menu"
					className="absolute right-0 top-full z-20 mt-1.5 w-72 max-w-[calc(100vw-3rem)] overflow-hidden rounded-xl border border-slate-200 bg-white p-1 shadow-lg"
				>
					{pilihan.map((p) => {
						const Ikon = p.ikon;
						return (
							<button
								key={p.id}
								type="button"
								role="menuitem"
								onClick={() => { setBuka(false); onAksi(perangkat, p.id); }}
								className={`flex w-full items-start gap-2.5 rounded-lg px-3 py-2 text-left transition-colors ${p.bahaya ? 'hover:bg-rose-50' : 'hover:bg-slate-50'}`}
							>
								<Ikon className={`mt-0.5 h-4 w-4 shrink-0 ${p.bahaya ? 'text-rose-500' : 'text-slate-400'}`} />
								<span className="min-w-0">
									<span className={`block text-[13px] font-semibold ${p.bahaya ? 'text-rose-600' : 'text-slate-800'}`}>{p.judul}</span>
									{p.ket && <span className="block text-[11.5px] leading-snug text-slate-500">{p.ket}</span>}
								</span>
							</button>
						);
					})}
				</div>
			)}
		</div>
	);
};

const KartuPerangkat = ({ perangkat, urutan, kurangiGerak, onAksi }) => {
	const { akun } = perangkat;
	const lencana = LENCANA[perangkat.status] || LENCANA.aktif;
	const terakhir = akun ? waktuRelatif(akun.terakhir_aktif) : null;

	return (
		<motion.article
			initial={kurangiGerak ? false : { opacity: 0, y: 14 }}
			animate={{ opacity: 1, y: 0, transition: { ...PEGAS, delay: kurangiGerak ? 0 : Math.min(urutan, 12) * 0.03 } }}
			className={`flex flex-col gap-3 rounded-2xl border p-4 transition-[border-color,box-shadow] duration-200 hover:shadow-[0_10px_30px_-14px_rgba(15,23,42,0.22)] sm:flex-row sm:items-center ${
				perangkat.status === 'nonaktif' ? 'border-dashed border-slate-300 bg-slate-50/70' : 'border-slate-200/90 bg-white hover:border-slate-300'
			}`}
		>
			<div className="flex min-w-0 flex-1 items-start gap-3">
				<span
					aria-hidden
					className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold"
					style={{ backgroundColor: `${AKSEN}1a`, color: AKSEN }}
				>
					{inisial(perangkat.nama)}
				</span>
				<div className="min-w-0 flex-1">
					<div className="flex flex-wrap items-center gap-x-2 gap-y-1">
						<h3 className="truncate text-[15px] font-semibold leading-tight text-slate-900" title={perangkat.nama}>{perangkat.nama}</h3>
						<span className={`shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-semibold ring-1 ring-inset ${lencana.kelas}`}>{lencana.teks}</span>
					</div>
					<p className="mt-1 truncate text-[12.5px] text-slate-500">{perangkat.jabatan || '-'}</p>
					<div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-slate-500">
						<span className="inline-flex items-center gap-1">
							NIPD
							<span className="font-mono text-slate-700">{perangkat.nipd || '-'}</span>
							{perangkat.nipd && (
								<button
									type="button"
									onClick={() => salin(perangkat.nipd, 'NIPD disalin')}
									title="Salin NIPD"
									aria-label="Salin NIPD"
									className="rounded p-0.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
								>
									<Copy className="h-3 w-3" />
								</button>
							)}
						</span>
						{akun ? (
							<>
								<span className={`inline-flex items-center gap-1 ${akun.hp_terdaftar ? 'text-slate-600' : 'text-slate-400'}`}>
									<Smartphone className="h-3 w-3" />
									{akun.hp_terdaftar ? 'HP terdaftar' : 'HP belum'}
								</span>
								<span className={`inline-flex items-center gap-1 ${akun.dua_langkah_aktif ? 'text-emerald-600' : 'text-slate-400'}`}>
									{akun.dua_langkah_aktif ? <ShieldCheck className="h-3 w-3" /> : <ShieldOff className="h-3 w-3" />}
									{akun.dua_langkah_aktif ? '2FA aktif' : '2FA belum'}
								</span>
								<span>{terakhir ? `Terakhir aktif ${terakhir}` : 'Belum pernah aktif'}</span>
							</>
						) : null}
					</div>
				</div>
			</div>
			<div className="flex shrink-0 justify-end sm:justify-start">
				{akun ? (
					<MenuKelola perangkat={perangkat} onAksi={onAksi} />
				) : (
					<button
						type="button"
						onClick={() => salin(teksPetunjuk(perangkat.nipd), 'Petunjuk login disalin')}
						className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-[13px] font-semibold text-slate-700 transition-colors hover:bg-slate-50"
					>
						<Copy className="h-3.5 w-3.5" />
						Salin petunjuk
					</button>
				)}
			</div>
		</motion.article>
	);
};

const KerangkaKartu = () => (
	<div className="space-y-3" aria-hidden>
		{[0, 1, 2, 3].map((i) => (
			<div key={i} className="flex animate-pulse items-center gap-3 rounded-2xl border border-slate-200/90 bg-white p-4">
				<div className="h-11 w-11 rounded-full bg-slate-100" />
				<div className="flex-1 space-y-2">
					<div className="h-3.5 w-1/3 rounded bg-slate-100" />
					<div className="h-3 w-1/2 rounded bg-slate-100" />
				</div>
				<div className="h-9 w-20 rounded-xl bg-slate-100" />
			</div>
		))}
	</div>
);

// Teks akibat tiap aksi, ditulis dengan kalimat awam.
const rencanaAksi = (perangkat, aksi) => {
	const nama = `<b>${escapeHtml(perangkat.nama)}</b>`;
	switch (aksi) {
		case 'sandi':
			return { judul: 'Reset kata sandi?', html: `${nama} akan masuk dengan sandi awal <b>perangkatdesa</b> dan wajib menggantinya saat login berikutnya. HP dan 2FA tidak berubah.`, tombol: 'Ya, reset sandi', warna: '#0f766e', bagian: ['sandi'] };
		case 'hp':
			return { judul: 'Ganti atau lepas HP?', html: `HP lama ${nama} dilepas dan 2FA direset. Saat login berikutnya ia memasang ulang Google Authenticator di HP barunya. Sandi tidak berubah.`, tombol: 'Ya, lepas HP', warna: '#0f766e', bagian: ['hp', '2fa'] };
		case 'semua':
			return { judul: 'Reset semuanya?', html: `Sandi ${nama} kembali ke <b>perangkatdesa</b>, HP dilepas, dan 2FA direset. Ia mengulang dari awal seperti login pertama.`, tombol: 'Ya, reset semuanya', warna: '#dc2626', bagian: ['sandi', 'hp', '2fa'] };
		default: {
			const jadiAktif = !perangkat.akun.is_active;
			return {
				judul: jadiAktif ? 'Aktifkan akun ini?' : 'Nonaktifkan akun ini?',
				html: jadiAktif ? `${nama} bisa masuk aplikasi presensi lagi.` : `${nama} tidak bisa masuk aplikasi presensi sampai akunnya diaktifkan lagi.`,
				tombol: jadiAktif ? 'Ya, aktifkan' : 'Ya, nonaktifkan',
				warna: jadiAktif ? '#059669' : '#dc2626',
				status: jadiAktif,
			};
		}
	}
};

const AkunPerangkatPanel = () => {
	const kurangiGerak = useReducedMotion();
	const [kecamatans, setKecamatans] = useState([]);
	const [desas, setDesas] = useState([]);
	const [kecamatanId, setKecamatanId] = useState('');
	const [desaId, setDesaId] = useState('');
	const [cari, setCari] = useState('');
	const [kataKunci, setKataKunci] = useState('');
	const [saring, setSaring] = useState('semua');
	const [hasil, setHasil] = useState(null);
	const [memuat, setMemuat] = useState(false);
	const [galat, setGalat] = useState('');

	useEffect(() => {
		api.get('/kecamatans').then((r) => setKecamatans(r.data?.data || [])).catch(() => {});
		api.get('/desas', { params: { include_kelurahan: 1 } }).then((r) => setDesas(r.data?.data || [])).catch(() => {});
	}, []);

	// Debounce kata kunci 400 ms.
	useEffect(() => {
		const t = setTimeout(() => setKataKunci(cari.trim()), 400);
		return () => clearTimeout(t);
	}, [cari]);

	const desaKecamatan = useMemo(
		() => desas.filter((d) => String(d.kecamatan_id) === String(kecamatanId)),
		[desas, kecamatanId],
	);

	// Tanpa kecamatan/kata kunci server hanya mengirim yang sudah punya akun.
	const tanpaFilter = !kecamatanId && kataKunci.length < 3;

	const muat = useCallback(async () => {
		setMemuat(true);
		setGalat('');
		try {
			const params = {};
			if (kecamatanId) params.kecamatan_id = kecamatanId;
			if (desaId) params.desa_id = desaId;
			if (kataKunci.length >= 3) params.q = kataKunci;
			const res = await api.get('/pemdes/akun-perangkat', { params });
			setHasil(res.data);
		} catch (error) {
			setGalat(pesanError(error, 'Gagal memuat akun perangkat desa.'));
		} finally {
			setMemuat(false);
		}
	}, [kecamatanId, desaId, kataKunci]);

	useEffect(() => { muat(); }, [muat]);

	const jalankanAksi = async (perangkat, aksi) => {
		const rencana = rencanaAksi(perangkat, aksi);
		const konfirmasi = await Swal.fire({
			icon: 'warning',
			title: rencana.judul,
			html: rencana.html,
			showCancelButton: true,
			confirmButtonText: rencana.tombol,
			cancelButtonText: 'Batal',
			confirmButtonColor: rencana.warna,
		});
		if (!konfirmasi.isConfirmed) return;
		try {
			const dasar = `/pemdes/akun-perangkat/${perangkat.akun.id}`;
			const res = rencana.bagian
				? await api.post(`${dasar}/reset`, { bagian: rencana.bagian })
				: await api.patch(`${dasar}/status`, { is_active: rencana.status });
			toast.success(res.data?.message);
			await muat();
		} catch (error) {
			Swal.fire({ icon: 'error', title: 'Gagal memproses', text: pesanError(error, 'Terjadi kesalahan.') });
		}
	};

	const daftar = useMemo(() => (hasil?.data || []).filter((p) => saring === 'semua' || p.status === saring), [hasil, saring]);

	// Kelompok per desa, urutan kemunculan dari server dipertahankan.
	const kelompok = useMemo(() => {
		const peta = new Map();
		daftar.forEach((p) => {
			const kunci = p.desa?.id ?? 'x';
			if (!peta.has(kunci)) peta.set(kunci, { desa: p.desa, kecamatan: p.kecamatan, item: [] });
			peta.get(kunci).item.push(p);
		});
		return [...peta.values()];
	}, [daftar]);

	const ringkasan = hasil?.ringkasan;
	let urutan = 0;

	return (
		<div className="space-y-4 p-4 sm:p-5">
			{/* Panduan */}
			<div className="flex flex-col gap-3 rounded-2xl border border-slate-200/90 bg-slate-50/70 p-4 sm:flex-row sm:items-center">
				<Info className="h-5 w-5 shrink-0 text-slate-400" />
				<p className="flex-1 text-[13px] leading-relaxed text-slate-600">
					Perangkat desa masuk aplikasi presensi dengan NIPD dan sandi awal <b>perangkatdesa</b>. Akun dibuat otomatis saat login pertama, lalu ia wajib mengganti sandi dan memasang Google Authenticator.
				</p>
				<button
					type="button"
					onClick={() => salin(teksPetunjuk(), 'Petunjuk login disalin')}
					className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-[13px] font-semibold text-slate-700 transition-colors hover:bg-slate-50"
				>
					<Copy className="h-3.5 w-3.5" />
					Salin petunjuk login
				</button>
			</div>

			{/* Penyaring */}
			<div className="grid gap-3 sm:grid-cols-3">
				<select
					value={kecamatanId}
					onChange={(e) => { setKecamatanId(e.target.value); setDesaId(''); setSaring('semua'); }}
					className={selectKelas}
					aria-label="Kecamatan"
				>
					<option value="">Semua kecamatan</option>
					{kecamatans.map((k) => <option key={k.id} value={k.id}>{k.nama}</option>)}
				</select>
				<select
					value={desaId}
					onChange={(e) => { setDesaId(e.target.value); setSaring('semua'); }}
					disabled={!kecamatanId}
					className={selectKelas}
					aria-label="Desa"
				>
					<option value="">{kecamatanId ? 'Semua desa' : 'Pilih kecamatan dulu'}</option>
					{desaKecamatan.map((d) => <option key={d.id} value={d.id}>{d.nama}</option>)}
				</select>
				<label className="relative block">
					<Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
					<input
						type="search"
						value={cari}
						onChange={(e) => setCari(e.target.value)}
						placeholder="Cari nama atau NIPD"
						className={`${selectKelas} pl-9`}
					/>
				</label>
			</div>

			{tanpaFilter && (
				<p className="text-xs text-slate-500">Menampilkan perangkat desa yang sudah punya akun. Pilih kecamatan untuk melihat juga yang belum aktivasi.</p>
			)}

			{galat ? (
				<div className="flex flex-col items-center gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center">
					<AlertTriangle className="h-6 w-6 text-rose-500" />
					<p className="text-sm text-rose-700">{galat}</p>
					<button type="button" onClick={muat} className="rounded-xl bg-rose-600 px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-rose-700">
						Coba lagi
					</button>
				</div>
			) : memuat && !hasil ? (
				<KerangkaKartu />
			) : hasil ? (
				<>
					<div className="flex flex-wrap gap-2">
						{CHIP.map((c) => (
							<button
								key={c.id}
								type="button"
								onClick={() => setSaring(c.id)}
								aria-pressed={saring === c.id}
								className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold ring-1 ring-inset transition-colors ${saring === c.id ? c.aktif : c.diam}`}
							>
								{c.label}
								<span className="tabular-nums">{ringkasan?.[c.kunci] ?? 0}</span>
							</button>
						))}
					</div>

					{hasil.terpotong && (
						<p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[12.5px] text-amber-800">
							Hanya 1.500 data pertama yang ditampilkan. Pilih desa untuk mempersempit.
						</p>
					)}

					<div className={`space-y-5 transition-opacity ${memuat ? 'opacity-60' : ''}`}>
						{kelompok.length === 0 && (
							<p className="rounded-2xl border border-dashed border-slate-300 bg-white py-10 text-center text-sm text-slate-500">
								Tidak ada perangkat desa yang cocok.
							</p>
						)}
						<AnimatePresence initial={false}>
							{kelompok.map((g) => {
								const belum = g.item.filter((p) => p.status === 'belum_aktivasi').length;
								return (
									<section key={g.desa?.id ?? 'x'}>
										<div className="mb-2 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 px-1">
											<h2 className="text-sm font-bold text-slate-900">{g.desa?.nama || '-'}</h2>
											<span className="text-xs text-slate-500">Kec. {g.kecamatan?.nama || '-'} · {g.item.length} orang</span>
											{belum > 0 && <span className="text-xs font-semibold text-amber-600">{belum} belum aktivasi</span>}
										</div>
										<div className="space-y-2.5">
											{g.item.map((p) => (
												<KartuPerangkat key={p.aparatur_id} perangkat={p} urutan={urutan++} kurangiGerak={kurangiGerak} onAksi={jalankanAksi} />
											))}
										</div>
									</section>
								);
							})}
						</AnimatePresence>
					</div>
				</>
			) : null}
		</div>
	);
};

/** Aktivitas operator & admin desa di ranah Pemdes (aparatur, profil desa, produk hukum). */
const LogOperatorPanel = () => {
	const [kecamatans, setKecamatans] = useState([]);
	const [desas, setDesas] = useState([]);
	const [kecamatanId, setKecamatanId] = useState('');
	const [desaId, setDesaId] = useState('');
	const [sumber, setSumber] = useState('');
	const [cari, setCari] = useState('');
	const [kataKunci, setKataKunci] = useState('');
	const [logs, setLogs] = useState([]);
	const [memuat, setMemuat] = useState(true);

	useEffect(() => {
		api.get('/kecamatans').then((r) => setKecamatans(r.data?.data || [])).catch(() => {});
		api.get('/desas', { params: { include_kelurahan: 1 } }).then((r) => setDesas(r.data?.data || [])).catch(() => {});
	}, []);

	useEffect(() => {
		const t = setTimeout(() => setKataKunci(cari.trim()), 400);
		return () => clearTimeout(t);
	}, [cari]);

	const desaKecamatan = useMemo(
		() => desas.filter((d) => String(d.kecamatan_id) === String(kecamatanId)),
		[desas, kecamatanId],
	);

	const muat = useCallback(async () => {
		setMemuat(true);
		try {
			const params = {};
			if (sumber) params.sumber = sumber;
			if (kecamatanId) params.kecamatan_id = kecamatanId;
			if (desaId) params.desa_id = desaId;
			if (kataKunci) params.cari = kataKunci;
			const res = await api.get('/pemdes/log-operator-desa', { params });
			setLogs(res.data?.data || []);
		} catch (err) {
			toast.error(err.response?.data?.message || 'Gagal memuat log aktivitas');
			setLogs([]);
		} finally {
			setMemuat(false);
		}
	}, [sumber, kecamatanId, desaId, kataKunci]);

	useEffect(() => { muat(); }, [muat]);

	return (
		<div className="space-y-4 p-4 sm:p-6">
			<div className="grid gap-3 sm:grid-cols-3">
				<select
					value={kecamatanId}
					onChange={(e) => { setKecamatanId(e.target.value); setDesaId(''); }}
					className={selectKelas}
					aria-label="Kecamatan"
				>
					<option value="">Semua kecamatan</option>
					{kecamatans.map((k) => <option key={k.id} value={k.id}>{k.nama}</option>)}
				</select>
				<select
					value={desaId}
					onChange={(e) => setDesaId(e.target.value)}
					disabled={!kecamatanId}
					className={selectKelas}
					aria-label="Desa"
				>
					<option value="">{kecamatanId ? 'Semua desa' : 'Pilih kecamatan dulu'}</option>
					{desaKecamatan.map((d) => <option key={d.id} value={d.id}>{d.nama}</option>)}
				</select>
				<label className="relative block">
					<Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
					<input
						type="search"
						value={cari}
						onChange={(e) => setCari(e.target.value)}
						placeholder="Cari operator, aparatur, atau keterangan"
						className={`${selectKelas} pl-9`}
					/>
				</label>
			</div>
			<LogAktivitas
				logs={logs}
				loading={memuat}
				filter={sumber}
				onFilter={setSumber}
				opsiFilter={OPSI_SUMBER}
				onRefresh={muat}
			/>
		</div>
	);
};

const KelolaAkunPage = () => {
	const [params, setParams] = useSearchParams();
	const tab = ['operator', 'log'].includes(params.get('tab')) ? params.get('tab') : 'perangkat';

	return (
		<div className="min-h-screen bg-slate-50">
			<div className="space-y-6 px-4 py-6 sm:px-6 lg:px-8">
				<BidangHeader slug="pemdes" icon={KeyRound} deskripsi="Akun presensi perangkat desa dan akun operator desa" />
				<TabBar tabs={TABS} aktif={tab} onPilih={(id) => setParams({ tab: id }, { replace: true })} />
				{/* Tab perangkat tanpa overflow-hidden: menu Kelola tarik-turun keluar dari kartu */}
				<div className={`${tab === 'perangkat' ? '' : 'overflow-hidden '}rounded-2xl border border-slate-200 bg-white shadow-sm`}>
					{tab === 'perangkat' ? (
						<AkunPerangkatPanel />
					) : tab === 'log' ? (
						<LogOperatorPanel />
					) : (
						<Suspense fallback={<PanelMemuat />}>
							<ManajemenAkunDesaPage tersemat modul="aparatur-desa" />
						</Suspense>
					)}
				</div>
			</div>
		</div>
	);
};

export default KelolaAkunPage;
